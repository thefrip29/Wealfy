"""Creer, modifier, ranger, supprimer : la meme mecanique pour toutes les fiches.

L'atelier et l'ecole manipulent une dizaine de tables aux gestes identiques.
Chacune se DECLARE (ses champs, ce qui depend d'elle) et n'ecrit que ce qui lui
est propre. Un champ absent de la declaration ne peut pas etre modifie : les
noms de colonnes ne viennent donc jamais de la requete.

Une suppression rend un jeton, et `annuler(jeton)` remet les lignes a
l'identique, enfants compris.
"""
import json
from dataclasses import dataclass, field
from typing import Callable

from .. import finance
from .base import connexion, ecrire, lire, lire_un, new_id

ANNULABLE_JOURS = 30


class Refus(ValueError):
    """Saisie refusee : le message est destine a l'utilisateur."""


# --- champs -----------------------------------------------------------------

@dataclass(frozen=True)
class Champ:
    """`lire(valeur, nom)` rend la valeur propre, ou leve Refus. Un champ
    `requis` est lu meme absent a la creation : c'est lui qui refuse le vide."""
    lire: Callable
    requis: bool = False


def texte(maxi=200, requis=None):
    def lire_texte(valeur, _nom):
        propre = str(valeur or "").strip()[:maxi]
        if requis and not propre:
            raise Refus(requis)
        return propre
    return Champ(lire_texte, bool(requis))


def choix(*valeurs):
    def lire_choix(valeur, nom):
        if valeur not in valeurs:
            raise Refus(f"Valeur inconnue pour « {nom} ».")
        return valeur
    return Champ(lire_choix)


def nombre(mini, maxi, requis=None, vide=False, entier=False):
    def lire_nombre(valeur, nom):
        if valeur in (None, ""):
            if vide:
                return None
            raise Refus(requis or f"Indiquez un nombre pour « {nom} ».")
        try:
            propre = float(str(valeur).replace(",", "."))
        except ValueError:
            raise Refus(f"« {nom} » doit être un nombre.")
        # NaN echoue a toute comparaison : il est refuse ici aussi.
        if not mini <= propre <= maxi:
            raise Refus(f"« {nom} » doit être compris entre {mini} et {maxi}.")
        return int(propre) if entier else propre
    return Champ(lire_nombre, bool(requis))


def jour(requis=None):
    def lire_jour(valeur, _nom):
        if not valeur:
            if requis:
                raise Refus(requis)
            return None
        d = finance.parse_date(valeur)
        if not d:
            raise Refus("Date invalide.")
        return finance.iso(d)
    return Champ(lire_jour, bool(requis))


def vers(table):
    """Reference facultative a une autre fiche."""
    def lire_reference(valeur, _nom):
        if not valeur:
            return None
        if not un(table, valeur):
            raise Refus("Cet élément n'existe plus. Rechargez la page.")
        return valeur
    return Champ(lire_reference)


OUI_NON = Champ(lambda valeur, _nom: 1 if valeur in (True, 1, "1", "true") else 0)
COULEUR = nombre(0, 7, entier=True)


# --- declaration ------------------------------------------------------------

@dataclass
class Fiche:
    champs: dict
    # Supprimes avec elle : {table: colonne}. Detaches (colonne videe) : idem.
    enfants: dict = field(default_factory=dict)
    detaches: dict = field(default_factory=dict)
    # Recoit la fiche complete AVANT qu'elle soit ecrite, et leve Refus si ses
    # champs se contredisent.
    verifier: Callable = None
    # Appele apres toute ecriture : (ligne, None), ou (None, ligne disparue).
    apres: Callable = None
    rangeable: bool = False


FICHES = {}


def declarer(table, **details):
    FICHES[table] = Fiche(**details)


def _nettoyer(table, donnees, creation=False):
    # A la creation, un champ absent garde la valeur par defaut de la table.
    return {nom: champ.lire(donnees.get(nom), nom) for nom, champ in FICHES[table].champs.items()
            if nom in donnees or (creation and champ.requis)}


def _verifier(table, fiche):
    if FICHES[table].verifier:
        FICHES[table].verifier(fiche)


# --- gestes -----------------------------------------------------------------

def un(table, identifiant):
    return lire_un(f"SELECT * FROM {table} WHERE id = ?", (identifiant,))


def _prevenir(table, identifiant):
    apres = FICHES[table].apres
    if apres:
        apres(un(table, identifiant), None)


def creer(table, donnees):
    ligne = {"id": new_id(), **_nettoyer(table, donnees, creation=True)}
    _verifier(table, ligne)
    if FICHES[table].rangeable:
        ligne["position"] = lire_un(f"SELECT COALESCE(MAX(position), 0) + 1 AS p FROM {table}")["p"]
    ecrire(f"INSERT INTO {table}({', '.join(ligne)}) VALUES ({', '.join('?' * len(ligne))})",
           tuple(ligne.values()))
    _prevenir(table, ligne["id"])
    return un(table, ligne["id"])


def modifier(table, identifiant, donnees):
    actuelle = un(table, identifiant)
    if not actuelle:
        return None
    propres = _nettoyer(table, donnees)
    if propres:
        _verifier(table, {**actuelle, **propres})
        ecrire(f"UPDATE {table} SET {', '.join(f'{c} = ?' for c in propres)} WHERE id = ?",
               (*propres.values(), identifiant))
    _prevenir(table, identifiant)
    return un(table, identifiant)


def ranger(table, identifiants):
    """Pose l'ordre donne. Les fiches absentes de la liste gardent le leur."""
    con = connexion()
    places = sorted(r["position"] for r in lire(
        f"SELECT position FROM {table} WHERE id IN ({', '.join('?' * len(identifiants))})", identifiants))
    if len(places) != len(identifiants):
        raise Refus("La liste a changé. Rechargez la page.")
    # Reutiliser les places occupees : reordonner les taches d'un projet ne doit
    # pas les faire passer devant celles d'un autre.
    for i in range(1, len(places)):
        places[i] = max(places[i], places[i - 1] + 1e-6)
    con.executemany(f"UPDATE {table} SET position = ? WHERE id = ?", list(zip(places, identifiants)))
    con.commit()


# --- suppression et annulation ----------------------------------------------

def _emporter(table, colonne, valeur, lignes, liens):
    """Retire les lignes et ce qui en depend, en notant de quoi tout remettre."""
    con = connexion()
    for ligne in lire(f"SELECT * FROM {table} WHERE {colonne} = ?", (valeur,)):
        lignes.append([table, ligne])
        fiche = FICHES.get(table)
        if not fiche:
            continue
        for enfant, cle in fiche.enfants.items():
            _emporter(enfant, cle, ligne["id"], lignes, liens)
        for autre, cle in fiche.detaches.items():
            liens += [[autre, cle, r["id"], ligne["id"]] for r in lire(
                f"SELECT id FROM {autre} WHERE {cle} = ?", (ligne["id"],))]
            con.execute(f"UPDATE {autre} SET {cle} = NULL WHERE {cle} = ?", (ligne["id"],))
    con.execute(f"DELETE FROM {table} WHERE {colonne} = ?", (valeur,))


def supprimer(table, identifiant):
    if not un(table, identifiant):
        return None
    lignes, liens, jeton = [], [], new_id()
    con = connexion()
    _emporter(table, "id", identifiant, lignes, liens)
    con.execute("INSERT INTO effaces(jeton, contenu) VALUES (?, ?)",
                (jeton, json.dumps({"lignes": lignes, "liens": liens}, ensure_ascii=False)))
    con.execute("DELETE FROM effaces WHERE date < date('now', 'localtime', ?)", (f"-{ANNULABLE_JOURS} days",))
    con.commit()
    for t, ligne in lignes:
        if t in FICHES and FICHES[t].apres:
            FICHES[t].apres(None, ligne)
    return jeton


def annuler(jeton):
    efface = lire_un("SELECT contenu FROM effaces WHERE jeton = ?", (jeton,))
    if not efface:
        return False
    contenu = json.loads(efface["contenu"])
    con = connexion()
    for table, ligne in contenu["lignes"]:
        con.execute(f"INSERT OR IGNORE INTO {table}({', '.join(ligne)}) "
                    f"VALUES ({', '.join('?' * len(ligne))})", tuple(ligne.values()))
    for table, colonne, identifiant, valeur in contenu["liens"]:
        con.execute(f"UPDATE {table} SET {colonne} = ? WHERE id = ? AND {colonne} IS NULL", (valeur, identifiant))
    con.execute("DELETE FROM effaces WHERE jeton = ?", (jeton,))
    con.commit()
    for table, ligne in contenu["lignes"]:
        if table in FICHES:
            _prevenir(table, ligne["id"])
    return True
