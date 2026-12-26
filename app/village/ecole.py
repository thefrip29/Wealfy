"""L'ecole : une base de connaissances, et de quoi la reviser.

Le SAVOIR reunit, matiere par matiere, les fiches qu'on ecrit et les supports
qu'on depose. Un support est un document de l'espace `ecole` ; sa matiere est
son theme, si bien qu'il suit les memes regles que tous les autres papiers.

Les NOTES sont en Markdown et chacune est copiee en `.md` dans le coffre
Obsidian, a cote des documents. Une ligne `Question :: Reponse` y devient une
carte de revision : la note reste la seule source, la corriger corrige la carte
sans toucher a son calendrier.

Les CARTES suivent FSRS (voir `fsrs.py`).
"""
import csv
import html
import io
import json
import os
import re
from datetime import date, timedelta

from . import documents, fiches, fsrs
from .base import connexion, ecrire, lire, lire_un, new_id, racine, reglage
from .fiches import COULEUR, OUI_NON, Refus, choix, declarer, jour, nombre, texte, vers
from .tri import normaliser

ORPHELINS = {t: "matiere_id" for t in ("ressources", "notes", "cartes", "examens", "seances")}
CARTE = re.compile(r"^\s*(?:[-*]\s+)?(\S.*?)\s+::\s+(\S.*?)\s*$")
IMPORT_MAX = 5000
PASSAGES = 60                          # l'ecran n'en montre pas davantage


def _lien(valeur, _nom):
    propre = str(valeur or "").strip()[:600]
    # Un lien est rendu cliquable : `javascript:` n'a rien a faire ici.
    if propre and not re.match(r"https?://", propre, re.I):
        raise Refus("Le lien doit commencer par http:// ou https://.")
    return propre


# --- notes : copie .md et cartes --------------------------------------------

def cartes_du_texte(contenu):
    """Paires (recto, verso) ecrites dans une note, hors blocs de code."""
    paires, dans_code = {}, False
    for ligne in contenu.splitlines():
        if ligne.lstrip().startswith("```"):
            dans_code = not dans_code
        trouve = None if dans_code else CARTE.match(ligne)
        if trouve:
            paires.setdefault(normaliser(trouve[1]) or trouve[1], (trouve[1], trouve[2]))
    return list(paires.values())


def _accorder_cartes(note):
    """Les cartes d'une note suivent son texte.

    Une question reformulee garde son calendrier si la reponse n'a pas change,
    et inversement : corriger une faute ne fait pas recommencer l'apprentissage.
    """
    restantes = lire("SELECT id, recto, verso FROM cartes WHERE note_id = ?", (note["id"],))
    nouvelles = cartes_du_texte(note["texte"])
    for champ, rang in (("recto", 0), ("verso", 1)):
        for paire in list(nouvelles):
            memes = [c for c in restantes if normaliser(c[champ]) == normaliser(paire[rang])]
            if memes:
                ecrire("UPDATE cartes SET recto = ?, verso = ?, matiere_id = ? WHERE id = ?",
                       (*paire, note["matiere_id"], memes[0]["id"]))
                restantes.remove(memes[0])
                nouvelles.remove(paire)
    for c in restantes:
        ecrire("DELETE FROM revisions WHERE carte_id = ?", (c["id"],))
        ecrire("DELETE FROM cartes WHERE id = ?", (c["id"],))
    for recto, verso in nouvelles:
        ecrire("INSERT INTO cartes(id, matiere_id, note_id, recto, verso) VALUES (?,?,?,?,?)",
               (new_id(), note["matiere_id"], note["id"], recto, verso))


def _retirer(relatif):
    if relatif:
        try:
            os.unlink(os.path.join(racine(), relatif))
        except OSError:
            pass                                    # deja parti, ou ouvert ailleurs


def _ecrire_md(note):
    matiere = fiches.un("matieres", note["matiere_id"]) if note["matiere_id"] else None
    dossier = os.path.join("documents", "École", documents.nom_sur(matiere["nom"] if matiere else "Sans matière"))
    os.makedirs(os.path.join(racine(), dossier), exist_ok=True)
    nom, n = documents.nom_sur(note["titre"]), 1
    while True:
        relatif = os.path.join(dossier, f"{nom}{'' if n == 1 else f' ({n})'}.md")
        if relatif == note["fichier"] or not os.path.exists(os.path.join(racine(), relatif)):
            break
        n += 1
    entete = ["---", *([f"matiere: {json.dumps(matiere['nom'], ensure_ascii=False)}"] if matiere else []),
              f"wealfy: {json.dumps(note['id'])}", "---", "", f"# {note['titre']}", ""]
    with open(os.path.join(racine(), relatif), "w", encoding="utf-8") as fh:
        fh.write("\n".join(entete) + note["texte"] + "\n")
    if note["fichier"] != relatif:
        _retirer(note["fichier"])
        ecrire("UPDATE notes SET fichier = ? WHERE id = ?", (relatif, note["id"]))


def _apres_note(note, disparue):
    if disparue:
        _retirer(disparue["fichier"])
        return
    ecrire("UPDATE notes SET modifie_le = datetime('now', 'localtime') WHERE id = ?", (note["id"],))
    _accorder_cartes(note)
    _ecrire_md(note)


def _apres_matiere(matiere, _disparue):
    # Le dossier d'une note porte le nom de sa matiere : il suit.
    for note in lire("SELECT * FROM notes WHERE matiere_id IS ?", (matiere and matiere["id"],)):
        _ecrire_md(note)


def _apres_ressource(ressource, _disparue):
    """La date de fin se deduit du statut."""
    if ressource and (ressource["statut"] == "termine") != bool(ressource["termine_le"]):
        ecrire("UPDATE ressources SET termine_le = ? WHERE id = ?",
               (date.today().isoformat() if ressource["statut"] == "termine" else None, ressource["id"]))


def _renommer_supports(matiere):
    """Les supports designent leur matiere par son nom : ils la suivent."""
    avant = fiches.un("matieres", matiere["id"])
    if avant and avant["nom"] != matiere["nom"]:
        for d in documents.liste("ecole"):
            if avant["nom"] in d["themes"]:
                documents.modifier(d["id"], {"themes": [matiere["nom"] if t == avant["nom"] else t
                                                        for t in d["themes"]]})


def _semestre_possible(semestre):
    if semestre["fin"] < semestre["debut"]:
        raise Refus("Le semestre finit avant de commencer.")


declarer("semestres", verifier=_semestre_possible, detaches={"matieres": "semestre_id", "notes": "semestre_id"}, champs={
    "nom": texte(80, "Donnez un nom au semestre."), "lieu": texte(120),
    "debut": jour("Indiquez le début du semestre."), "fin": jour("Indiquez la fin du semestre.")})
declarer("matieres", rangeable=True, verifier=_renommer_supports, detaches=ORPHELINS, apres=_apres_matiere, champs={
    "nom": texte(80, "Donnez un nom à la matière."), "couleur": COULEUR, "semestre_id": vers("semestres")})
declarer("ressources", rangeable=True, detaches={"seances": "ressource_id"}, apres=_apres_ressource, champs={
    "titre": texte(200, "Donnez un titre."), "auteur": texte(120), "lien": fiches.Champ(_lien),
    "genre": choix("cours", "livre", "video", "article"), "statut": choix("a_faire", "en_cours", "termine"),
    "avance": nombre(0, 1e6), "total": nombre(1, 1e6, vide=True), "unite": texte(20), "matiere_id": vers("matieres")})
declarer("notes", enfants={"cartes": "note_id"}, apres=_apres_note, champs={
    "titre": texte(160, "Donnez un titre à la note."), "texte": texte(200_000), "matiere_id": vers("matieres"),
    "semestre_id": vers("semestres")})
declarer("cartes", enfants={"revisions": "carte_id"}, champs={
    "recto": texte(2000, "Écrivez la question."), "verso": texte(4000, "Écrivez la réponse."),
    "suspendue": OUI_NON, "matiere_id": vers("matieres")})
declarer("examens", champs={
    "titre": texte(160, "Donnez un nom à l'examen."), "date": jour("Indiquez la date de l'examen."),
    "coefficient": nombre(0.1, 100), "resultat": nombre(0, 1000, vide=True), "bareme": nombre(1, 1000),
    "matiere_id": vers("matieres")})


# --- lecture ----------------------------------------------------------------

AVEC_MATIERE = "SELECT x.*, m.nom AS matiere, m.couleur FROM {} x LEFT JOIN matieres m ON m.id = x.matiere_id "


def avec_matiere(table, suite="", args=()):
    return lire(AVEC_MATIERE.format(table) + suite, args)


def matieres():
    comptes = {t: {r["matiere_id"]: r["n"] for r in lire(
        f"SELECT matiere_id, COUNT(*) AS n FROM {t} GROUP BY matiere_id")} for t in ("ressources", "notes", "cartes")}
    return [{**m, **{t: n.get(m["id"], 0) for t, n in comptes.items()}, "moyenne": moyenne(m["id"])}
            for m in lire("SELECT * FROM matieres ORDER BY position")]


def semestres():
    """Du plus recent au plus ancien, chacun avec son annee scolaire, qui va
    d'aout a juillet : une rentree peut tomber fin aout."""
    trouves = lire("SELECT * FROM semestres ORDER BY debut DESC, nom")
    for s in trouves:
        annee = int(s["debut"][:4]) - (int(s["debut"][5:7]) < 8)
        s["annee"] = f"{annee}-{annee + 1}"
    return trouves


def moyenne(matiere_id=None):
    """Moyenne ponderee, ramenee sur 20. Sans matiere : toutes confondues."""
    notes = [e for e in lire("SELECT * FROM examens WHERE resultat IS NOT NULL")
             if matiere_id in (None, e["matiere_id"])]
    poids = sum(e["coefficient"] for e in notes)
    return round(sum(e["resultat"] / e["bareme"] * 20 * e["coefficient"] for e in notes) / poids, 2) if poids else None


def notes(q=""):
    trouvees = avec_matiere("notes", "ORDER BY x.modifie_le DESC")
    mots = normaliser(q).split()
    if mots:
        trouvees = [n for n in trouvees if all(m in normaliser(f"{n['titre']} {n['texte']} {n['matiere'] or ''}")
                                               for m in mots)]
    cartes = {r["note_id"]: r["n"] for r in lire("SELECT note_id, COUNT(*) AS n FROM cartes GROUP BY note_id")}
    for n in trouvees:
        plat = re.sub(r"[#*`>\[\]]+|::", " ", n.pop("texte"))
        n.update(extrait=" ".join(plat.split())[:160], cartes=cartes.get(n["id"], 0))
    return trouvees


def _naturel(titre):
    """« Chapitre 10 » apres « Chapitre 2 »."""
    return [(0, int(x), "") if x.isdigit() else (1, 0, x) for x in re.findall(r"\d+|[^\d\s]+", normaliser(titre))]


def _passage(contenu, mots):
    """La ligne qui repond le mieux a la recherche, et ce qui la suit."""
    lignes = [" ".join(re.sub(r"[#*`>\[\]|]+|::", " ", x).split()) for x in contenu.splitlines()]
    lignes = [x for x in lignes if x]
    mieux, rang = 0, 0
    for i, ligne in enumerate(lignes):
        plat = normaliser(ligne)
        n = sum(m in plat for m in mots)
        if n > mieux:
            mieux, rang = n, i
            if n == len(mots):
                break
    if not mieux:
        return ""
    trouve = lignes[rang]
    # Une diapositive tient souvent en trois mots : la suite donne le sens.
    for suite in lignes[rang + 1:rang + 4]:
        if len(trouve) >= 140:
            break
        trouve += " " + suite
    if len(trouve) <= 220:
        return trouve
    premier = min((p for p in (trouve.lower().find(m) for m in mots) if p >= 0), default=0)
    debut = max(0, premier - 60)
    return ("…" if debut else "") + trouve[debut:debut + 220].strip() + "…"


def savoir(q=""):
    """Tout ce qui s'apprend, range par matiere. Avec `q`, seulement ce qui
    repond, le titre d'abord, et le passage trouve."""
    mots = normaliser(q).split()
    toutes = matieres()
    par_nom = {normaliser(m["nom"]): m for m in toutes}
    trouves = []
    for n in avec_matiere("notes"):
        plat = normaliser(f"{n['titre']} {n['matiere'] or ''} {n['texte']}") if mots else ""
        if not all(m in plat for m in mots):
            continue
        trouves.append({"genre": "fiche", "id": n["id"], "titre": n["titre"], "matiere_id": n["matiere_id"],
                        "matiere": n["matiere"], "couleur": n["couleur"], "semestre_id": n["semestre_id"],
                        "texte": n["texte"]})
    # Le texte des supports pese lourd : la base le filtre deja normalise, et on
    # ne le lit que pour ceux qui repondent.
    colonne = "texte" if mots else "'' AS texte"
    for d in lire(f"SELECT id, titre, themes, extension, rayon, {colonne} FROM documents "
                  "WHERE espace = 'ecole' AND supprime = 0" + " AND instr(recherche, ?) > 0" * len(mots), mots):
        m = next((par_nom[normaliser(t)] for t in json.loads(d["themes"]) if normaliser(t) in par_nom), None)
        trouves.append({"genre": "support", "id": d["id"], "titre": d["titre"], "extension": d["extension"],
                        "rayon": documents.rayon(d),
                        "matiere_id": m and m["id"], "matiere": m and m["nom"], "couleur": m and m["couleur"],
                        "texte": d["texte"]})
    trouves.sort(key=lambda x: (-sum(m in normaliser(x["titre"]) for m in mots), x["genre"], _naturel(x["titre"])))
    for i, x in enumerate(trouves):
        contenu = x.pop("texte")
        if mots and i < PASSAGES:
            x["passage"] = _passage(contenu, mots)
    return {"semestres": semestres(), "matieres": toutes, "elements": trouves}


def note(identifiant):
    n = fiches.un("notes", identifiant)
    if not n:
        return None
    n["cartes"] = lire("SELECT id, recto, due FROM cartes WHERE note_id = ?", (identifiant,))
    # Qui la cite : le lien inverse, celui qu'on ne pense jamais a ecrire.
    cle = normaliser(n["titre"])
    n["citee_par"] = [{"id": x["id"], "titre": x["titre"]} for x in lire("SELECT id, titre, texte FROM notes")
                      if x["id"] != identifiant and cle in {normaliser(c) for c in documents.LIEN.findall(x["texte"])}]
    return n


def graphe(annee=""):
    """Annee, semestre, matiere, puis fiches et leurs [[liens]].

    Meme forme que celui des documents : un seul dessin sert aux deux. Les
    supports, bien plus nombreux, n'y entrent que pour une annee choisie.
    """
    d = savoir()
    annees = list(dict.fromkeys(s["annee"] for s in d["semestres"]))
    annee = annee if annee in annees else ""
    semestres = {s["id"]: s for s in d["semestres"] if annee in ("", s["annee"])}
    noeuds, liens = {}, set()

    def poser(cle, genre, libelle, parent=None):
        noeuds[cle] = {"id": cle, "genre": genre, "libelle": libelle, "parent": parent}
        if parent:
            liens.add((cle, parent))

    for s in semestres.values():
        poser(f"annee:{s['annee']}", "annee", s["annee"])
        poser(f"semestre:{s['id']}", "semestre", s["nom"], f"annee:{s['annee']}")
    for m in d["matieres"]:
        if m["semestre_id"] in semestres:
            poser(f"theme:{m['id']}", "theme", m["nom"], f"semestre:{m['semestre_id']}")
        elif not annee:
            poser(f"theme:{m['id']}", "theme", m["nom"])
    for x in d["elements"]:
        parent = (f"theme:{x['matiere_id']}" if x["matiere_id"]
                  else f"semestre:{x['semestre_id']}" if x.get("semestre_id") in semestres else None)
        if x["genre"] == "fiche" and (parent in noeuds or not annee):
            poser(x["id"], "document", x["titre"], parent)
        elif x["genre"] == "support" and annee and parent in noeuds:
            poser(x["id"], "support", x["titre"], parent)

    toutes = lire("SELECT id, titre, texte FROM notes ORDER BY modifie_le DESC")
    par_titre = {normaliser(n["titre"]): n["id"] for n in reversed(toutes)}
    for n in toutes:
        for cite in documents.LIEN.findall(n["texte"]) if n["id"] in noeuds else ():
            cle = normaliser(cite)
            cible = par_titre.get(cle)
            if cle and not cible:
                cible = f"note:{cle}"
                noeuds.setdefault(cible, {"id": cible, "genre": "note", "libelle": cite.strip()})
            # Une fiche d'une autre annee n'est pas sur cette carte.
            if cible in noeuds and cible != n["id"]:
                liens.add((n["id"], cible))
    return {"annees": annees, "annee": annee, "noeuds": list(noeuds.values()),
            "liens": [{"de": a, "vers": b} for a, b in sorted(liens)]}


# --- revision ---------------------------------------------------------------

ETAT = ("stabilite", "difficulte", "derniere", "due")


def _ecoule(carte):
    return (date.today() - date.fromisoformat(carte["derniere"])).days if carte["derniere"] else 0


def _echeance(jours, charges):
    """Le jour le moins charge parmi les voisins : dix cartes apprises ensemble
    ne reviennent pas toutes le meme matin. Sous trois jours, on n'y touche pas."""
    if jours < 3:
        return date.today() + timedelta(days=jours)
    marge = max(1, round(jours * (0.15 if jours < 7 else 0.1 if jours < 20 else 0.05)))
    candidats = [date.today() + timedelta(days=j) for j in range(jours - marge, jours + marge + 1)]
    return min(candidats, key=lambda d: (charges.get(d.isoformat(), 0), abs((d - date.today()).days - jours)))


def _charges():
    return {r["due"]: r["n"] for r in lire("SELECT due, COUNT(*) AS n FROM cartes WHERE due IS NOT NULL GROUP BY due")}


def _reponses(carte, charges):
    """Pour chaque bouton, l'etat obtenu. L'ecran affiche donc exactement
    l'intervalle qui sera enregistre."""
    issues = {}
    for r in (fsrs.OUBLIE, fsrs.DUR, fsrs.BIEN, fsrs.FACILE):
        s, d = fsrs.repondre(carte["stabilite"], carte["difficulte"], _ecoule(carte), r)
        due = (date.today() if r == fsrs.OUBLIE
               else _echeance(fsrs.intervalle(s, reglage("retention")), charges))
        issues[r] = {"stabilite": s, "difficulte": d, "derniere": date.today().isoformat(), "due": due.isoformat()}
    return issues


def _presenter(carte, charges):
    return {**{c: carte[c] for c in ("id", "recto", "verso", "matiere", "couleur", "note_id")},
            "nouvelle": carte["stabilite"] is None,
            "delais": {r: (date.fromisoformat(e["due"]) - date.today()).days
                       for r, e in _reponses(carte, charges).items()}}


def _nouvelles_vues():
    return lire_un("SELECT COUNT(DISTINCT carte_id) AS n FROM revisions WHERE date = ? "
                   "AND json_extract(avant, '$.stabilite') IS NULL", (date.today().isoformat(),))["n"]


def compte_a_reviser(matiere_id=None):
    filtre, args = ("AND matiere_id = ?", [matiere_id]) if matiere_id else ("", [])
    dues = lire_un(f"SELECT COUNT(*) AS n FROM cartes WHERE suspendue = 0 AND due <= ? {filtre}",
                   (date.today().isoformat(), *args))["n"]
    neuves = lire_un(f"SELECT COUNT(*) AS n FROM cartes WHERE suspendue = 0 AND stabilite IS NULL {filtre}", args)["n"]
    return {"dues": dues, "nouvelles": min(neuves, max(0, reglage("nouvelles_par_jour") - _nouvelles_vues()))}


def file_de_revision(matiere_id=None):
    filtre, args = ("AND x.matiere_id = ?", [matiere_id]) if matiere_id else ("", [])
    dues = avec_matiere("cartes", f"WHERE x.suspendue = 0 AND x.due <= ? {filtre} ORDER BY x.due, x.id",
                        (date.today().isoformat(), *args))
    neuves = avec_matiere("cartes", f"WHERE x.suspendue = 0 AND x.stabilite IS NULL {filtre} "
                          "ORDER BY x.cree_le, x.rowid LIMIT ?", (*args, compte_a_reviser(matiere_id)["nouvelles"]))
    charges = _charges()
    return [_presenter(c, charges) for c in dues + neuves]


def _carte(identifiant):
    trouvees = avec_matiere("cartes", "WHERE x.id = ?", (identifiant,))
    return trouvees[0] if trouvees else None


def repondre(identifiant, reponse):
    carte = _carte(identifiant)
    if not carte:
        return None
    if reponse not in (1, 2, 3, 4):
        raise Refus("Réponse inconnue.")
    etat = _reponses(carte, _charges())[reponse]
    con = connexion()
    con.execute(f"UPDATE cartes SET {', '.join(f'{c} = ?' for c in ETAT)} WHERE id = ?",
                (*(etat[c] for c in ETAT), identifiant))
    con.execute("INSERT INTO revisions(carte_id, date, note, avant) VALUES (?,?,?,?)",
                (identifiant, date.today().isoformat(), reponse, json.dumps({c: carte[c] for c in ETAT})))
    con.commit()
    return _presenter(_carte(identifiant), _charges())


def annuler_reponse(identifiant):
    """Defait la derniere reponse donnee a cette carte."""
    derniere = lire_un("SELECT id, avant FROM revisions WHERE carte_id = ? ORDER BY id DESC LIMIT 1", (identifiant,))
    if not derniere:
        return None
    avant = json.loads(derniere["avant"])
    con = connexion()
    con.execute(f"UPDATE cartes SET {', '.join(f'{c} = ?' for c in ETAT)} WHERE id = ?",
                (*(avant[c] for c in ETAT), identifiant))
    con.execute("DELETE FROM revisions WHERE id = ?", (derniere["id"],))
    con.commit()
    return _presenter(_carte(identifiant), _charges())


def statistiques():
    depuis = (date.today() - timedelta(days=370)).isoformat()
    mois = (date.today() - timedelta(days=30)).isoformat()
    # Le taux de rappel ne compte que les cartes deja connues, revues un autre
    # jour : apprendre une carte neuve n'est pas s'en souvenir.
    rappel = lire_un("SELECT COUNT(*) AS n, SUM(note > 1) AS su FROM revisions WHERE date >= ? "
                     "AND json_extract(avant, '$.derniere') < date", (mois,))
    demain = date.today() + timedelta(days=1)
    charges = _charges()
    return {
        "jours": {r["date"]: r["n"] for r in lire(
            "SELECT date, COUNT(*) AS n FROM revisions WHERE date >= ? GROUP BY date", (depuis,))},
        "rappel": round(rappel["su"] / rappel["n"], 3) if rappel["n"] else None,
        "a_venir": [{"date": d, "nombre": charges.get(d, 0)} for d in
                    ((demain + timedelta(days=k)).isoformat() for k in range(14))],
        "acquises": lire_un("SELECT COUNT(*) AS n FROM cartes WHERE stabilite >= 21")["n"],
        "total": lire_un("SELECT COUNT(*) AS n FROM cartes")["n"],
    }


# --- import et export -------------------------------------------------------

def importer_cartes(contenu, matiere_id=None):
    """Export texte d'Anki, ou tout fichier a deux colonnes. Renvoie le nombre
    de cartes ajoutees ; une question deja presente n'est pas doublee."""
    entetes, lignes = {}, contenu.replace("\r\n", "\n").split("\n")
    while lignes and lignes[0].startswith("#") and ":" in lignes[0]:
        cle, _, valeur = lignes.pop(0)[1:].partition(":")
        entetes[cle.strip().lower()] = valeur.strip()
    noms = {"tab": "\t", "comma": ",", "semicolon": ";", "pipe": "|", "colon": ":", "space": " "}
    separateur = noms.get(entetes.get("separator", "").lower(), entetes.get("separator"))
    if not separateur or len(separateur) != 1:
        tete = "\n".join(lignes[:20])
        separateur = max("\t;,", key=lambda s: (tete.count(s) >= len(lignes[:20]) - 1, s == "\t", tete.count(s)))
    # Anki dit quelles colonnes ne sont pas du texte : identifiant, paquet...
    ecartees = {int(v) - 1 for k, v in entetes.items() if k.endswith("column") and v.isdigit()}
    connues = {normaliser(r["recto"]) for r in lire("SELECT recto FROM cartes")}
    ajoutees = 0
    try:
        for champs in csv.reader(io.StringIO("\n".join(lignes)), delimiter=separateur):
            utiles = [_sans_html(c) for i, c in enumerate(champs) if i not in ecartees]
            if len(utiles) < 2 or not utiles[0] or not utiles[1] or normaliser(utiles[0]) in connues:
                continue
            connues.add(normaliser(utiles[0]))
            fiches.creer("cartes", {"recto": utiles[0], "verso": utiles[1], "matiere_id": matiere_id})
            ajoutees += 1
            if ajoutees >= IMPORT_MAX:
                break
    except csv.Error:
        raise Refus("Fichier illisible : deux colonnes sont attendues, question puis réponse.")
    return ajoutees


def _sans_html(champ):
    propre = re.sub(r"<(br|/div|/p|/li)[^>]*>", "\n", champ, flags=re.I)
    return html.unescape(re.sub(r"<[^>]+>|\[sound:[^\]]+\]", "", propre)).strip()


def exporter_cartes():
    sortie = io.StringIO()
    sortie.write("#separator:tab\n#html:false\n#tags column:3\n")
    ecrivain = csv.writer(sortie, delimiter="\t", lineterminator="\n")
    for c in avec_matiere("cartes", "ORDER BY m.nom, x.cree_le"):
        ecrivain.writerow([c["recto"], c["verso"], (c["matiere"] or "").replace(" ", "_")])
    return sortie.getvalue()


# --- tableau de bord --------------------------------------------------------

def examens():
    return avec_matiere("examens", "ORDER BY x.date")


def du_jour():
    debut = (date.today() - timedelta(days=date.today().weekday())).isoformat()
    aujourdhui = date.today().isoformat()
    return {
        "a_reviser": compte_a_reviser(),
        "en_cours": avec_matiere("ressources", "WHERE x.statut = 'en_cours' ORDER BY x.position"),
        "examens": [e for e in examens() if e["date"] >= aujourdhui][:4],
        "etude": [{**r, "m": round(r["m"])} for r in lire(
            "SELECT s.date, m.nom AS matiere, SUM(s.minutes) AS m FROM seances s LEFT JOIN matieres m "
            "ON m.id = s.matiere_id WHERE s.genre = 'etude' AND s.date >= ? GROUP BY s.date, m.id", (debut,))],
        "statistiques": statistiques(),
    }


def reclame():
    prochain = next((e for e in examens() if e["date"] >= date.today().isoformat()), None)
    return {"cartes": sum(compte_a_reviser().values()),
            "examen": prochain and {k: prochain[k] for k in ("titre", "date", "matiere")}}
