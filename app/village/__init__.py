"""Le village : tout ce qui n'est pas la banque.

    base        base `vie.db` et dossier des documents, separes du patrimoine
    lecture     texte d'un fichier (PDF, Word, image par OCR local)
    tri         a quel type appartient ce document, de quand, de qui
    documents   ranger, chercher, relier ; ecrit un coffre lisible par Obsidian
    agenda      rendez-vous, fichiers .ics
    garmin      import des donnees d'une montre, depuis un export
    garmin_connect   les memes, lues chez Garmin avec une cle personnelle
    fiches      gestes communs : creer, modifier, ranger, supprimer, annuler
    atelier     projets, temps passe
    ecole       matieres, cours, notes, cartes de revision, examens
    fsrs        quand revoir une carte
    schema      les tables
    demo        jeu de donnees fictif
    demo_projets  la part de l'atelier et de l'ecole

RIEN ICI NE SORT SUR LE RESEAU. `app/market.py` reste le seul module qui le
fasse, et il ne connait pas ce dossier.
"""
