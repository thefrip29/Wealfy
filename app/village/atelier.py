"""L'atelier : les projets d'ingenierie, ranges par categorie.

Un nom, un recapitulatif bref, et les dossiers du projet. Pas d'etapes,
d'echeances ni de temps passe : l'utilisateur les a juges superflus. Les
anciennes etapes restent dans la table `taches`, sans etre montrees.
"""
from . import dossiers
from .base import ecrire, lire, new_id
from .fiches import choix, declarer, jour, nombre, texte, vers

CHAMPS = ("id", "nom", "resume", "categorie", "statut")

declarer("projets", rangeable=True, enfants={"taches": "projet_id", "projet_liens": "projet_id"}, detaches={"seances": "projet_id"}, champs={
    "nom": texte(120, "Donnez un nom au projet."), "resume": texte(2000), "categorie": choix("", *dossiers.INDICES),
    "statut": choix("actif", "pause", "termine", "cote")})


def projets():
    liens = dossiers.par_projet()
    return [{**{c: p[c] for c in CHAMPS}, "liens": liens.get(p["id"], [])}
            for p in lire("SELECT * FROM projets ORDER BY statut = 'termine', statut = 'pause', position")]


# --- temps passe ------------------------------------------------------------

def ajouter_seance(donnees):
    champs = {"genre": choix("atelier", "etude"), "minutes": nombre(1, 960, "Indiquez une durée."),
              "date": jour("Indiquez une date."), "libelle": texte(160), "projet_id": vers("projets"),
              "matiere_id": vers("matieres"), "ressource_id": vers("ressources")}
    ligne = {"id": new_id(), **{nom: c.lire(donnees.get(nom), nom) for nom, c in champs.items()}}
    ecrire(f"INSERT INTO seances({', '.join(ligne)}) VALUES ({', '.join('?' * len(ligne))})", tuple(ligne.values()))
    return ligne
