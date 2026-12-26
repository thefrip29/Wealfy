"""Lecture directe de Garmin Connect, par son API personnelle officielle.

Garmin ne publie pas de serveur MCP. Depuis octobre 2026 il donne en revanche a
chacun une cle pour lire ses propres donnees (« Personal API »). L'adresse, les
chemins et l'echange de jeton suivent son client de reference :
github.com/garmin/connect-personal-api-python.

La cle ne fait que LIRE, et se revoque depuis Garmin Connect. Elle vit dans un
fichier a part, `village/garmin.cle` : dans la base, elle serait recopiee dans
chaque sauvegarde. Elle n'est jamais rendue a l'ecran, et n'est envoyee qu'a
Garmin.
"""
import json
import os
import ssl
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

from . import garmin
from .base import poser_reglage, racine, reglage

HOTE = "https://personal.connectapi.garmin.com"
JETON = "/personalapitoken-service/personal-api/personal-api-key/token"
DELAI = 30
PREMIERE_FOIS = 365                  # jours lus a la premiere connexion
REPRISE = 3                          # une nuit ou un jour peut etre corrige apres coup
MORCEAU = 28                         # Garmin refuse davantage de jours d'un coup
PAGE = 100


class Echec(Exception):
    """Lecture impossible : le message est destine a l'utilisateur."""


class _SansRedirection(urllib.request.HTTPRedirectHandler):
    """Suivre une redirection enverrait la cle a un autre hote."""

    def redirect_request(self, *_args):
        return None


def _appeler(chemin, autorisation, params=None, methode="GET"):
    url = HOTE + chemin + (f"?{urllib.parse.urlencode(params)}" if params else "")
    requete = urllib.request.Request(url, method=methode, headers={
        "Accept": "application/json" if methode == "GET" else "*/*", "Authorization": autorisation,
        "User-Agent": "Wealfy"})
    ouvreur = urllib.request.build_opener(
        _SansRedirection, urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    try:
        with ouvreur.open(requete, timeout=DELAI) as reponse:
            return reponse.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            raise Echec("Garmin refuse cette clé. Elle a peut-être expiré : créez-en une nouvelle.") from None
        if exc.code == 429:
            raise Echec("Garmin demande d'attendre un peu. Réessayez dans une heure.") from None
        raise Echec(f"Garmin a répondu par une erreur ({exc.code}). Réessayez plus tard.") from None
    except (urllib.error.URLError, OSError):
        raise Echec("Garmin est injoignable. Vérifiez votre connexion à internet.") from None


def _chemin_cle():
    return os.path.join(racine(), "garmin.cle")


def _cle():
    try:
        with open(_chemin_cle(), encoding="utf-8") as fh:
            return fh.read().strip()
    except OSError:
        return ""


def etat():
    return {"connecte": bool(_cle()), "lu_le": reglage("garmin_lu_le")}


def connecter(cle):
    """N'enregistre la cle qu'une fois acceptee par Garmin."""
    cle = str(cle or "").strip()
    if not cle or len(cle) > 4000 or not cle.isascii() or any(c.isspace() for c in cle):
        raise Echec("Collez la clé telle que Garmin l'affiche, sans espace.")
    _appeler(JETON, f"ApiKey {cle}", methode="POST")
    os.makedirs(racine(), exist_ok=True)
    # Lisible par son seul proprietaire, la ou le systeme le permet.
    with open(os.open(_chemin_cle(), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as fh:
        fh.write(cle)
    poser_reglage("garmin_lu_le", None)


def deconnecter():
    """Les mesures deja lues restent."""
    try:
        os.unlink(_chemin_cle())
    except FileNotFoundError:
        pass
    poser_reglage("garmin_lu_le", None)


# --- lecture ----------------------------------------------------------------

def _valeur(x):
    """Un nombre, qu'il soit nu ou range dans {"value": …}."""
    if isinstance(x, dict):
        x = x.get("value")
    return x if isinstance(x, (int, float)) and not isinstance(x, bool) else None


def _dict(x):
    return x if isinstance(x, dict) else {}


def _liste(x):
    return [y for y in x if isinstance(y, dict)] if isinstance(x, list) else []


def _a_plat(resume):
    """Le resume d'un jour, dit avec les noms de l'archive : `garmin` sait deja
    les lire et ecarter les valeurs absurdes."""
    calories, coeur, stress = (_dict(resume.get(c)) for c in ("calories", "heartRate", "stress"))
    total = next((v for v in (_valeur(calories.get(n)) for n in ("total", "totalValue", "totalKilocalories"))
                  if v is not None), None)
    return {"calendarDate": resume.get("calendarDate"),
            "totalSteps": _valeur(_dict(resume.get("movement")).get("steps")),
            "restingHeartRate": _valeur(coeur.get("restingValue")),
            "averageStressLevel": _valeur(stress.get("avgLevel")), "totalKilocalories": total}


def _periodes(du, au):
    while du <= au:
        fin = min(au, du + timedelta(days=MORCEAU - 1))
        yield du.isoformat(), fin.isoformat()
        du = fin + timedelta(days=1)


def synchroniser():
    cle = _cle()
    if not cle:
        raise Echec("Connectez d'abord votre compte Garmin.")
    jeton = "Bearer " + _appeler(JETON, f"ApiKey {cle}", methode="POST").strip().strip('"')

    def lire(chemin, **params):
        brut = _appeler(chemin, jeton, params)
        try:
            return json.loads(brut) if brut.strip() else None
        except ValueError:
            raise Echec("Garmin a envoyé une réponse illisible. Réessayez plus tard.") from None

    au, avant = date.today(), reglage("garmin_lu_le")
    du = au - timedelta(days=PREMIERE_FOIS - 1)
    if avant:
        du = max(du, date.fromisoformat(avant[:10]) - timedelta(days=REPRISE))
    jours, activites = {}, {}
    for a, b in _periodes(du, au):
        resumes = _dict(lire("/usersummary-service/v2/dailysummaries", startDate=a, endDate=b))
        garmin.parcourir([_a_plat(r) for r in _liste(resumes.get("data"))], jours, {})
        nuits = lire("/sleep-service/sleep/dailySleepSummariesByDate", startDate=a, endDate=b)
        garmin.parcourir(_liste(nuits), jours, {})
    a, b = du.isoformat(), au.isoformat()
    for x in _liste(lire(f"/metrics-service/metrics/maxmet/daily/{a}/{b}")):
        for sport in ("generic", "cycling"):             # la course d'abord
            v = _dict(x.get(sport))
            vo2, jour = _valeur(v.get("vo2MaxPreciseValue")) or _valeur(v.get("vo2MaxValue")), v.get("calendarDate")
            if vo2 and jour:
                garmin.parcourir({"calendarDate": jour, "vo2MaxValue": vo2}, jours, {})
                break
    pesees = _dict(lire(f"/weight-service/weight/range/{a}/{b}", includeAll="true"))
    for x in _liste(pesees.get("dailyWeightSummaries")):
        grammes = _valeur(_dict(x.get("latestWeight")).get("weight")) or _valeur(x.get("maxWeight"))
        if grammes and 20_000 <= grammes <= 400_000 and isinstance(x.get("summaryDate"), str):
            jours.setdefault(x["summaryDate"][:10], {})["poids"] = round(grammes / 1000, 2)
    debut = 0
    while True:
        page = _liste(lire("/activitylist-service/activities/search/activities",
                           start=debut, limit=PAGE, startDate=a, endDate=b))
        garmin.parcourir(page, {}, activites)
        debut += PAGE
        if len(page) < PAGE:
            break
    garmin.enregistrer(jours, activites)
    # Pose a la fin : une lecture interrompue recommence du meme point.
    poser_reglage("garmin_lu_le", datetime.now().isoformat(timespec="minutes"))
    return {"jours": len(jours), "activites": len(activites)}
