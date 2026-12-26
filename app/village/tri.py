"""Trier un document : quel type, de quand, de qui, sur quoi.

Aucun modele, aucun reseau : des indices ponderes, et ce que l'utilisateur a
deja confirme. Deux sources de points s'additionnent.

1. LES INDICES. Chaque type a ses expressions, chacune avec un poids : « a jeun »
   ou « valeurs de reference » trahissent une analyse bien plus surement que le
   mot « resultat ». Un indice compte davantage dans le nom du fichier et dans
   le haut du document, la ou se trouve le titre. Le repeter dix fois ne le
   rend pas dix fois plus vrai : seule sa premiere occurrence compte.

2. L'EXEMPLE. Un document corrige a la main vaut mieux que toutes les listes.
   Le nouveau est compare a ceux deja verifies ; s'il leur ressemble, il recoit
   des points pour leur type. C'est ce qui fait qu'une correction sert au
   document suivant du meme laboratoire.

Le resultat porte une CONFIANCE. En dessous de `SEUIL_SUR`, le document est
range quand meme, mais signale comme etant a verifier.
"""
import math
import re
import unicodedata
from collections import Counter
from datetime import date

SEUIL_SUR = 0.6
SCORE_MIN = 3.0        # en dessous, aucun type ne s'impose : « Autre »

# type -> (espace, libelle au singulier, dossier, [(indice, poids), ...])
# Les indices sont ecrits sans accent et en minuscules, comme le texte compare.
TYPES = {
    # ---- sante ----
    "ordonnance": ("sante", "Ordonnance", "Ordonnances", [
        ("ordonnance", 6), ("prescription", 3), ("posologie", 4), ("comprimes?", 3),
        ("gelules?", 3), ("matin et soir", 3), ("fois par jour", 3), ("pendant \\d+ jours", 3),
        ("a renouveler", 3), ("qsp", 4), ("\\d+ ?mg", 1.5), ("voie orale", 3), ("rpps", 1)]),
    "analyse": ("sante", "Prise de sang", "Prises de sang", [
        ("analyses? medicales?", 5), ("biologie medicale", 5), ("laboratoire", 3),
        ("hemogramme", 5), ("numeration", 4), ("glycemie", 4), ("cholesterol", 4),
        ("ferritine", 4), ("creatinine", 4), ("valeurs? de references?", 5),
        ("prelevement", 3), ("bilan sanguin", 6), ("hematies", 4), ("leucocytes", 4),
        ("tsh", 3), ("a jeun", 3), ("prise de sang", 5), ("biologiste", 4)]),
    "imagerie": ("sante", "Imagerie", "Imagerie", [
        ("radiographie", 6), ("radiologie", 5), ("irm", 5), ("scanner", 4), ("echographie", 6),
        ("mammographie", 6), ("imagerie", 5), ("radiologue", 4), ("cliches?", 2),
        ("panoramique dentaire", 6), ("tomodensitometrie", 6), ("produit de contraste", 4)]),
    "vaccin": ("sante", "Vaccination", "Vaccins", [
        ("vaccin", 5), ("vaccination", 6), ("vaccins", 5), ("carnet de vaccination", 8),
        ("rappel", 1.5), ("dtp", 4), ("tetanos", 4), ("hepatite b", 3), ("rougeole", 4),
        ("numero de lot", 3), ("dose", 1.5), ("injection", 1.5)]),
    "compte_rendu": ("sante", "Compte rendu", "Comptes rendus", [
        ("compte[- ]rendu", 5), ("compte rendu de consultation", 8), ("hospitalisation", 4),
        ("cher confrere", 6), ("chere consoeur", 6), ("examen clinique", 5), ("antecedents", 4),
        ("motif de consultation", 5), ("operatoire", 4), ("anamnese", 5), ("conclusion", 1.5),
        ("patiente?", 1), ("suivi", 1), ("sortie d hospitalisation", 5)]),
    "certificat": ("sante", "Certificat médical", "Certificats", [
        ("certificat medical", 8), ("je soussigne", 3), ("certifie", 3), ("contre[- ]indication", 4),
        ("aptitude", 3), ("arret de travail", 7), ("pratique du sport", 5), ("avis d arret", 6)]),
    "remboursement": ("sante", "Remboursement", "Remboursements", [
        ("releve de prestations", 7), ("mutuelle", 4), ("tiers payant", 4), ("part complementaire", 5),
        ("assurance maladie", 4), ("ameli", 4), ("cpam", 4), ("remboursements?", 3),
        ("complementaire sante", 5), ("feuille de soins", 6),
        ("honoraires", 3), ("base de remboursement", 6)]),
    "droits": ("sante", "Carte ou attestation de droits", "Carte Vitale et droits", [
        ("attestation de droits", 9), ("carte vitale", 6), ("carte de tiers payant", 8), ("ceam", 6),
        ("carte europeenne d assurance maladie", 9)]),
    "sante_autre": ("sante", "Document de santé", "Autres", []),

    # ---- bibliotheque ----
    "identite": ("bibliotheque", "Identité", "Identité", [
        ("carte nationale d identite", 8), ("carte d identite", 7), ("passeport", 7),
        ("titre de sejour", 7), ("permis de conduire", 7), ("acte de naissance", 8),
        ("livret de famille", 8), ("republique francaise", 2), ("etat civil", 4),
        ("nationalite", 2), ("cni", 4)]),
    "logement": ("bibliotheque", "Logement", "Logement", [
        ("bail", 5), ("contrat de location", 7), ("quittance de loyer", 8), ("quittance", 4),
        ("loyer", 4), ("etat des lieux", 7), ("locataire", 4), ("bailleur", 5),
        ("copropriete", 5), ("taxe d habitation", 2), ("depot de garantie", 4), ("syndic", 4)]),
    "impots": ("bibliotheque", "Impôts", "Impôts", [
        ("avis d impot", 8), ("avis d imposition", 8), ("impot sur le revenu", 6),
        ("finances publiques", 5), ("dgfip", 5), ("revenu fiscal", 6), ("taxe fonciere", 7),
        ("numero fiscal", 5), ("prelevement a la source", 3), ("declaration de revenus", 6),
        ("impots?", 2)]),
    "travail": ("bibliotheque", "Travail", "Travail", [
        ("bulletin de paie", 8), ("bulletin de salaire", 8), ("fiche de paie", 8),
        ("contrat de travail", 8), ("employeur", 4), ("salaire brut", 5), ("net a payer", 2.5),
        ("urssaf", 3), ("conges payes", 4), ("convention de stage", 7), ("stagiaire", 4),
        ("solde de tout compte", 7), ("certificat de travail", 8), ("france travail", 5),
        ("pole emploi", 5), ("convention collective", 5)]),
    "etudes": ("bibliotheque", "Études", "Études", [
        ("diplome", 6), ("releve de notes", 8), ("certificat de scolarite", 8), ("universite", 4),
        ("baccalaureat", 6), ("licence", 2), ("master", 2.5), ("etudiante?", 3), ("ects", 5),
        ("attestation de reussite", 7), ("crous", 4), ("inscription universitaire", 5), ("semestre", 2)]),
    # ---- ecole ----
    # Les supports de cours sont vite cent, et on les cherche par matiere : a la
    # bibliotheque, ils noieraient les papiers.
    "cours": ("ecole", "Support de cours", "Supports de cours", [
        ("lecture \\d+", 5), ("chapter \\d+", 5), ("chapitre \\d+", 5), ("travaux diriges", 6),
        ("travaux pratiques", 5), ("assignment", 5), ("homework", 5), ("learning outcomes", 6),
        ("fiche de revision", 6), ("sujet d examen", 6), ("exercices?", 2), ("polycopie", 6)]),
    "banque": ("bibliotheque", "Banque", "Banque", [
        ("releve de compte", 7), ("rib", 4), ("iban", 3.5), ("releve d identite bancaire", 8),
        ("offre de pret", 7), ("tableau d amortissement", 7), ("conditions tarifaires", 3),
        ("livret a", 4), ("pea", 3), ("banque", 2.5), ("titulaire du compte", 4)]),
    "assurance": ("bibliotheque", "Assurance", "Assurances", [
        ("attestation d assurance", 8), ("police d assurance", 6), ("responsabilite civile", 6),
        ("assure", 2), ("sinistre", 5), ("franchise", 3), ("assurance habitation", 7),
        ("assurance automobile", 7), ("avis d echeance", 5), ("garanties souscrites", 5),
        ("maif|macif|maaf|matmut|axa|groupama|allianz", 3), ("assurance", 2)]),
    "vehicule": ("bibliotheque", "Véhicule", "Véhicule", [
        ("certificat d immatriculation", 8), ("carte grise", 8), ("controle technique", 8),
        ("immatriculation", 4), ("kilometrage", 3), ("vehicule", 2), ("garage", 2), ("vidange", 4)]),
    "facture": ("bibliotheque", "Facture", "Factures", [
        ("facture", 5), ("numero de facture", 5), ("total ttc", 4), ("tva", 2.5), ("total ht", 3),
        ("montant ttc", 4), ("bon de commande", 4), ("garantie", 1.5), ("numero de serie", 3),
        ("ticket de caisse", 5), ("kwh", 3), ("abonnement", 1.5), ("facture n", 2),
        ("edf|engie|orange|sfr|bouygues telecom|free mobile", 2)]),
    "administratif": ("bibliotheque", "Administratif", "Administratif", [
        ("caisse d allocations familiales", 7), ("caf", 4), ("attestation", 2), ("prefecture", 4),
        ("mairie", 3), ("notaire", 5), ("testament", 6), ("justificatif", 2), ("procuration", 5),
        ("tribunal", 4), ("mise en demeure", 5), ("retraite", 3)]),
    "autre": ("bibliotheque", "Document", "Autres", []),
}

REPLI = {"sante": "sante_autre", "bibliotheque": "autre", "ecole": "cours"}

THEMES = {
    "Cardiologie": "cardiologue|cardiologie|electrocardiogramme|ecg|tension arterielle",
    "Dentaire": "dentiste|dentaire|chirurgien[- ]dentiste|orthodontie|detartrage|carie",
    "Vue": "ophtalmologue|ophtalmologie|ophtalmologiste|opticien|acuite visuelle|lunettes",
    "Dermatologie": "dermatologue|dermatologie|naevus|eczema",
    "Orthopédie": "orthopedie|orthopediste|fracture|entorse|genou|ligament|epaule",
    "Kinésithérapie": "kinesitherapeute|kinesitherapie|reeducation|masseur",
    "Allergologie": "allergologue|allergologie|allergie|allergies|pollens",
    "ORL": "orl|otite|sinusite|audiogramme",
    "Gynécologie": "gynecologue|gynecologie|frottis|sage[- ]femme",
    "Santé mentale": "psychiatre|psychologue|psychotherapie",
    "Digestif": "gastro[- ]enterologue|gastrologie|coloscopie",
    "Pneumologie": "pneumologue|pneumologie|asthme|spirometrie",
    "Thyroïde": "thyroide|tsh|endocrinologue",
    "Sport": "medecin du sport|pratique du sport|test d effort",
    "Orthophonie": "orthophoniste|orthophonie|orthophonique",
    "Sommeil": "apnee|insomnie|polysomnographie",
}

EMETTEURS = {
    "EDF": "edf", "Engie": "engie", "Orange": "orange", "SFR": "sfr", "Free": "free mobile|free telecom",
    "Bouygues Telecom": "bouygues telecom", "Impôts": "direction generale des finances publiques|dgfip|impots gouv",
    "CAF": "caisse d allocations familiales", "Assurance Maladie": "cpam|caisse primaire|ameli",
    "France Travail": "france travail|pole emploi", "URSSAF": "urssaf", "CROUS": "crous",
    "LCL": "lcl|le credit lyonnais", "BNP Paribas": "bnp paribas", "Crédit Agricole": "credit agricole",
    "Société Générale": "societe generale", "Boursorama": "boursorama|boursobank", "Revolut": "revolut",
    "La Banque Postale": "banque postale", "Crédit Mutuel": "credit mutuel", "Caisse d'Épargne": "caisse d epargne",
    "MAIF": "maif", "Macif": "macif", "MAAF": "maaf", "Matmut": "matmut", "AXA": "axa",
    "Allianz": "allianz", "Groupama": "groupama", "SNCF": "sncf", "Doctolib": "doctolib",
}


def normaliser(texte):
    """Minuscules, sans accent, ponctuation ramenee a l'espace."""
    plat = unicodedata.normalize("NFKD", str(texte or "").lower().replace("œ", "oe"))
    plat = "".join(c for c in plat if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9%/\-]+", " ", plat)).strip()


def _contient(motif, plat):
    return re.search(rf"(?<![a-z0-9])(?:{motif})(?![a-z0-9])", plat) is not None


def espace_de(type_):
    return TYPES[type_][0]


def libelle(type_):
    return TYPES[type_][1]


def dossier(type_):
    return TYPES[type_][2]


# --- exemple : ressemblance avec les documents verifies ---------------------

MOTS_VIDES = frozenset(
    "les des une aux par sur pour dans avec est sont vous nous votre notre vos nos qui que "
    "cette ces son ses leur elle ils pas plus non oui page date nom prenom monsieur madame "
    "rue avenue tel fax www com http https".split())


def empreinte_mots(plat):
    mots = [m for m in re.findall(r"[a-z]{3,}", plat[:20000]) if m not in MOTS_VIDES]
    return {m: 1 + math.log(n) for m, n in Counter(mots).items()}


def ressemblance(a, b):
    if not a or not b:
        return 0.0
    commun = sum(p * b[m] for m, p in a.items() if m in b)
    return commun / math.sqrt(sum(p * p for p in a.values()) * sum(p * p for p in b.values()))


def classer(nom, texte, exemples=(), espace=None):
    """(type, confiance). `exemples` : [(type, texte normalise), ...] verifies.

    `espace` est l'endroit ou le document a ete depose. Il departage, il ne
    decide pas : une ordonnance laissee a la bibliotheque part a l'hopital.
    """
    nom_plat = normaliser(re.sub(r"\.[a-z0-9]+$", "", nom, flags=re.I).replace("_", " ").replace("-", " "))
    plat = normaliser(texte)
    haut = plat[:500]
    scores = {}
    for type_, (_, _, _, indices) in TYPES.items():
        total = 0.0
        for motif, poids in indices:
            if _contient(motif, nom_plat):
                total += poids * 1.5
            elif _contient(motif, haut):
                total += poids * 1.3
            elif _contient(motif, plat):
                total += poids
        scores[type_] = total

    if exemples:
        mots = empreinte_mots(f"{nom_plat} {plat}")
        proches = sorted(((ressemblance(mots, empreinte_mots(t)), type_)
                          for type_, t in exemples if type_ in TYPES), reverse=True)[:3]
        for proche, type_ in proches:
            if proche >= 0.45:
                scores[type_] += 16 * proche

    if espace:
        for type_ in scores:
            if scores[type_] and espace_de(type_) == espace:
                scores[type_] += 1.5

    ordre = sorted(scores.items(), key=lambda kv: -kv[1])
    (meilleur, premier), (_, second) = ordre[0], ordre[1]
    if premier < SCORE_MIN:
        return REPLI.get(espace or "bibliotheque"), 0.0
    # Deux questions : se detache-t-il du suivant, et repose-t-il sur assez
    # d'indices ? Un seul mot sans concurrent ne fait pas une certitude.
    ecart = premier / (premier + second)
    matiere = min(1.0, premier / 9)
    return meilleur, round(ecart * matiere, 2)


# --- dates ------------------------------------------------------------------

MOIS = {m: i + 1 for i, m in enumerate(
    "janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre".split())}

_DATES = re.compile(
    r"(?<!\d)(?:(\d{4})-(\d{2})-(\d{2})"
    r"|(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})"
    r"|(\d{1,2})(?:er)? +(" + "|".join(MOIS) + r") +(\d{4}))(?!\d)")

_ECHEANCE = re.compile(
    r"(valable|valide|validite|expire|expiration|jusqu.?au|date limite|prochain rappel|"
    r"echeance|a renouveler avant|prochain controle)[^.\n]{0,40}$")
_NAISSANCE = re.compile(r"(nee?|naissance|ddn)[^.\n]{0,25}$")


def _sans_accent(texte):
    """Comme `normaliser`, mais garde la ponctuation et les lignes : les dates
    et ce qui les precede en dependent."""
    plat = unicodedata.normalize("NFKD", texte.lower())
    return "".join(c for c in plat if not unicodedata.combining(c))


def _date(a, m, j):
    a = int(a)
    if a < 100:
        a += 2000 if a <= (date.today().year % 100) + 15 else 1900
    try:
        return date(a, int(m), int(j))
    except ValueError:
        return None


def dates(texte, nom=""):
    """(date du document, echeance), en ISO ou None.

    Une date de naissance n'est ni l'une ni l'autre, et c'est pourtant souvent
    la premiere du document : elle est ecartee par les mots qui la precedent.
    """
    aujourdhui = date.today()
    trouvees, echeances = [], []
    plat = _sans_accent(texte[:20000])
    for m in _DATES.finditer(plat):
        g = m.groups()
        if g[0]:
            d = _date(g[0], g[1], g[2])
        elif g[3]:
            d = _date(g[5], g[4], g[3])
        else:
            d = _date(g[8], MOIS[g[7]], g[6])
        if not d or d.year < 1950:
            continue
        avant = plat[max(0, m.start() - 60):m.start()]
        if _NAISSANCE.search(avant):
            continue
        if _ECHEANCE.search(avant):
            echeances.append(d)
        elif d <= aujourdhui:
            # « Paris, le 12 mars » ou « Date : » : c'est la date de l'ecrit.
            poids = 2 if re.search(r"(\ble|date|du|fait a[^\n]*)\s*:?\s*$", avant) else 1
            trouvees.append((poids, -m.start(), d))
    doc = max(trouvees)[2] if trouvees else None
    if doc is None:
        # Le nom d'un scan porte souvent sa date : IMG_20260312, 2026-03-12...
        m = re.search(r"(?<!\d)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?!\d)", nom)
        d = _date(*m.groups()) if m else None
        doc = d if d and d <= aujourdhui else None
    fin = max(echeances) if echeances else None
    return (doc.isoformat() if doc else None), (fin.isoformat() if fin else None)


# --- qui, ou, sur quoi ------------------------------------------------------

_NOM = r"[A-ZÉÈÀÂÎÔÇ][A-Za-zÀ-ÿ'’-]+"
_PRATICIEN = re.compile(rf"\b(Dr|DR|Docteure?|DOCTEURE?|Pr|Professeure?)\.?[ \t]+((?:{_NOM}[ \t]*){{1,3}})")
_LIEU = re.compile(
    r"\b((?:Centre [Hh]ospitalier|CENTRE HOSPITALIER|CHU|CHR|H[ôo]pital|HOPITAL|HÔPITAL|Clinique|CLINIQUE|"
    r"Laboratoire|LABORATOIRE|Pharmacie|PHARMACIE|Cabinet|CABINET|Centre d.[Ii]magerie|Maison de [Ss]anté)"
    r"(?:[ \t]+(?:de|du|des|la|le|les|d'|DE|DU|DES|LA|[A-ZÉÈÀÂÎÔÇ][\w'’-]+)){1,5})")
# Mots qui suivent un nom sur la meme ligne sans en faire partie.
_PAS_UN_NOM = frozenset(
    "cardiologue dermatologue medecin generaliste chirurgien dentiste ophtalmologue ophtalmologiste "
    "radiologue biologiste pediatre psychiatre orl kinesitherapeute gynecologue rhumatologue "
    "tel date patient rpps adeli objet madame monsieur mme specialiste ancien interne "
    "rue avenue boulevard place".split())


def _casse(mot):
    return "-".join(p[:1].upper() + p[1:].lower() for p in mot.split("-"))


def praticien(texte):
    for m in _PRATICIEN.finditer(texte[:8000]):
        mots = []
        for mot in m.group(2).split():
            if normaliser(mot) in _PAS_UN_NOM:
                break
            mots.append(_casse(mot))
        # « Dr Le Goff » s'appelle bien ainsi ; « Dr Goff Le 12 mars », non.
        if mots and mots[-1] in ("Le", "La"):
            mots.pop()
        if mots:
            titre = "Pr" if m.group(1).lower().startswith("pr") else "Dr"
            return f"{titre} {' '.join(mots)}"
    return ""


def lieu(texte):
    m = _LIEU.search(texte[:8000])
    if not m:
        return ""
    mots = m.group(1).split()
    while mots and mots[-1].lower() in ("de", "du", "des", "la", "le", "les", "d'"):
        mots.pop()
    petits = {"de", "du", "des", "la", "le", "les"}
    mots = [x.lower() if x.lower() in petits else (_casse(x) if x.isupper() and len(x) > 3 else x)
            for x in mots]
    return " ".join(mots) if len(mots) > 1 else ""


def emetteur(texte, nom=""):
    plat = normaliser(f"{nom} {texte[:6000]}")
    trouves = []
    for nom_propre, motif in EMETTEURS.items():
        m = re.search(rf"(?<![a-z0-9])(?:{motif})(?![a-z0-9])", plat)
        if m:
            trouves.append((m.start(), nom_propre))
    return min(trouves)[1] if trouves else ""


def themes(texte):
    plat = normaliser(texte)
    return [t for t, motif in THEMES.items() if _contient(motif, plat)][:4]


def analyser(nom, texte, exemples=(), espace=None):
    """Tout ce qu'on sait dire d'un document, en une fois."""
    type_, confiance = classer(nom, texte, exemples, espace)
    sante = espace_de(type_) == "sante"
    doc, fin = dates(texte, nom)
    qui = praticien(texte) if sante else emetteur(texte, nom)
    ou = lieu(texte) if sante else ""
    base = re.sub(r"\.[a-z0-9]+$", "", nom, flags=re.I).replace("_", " ").strip()
    if confiance == 0:
        titre = base or libelle(type_)
    else:
        titre = " — ".join(p for p in (libelle(type_), qui or ou) if p)
        if titre == libelle(type_) and base:
            titre = f"{titre} — {base}" if len(base) < 50 else titre
    return {
        "type": type_, "espace": espace_de(type_), "confiance": confiance,
        "titre": titre, "date_document": doc, "echeance": fin,
        "emetteur": qui, "lieu": ou, "themes": themes(texte) if sante else [],
    }
