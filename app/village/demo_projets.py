"""Donnees fictives de l'atelier, de l'ecole et de la gare.

A part de `demo.py` : une demo creee avant ces batiments les recoit au
lancement suivant, sans repartir de zero.
"""
import json
import random
from datetime import date, timedelta

from . import atelier, documents, ecole, fiches, fsrs, gare
from .base import connexion, ecrire, lire, lire_un

PROJETS = [
    ("Bras robot à trois axes", "mecanique", "Un petit bras de table. Il déplace 200 g avec une précision de 2 mm.", "actif"),
    ("Banc d'essai de traction", "mecanique", "Compare la résistance d'éprouvettes selon l'orientation des couches.", "termine"),
    ("Boîtier étanche", "impression", "Un boîtier vissé, avec un joint imprimé en matière souple.", "actif"),
    ("Station météo solaire", "electronique", "Une carte à faible consommation et un panneau de 2 W.", "pause"),
    ("Tableau de bord météo", "logiciel", "Affiche les mesures de la station, jour par jour.", "actif"),
]
NOTES = {
    "Biologie": [
        ("La cellule", "# Les deux familles\nUne cellule **eucaryote** a un noyau, une **procaryote** n'en a pas.\n\n"
         "Où se trouve l'ADN d'une cellule eucaryote ? :: Dans le noyau\n"
         "Quel organite produit l'énergie de la cellule ? :: La mitochondrie\n"
         "Quel organite fabrique les protéines ? :: Le ribosome\n\nVoir aussi [[Photosynthèse]] et [[Mitose]]."),
        ("Photosynthèse", "# En une phrase\nLa plante fabrique du sucre avec de la lumière, de l'eau et du CO2.\n\n"
         "Où a lieu la photosynthèse ? :: Dans les chloroplastes\n"
         "Quel gaz la photosynthèse rejette-t-elle ? :: Le dioxygène\n\n> À relier à [[La cellule]]."),
    ],
    "Histoire": [
        ("La Révolution française", "# Dates à savoir\n\nPrise de la Bastille :: 14 juillet 1789\n"
         "Abolition des privilèges :: 4 août 1789\nProclamation de la République :: 22 septembre 1792\n\n"
         "- [x] Lire le chapitre 3\n- [ ] Refaire la frise\n\nSuite : [[Le Consulat]]"),
        ("Le Consulat", "Coup d'État du 18 Brumaire :: 9 novembre 1799\nPromulgation du Code civil :: 21 mars 1804\n\n"
         "Fait suite à [[La Révolution française]]."),
    ],
    "Anglais": [
        ("Faux amis", "# Attention à\n\nactually :: en fait\neventually :: finalement\nlibrary :: bibliothèque\n"
         "to attend :: assister à\nsensible :: raisonnable\ncurrently :: actuellement"),
    ],
}
SUPPORTS = [
    ("Biologie", "Chapitre 1 - La cellule", ["Membrane, cytoplasme, noyau.", "La mitochondrie produit l'énergie de la cellule."]),
    ("Biologie", "Chapitre 2 - La photosynthèse", ["Les chloroplastes captent la lumière.", "6 CO2 + 6 H2O donnent C6H12O6 + 6 O2"]),
    ("Histoire", "Cours 3 - La Révolution", ["Les états généraux s'ouvrent à Versailles.", "La Bastille est prise le 14 juillet 1789."]),
]
VOCABULAIRE = """to achieve/atteindre, réussir;although/bien que;to avoid/éviter;aware/conscient;to belong/appartenir
a bargain/une bonne affaire;to borrow/emprunter;to lend/prêter;a deadline/une date limite;to deny/nier;to disagree/ne pas être d'accord
an employee/un salarié;enough/assez;to forgive/pardonner;a goal/un but;to grow/grandir, pousser;a habit/une habitude;hardly/à peine
to improve/améliorer;knowledge/le savoir;to mean/vouloir dire;meanwhile/pendant ce temps;to notice/remarquer;a path/un chemin
to prevent/empêcher;to realise/se rendre compte;to rely on/compter sur;a skill/une compétence;therefore/par conséquent
thorough/minutieux;though/pourtant;to wonder/se demander;worth/qui vaut;yet/encore, pourtant"""
RESSOURCES = [
    ("Biologie", "cours", "Biologie cellulaire, premier semestre", "", "en_cours", 7, 12, "chapitres"),
    ("Biologie", "video", "Comprendre la génétique", "", "a_faire", 0, 9, "vidéos"),
    ("Histoire", "livre", "Une histoire de la Révolution", "Autrice fictive", "en_cours", 142, 380, "pages"),
    ("Histoire", "article", "Lire une carte ancienne", "", "termine", 1, 1, "article"),
    ("Anglais", "cours", "Anglais, niveau B2", "", "en_cours", 18, 40, "leçons"),
    ("Anglais", "livre", "Un roman court en anglais", "Auteur fictif", "termine", 210, 210, "pages"),
]


def _atelier():
    for nom, categorie, resume, statut in PROJETS:
        fiches.creer("projets", {"nom": nom, "categorie": categorie, "resume": resume, "statut": statut})


def _ecole(jour, hasard):
    rentree = jour.year - (jour.month < 9)
    automne, printemps = (fiches.creer("semestres", {"nom": nom, "lieu": "Université fictive", "debut": debut, "fin": fin})["id"]
                          for nom, debut, fin in (
                              ("Semestre 1", f"{rentree}-09-01", f"{rentree + 1}-01-31"),
                              ("Semestre 2", f"{rentree}-02-01", f"{rentree}-06-30")))
    matieres = {nom: fiches.creer("matieres", {"nom": nom, "couleur": c, "semestre_id": s})["id"]
                for nom, c, s in (("Biologie", 2, automne), ("Histoire", 1, printemps), ("Anglais", 0, automne))}
    for matiere, genre, titre, auteur, statut, avance, total, unite in RESSOURCES:
        fiches.creer("ressources", {"matiere_id": matieres[matiere], "genre": genre, "titre": titre, "auteur": auteur,
                                    "statut": statut, "avance": avance, "total": total, "unite": unite})
    for matiere, notes in NOTES.items():
        for titre, texte in notes:
            fiches.creer("notes", {"titre": titre, "texte": texte, "matiere_id": matieres[matiere]})
    from .demo import pdf                          # demo.py importe ce module
    for matiere, titre, lignes in SUPPORTS:
        doc, _ = documents.ajouter(f"{titre}.pdf", pdf([titre, "", *lignes]), "ecole")
        documents.modifier(doc["id"], {"themes": [matiere]})
    for ligne in VOCABULAIRE.replace("\n", ";").split(";"):
        recto, verso = ligne.split("/")
        fiches.creer("cartes", {"recto": recto, "verso": verso, "matiere_id": matieres["Anglais"]})
    for matiere, titre, ecart, coefficient, resultat in (
            ("Biologie", "Partiel de biologie", 12, 3, None), ("Anglais", "Oral d'anglais", 26, 2, None),
            ("Histoire", "Dissertation", -20, 2, 14), ("Biologie", "Contrôle continu", -34, 1, 12.5),
            ("Anglais", "Compréhension écrite", -41, 1, 16)):
        fiches.creer("examens", {"matiere_id": matieres[matiere], "titre": titre, "coefficient": coefficient,
                                 "resultat": resultat, "date": (jour + timedelta(days=ecart)).isoformat()})
    for n in range(1, 60):
        if hasard.random() < .62:
            atelier.ajouter_seance({"genre": "etude", "date": (jour - timedelta(days=n)).isoformat(),
                                    "minutes": hasard.choice((25, 25, 50, 80)),
                                    "matiere_id": hasard.choice(list(matieres.values()))})


def _revisions(jour, hasard):
    """Rejoue six semaines de revisions : les courbes et les delais de la demo
    sortent du vrai calcul."""
    cartes = [dict.fromkeys(ecole.ETAT) | {"id": c["id"]} for c in lire("SELECT id FROM cartes ORDER BY rowid")][:-6]
    for n in range(42, 0, -1):
        d = jour - timedelta(days=n)
        if hasard.random() < .15:
            continue                                                      # un jour sans
        dues = [c for c in cartes if c["due"] and c["due"] <= d.isoformat()]
        neuves = [c for c in cartes if not c["due"]][:2]
        for c in dues + neuves:
            avant = {k: c[k] for k in ecole.ETAT}
            note = hasard.choices((1, 2, 3, 4), (9, 14, 65, 12))[0]
            ecoule = (d - date.fromisoformat(c["derniere"])).days if c["derniere"] else 0
            c["stabilite"], c["difficulte"] = fsrs.repondre(c["stabilite"], c["difficulte"], ecoule, note)
            c["derniere"] = d.isoformat()
            c["due"] = (d + timedelta(days=fsrs.intervalle(c["stabilite"]))).isoformat()
            ecrire("INSERT INTO revisions(carte_id, date, note, avant) VALUES (?,?,?,?)",
                   (c["id"], d.isoformat(), note, json.dumps(avant)))
    for c in cartes:
        ecrire(f"UPDATE cartes SET {', '.join(f'{k} = ?' for k in ecole.ETAT)} WHERE id = ?",
               (*(c[k] for k in ecole.ETAT), c["id"]))


# (nom, couleur, depart dans n jours, budget, [(lieu, pays, lat, lon, jour d'arrivee)], jours)
VOYAGES = [
    ("Dix jours au Portugal", 1, 41, 1100, 9, [
        ("Porto", "PT", 41.15, -8.62, 0), ("Coimbra", "PT", 40.2, -8.42, 3), ("Lisbonne", "PT", 38.72, -9.14, 5)]),
    ("L'Écosse en train", 2, -150, 900, 11, [
        ("Édimbourg", "GB", 55.95, -3.22, 0), ("Inverness", "GB", 57.47, -4.23, 3), ("Portree", "GB", 57.41, -6.19, 5),
        ("Glasgow", "GB", 55.87, -4.25, 8)]),
    ("Rome et Naples", 4, -430, 700, 7, [
        ("Rome", "IT", 41.9, 12.48, 0), ("Naples", "IT", 40.84, 14.25, 4)]),
    ("Le Japon, un jour", 3, None, 3500, 0, [("Tokyo", "JP", 35.69, 139.75, None), ("Kyoto", "JP", 35.03, 135.75, None)]),
]


def installer_voyages():
    """A part : une demo creee avant la gare recoit ses voyages au lancement suivant."""
    connexion()
    if lire_un("SELECT 1 FROM voyages LIMIT 1"):
        return False
    jour = date.today()
    le = lambda ecart, n: None if ecart is None or n is None else (jour + timedelta(days=ecart + n)).isoformat()  # noqa: E731
    faits = []
    for nom, couleur, ecart, budget, duree, etapes in VOYAGES:
        v = fiches.creer("voyages", {"nom": nom, "couleur": couleur, "budget": budget,
                                     "debut": le(ecart, 0), "fin": le(ecart, duree)})["id"]
        faits.append(v)
        for i, (lieu, pays, lat, lon, arrivee) in enumerate(etapes):
            depart = etapes[i + 1][4] if i + 1 < len(etapes) else duree
            fiches.creer("etapes", {"voyage_id": v, "lieu": lieu, "pays": pays, "lat": lat, "lon": lon,
                                    "arrivee": le(ecart, arrivee), "depart": le(ecart, depart)})
    portugal, ecosse = faits[0], faits[1]
    for genre, titre, n, fin, heure, reference, montant in (
            ("avion", "Nantes – Porto", 0, None, "07:25", "DEMO42", 86), ("nuit", "Pension des Remparts", 0, 3, "", "PR-118", 174),
            ("train", "Porto – Coimbra", 3, None, "10:52", "", 14), ("nuit", "Studio à l'Alfama", 5, 9, "", "ALF-07", 292)):
        fiches.creer("reservations", {"voyage_id": portugal, "genre": genre, "titre": titre, "date": le(41, n),
                                      "fin": le(41, fin), "heure": heure, "reference": reference, "montant": montant, "avant": 1})
    fiches.creer("reservations", {"voyage_id": ecosse, "genre": "train", "titre": "Paris – Édimbourg", "date": le(-150, 0),
                                  "montant": 158, "avant": 1})
    for titre, fait in (("Prévenir la banque", 1), ("Réserver le tramway 28", 0), ("Adaptateur et chargeur", 0)):
        fiches.creer("preparatifs", {"voyage_id": portugal, "titre": titre, "fait": fait})
    fiches.modifier("voyages", ecosse, {"hors_budget": ["Logement", "Abonnements"],
                                        "note": "Le train de Mallaig vaut à lui seul le voyage."})
    passeport = lire_un("SELECT id FROM documents WHERE type = 'identite' AND supprime = 0")
    if passeport:
        gare.citer(portugal, passeport["id"], True)
    return True


def installer():
    """Sans effet si l'atelier ou l'ecole ont deja servi. L'appelant fournit le
    contexte de l'application."""
    connexion()
    if any(lire_un(f"SELECT 1 FROM {t} LIMIT 1") for t in ("projets", "taches", "matieres", "notes")):
        return False
    jour, hasard = date.today(), random.Random(7)
    _atelier()
    _ecole(jour, hasard)
    _revisions(jour, hasard)
    return True
