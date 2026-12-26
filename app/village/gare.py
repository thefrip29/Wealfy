"""La gare : un dossier par voyage, et la carte de ce qui a ete vu.

Un voyage n'a pas de statut a entretenir : ses dates disent s'il est passe, en
cours, a venir, ou encore une idee. S'il n'en a pas, celles de ses etapes font
foi. Les papiers restent a la bibliotheque, un voyage ne fait que les citer :
un passeport sert a tous, il n'est range qu'une fois.

La banque est LUE, jamais modifiee.
"""
import json

from .. import services
from ..db import get_db
from . import documents, fiches
from .base import aujourdhui, connexion, ecrire, lire, lire_un
from .fiches import COULEUR, OUI_NON, Champ, Refus, choix, declarer, jour, nombre, texte

GENRES = ("train", "avion", "bateau", "route", "nuit", "activite", "autre")


def _obligatoire(table):
    """Une etape sans voyage serait perdue : aucun ecran ne la montrerait."""
    def lire_reference(valeur, _nom):
        if not valeur or not fiches.un(table, valeur):
            raise Refus("Ce voyage n'existe plus. Rechargez la page.")
        return valeur
    return Champ(lire_reference, True)


def _heure(valeur, _nom):
    propre = str(valeur or "").strip()
    if propre and not (len(propre) == 5 and propre[2] == ":" and (propre[:2] + propre[3:]).isdecimal()
                       and propre[:2] < "24" and propre[3:] < "60"):
        raise Refus("Heure invalide : écrivez 14:30.")
    return propre


def _categories(valeur, _nom):
    if not isinstance(valeur, list):
        raise Refus("Liste de catégories attendue.")
    return json.dumps(sorted({str(v)[:80] for v in valeur[:200]}), ensure_ascii=False)


def _dates(debut, fin):
    def verifier(fiche):
        if fiche.get(debut) and fiche.get(fin) and fiche[fin] < fiche[debut]:
            raise Refus("La fin précède le début.")
    return verifier


declarer("voyages", champs={
    "nom": texte(120, "Donnez un nom au voyage."), "debut": jour(), "fin": jour(),
    "budget": nombre(0, 1e7, vide=True), "note": texte(20000), "couleur": COULEUR,
    "hors_budget": Champ(_categories)},
    enfants={"etapes": "voyage_id", "reservations": "voyage_id", "preparatifs": "voyage_id",
             "voyage_documents": "voyage_id"}, verifier=_dates("debut", "fin"))
declarer("etapes", champs={
    "voyage_id": _obligatoire("voyages"), "lieu": texte(120, "Indiquez le lieu."), "pays": texte(2),
    "lat": nombre(-90, 90, vide=True), "lon": nombre(-180, 180, vide=True),
    "arrivee": jour(), "depart": jour(), "note": texte(4000)},
    verifier=_dates("arrivee", "depart"), rangeable=True)
declarer("reservations", champs={
    "voyage_id": _obligatoire("voyages"), "genre": choix(*GENRES), "titre": texte(160, "Donnez un titre."),
    "date": jour(), "heure": Champ(_heure), "fin": jour(), "reference": texte(80),
    "montant": nombre(0, 1e7, vide=True), "avant": OUI_NON, "note": texte(4000)},
    verifier=_dates("date", "fin"))
declarer("preparatifs", champs={
    "voyage_id": _obligatoire("voyages"), "titre": texte(200, "Écrivez ce qu'il faut préparer."), "fait": OUI_NON},
    rangeable=True)


# --- lecture ----------------------------------------------------------------

def _moment(v, d):
    if not v["du"]:
        return "idee"
    if v["du"] > d:
        return "a_venir"
    return "en_cours" if (v["au"] or v["du"]) >= d else "passe"


def _habiller(v, etapes):
    dates = [x for e in etapes for x in (e["arrivee"], e["depart"]) if x]
    v["hors_budget"] = json.loads(v["hors_budget"])
    v["etapes"] = etapes
    v["du"] = v["debut"] or min(dates, default=None)
    v["au"] = v["fin"] or max(dates, default=None)
    v["moment"] = _moment(v, aujourdhui())
    v["pays"] = list(dict.fromkeys(e["pays"] for e in etapes if e["pays"]))
    return v


# Une etape sans date reste a la place ou on l'a rangee, apres celles qui en ont.
ETAPES = "SELECT * FROM etapes {} ORDER BY arrivee IS NULL, arrivee, position"


def voyages():
    par_voyage = {}
    for e in lire(ETAPES.format("")):
        par_voyage.setdefault(e["voyage_id"], []).append(e)
    tous = [_habiller(v, par_voyage.get(v["id"], [])) for v in lire("SELECT * FROM voyages ORDER BY cree_le")]
    # Les plus proches d'abord devant soi, les plus recents d'abord derriere.
    ordre = {"en_cours": 0, "a_venir": 1, "idee": 2, "passe": 3}
    tous.sort(key=lambda v: v["du"] or "", reverse=True)
    devant = sorted((v for v in tous if v["moment"] in ("en_cours", "a_venir")), key=lambda v: v["du"])
    return sorted(devant + [v for v in tous if v not in devant], key=lambda v: ordre[v["moment"]])


def un(identifiant):
    v = fiches.un("voyages", identifiant)
    if not v:
        return None
    _habiller(v, lire(ETAPES.format("WHERE voyage_id = ?"), (identifiant,)))
    v["reservations"] = lire("SELECT * FROM reservations WHERE voyage_id = ? "
                             "ORDER BY date IS NULL, date, heure = '', heure, titre", (identifiant,))
    v["preparatifs"] = lire("SELECT * FROM preparatifs WHERE voyage_id = ? ORDER BY fait, position", (identifiant,))
    cites = {r["document_id"] for r in lire(
        "SELECT document_id FROM voyage_documents WHERE voyage_id = ?", (identifiant,))}
    v["documents"] = [d for espace in documents.ESPACES for d in documents.liste(espace) if d["id"] in cites]
    v["budget_reel"] = depenses(v)
    v["passeport"] = passeport(v)
    return v


def citer(identifiant, document_id, oui):
    if not fiches.un("voyages", identifiant) or not documents.un(document_id):
        return False
    if oui:
        ecrire("INSERT OR IGNORE INTO voyage_documents(voyage_id, document_id) VALUES (?, ?)",
               (identifiant, document_id))
    else:
        ecrire("DELETE FROM voyage_documents WHERE voyage_id = ? AND document_id = ?", (identifiant, document_id))
    return True


# --- argent -----------------------------------------------------------------

def depenses(v):
    """Ce que la banque a vu partir pendant le voyage, categorie par categorie.

    Le loyer tombe aussi quand on est loin : chaque categorie peut donc etre
    ecartee, et le choix est garde avec le voyage. `couvert` dit si la banque
    connait ces dates : zero operation n'est pas zero depense.
    """
    prepaye = round(sum(r["montant"] or 0 for r in v["reservations"] if r["avant"]), 2)
    vide = {"categories": [], "sur_place": 0, "prepaye": prepaye, "total": prepaye, "couvert": False}
    if not v["du"] or v["moment"] == "a_venir":
        return vide
    con, fin = get_db(), min(v["au"] or v["du"], aujourdhui())
    bornes = con.execute("SELECT MIN(date), MAX(date) FROM transactions").fetchone()
    if not bornes[0] or bornes[0] > v["du"] or bornes[1] < v["du"]:
        return vide
    neutres = services._transfer_categories() | services._non_expense_categories()
    categories = [{"nom": r["category"], "montant": round(-r["m"], 2), "compte": r["category"] not in v["hors_budget"]}
                  for r in con.execute(
                      "SELECT category, SUM(amount) AS m FROM transactions WHERE amount < 0 AND date BETWEEN ? AND ? "
                      "GROUP BY category ORDER BY m", (v["du"], fin)) if r["category"] not in neutres]
    sur_place = round(sum(c["montant"] for c in categories if c["compte"]), 2)
    return {"categories": categories, "sur_place": sur_place, "prepaye": prepaye,
            "total": round(sur_place + prepaye, 2), "couvert": True}


# --- passeport --------------------------------------------------------------

def _passeports():
    """Les passeports dates de la bibliotheque, le plus durable d'abord."""
    return [d for d in lire(
        "SELECT id, titre, echeance, recherche FROM documents WHERE supprime = 0 AND type = 'identite' "
        "AND echeance IS NOT NULL ORDER BY echeance DESC") if "passeport" in d["recherche"]]


def passeport(v):
    """Alerte si aucun passeport ne couvre le retour, ou s'il s'en faut de peu.

    La regle des six mois n'est pas universelle : on la signale, sans affirmer
    qu'elle s'applique au pays visite.
    """
    if v["moment"] not in ("a_venir", "en_cours") or v["pays"] in ([], ["FR"]):
        return None
    connus = _passeports()
    if not connus:
        return None
    meilleur, retour = connus[0], v["au"] or v["du"]
    limite = lire_un("SELECT date(?, '+6 months') AS d", (retour,))["d"]
    if meilleur["echeance"] >= limite:
        return None
    return {"id": meilleur["id"], "echeance": meilleur["echeance"], "retour": retour,
            "expire": meilleur["echeance"] < retour}


# --- facade -----------------------------------------------------------------

def reclame():
    """Pour la facade : le prochain depart, et ce qu'il reste a faire."""
    tous = voyages()
    v = next((v for v in tous if v["moment"] in ("en_cours", "a_venir")), None)
    if not v:
        return {"voyage": None}
    reste = connexion().execute("SELECT COUNT(*) FROM preparatifs WHERE voyage_id = ? AND fait = 0",
                                (v["id"],)).fetchone()[0]
    return {"voyage": {**{k: v[k] for k in ("id", "nom", "du", "au", "moment")}, "preparatifs": reste,
                       "passeport": passeport(v)}}
