"""Base `vie.db` et dossiers du village.

Tout vit dans un dossier `village/`, pose a cote de la base du patrimoine :

    village/vie.db           l'index : types, dates, notes, rendez-vous, mesures
    village/documents/       les fichiers eux-memes, ranges par type
    village/corbeille/       ce qui a ete supprime, restaurable
    village/sauvegarde/      copies datees de vie.db

La base est SEPAREE de `patrimoine.db`, et c'est un choix : la version
precedente du logiciel ne connait pas le village. Elle ouvre donc la meme base
de patrimoine sans rien y trouver d'etranger, et revenir en arriere ne demande
aucune conversion.
"""
import json
import os
import sqlite3
import uuid
from datetime import date

from flask import current_app, g

from .schema import COLONNES, SCHEMA

SAUVEGARDES_GARDEES = 10


def new_id():
    return uuid.uuid4().hex


def aujourdhui():
    return date.today().isoformat()


def racine():
    """Dossier `village/`, voisin de la base du patrimoine."""
    voisin = os.path.dirname(os.path.abspath(current_app.config["DATABASE"]))
    return os.path.join(voisin, "village")


def chemin_base():
    return os.path.join(racine(), "vie.db")


def existe():
    return os.path.exists(chemin_base())


def connexion():
    """Une connexion par requete. Le dossier nait au premier besoin, jamais au
    demarrage : qui n'utilise pas le village n'en voit aucune trace."""
    if "vie" not in g:
        os.makedirs(racine(), exist_ok=True)
        con = sqlite3.connect(chemin_base(), timeout=15)
        con.row_factory = sqlite3.Row
        con.executescript(SCHEMA)
        for table, colonne, genre in COLONNES:
            if colonne not in {r["name"] for r in con.execute(f"PRAGMA table_info({table})")}:
                con.execute(f"ALTER TABLE {table} ADD COLUMN {colonne} {genre}")
        g.vie = con
    return g.vie


def fermer(_e=None):
    con = g.pop("vie", None)
    if con is not None:
        con.close()


def lire(sql, args=()):
    return [dict(r) for r in connexion().execute(sql, args).fetchall()]


def lire_un(sql, args=()):
    ligne = connexion().execute(sql, args).fetchone()
    return dict(ligne) if ligne else None


def ecrire(sql, args=()):
    con = connexion()
    cur = con.execute(sql, args)
    con.commit()
    return cur


# --- reglages ---------------------------------------------------------------

REGLAGES = {
    # `village` ou `classique` : l'ecran sur lequel l'application s'ouvre.
    # Le classique rend exactement l'interface d'avant.
    "accueil": "village",
    "personnage": {"nom": "", "tenue": 0, "peau": 1, "cheveux": 0},
    # `auto` suit le calendrier ; sinon la saison choisie, toute l'annee.
    "saison": "auto",
    # Ecole : cartes neuves proposees chaque jour, et part de souvenir visee.
    "nouvelles_par_jour": 15,
    "retention": 0.9,
    # Garmin Connect : quand il a ete lu pour la derniere fois.
    "garmin_lu_le": None,
}


def reglage(cle):
    if not existe():
        return REGLAGES[cle]
    ligne = lire_un("SELECT valeur FROM reglages WHERE cle = ?", (cle,))
    if ligne is None:
        return REGLAGES[cle]
    try:
        return json.loads(ligne["valeur"])
    except ValueError:
        return REGLAGES[cle]


def poser_reglage(cle, valeur):
    ecrire("INSERT INTO reglages(cle, valeur) VALUES (?, ?) "
           "ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur",
           (cle, json.dumps(valeur, ensure_ascii=False)))


# --- sauvegarde -------------------------------------------------------------

def sauvegarder():
    """Une copie de l'index par jour, les dix dernieres conservees.

    L'API de sauvegarde de SQLite et non une copie de fichier : copier une base
    pendant une ecriture donne un fichier illisible.
    """
    if not existe():
        return None
    dossier = os.path.join(racine(), "sauvegarde")
    os.makedirs(dossier, exist_ok=True)
    cible = os.path.join(dossier, f"vie-{date.today().isoformat()}.db")
    copie = sqlite3.connect(cible)
    try:
        connexion().backup(copie)
    finally:
        copie.close()
    copies = sorted(n for n in os.listdir(dossier)
                    if n.startswith("vie-") and n.endswith(".db"))
    for nom in copies[:-SAUVEGARDES_GARDEES]:
        os.unlink(os.path.join(dossier, nom))
    return cible
