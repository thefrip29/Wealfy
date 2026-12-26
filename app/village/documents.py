"""Ranger, chercher et relier les documents.

LE DOSSIER EST UN COFFRE OBSIDIAN. `village/documents/` contient les fichiers,
ranges par espace puis par type, et a cote de chacun une fiche `.md` avec son
en-tete et ses liens `[[...]]`. Ouvrir ce dossier dans Obsidian suffit : aucun
export, et les documents restent lisibles meme sans ce logiciel.

Les fiches sont ECRITES par l'application et jamais relues : la note se modifie
ici. Deux sources pour un meme texte finissent toujours par se contredire.
"""
import hashlib
import json
import os
import re
import shutil

from . import lecture, tri
from .base import ecrire, lire, lire_un, new_id, racine
from .fiches import Refus

ESPACES = {"sante": "Santé", "bibliotheque": "Bibliothèque", "ecole": "École"}
TAILLE_MAX = 60 * 1024 * 1024
CHAMPS_MODIFIABLES = ("type", "titre", "date_document", "echeance", "emetteur",
                      "lieu", "themes", "note", "rayon")

# Les rayons d'une matiere, et ce qui les trahit dans un titre. Le premier qui
# repond l'emporte ; sans indice, c'est un cours.
RAYONS = {
    "examens": r"examens?|exam|partiels?|annales?|midterm|final test|quiz|sujet",
    "fiches": r"fiches?|synthese|resume|formulaire|cheat ?sheet",
    "tp": r"tp|td|labs?|lab\d+|travaux pratiques|experiments?",
    "devoirs": r"assignments?|homework|devoirs?|dm|exercices?|exercise|ed|livrables?|projet",
    "cours": r""}
LIEN = re.compile(r"\[\[([^\[\]|]+)(?:\|[^\[\]]*)?\]\]")


# --- fichiers ---------------------------------------------------------------

def dossier_documents():
    chemin = os.path.join(racine(), "documents")
    os.makedirs(chemin, exist_ok=True)
    return chemin


def absolu(doc):
    """Chemin du fichier, garanti a l'interieur du village."""
    base = os.path.abspath(racine())
    chemin = os.path.abspath(os.path.join(base, doc["chemin"]))
    if os.path.commonpath([base, chemin]) != base:
        raise Refus("Chemin de document invalide.")
    return chemin


RESERVES = re.compile(r"^(con|prn|aux|nul|com\d|lpt\d)$", re.I)


def nom_sur(texte, longueur=90):
    """Nom de fichier accepte par Windows, macOS et les liens d'Obsidian."""
    propre = re.sub(r'[<>:"/\\|?*#^\[\]\x00-\x1f]+', " ", texte)
    propre = re.sub(r"\s+", " ", propre).strip(" .")[:longueur].strip(" .")
    if not propre or RESERVES.match(propre):
        propre = f"Document {propre}".strip()
    return propre


def _place(doc, sauf=None):
    """Chemin relatif ou ranger ce document, sans ecraser personne."""
    dossier = os.path.join("documents", ESPACES[doc["espace"]], tri.dossier(doc["type"]))
    os.makedirs(os.path.join(racine(), dossier), exist_ok=True)
    base = nom_sur(" ".join(p for p in (doc.get("date_document"), doc["titre"]) if p))
    numero = 1
    while True:
        suffixe = "" if numero == 1 else f" ({numero})"
        relatif = os.path.join(dossier, f"{base}{suffixe}.{doc['extension']}")
        fiche = _fiche(relatif)
        libre = not (os.path.exists(os.path.join(racine(), relatif))
                     or os.path.exists(os.path.join(racine(), fiche)))
        if relatif == sauf or libre:
            return relatif
        numero += 1


def _fiche(relatif):
    # Un .md range porterait le meme nom que sa fiche : elle prend un suffixe.
    base, ext = os.path.splitext(relatif)
    return f"{base} (fiche).md" if ext.lower() == ".md" else f"{base}.md"


def _yaml(valeur):
    # Une chaine JSON est une chaine YAML valide : rien a echapper a la main.
    return json.dumps(valeur, ensure_ascii=False)


def ecrire_fiche(doc):
    themes = doc["themes"] if isinstance(doc["themes"], list) else json.loads(doc["themes"])
    lignes = ["---", f"type: {_yaml(tri.libelle(doc['type']))}"]
    if doc.get("date_document"):
        lignes.append(f"date: {doc['date_document']}")
    if doc.get("echeance"):
        lignes.append(f"echeance: {doc['echeance']}")
    if themes:
        lignes.append("tags: " + _yaml([t.replace(" ", "-") for t in themes]))
    lignes += [f"wealfy: {_yaml(doc['id'])}", "---", "", f"# {doc['titre']}", ""]
    liens = [doc["emetteur"], doc["lieu"], tri.dossier(doc["type"]), *themes]
    lignes += [" · ".join(f"[[{nom_sur(x)}]]" for x in liens if x), ""]
    if doc["note"]:
        lignes += ["## Note", "", doc["note"], ""]
    lignes += [f"![[{os.path.basename(doc['chemin'])}]]", "",
               "%% Fiche écrite par Wealfy. La note se modifie dans l'application. %%", ""]
    with open(os.path.join(racine(), _fiche(doc["chemin"])), "w", encoding="utf-8") as fh:
        fh.write("\n".join(lignes))


def _effacer_fiche(relatif):
    try:
        os.unlink(os.path.join(racine(), _fiche(relatif)))
    except FileNotFoundError:
        pass


def _deplacer(depuis, vers):
    try:
        shutil.move(os.path.join(racine(), depuis), os.path.join(racine(), vers))
    except PermissionError:
        raise Refus("Le fichier est ouvert dans un autre logiciel. Fermez-le puis réessayez.")
    except FileNotFoundError:
        raise Refus("Le fichier a été déplacé ou supprimé hors de l'application.")


# --- lecture ----------------------------------------------------------------

COLONNES = ("id, espace, type, titre, date_document, echeance, emetteur, lieu, themes, note, rayon, "
            "nom_original, chemin, extension, taille, lecture, confiance, verifie, supprime, ajoute_le")


def rayon(doc):
    """Celui que l'utilisateur a choisi, sinon celui que le titre annonce."""
    if doc["rayon"] in RAYONS:
        return doc["rayon"]
    plat = tri.normaliser(doc["titre"])
    return next((r for r, motif in RAYONS.items()
                 if motif and re.search(rf"(?<![a-z0-9])(?:{motif})(?![a-z0-9])", plat)), "cours")


def _habiller(doc):
    doc["themes"] = json.loads(doc["themes"] or "[]")
    doc["type_libelle"] = tri.libelle(doc["type"])
    doc["verifie"] = bool(doc["verifie"])
    doc["a_verifier"] = not doc["verifie"] and doc["confiance"] < tri.SEUIL_SUR
    return doc


def _texte_recherche(doc):
    return tri.normaliser(" ".join([
        doc["titre"], doc["emetteur"], doc["lieu"], tri.libelle(doc["type"]),
        " ".join(doc["themes"]), doc["note"], doc["nom_original"], doc["texte"]]))


def liste(espace, q="", type_=None):
    sql = f"SELECT {COLONNES} FROM documents WHERE espace = ? AND supprime = 0"
    args = [espace]
    if type_:
        sql += " AND type = ?"
        args.append(type_)
    for mot in tri.normaliser(q).split():
        # `instr` et non LIKE : « 100% » doit chercher un pourcentage.
        sql += " AND instr(recherche, ?) > 0"
        args.append(mot)
    sql += " ORDER BY COALESCE(date_document, substr(ajoute_le, 1, 10)) DESC, titre"
    return [_habiller(d) for d in lire(sql, args)]


def compte_par_type(espace):
    return {r["type"]: r["n"] for r in lire(
        "SELECT type, COUNT(*) AS n FROM documents WHERE espace = ? AND supprime = 0 GROUP BY type",
        (espace,))}


def corbeille():
    return [_habiller(d) for d in lire(
        f"SELECT {COLONNES} FROM documents WHERE supprime = 1 ORDER BY titre")]


def un(identifiant):
    doc = lire_un(f"SELECT {COLONNES}, texte FROM documents WHERE id = ?", (identifiant,))
    return _habiller(doc) if doc else None


# --- ecriture ---------------------------------------------------------------

def _exemples():
    """Documents verifies, les plus recents d'abord : de quoi apprendre sans
    relire toute la base a chaque depot."""
    return [(r["type"], r["recherche"]) for r in lire(
        "SELECT type, recherche FROM documents WHERE verifie = 1 AND supprime = 0 "
        "AND length(texte) >= 40 ORDER BY ajoute_le DESC LIMIT 200")]


def _praticien_connu(nom):
    """« Dr Martin » rejoint « Dr Claire Martin », s'il n'y en a qu'un.

    Avec deux Martin, on ne choisit pas : reunir deux medecins serait pire que
    d'en montrer un en double.
    """
    mots = nom.split()
    if len(mots) != 2 or mots[0] not in ("Dr", "Pr"):
        return nom
    candidats = {r["emetteur"] for r in lire(
        "SELECT DISTINCT emetteur FROM documents WHERE espace = 'sante' AND supprime = 0")
        if len(r["emetteur"].split()) > 2 and r["emetteur"].split()[-1] == mots[1]}
    return candidats.pop() if len(candidats) == 1 else nom


def ajouter(nom, donnees, espace="bibliotheque"):
    """Range un fichier. Renvoie (document, statut) ; statut : 'ajoute',
    'doublon' ou 'restaure'."""
    nom = os.path.basename((nom or "document").replace("\\", "/")) or "document"
    extension = os.path.splitext(nom)[1].lstrip(".").lower()
    if extension not in lecture.EXTENSIONS:
        raise Refus(f"Format non pris en charge : {'.' + extension if extension else 'sans extension'}.")
    if not donnees:
        raise Refus("Ce fichier est vide.")
    if len(donnees) > TAILLE_MAX:
        raise Refus("Fichier trop volumineux (60 Mo maximum).")

    empreinte = hashlib.sha256(donnees).hexdigest()
    deja = lire_un("SELECT id, supprime FROM documents WHERE empreinte = ?", (empreinte,))
    if deja:
        if deja["supprime"]:
            return restaurer(deja["id"]), "restaure"
        return un(deja["id"]), "doublon"

    identifiant = new_id()
    attente = os.path.join("documents", f".{identifiant}.{extension}")
    dossier_documents()
    provisoire = os.path.join(racine(), attente)
    with open(provisoire, "wb") as fh:
        fh.write(donnees)
    try:
        texte, methode = lecture.lire_fichier(provisoire, extension)
        infos = tri.analyser(nom, texte, _exemples(), espace)
        if espace == "ecole":
            # Depose dans une matiere : c'est un support, quoi qu'en dise le
            # tri, et son nom de fichier dit mieux « chapitre 3 » que lui.
            infos.update(type="cours", espace="ecole", confiance=1.0, echeance=None, lieu="", themes=[],
                         titre=os.path.splitext(nom)[0].replace("_", " ").strip() or "Support de cours")
        if infos["espace"] == "sante":
            complet = _praticien_connu(infos["emetteur"])
            infos["titre"] = infos["titre"].replace(infos["emetteur"], complet) if complet else infos["titre"]
            infos["emetteur"] = complet
        doc = {**infos, "id": identifiant, "note": "", "nom_original": nom,
               "extension": extension, "taille": len(donnees), "texte": texte}
        doc["chemin"] = _place(doc)
        os.replace(provisoire, os.path.join(racine(), doc["chemin"]))
        ecrire(
            "INSERT INTO documents(id, espace, type, titre, date_document, echeance, emetteur, lieu, "
            "themes, nom_original, chemin, extension, taille, empreinte, texte, lecture, recherche, confiance) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (doc["id"], doc["espace"], doc["type"], doc["titre"], doc["date_document"], doc["echeance"],
             doc["emetteur"], doc["lieu"], json.dumps(doc["themes"], ensure_ascii=False),
             nom, doc["chemin"], extension, doc["taille"], empreinte, texte, methode,
             _texte_recherche(doc), doc["confiance"]))
    finally:
        if os.path.exists(provisoire):
            os.unlink(provisoire)
    ecrire_fiche(doc)
    return un(identifiant), "ajoute"


def modifier(identifiant, changements):
    """Applique une correction. Un document corrige devient un exemple."""
    doc = un(identifiant)
    if not doc or doc["supprime"]:
        return None
    ancien = doc["chemin"]
    for cle in CHAMPS_MODIFIABLES:
        if cle in changements:
            doc[cle] = changements[cle]
    if doc["type"] not in tri.TYPES:
        raise Refus("Type de document inconnu.")
    doc["titre"] = str(doc["titre"] or "").strip()
    if not doc["titre"]:
        raise Refus("Donnez un titre au document.")
    if not isinstance(doc["themes"], list):
        raise Refus("Thèmes invalides.")
    doc["themes"] = list(dict.fromkeys(str(t).strip() for t in doc["themes"] if str(t).strip()))
    if doc["rayon"] not in ("", *RAYONS):
        raise Refus("Rangement inconnu.")
    for cle in ("emetteur", "lieu", "note"):
        doc[cle] = str(doc[cle] or "").strip()
    doc["espace"] = tri.espace_de(doc["type"])

    doc["chemin"] = _place(doc, sauf=ancien)
    if doc["chemin"] != ancien:
        _deplacer(ancien, doc["chemin"])
        _effacer_fiche(ancien)
    ecrire("UPDATE documents SET espace=?, type=?, titre=?, date_document=?, echeance=?, emetteur=?, "
           "lieu=?, themes=?, note=?, rayon=?, chemin=?, recherche=?, verifie=1 WHERE id=?",
           (doc["espace"], doc["type"], doc["titre"], doc["date_document"], doc["echeance"],
            doc["emetteur"], doc["lieu"], json.dumps(doc["themes"], ensure_ascii=False), doc["note"],
            doc["rayon"], doc["chemin"], _texte_recherche(doc), identifiant))
    ecrire_fiche(doc)
    return un(identifiant)


def supprimer(identifiant):
    """Vers la corbeille. Rien n'est efface avant `vider_corbeille`."""
    doc = un(identifiant)
    if not doc or doc["supprime"]:
        return False
    os.makedirs(os.path.join(racine(), "corbeille"), exist_ok=True)
    cible = os.path.join("corbeille", f"{identifiant}.{doc['extension']}")
    if os.path.exists(absolu(doc)):
        _deplacer(doc["chemin"], cible)
    _effacer_fiche(doc["chemin"])
    ecrire("UPDATE documents SET supprime = 1, chemin = ? WHERE id = ?", (cible, identifiant))
    return True


def restaurer(identifiant):
    doc = un(identifiant)
    if not doc or not doc["supprime"]:
        return None
    ancien = doc["chemin"]
    doc["chemin"] = _place(doc)
    _deplacer(ancien, doc["chemin"])
    ecrire("UPDATE documents SET supprime = 0, chemin = ? WHERE id = ?", (doc["chemin"], identifiant))
    ecrire_fiche(doc)
    return un(identifiant)


def vider_corbeille():
    docs = corbeille()
    for doc in docs:
        try:
            os.unlink(absolu(doc))
        except FileNotFoundError:
            pass
        except PermissionError:
            raise Refus("Un fichier de la corbeille est ouvert dans un autre logiciel.")
        ecrire("DELETE FROM documents WHERE id = ?", (doc["id"],))
    return len(docs)


# --- liens ------------------------------------------------------------------

def graphe(espace):
    """Noeuds et liens, a la maniere d'Obsidian.

    Un document est relie a ce qu'il cite : son praticien, son lieu, ses themes,
    et ce que sa note ecrit entre doubles crochets. Le type n'est pas un noeud :
    il relierait tout a tout sans rien apprendre, la couleur le dit deja.
    """
    docs = [_habiller(d) for d in _actifs(espace)]
    noeuds, liens = {}, set()
    par_titre = {}
    for d in docs:
        noeuds[d["id"]] = {"id": d["id"], "genre": "document", "libelle": d["titre"],
                           "type": d["type"], "date": d["date_document"]}
        par_titre.setdefault(tri.normaliser(d["titre"]), d["id"])

    def entite(genre, nom):
        cle = f"{genre}:{tri.normaliser(nom)}"
        noeuds.setdefault(cle, {"id": cle, "genre": genre, "libelle": nom})
        return cle

    for d in docs:
        if d["emetteur"]:
            liens.add((d["id"], entite("personne", d["emetteur"])))
        if d["lieu"]:
            liens.add((d["id"], entite("lieu", d["lieu"])))
        for t in d["themes"]:
            liens.add((d["id"], entite("theme", t)))
    connues = {tri.normaliser(n["libelle"]): n["id"]
               for n in noeuds.values() if n["genre"] != "document"}
    for d in docs:
        for cite in LIEN.findall(d["note"]):
            cle = tri.normaliser(cite)
            if not cle:
                continue
            cible = par_titre.get(cle) or connues.get(cle) or entite("note", cite.strip())
            if cible != d["id"]:
                liens.add((d["id"], cible))
    return {"noeuds": list(noeuds.values()),
            "liens": [{"de": a, "vers": b} for a, b in sorted(liens)]}


def _actifs(espace):
    return lire(f"SELECT {COLONNES} FROM documents WHERE espace = ? AND supprime = 0", (espace,))


def voisins(doc):
    """Documents qui partagent un praticien, un lieu, un theme ou une citation."""
    g = graphe(doc["espace"])
    libelles = {n["id"]: n for n in g["noeuds"]}
    lies = {}
    for l in g["liens"]:
        lies.setdefault(l["de"], set()).add(l["vers"])
        lies.setdefault(l["vers"], set()).add(l["de"])
    raisons = {}
    for x in lies.get(doc["id"], ()):
        if libelles[x]["genre"] == "document":
            raisons.setdefault(x, []).append("cité dans une note")
            continue
        for autre in lies[x]:
            if autre != doc["id"]:
                raisons.setdefault(autre, []).append(libelles[x]["libelle"])
    return sorted(({"id": i, "titre": libelles[i]["libelle"], "date": libelles[i].get("date"),
                    "raisons": sorted(set(r))} for i, r in raisons.items()),
                  key=lambda v: (-len(v["raisons"]), v["titre"]))[:12]
