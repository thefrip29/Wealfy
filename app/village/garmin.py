"""Import des donnees d'une montre Garmin, depuis un fichier d'export.

Pour qui ne veut pas connecter son compte (voir `garmin_connect.py`), ou veut
reprendre des annees d'un coup. Deux exports se demandent depuis le compte :
l'archive complete (un .zip de JSON) et la liste d'activites (un .csv).

La structure de l'archive n'est pas documentee et change sans prevenir. On ne
suit donc aucun chemin precis : on parcourt tous les JSON, et on retient chaque
objet qui porte une date et un champ connu. Un fichier renomme ou deplace dans
l'archive ne casse rien.
"""
import csv
import hashlib
import io
import json
import re
import zipfile

from .base import connexion, lire

# cle -> (libelle, unite, decimales)
MESURES = {
    "pas": ("Pas", "", 0),
    "fc_repos": ("Fréquence cardiaque au repos", "bpm", 0),
    "sommeil": ("Sommeil", "h", 1),
    "score_sommeil": ("Score de sommeil", "/100", 0),
    "stress": ("Stress moyen", "/100", 0),
    "calories": ("Calories", "kcal", 0),
    "vo2max": ("VO2 max", "", 1),
    "poids": ("Poids", "kg", 1),
}

DATES = ("calendarDate", "summaryDate")
PHASES = ("deepSleepSeconds", "lightSleepSeconds", "remSleepSeconds")
JSON_MAX = 80_000_000            # par fichier, une fois decompresse
TOTAL_MAX = 1_500_000_000


def _nombre(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _jour(objet):
    for cle in DATES:
        v = objet.get(cle)
        if isinstance(v, dict):
            v = v.get("date")
        if isinstance(v, str) and re.match(r"^\d{4}-\d{2}-\d{2}", v):
            return v[:10]
    return None


def _mesures(objet):
    """Mesures plausibles d'un objet. Les bornes ecartent les codes d'absence :
    Garmin note -1 ou 0 la ou la montre n'etait pas portee."""
    out = {}

    def poser(cle, valeur, mini, maxi):
        if valeur is not None and mini <= valeur <= maxi:
            out[cle] = round(valeur, 2)

    poser("pas", _nombre(objet.get("totalSteps")), 1, 200_000)
    poser("fc_repos", _nombre(objet.get("restingHeartRate")), 25, 150)
    poser("calories", _nombre(objet.get("totalKilocalories")), 200, 20_000)
    poser("vo2max", _nombre(objet.get("vo2MaxValue")), 10, 100)
    poser("stress", _nombre(objet.get("averageStressLevel")), 1, 100)
    phases = [_nombre(objet.get(p)) for p in PHASES]
    if any(p for p in phases):
        poser("sommeil", sum(p or 0 for p in phases) / 3600, 0.5, 20)
    scores = objet.get("sleepScores")
    if isinstance(scores, dict):
        global_ = scores.get("overallScore")
        if global_ is None and isinstance(scores.get("overall"), dict):
            global_ = scores["overall"].get("value")
        poser("score_sommeil", _nombre(global_), 1, 100)
    # Le stress du jour est range dans une liste, un cran plus bas.
    stress = objet.get("allDayStress")
    if isinstance(stress, dict):
        for s in stress.get("aggregatorList") or []:
            if isinstance(s, dict) and s.get("type") == "TOTAL":
                poser("stress", _nombre(s.get("averageStressLevel")), 1, 100)
    return out


def _activite(objet):
    if "activityId" not in objet:
        return None
    type_ = objet.get("activityType")
    if isinstance(type_, dict):
        type_ = type_.get("typeKey")
    if not isinstance(type_, str):
        return None
    local = objet.get("startTimeLocal")
    duree, distance = _nombre(objet.get("duration")), _nombre(objet.get("distance"))
    if isinstance(local, str) and re.match(r"^\d{4}-\d{2}-\d{2}", local):
        jour = local[:10]
    else:
        # Dans l'archive, l'heure est en millisecondes depuis 1970, et avec elle
        # la duree passe en millisecondes et la distance en centimetres.
        from datetime import datetime, timezone
        brut = _nombre(local) or _nombre(objet.get("startTimeGmt")) or _nombre(objet.get("beginTimestamp"))
        if not brut:
            return None
        try:
            jour = datetime.fromtimestamp(brut / 1000, tz=timezone.utc).date().isoformat()
        except (ValueError, OverflowError, OSError):
            return None
        duree = duree / 1000 if duree else duree
        distance = distance / 100 if distance else distance
    return {"id": f"garmin-{objet['activityId']}", "date": jour, "type": type_,
            "nom": str(objet.get("name") or objet.get("activityName") or ""),
            "duree_s": duree, "distance_m": distance, "calories": _nombre(objet.get("calories"))}


def parcourir(racine, jours, activites):
    """Pile et non recursion : un JSON tres imbrique ne doit rien faire tomber."""
    pile = [racine]
    while pile:
        x = pile.pop()
        if isinstance(x, list):
            pile.extend(x)
        elif isinstance(x, dict):
            jour = _jour(x)
            if jour:
                trouvees = _mesures(x)
                if trouvees:
                    jours.setdefault(jour, {}).update(trouvees)
            a = _activite(x)
            if a:
                activites[a["id"]] = a
            pile.extend(v for v in x.values() if isinstance(v, (dict, list)))


# --- CSV d'activites --------------------------------------------------------

COLONNES = {
    "type": ("type d'activité", "activity type"), "date": ("date",),
    "nom": ("titre", "title"), "distance": ("distance",), "calories": ("calories",),
    "duree": ("durée", "temps", "time"),
}


def _decimal(texte):
    """« 5,02 », « 1,234 » ou « 1 234 ». Une virgule suivie d'exactement trois
    chiffres separe des milliers, sinon des decimales."""
    t = re.sub(r"[\s\u202f\xa0]", "", str(texte or ""))
    if re.fullmatch(r"\d{1,3}(,\d{3})+", t):
        t = t.replace(",", "")
    try:
        return float(t.replace(",", "."))
    except ValueError:
        return None


def _secondes(texte):
    parts = str(texte or "").replace(",", ".").split(":")
    try:
        total = 0.0
        for p in parts:
            total = total * 60 + float(p)
        return total if len(parts) > 1 else None
    except ValueError:
        return None


def lire_csv(contenu, activites):
    lignes = csv.DictReader(io.StringIO(contenu.lstrip("\ufeff")))
    entetes = {(h or "").strip().lower(): h for h in lignes.fieldnames or []}
    cols = {k: next((entetes[a] for a in alias if a in entetes), None) for k, alias in COLONNES.items()}
    if not cols["date"] or not cols["type"]:
        raise ValueError("Ce CSV n'est pas une liste d'activités Garmin Connect.")

    def val(ligne, cle):
        return ligne.get(cols[cle]) if cols[cle] else None

    for ligne in lignes:
        jour = str(val(ligne, "date") or "")
        if not re.match(r"^\d{4}-\d{2}-\d{2}", jour):
            continue
        km = _decimal(val(ligne, "distance"))
        cle = hashlib.sha1(f"{jour}|{val(ligne, 'type')}|{val(ligne, 'duree')}".encode()).hexdigest()[:16]
        activites[f"csv-{cle}"] = {
            "id": f"csv-{cle}", "date": jour[:10], "type": val(ligne, "type") or "",
            "nom": val(ligne, "nom") or "", "duree_s": _secondes(val(ligne, "duree")),
            "distance_m": km * 1000 if km is not None else None,
            "calories": _decimal(val(ligne, "calories"))}


# --- entree -----------------------------------------------------------------

def importer(nom, flux):
    """Importe un .zip, un .json ou un .csv. Renvoie ce qui a ete trouve."""
    jours, activites = {}, {}
    ext = nom.lower().rsplit(".", 1)[-1]
    if ext == "zip":
        try:
            archive = zipfile.ZipFile(flux)
        except zipfile.BadZipFile:
            raise ValueError("Cette archive est illisible.")
        total = 0
        with archive:
            for info in archive.infolist():
                if not info.filename.lower().endswith(".json") or info.file_size > JSON_MAX:
                    continue
                total += info.file_size
                if total > TOTAL_MAX:
                    break
                try:
                    parcourir(json.loads(archive.read(info)), jours, activites)
                except (ValueError, RuntimeError, zipfile.BadZipFile, RecursionError):
                    continue             # un fichier abime n'annule pas les autres
    elif ext == "json":
        try:
            parcourir(json.loads(flux.read()), jours, activites)
        except (ValueError, RecursionError):
            raise ValueError("Ce fichier JSON est illisible.")
    elif ext == "csv":
        lire_csv(flux.read().decode("utf-8-sig", "replace"), activites)
    else:
        raise ValueError("Attendu : l'archive .zip de Garmin, un .json ou un .csv.")
    if not jours and not activites:
        raise ValueError("Aucune donnée Garmin reconnue dans ce fichier.")
    enregistrer(jours, activites)
    return {"jours": len(jours), "activites": len(activites)}


def enregistrer(jours, activites):
    con = connexion()
    with con:
        con.executemany(
            "INSERT INTO mesures(date, cle, valeur, source) VALUES (?,?,?,'garmin') "
            # Une valeur tapee a la main a ete voulue : l'import ne l'ecrase pas.
            "ON CONFLICT(date, cle) DO UPDATE SET valeur=excluded.valeur WHERE source <> 'saisie'",
            [(j, k, v) for j, m in jours.items() for k, v in m.items()])
        con.executemany(
            "INSERT OR REPLACE INTO activites(id, date, type, nom, duree_s, distance_m, calories) "
            "VALUES (:id, :date, :type, :nom, :duree_s, :distance_m, :calories)",
            list(activites.values()))


def series(jours=90):
    """Mesures recentes. La periode finit a la derniere mesure, pas aujourd'hui :
    un export vieux de six mois doit montrer ses donnees, pas un vide."""
    fin = lire("SELECT MAX(date) AS d FROM mesures")[0]["d"]
    out = []
    if fin:
        lignes = lire("SELECT date, cle, valeur FROM mesures WHERE date > date(?, ?) ORDER BY date",
                      (fin, f"-{int(jours)} days"))
        for cle, (libelle, unite, dec) in MESURES.items():
            points = [{"date": r["date"], "valeur": r["valeur"]} for r in lignes if r["cle"] == cle]
            if points:
                out.append({"cle": cle, "libelle": libelle, "unite": unite, "decimales": dec,
                            "points": points,
                            "moyenne": sum(p["valeur"] for p in points) / len(points)})
    return {"fin": fin, "jours": jours, "series": out,
            "activites": lire("SELECT * FROM activites ORDER BY date DESC LIMIT 12")}
