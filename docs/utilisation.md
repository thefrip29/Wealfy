# Installer et utiliser

Lancement, emplacement des données, sauvegardes et construction.

[← Retour au README](../README.md)

---

## Où sont mes données

| Mode de lancement | Emplacement de la base |
|---|---|
| Windows, installé | `%LOCALAPPDATA%\Patrimoine\patrimoine.db` |
| Windows, portable | `patrimoine.db` à côté de `Wealfy.exe` |
| macOS | `~/Bibliothèque/Application Support/Wealfy/patrimoine.db` |
| Linux | `~/.local/share/wealfy/patrimoine.db` |
| `python run.py` | `patrimoine.db` à la racine du projet |

**Le mode portable se demande** : posez un fichier vide `portable.txt` à côté de
`Wealfy.exe`, avant le premier lancement. Sans lui, la base va dans
`%LOCALAPPDATA%\Patrimoine`, même si le dossier de l'exe est inscriptible. Une
base déjà posée à côté de l'exe est reprise. Ce mode est propre à Windows :
sur macOS, écrire dans `Wealfy.app` ferait disparaître les données à la mise à
jour suivante.

Le dossier s'appelle `Patrimoine` sous Windows, le premier nom du logiciel : le
renommer rendrait invisible la base d'une installation existante.

La désinstallation ne touche jamais à ce dossier : les données survivent aux
mises à jour comme aux réinstallations.

### Le dossier du village

Un dossier `village/` se crée à côté de la base :

```
village/vie.db         l'index : dates, notes, rendez-vous, mesures, voyages
village/documents/     les fichiers d'origine, et une fiche .md par document
village/corbeille/     ce qui a été supprimé, restaurable
village/sauvegarde/    copies datées de vie.db
village/garmin.cle     la clé Garmin, si vous en avez mis une
```

`village/documents/` s'ouvre tel quel comme un coffre Obsidian. Les notes de
l'école y sont copiées dans `École/` ; les modifier là ne change pas la note de
l'application. `patrimoine.db` n'est jamais modifié par le village, sauf par la
banque elle-même.

La base du mode développement et celle de l'application installée restent
distinctes. Une erreur au démarrage s'écrit dans `erreur.log`, à côté de la base.

## Options de lancement

| Option | Effet |
|---|---|
| `--demo` | données inventées, dans leur propre dossier `demo/` |
| `--browser` | ouvre le navigateur au lieu de la fenêtre |
| `--no-browser` | serveur seul |
| `--debug` | serveur de développement, rechargement à chaud |

Les variables `PATRIMOINE_PORT` et `PATRIMOINE_DB` imposent le port et la base.
Si le port est occupé, le suivant libre est choisi.

**Une seule copie à la fois.** Relancer l'application alors qu'elle tourne ouvre
une fenêtre sur celle en cours : deux copies écrivant dans la même base
finiraient par se marcher dessus. `--debug` fait exception.

## Sauvegardes CSV

Une sauvegarde est prise à chaque lancement, si quelque chose a changé depuis
la précédente. *Paramètres → Données et apparence → **Sauvegarder maintenant***
en prend une à la demande. Chaque sauvegarde est un dossier horodaté dans
`sauvegarde/`, à côté de la base :

```
sauvegarde/2026-08-11_20h27/
  manifeste.csv      date, empreinte, patrimoine net, nombre de lignes
  resume.csv         la situation à l'instant T, lisible telle quelle
  assets.csv  transactions.csv  liabilities.csv  …
```

`resume.csv` se lit directement dans un tableur : une ligne par actif avec sa
valeur, son capital investi, sa plus-value et l'origine de la valeur, puis les
passifs et les totaux. C'est ce qu'on vient consulter des mois plus tard sans
vouloir relancer l'application.

Les fichiers sont en **UTF-8 avec BOM et séparateur point-virgule** — ce
qu'attend Excel en configuration française. Sans le BOM, les accents sont
illisibles à l'ouverture ; sans le point-virgule, tout atterrit dans une seule
colonne.

**Trois mesures pour que le dossier ne gonfle pas :**

1. **Le cache des cours n'est pas sauvegardé.** C'est de loin la table qui
   grossit le plus vite (un cours par ligne et par jour) et elle se retélécharge
   d'un clic. La sauvegarder doublerait la taille pour rien.
2. **Rien n'est réécrit si rien n'a changé.** Une empreinte du contenu est
   comparée à la dernière sauvegarde ; sauvegarder deux fois de suite ne crée
   pas deux dossiers.
3. **Rotation automatique** au-delà de `sauvegardes_max` (30 par défaut).

Ordre de grandeur mesuré sur huit mois de données complètes : **26 Ko** par
sauvegarde, soit moins d'un mégaoctet pour les trente conservées.

**La clé API n'est pas exportée.** Elle serait recopiée en clair dans autant de
fichiers que de sauvegardes ; elle reste dans la base seule.

**Restauration** — le bouton *Restaurer* remplace les données vivantes par
celles de la sauvegarde. Irréversible, donc : une sauvegarde de sécurité est
prise juste avant, l'écriture se fait en une seule transaction (annulée
entièrement en cas d'erreur), et l'interface demande confirmation en disant ce
qui sera perdu.

## Construire l'application

L'application construite contient une copie figée du code : elle est à refaire
après chaque modification.

```bash
python -m pip install pyinstaller pillow
```

```bash
python build_exe.py
```

Le script dessine l'icône, écrit les métadonnées, lance PyInstaller en
`--onedir`, puis fabrique l'installateur. Sous Windows, il produit
`dist/Wealfy/` et `dist/Setup_Wealfy.exe` ; sur macOS, `dist/Wealfy.app` et une
image disque. `--exe-seul` s'arrête à l'application.

L'installateur Windows demande Inno Setup :

```bash
winget install JRSoftware.InnoSetup
```

Le numéro de version vit dans `app/version.py`, **source unique** : l'exe,
l'installateur et l'écran *À propos* le lisent tous là.
