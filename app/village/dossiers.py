"""Les projets et leurs dossiers : ou ils sont sur le disque, ce qu'ils contiennent.

Un lien designe un dossier, un fichier ou une page web. Rien n'est copie ni
indexe : l'arborescence est relue a chaque ouverture, un niveau a la fois, donc
toujours juste, et un dossier de cinquante gigaoctets ne coute rien.

L'application ne lit que SOUS un lien enregistre, et n'ouvre directement que des
formats de document. Un programme ou un script est seulement montre dans
l'explorateur : c'est a l'utilisateur de le lancer.
"""
import os
import re
import subprocess
import sys
from collections import Counter
from datetime import date
from time import monotonic

from . import fiches
from .base import ecrire, lire
from .fiches import Champ, Refus, declarer, texte, vers

# Fabriques par les outils : des milliers de fichiers qui n'apprennent rien.
IGNORES = {"node_modules", "__pycache__", "venv", "env", "dist", "build", "desktop.ini", "thumbs.db"}
MAXI = 400
OUVRABLES = {
    "pdf", "txt", "md", "csv", "json", "log", "docx", "xlsx", "pptx", "odt", "ods", "odp", "tex",
    "png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff", "svg", "heic", "arw", "psd", "ai",
    "mp4", "mov", "mkv", "avi", "mp3", "m4a", "wav", "opus", "flac", "prproj", "html",
    "sldprt", "sldasm", "slddrw", "step", "stp", "stl", "3mf", "igs", "iges", "zip"}

# Ce qui trahit une categorie : une piece de CAO en dit plus que dix images.
INDICES = {
    "mecanique": {"sldprt": 5, "sldasm": 8, "slddrw": 5, "step": 5, "stp": 5, "igs": 5, "catpart": 5, "f3d": 5},
    "impression": {"3mf": 12, "gcode": 12, "stl": 8},
    "calcul": {"inp": 6, "frd": 6, "msh": 6, "odb": 6, "wbpj": 12, "slx": 8, "m": 2},
    "donnees": {"ipynb": 8, "pt": 8, "onnx": 8, "parquet": 5, "csv": .5},
    "logiciel": {"py": 1, "js": 1, "ts": 1, "html": 1, "css": 1, "java": 1, "cs": 1, "cpp": 1, "sql": 1},
    "electronique": {"ino": 12, "kicad_pcb": 12, "kicad_sch": 12, "sch": 5, "brd": 5},
    "image": {"prproj": 12, "arw": 1, "psd": 3, "mp4": 1, "mov": 1, "jpg": .3},
}
PARCOURS_MAX = 1.5                                 # secondes : un gros dossier ne doit rien bloquer


def _cible(valeur, _nom):
    # « Copier en tant que chemin » entoure de guillemets.
    propre = str(valeur or "").strip().strip('"').strip()[:1000]
    if re.match(r"https?://", propre, re.I):
        return propre
    if not propre:
        raise Refus("Indiquez un dossier, un fichier ou une adresse web.")
    if not os.path.isabs(propre):
        raise Refus("Collez le chemin complet, par exemple C:\\Users\\…\\Mon projet.")
    return os.path.normpath(propre)


def _apres_lien(lien, _disparu):
    """Un projet sans categorie prend celle que ses fichiers indiquent."""
    projet = lien and fiches.un("projets", lien["projet_id"])
    if projet and not projet["categorie"]:
        ecrire("UPDATE projets SET categorie = ? WHERE id = ?", (deviner(lien["cible"]), projet["id"]))


declarer("projet_liens", rangeable=True, apres=_apres_lien, champs={
    "projet_id": Champ(vers("projets").lire, True), "nom": texte(120), "cible": Champ(_cible, True)})


def distant(chemin):
    """Un partage ou un disque Linux : le consulter peut prendre des secondes,
    on ne le fait que si l'utilisateur l'ouvre."""
    return chemin.startswith("\\\\")


def decrire(lien):
    cible = lien["cible"]
    if re.match(r"https?://", cible, re.I):
        genre, absent = "web", False
    elif distant(cible):
        genre, absent = "dossier", False
    else:
        genre, absent = "fichier" if os.path.isfile(cible) else "dossier", not os.path.exists(cible)
    nom = lien["nom"] or (re.sub(r"^https?://(www\.)?", "", cible, flags=re.I).rstrip("/") if genre == "web"
                          else os.path.basename(cible) or cible)
    return {**lien, "genre": genre, "absent": absent, "distant": distant(cible), "nom_affiche": nom}


def par_projet():
    liens = {}
    for r in lire("SELECT * FROM projet_liens ORDER BY position"):
        liens.setdefault(r["projet_id"], []).append(decrire(r))
    return liens


def montrable(nom):
    # Les fichiers caches le restent, et avec eux les .env et leurs secrets.
    return not nom.startswith((".", "~$")) and nom.lower() not in IGNORES


def deviner(cible):
    """La categorie d'un dossier d'apres ses fichiers, ou '' si rien ne ressort."""
    if re.match(r"https?://(www\.)?(github|gitlab)\.com/", cible, re.I):
        return "logiciel"
    if re.match(r"https?://", cible, re.I) or distant(cible):
        return ""
    points, fin = Counter(), monotonic() + PARCOURS_MAX
    for ici, sous, fichiers in os.walk(cible) if os.path.isdir(cible) else [("", [], [cible])]:
        sous[:] = [d for d in sous if montrable(d)]
        for nom in fichiers:
            ext = os.path.splitext(nom)[1].lstrip(".").lower()
            for categorie, indices in INDICES.items():
                points[categorie] += indices.get(ext, 0)
        if monotonic() > fin:
            break
    gagnante = max(INDICES, key=lambda c: points[c])
    return gagnante if points[gagnante] >= 1 else ""


def chemin(identifiant, sous=""):
    """Chemin reel sous un lien, ou None. Refuse d'en sortir, meme par un raccourci."""
    lien = fiches.un("projet_liens", identifiant)
    if not lien or re.match(r"https?://", lien["cible"], re.I):
        return None
    base = os.path.realpath(lien["cible"])
    if not sous:
        return base
    if not all(montrable(p) for p in re.split(r"[\\/]", sous)):
        raise Refus("Ce fichier n'est pas dans le dossier du projet.")
    voulu = os.path.realpath(os.path.join(base, sous))
    try:
        dedans = os.path.commonpath([base, voulu]) == base
    except ValueError:                             # un autre disque
        dedans = False
    if not dedans:
        raise Refus("Ce fichier n'est pas dans le dossier du projet.")
    return voulu


def contenu(identifiant, sous=""):
    """Un niveau de l'arborescence : dossiers d'abord."""
    ici = chemin(identifiant, sous)
    if ici is None:
        return None
    dossiers, fichiers = [], []
    try:
        with os.scandir(ici) as entrees:
            for e in entrees:
                if not montrable(e.name):
                    continue
                try:
                    if e.is_dir():
                        dossiers.append({"nom": e.name, "dossier": True})
                    else:
                        s = e.stat()
                        fichiers.append({"nom": e.name, "dossier": False, "taille": s.st_size,
                                         "date": date.fromtimestamp(s.st_mtime).isoformat()})
                except OSError:
                    continue                       # verrouille, ou disparu entre-temps
    except (FileNotFoundError, NotADirectoryError):
        raise Refus("Ce dossier est introuvable. Il a peut-être été déplacé.")
    except OSError:
        raise Refus("Ce dossier ne peut pas être lu.")
    cle = lambda x: [int(p) if p.isdigit() else p for p in re.split(r"(\d+)", x["nom"].lower())]  # noqa: E731
    tous = sorted(dossiers, key=cle) + sorted(fichiers, key=cle)
    return {"entrees": tous[:MAXI], "reste": max(0, len(tous) - MAXI)}


def ouvrir(identifiant, sous="", montrer=False):
    """Ouvre un dossier ou un document. Rend « ouvert », « montre » ou None."""
    voulu = chemin(identifiant, sous)
    if voulu is None:
        return None
    if not os.path.exists(voulu):
        raise Refus("Ce fichier est introuvable. Il a peut-être été déplacé.")
    direct = os.path.isdir(voulu) or os.path.splitext(voulu)[1].lstrip(".").lower() in OUVRABLES
    try:
        if direct and not montrer:
            if sys.platform == "win32":
                os.startfile(voulu)                # noqa: S606 - format verifie
            else:
                subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", voulu])
            return "ouvert"
        if sys.platform == "win32":
            subprocess.Popen(f'explorer /select,"{voulu}"')   # un nom Windows ne contient pas de guillemet
        elif sys.platform == "darwin":
            subprocess.Popen(["open", "-R", voulu])
        else:
            subprocess.Popen(["xdg-open", os.path.dirname(voulu)])
        return "montre"
    except OSError as exc:
        raise Refus(f"Ouverture impossible : {exc}")
