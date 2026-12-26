"""Donnees fictives, pour essayer le village sans toucher aux siennes.

    python run.py --demo

Tout est invente : personnes, etablissements, montants. Le jeu vit dans son
propre dossier `demo/` et n'est cree qu'une fois ; supprimer ce dossier suffit
a repartir de zero.

Les documents passent par le VRAI chemin d'import : la demo montre ce que le tri
sait faire, erreurs comprises, pas un resultat ecrit d'avance.
"""
import math
import random
from datetime import date, timedelta

from .. import finance
from ..db import execute, get_db, new_id
from . import agenda, demo_projets, documents
from .base import connexion, poser_reglage


def pdf(lignes):
    """PDF d'une page, en texte. Une bibliotheque entiere pour cela serait trop."""
    corps = ["BT", "/F1 11 Tf", "56 780 Td", "17 TL"]
    for i, ligne in enumerate(lignes):
        if i in (0, 1):
            corps.append(f"/F1 {15 if i == 0 else 11} Tf")
        propre = ligne.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")
        corps.append(f"({propre}) Tj T*")
    corps.append("ET")
    flux = "\n".join(corps).encode("cp1252", "replace")
    objets = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(flux) + flux + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ]
    out, positions = b"%PDF-1.4\n", []
    for i, objet in enumerate(objets, 1):
        positions.append(len(out))
        out += b"%d 0 obj\n" % i + objet + b"\nendobj\n"
    table = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objets) + 1)
    out += b"".join(b"%010d 00000 n \n" % p for p in positions)
    return out + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objets) + 1, table)


def _fr(d):
    return d.strftime("%d/%m/%Y")


def _documents(jour):
    """(nom de fichier, lignes, note)."""
    il_y_a = lambda n: jour - timedelta(days=n)                       # noqa: E731
    dans = lambda n: jour + timedelta(days=n)                         # noqa: E731
    return [
        ("scan_001.pdf", ["Dr Claire Morvan", "Médecin généraliste", "Cabinet des Tilleuls", "",
            f"Le {_fr(il_y_a(12))}", "ORDONNANCE", "Vitamine D 1000 UI, 1 comprimé par jour pendant 90 jours",
            "Paracétamol 500 mg, 1 comprimé matin et soir si douleur au genou", "À renouveler une fois"],
         "À prendre pendant le repas. Suite de [[Prise de sang — Dr Paul Lenoir]]."),
        ("resultats.pdf", ["Laboratoire Bellevue", "Laboratoire d'analyses médicales", "",
            f"Prélèvement du {_fr(il_y_a(20))}, à jeun", "Biologiste : Dr Paul Lenoir", "Prescripteur : Dr Morvan",
            "HÉMOGRAMME   Valeurs de référence", "Hématies 4,9 T/L   (4,5 - 5,9)", "Ferritine 64 ug/L   (30 - 300)",
            "Glycémie 0,91 g/L   (0,70 - 1,05)", "Cholestérol total 1,78 g/L"], ""),
        ("IRM genou droit.pdf", ["Centre d'Imagerie du Port", "Radiologue : Dr Hugo Salvat", "",
            f"Date : {_fr(il_y_a(48))}", "IRM du genou droit", "Clichés réalisés sans produit de contraste",
            "Pas de lésion du ligament croisé. Discret épanchement."],
         "Montrer au kiné avant la reprise de la course."),
        ("cr-consultation.pdf", ["Clinique Saint Amand", "Dr Nadia Ferrand, orthopédiste", "",
            f"Le {_fr(il_y_a(41))}", "COMPTE RENDU DE CONSULTATION", "Cher confrère,", "Motif de consultation : douleur au genou droit.",
            "Antécédents : entorse. Examen clinique rassurant.", "Conclusion : rééducation, 10 séances de kinésithérapie."],
         "Voir [[Imagerie — Dr Hugo Salvat]]."),
        ("carnet.pdf", ["Carnet de vaccination", "Cabinet des Tilleuls - Dr Claire Morvan", "",
            f"Vaccin dTP (diphtérie, tétanos, poliomyélite), le {_fr(il_y_a(300))}", "Numéro de lot : DEMO-0042",
            f"Prochain rappel : {_fr(dans(3350))}"], ""),
        ("certificat.pdf", ["Dr Claire Morvan", "Cabinet des Tilleuls", "", f"Le {_fr(il_y_a(95))}", "CERTIFICAT MÉDICAL",
            "Je soussignée certifie l'absence de contre-indication à la pratique du sport : course à pied.",
            f"Valable jusqu'au {_fr(dans(38))}"], ""),
        ("releve_mutuelle.pdf", ["Mutuelle des Remparts", "Relevé de prestations", "", f"Date : {_fr(il_y_a(30))}",
            "Assurance maladie : base de remboursement 30,00", "Part complémentaire : 9,00", "Tiers payant : non"], ""),
        ("detartrage.pdf", ["Dr Inès Kermarec", "Chirurgien-dentiste", "", f"Le {_fr(il_y_a(150))}",
            "Compte rendu : détartrage, pas de carie.", "Panoramique dentaire réalisé ce jour. Prochain contrôle dans un an."], ""),
        ("passeport.pdf", ["RÉPUBLIQUE FRANÇAISE", "Passeport - copie", "", "Nom : EXEMPLE   Né le 04/05/1998",
            "Nationalité française", f"Date d'expiration : {_fr(dans(72))}"], ""),
        ("avis_2026.pdf", ["Direction générale des finances publiques", "Avis d'impôt sur le revenu", "",
            f"Date : {_fr(il_y_a(110))}", "Revenu fiscal de référence : 24 310", "Numéro fiscal : 00 00 000 000 000"], ""),
        ("bail signé.pdf", ["Contrat de location", "Bail d'habitation meublé", "", f"Fait à Rennes, le {_fr(il_y_a(480))}",
            "Le bailleur et le locataire conviennent d'un loyer de 610 euros.", "Dépôt de garantie : 610 euros"], ""),
        ("fiche paie.pdf", ["Bulletin de paie", "Employeur : Atelier Fictif SARL", "", f"Date : {_fr(il_y_a(26))}",
            "Salaire brut 2 480,00   URSSAF", "Net à payer 1 936,40", "Congés payés acquis : 2,5"], ""),
        ("attestation habitation.pdf", ["MAIF", "Attestation d'assurance habitation", "", f"Le {_fr(il_y_a(200))}",
            "Responsabilité civile, garanties souscrites", f"Valable jusqu'au {_fr(dans(165))}"], ""),
        ("facture velo.pdf", ["Facture n 2041", "Cycles du Canal", "", f"Date : {_fr(il_y_a(210))}",
            "Vélo de ville, numéro de série DEMO-77", "Total HT 415,83   TVA 20 %   Total TTC 499,00", "Garantie deux ans"], ""),
        ("diplome.pdf", ["Université de Démonstration", "Diplôme de licence", "", "Fait à Rennes, le 2 juillet 2021",
            "Attestation de réussite, 180 ECTS"], ""),
        # Volontairement muet : la demo doit montrer un document a verifier.
        ("doc_sans_nom.pdf", ["Bonjour,", "", "Merci de garder ce papier avec les autres.", "Bien à vous."], ""),
    ]


def _patrimoine(jour, hasard):
    debut = finance.add_months(jour.replace(day=1), -11)
    actifs = [("CompteCourant", "Compte courant", 1200, 1840), ("Livret", "Livret A", 5200, 7400),
              ("PEA", "PEA", 3000, 6350), ("AssuranceVie", "Assurance vie", 2000, 2310)]
    for type_, label, depart, valeur in actifs:
        identifiant = new_id()
        execute("INSERT INTO assets(id, type, label, date_acquisition, valeur_acquisition, valeur_actuelle, metadata) "
                "VALUES (?,?,?,?,?,?,?)", (identifiant, type_, label, finance.iso(debut), depart, valeur, "{}"))
        for i in range(1, 12):
            d = finance.add_months(debut, i)
            if d <= jour:
                execute("INSERT INTO asset_movements(id, asset_id, date, montant, type) VALUES (?,?,?,?,'valorisation')",
                        (new_id(), identifiant, finance.iso(d), round(depart + (valeur - depart) * i / 11, 2)))
    fixes = [(-610, "LOYER APPARTEMENT", "Logement", 5), (-38.9, "ELECTRICITE", "Logement", 8),
             (-15.99, "FORFAIT MOBILE", "Abonnements", 11), (-10.99, "MUSIQUE EN LIGNE", "Abonnements", 14),
             (1936.4, "SALAIRE ATELIER FICTIF", "Salaire", 1)]
    varies = [("SUPERMARCHE", "Alimentation", 18, 72, 5), ("BOULANGERIE", "Alimentation", 3, 9, 4),
              ("RESTAURANT", "Restaurants", 14, 38, 3), ("TRAIN", "Transport", 12, 55, 2),
              ("CINEMA", "Loisirs", 8, 24, 2), ("PHARMACIE", "Sante", 6, 28, 1)]
    con = get_db()
    for i in range(12):
        mois = finance.add_months(debut, i)
        lignes = [(mois.replace(day=j), m, lib, c) for m, lib, c, j in fixes]
        for lib, c, mini, maxi, fois in varies:
            lignes += [(mois.replace(day=hasard.randint(1, 27)), -round(hasard.uniform(mini, maxi), 2), lib, c)
                       for _ in range(fois)]
        for d, montant, lib, c in lignes:
            if d <= jour:
                con.execute("INSERT INTO transactions(id, date, description, amount, category) VALUES (?,?,?,?,?)",
                            (new_id(), finance.iso(d), lib, montant, c))
    con.commit()


def installer(app):
    """Remplit une base vide. Une demo deja creee ne recoit que ce qui lui manque."""
    with app.app_context():
        neuve = _socle()
        demo_projets.installer()
        demo_projets.installer_voyages()
    return neuve


def _socle():
    """Banque, bibliotheque et hopital."""
    if get_db().execute("SELECT 1 FROM assets LIMIT 1").fetchone():
        return False
    jour, hasard = date.today(), random.Random(42)
    _patrimoine(jour, hasard)
    for nom, lignes, note in _documents(jour):
        # Depose a la bibliotheque, sante comprise : le tri fait le reste.
        doc, _ = documents.ajouter(nom, pdf(lignes), "bibliotheque")
        if note:
            documents.modifier(doc["id"], {"note": note})
    agenda.ajouter(f"{jour + timedelta(days=9)}T10:15", "Kinésithérapie — séance 4", "Cabinet des Tilleuls")
    agenda.ajouter(f"{jour + timedelta(days=33)}T16:30", "Contrôle dentaire — Dr Inès Kermarec", "")
    agenda.ajouter(f"{jour - timedelta(days=12)}T09:00", "Consultation — Dr Claire Morvan", "Cabinet des Tilleuls")
    con = connexion()
    for i in range(120):
        d = (jour - timedelta(days=119 - i)).isoformat()
        vague = math.sin(i / 9)
        for cle, v in (("pas", 7800 + 2200 * vague + hasard.uniform(-2400, 2400)),
                       ("fc_repos", 58 - i / 40 + hasard.uniform(-2, 2)),
                       ("sommeil", 7.1 + 0.4 * vague + hasard.uniform(-0.9, 0.9)),
                       ("stress", 31 - 5 * vague + hasard.uniform(-6, 6))):
            con.execute("INSERT INTO mesures VALUES (?,?,?,'demo')", (d, cle, round(v, 1)))
        if i % 6 == 0:
            km = hasard.uniform(4, 11)
            con.execute("INSERT INTO activites VALUES (?,?,?,?,?,?,?)",
                        (f"demo-{i}", d, "running", "Course au canal", km * 345, km * 1000, km * 68))
    con.commit()
    poser_reglage("accueil", "village")
    return True
