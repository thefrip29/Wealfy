"""Tables de `vie.db`, batiment par batiment."""

SCHEMA = """
CREATE TABLE IF NOT EXISTS documents (
    id            TEXT PRIMARY KEY,
    espace        TEXT NOT NULL,              -- bibliotheque | sante | ecole
    type          TEXT NOT NULL,
    titre         TEXT NOT NULL,
    date_document TEXT,
    echeance      TEXT,
    emetteur      TEXT NOT NULL DEFAULT '',   -- praticien, ou organisme
    lieu          TEXT NOT NULL DEFAULT '',
    themes        TEXT NOT NULL DEFAULT '[]',
    note          TEXT NOT NULL DEFAULT '',
    rayon         TEXT NOT NULL DEFAULT '',   -- d'un cours ; vide : deduit du titre
    nom_original  TEXT NOT NULL,
    chemin        TEXT NOT NULL,              -- relatif au dossier village/
    extension     TEXT NOT NULL,
    taille        INTEGER NOT NULL,
    empreinte     TEXT NOT NULL UNIQUE,
    texte         TEXT NOT NULL DEFAULT '',
    lecture       TEXT NOT NULL DEFAULT '',   -- texte | ocr | aucune
    recherche     TEXT NOT NULL DEFAULT '',
    confiance     REAL NOT NULL DEFAULT 0,
    verifie       INTEGER NOT NULL DEFAULT 0, -- relu par l'utilisateur
    supprime      INTEGER NOT NULL DEFAULT 0,
    ajoute_le     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_doc_espace ON documents(espace, supprime);

CREATE TABLE IF NOT EXISTS rendez_vous (
    id      TEXT PRIMARY KEY,
    uid     TEXT UNIQUE,                      -- celui du .ics : pas de doublon
    debut   TEXT NOT NULL,                    -- 'AAAA-MM-JJTHH:MM', heure locale
    titre   TEXT NOT NULL,
    lieu    TEXT NOT NULL DEFAULT '',
    note    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS mesures (
    date   TEXT NOT NULL,
    cle    TEXT NOT NULL,
    valeur REAL NOT NULL,
    source TEXT NOT NULL DEFAULT 'saisie',
    PRIMARY KEY (date, cle)
);

CREATE TABLE IF NOT EXISTS activites (
    id         TEXT PRIMARY KEY,
    date       TEXT NOT NULL,
    type       TEXT NOT NULL DEFAULT '',
    nom        TEXT NOT NULL DEFAULT '',
    duree_s    REAL,
    distance_m REAL,
    calories   REAL
);

CREATE TABLE IF NOT EXISTS reglages (
    cle    TEXT PRIMARY KEY,
    valeur TEXT NOT NULL                      -- JSON
);


-- Atelier --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS projets (
    id         TEXT PRIMARY KEY,
    nom        TEXT NOT NULL,
    but        TEXT NOT NULL DEFAULT '',      -- a quoi on reconnait que c'est fini
    resume     TEXT NOT NULL DEFAULT '',      -- ce que c'est, en deux phrases
    categorie  TEXT NOT NULL DEFAULT '',      -- mecanique | impression | ... ; vide : autre
    couleur    INTEGER NOT NULL DEFAULT 0,
    statut     TEXT NOT NULL DEFAULT 'actif', -- actif | pause | termine | cote
    echeance   TEXT,
    position   REAL NOT NULL DEFAULT 0,
    cree_le    TEXT NOT NULL DEFAULT (date('now', 'localtime'))
);

-- Ou vit le projet : dossier, fichier ou page web.
CREATE TABLE IF NOT EXISTS projet_liens (
    id        TEXT PRIMARY KEY,
    projet_id TEXT NOT NULL,
    nom       TEXT NOT NULL DEFAULT '',
    cible     TEXT NOT NULL,
    position  REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_projet_liens ON projet_liens(projet_id);

CREATE TABLE IF NOT EXISTS taches (
    id          TEXT PRIMARY KEY,
    projet_id   TEXT,                         -- vide : boite de reception
    titre       TEXT NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    date_prevue TEXT,
    repetition  TEXT NOT NULL DEFAULT '',     -- '' | jour | semaine | mois
    fait_le     TEXT,
    suivante_id TEXT,                         -- l'occurrence nee en la cochant
    position    REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_taches ON taches(fait_le, date_prevue);

-- Temps passe : le minuteur ecrit ici, pour l'atelier comme pour l'ecole.
CREATE TABLE IF NOT EXISTS seances (
    id           TEXT PRIMARY KEY,
    date         TEXT NOT NULL,
    genre        TEXT NOT NULL,               -- atelier | etude
    minutes      REAL NOT NULL,
    libelle      TEXT NOT NULL DEFAULT '',
    projet_id    TEXT,
    matiere_id   TEXT,
    ressource_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_seances ON seances(date);

-- Ecole ----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS semestres (
    id    TEXT PRIMARY KEY,
    nom   TEXT NOT NULL,                      -- « Licence 1 », « Echange a Lisbonne »
    lieu  TEXT NOT NULL DEFAULT '',
    debut TEXT NOT NULL,                      -- l'annee scolaire s'en deduit
    fin   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matieres (
    id       TEXT PRIMARY KEY,
    nom      TEXT NOT NULL,
    couleur  INTEGER NOT NULL DEFAULT 0,
    position REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ressources (
    id         TEXT PRIMARY KEY,
    matiere_id TEXT,
    genre      TEXT NOT NULL DEFAULT 'cours', -- cours | livre | video | article
    titre      TEXT NOT NULL,
    auteur     TEXT NOT NULL DEFAULT '',
    lien       TEXT NOT NULL DEFAULT '',
    statut     TEXT NOT NULL DEFAULT 'a_faire', -- a_faire | en_cours | termine
    avance     REAL NOT NULL DEFAULT 0,
    total      REAL,
    unite      TEXT NOT NULL DEFAULT 'chapitres',
    termine_le TEXT,
    position   REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS notes (
    id         TEXT PRIMARY KEY,
    matiere_id TEXT,
    titre      TEXT NOT NULL,
    texte      TEXT NOT NULL DEFAULT '',
    fichier    TEXT NOT NULL DEFAULT '',      -- sa copie .md, relative a village/
    modifie_le TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS cartes (
    id         TEXT PRIMARY KEY,
    matiere_id TEXT,
    note_id    TEXT,                          -- vide : carte ecrite a la main
    recto      TEXT NOT NULL,
    verso      TEXT NOT NULL,
    suspendue  INTEGER NOT NULL DEFAULT 0,
    stabilite  REAL,                          -- vide : jamais vue
    difficulte REAL,
    derniere   TEXT,
    due        TEXT,
    cree_le    TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_cartes_due ON cartes(due);

CREATE TABLE IF NOT EXISTS revisions (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    carte_id TEXT NOT NULL,
    date     TEXT NOT NULL,
    note     INTEGER NOT NULL,                -- 1 oublie, 2 dur, 3 bien, 4 facile
    avant    TEXT NOT NULL                    -- etat precedent, pour annuler
);
CREATE INDEX IF NOT EXISTS idx_revisions ON revisions(date);

CREATE TABLE IF NOT EXISTS examens (
    id          TEXT PRIMARY KEY,
    matiere_id  TEXT,
    titre       TEXT NOT NULL,
    date        TEXT NOT NULL,
    coefficient REAL NOT NULL DEFAULT 1,
    resultat    REAL,
    bareme      REAL NOT NULL DEFAULT 20
);

-- Gare -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS voyages (
    id          TEXT PRIMARY KEY,
    nom         TEXT NOT NULL,
    debut       TEXT,                         -- vide : les dates des etapes
    fin         TEXT,
    budget      REAL,
    note        TEXT NOT NULL DEFAULT '',
    couleur     INTEGER NOT NULL DEFAULT 0,
    hors_budget TEXT NOT NULL DEFAULT '[]',   -- categories de la banque ecartees
    cree_le     TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS etapes (
    id        TEXT PRIMARY KEY,
    voyage_id TEXT NOT NULL,
    lieu      TEXT NOT NULL,
    pays      TEXT NOT NULL DEFAULT '',       -- code a deux lettres
    lat       REAL,
    lon       REAL,
    arrivee   TEXT,
    depart    TEXT,
    note      TEXT NOT NULL DEFAULT '',
    position  REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_etapes ON etapes(voyage_id);

CREATE TABLE IF NOT EXISTS reservations (
    id        TEXT PRIMARY KEY,
    voyage_id TEXT NOT NULL,
    genre     TEXT NOT NULL DEFAULT 'autre',  -- train | avion | bateau | route | nuit | activite | autre
    titre     TEXT NOT NULL,
    date      TEXT,
    heure     TEXT NOT NULL DEFAULT '',
    fin       TEXT,
    reference TEXT NOT NULL DEFAULT '',
    montant   REAL,
    avant     INTEGER NOT NULL DEFAULT 1,     -- payee avant le depart
    note      TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_reservations ON reservations(voyage_id);

CREATE TABLE IF NOT EXISTS preparatifs (
    id        TEXT PRIMARY KEY,
    voyage_id TEXT NOT NULL,
    titre     TEXT NOT NULL,
    fait      INTEGER NOT NULL DEFAULT 0,
    position  REAL NOT NULL DEFAULT 0
);

-- Papiers de la bibliotheque cites par un voyage.
CREATE TABLE IF NOT EXISTS voyage_documents (
    voyage_id   TEXT NOT NULL,
    document_id TEXT NOT NULL,
    PRIMARY KEY (voyage_id, document_id)
);

-- Suppressions annulables : les lignes retirees, telles quelles.
CREATE TABLE IF NOT EXISTS effaces (
    jeton   TEXT PRIMARY KEY,
    contenu TEXT NOT NULL,
    date    TEXT NOT NULL DEFAULT (date('now', 'localtime'))
);
"""

# Colonnes venues apres coup. CREATE TABLE IF NOT EXISTS n'y touche pas dans une
# base deja creee : `base.connexion` les ajoute si elles manquent.
COLONNES = [("projets", "resume", "TEXT NOT NULL DEFAULT ''"), ("projets", "categorie", "TEXT NOT NULL DEFAULT ''"),
            ("documents", "rayon", "TEXT NOT NULL DEFAULT ''"),
            # Une fiche sans matiere peut appartenir au semestre lui-meme.
            ("matieres", "semestre_id", "TEXT"), ("notes", "semestre_id", "TEXT")]
