<p align="center">
  <img src="app/static/img/logo-symbole.svg" alt="" width="110">
</p>

<h1 align="center">Wealfy</h1>

<p align="center">
  <strong>Toute sa vie rangée dans un petit village, sur sa propre machine.</strong><br>
  Argent, papiers, santé, cours, projets et voyages. Sans compte, sans cloud.
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Version 2.0.0" src="https://img.shields.io/badge/version-2.0.0-0071E3"></a>
  <img alt="Windows et macOS" src="https://img.shields.io/badge/Windows%20%7C%20macOS-DD8C10">
  <a href="LICENSE"><img alt="Licence AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-7D9440"></a>
</p>

<p align="center">
  <a href="#télécharger">Télécharger</a> ·
  <a href="#ce-quil-y-a-dedans">Ce qu'il y a dedans</a> ·
  <a href="#comment-ça-fonctionne">Comment ça fonctionne</a> ·
  <a href="#versions">Versions</a>
</p>

![Le village de nuit, sous la neige, avec ses six bâtiments](docs/images/village.jpg)

<p align="center"><sub>Toutes les images montrent la démo : noms, montants et documents sont inventés.</sub></p>

## Le but

Nos informations importantes sont éparpillées entre la banque, les mails, les
dossiers de l'ordinateur et une dizaine d'applications en ligne. Wealfy les
réunit au même endroit, dans un lieu qu'on a envie d'ouvrir : un village où
chaque bâtiment a son rôle.

Et ces informations restent chez vous. L'application fonctionne sans connexion,
ne demande aucun compte et n'envoie rien par défaut.

## Ce qu'il y a dedans

| Bâtiment | Ce qu'on y trouve |
|---|---|
| **Banque** | Patrimoine net, dépenses, livrets, bourse, crypto, prêts, et import des relevés bancaires (CSV, PDF) |
| **Bibliothèque** | Identité, logement, impôts, contrats, factures : un document déposé est lu et rangé tout seul |
| **Hôpital** | Documents de santé, rendez-vous, mesures d'une montre Garmin ou d'un fichier |
| **École** | Cours et fiches par année, semestre et matière, carte des liens, cartes de révision |
| **Atelier** | Une carte par projet, avec son résumé, son dépôt Git et l'arborescence de ses dossiers |
| **Gare** | Carte du monde de ses voyages, étapes, réservations, préparatifs et budget |

<table>
  <tr>
    <td width="50%"><img src="docs/images/banque.jpg" alt="La banque : patrimoine net, indicateurs du mois et répartition"><br><sub><b>Banque</b></sub></td>
    <td width="50%"><img src="docs/images/bibliotheque.jpg" alt="La bibliothèque : dossiers Identité, Logement, Impôts, Travail"><br><sub><b>Bibliothèque</b></sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/ecole.jpg" alt="L'école : la carte des liens entre années, semestres, matières et fiches"><br><sub><b>École</b></sub></td>
    <td><img src="docs/images/hopital.jpg" alt="L'hôpital : pas, sommeil et fréquence cardiaque"><br><sub><b>Hôpital</b></sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/atelier.jpg" alt="L'atelier : des cartes de projets rangées par catégorie"><br><sub><b>Atelier</b></sub></td>
    <td><img src="docs/images/gare.jpg" alt="La gare : la carte du monde et les villes visitées"><br><sub><b>Gare</b></sub></td>
  </tr>
</table>

## Télécharger

Les fichiers sont sur [la page de la dernière version](../../releases/latest).

### Windows

1. Téléchargez `Wealfy-<version>-Setup.exe` et lancez-le.
2. Si Windows affiche un avertissement, cliquez sur « Informations
   complémentaires », puis « Exécuter quand même ». L'application n'est pas
   signée par un certificat payant.

Pour ne rien installer, prenez `Wealfy-<version>-portable.zip`, décompressez-le
et lancez `Wealfy.exe`.

### macOS (puces Apple, M1 et suivantes)

1. Téléchargez `Wealfy-<version>-arm64.dmg` et glissez Wealfy dans Applications.
2. macOS bloque le premier lancement, faute de certificat Apple. Collez ceci dans
   le Terminal, une seule fois :

```bash
xattr -dr com.apple.quarantine /Applications/Wealfy.app
```

Sans Terminal : ouvrez Wealfy, fermez le message, puis **Réglages Système →
Confidentialité et sécurité → Ouvrir quand même**.

### Depuis les sources (Windows, macOS, Linux)

Il faut Python 3.13 ou plus. Sous Linux, ajoutez le paquet système
`gir1.2-webkit2-4.1`.

```bash
git clone https://github.com/thefrip29/Wealfy.git
```

```bash
cd Wealfy
```

```bash
python -m pip install -r requirements.txt
```

```bash
python run.py
```

### Essayer sans ses données

```bash
python run.py --demo
```

La démo a son propre dossier et des données inventées. Sous Windows,
`Essayer la demo.bat` fait la même chose.

## Comment ça fonctionne

1. **On ouvre l'application.** Elle démarre un petit serveur visible de votre
   seule machine (`127.0.0.1`) et l'affiche dans sa propre fenêtre.
2. **On se promène ou on clique.** Le personnage se déplace dans le village ; la
   barre du bas mène aussi directement à chaque bâtiment.
3. **On dépose ses fichiers.** Relevés, papiers et cours sont lus sur la machine,
   puis rangés. Les originaux ne sont pas modifiés.
4. **Tout reste dans un dossier.** Deux bases SQLite et vos documents, dans des
   formats que d'autres logiciels savent ouvrir. Une sauvegarde est prise à
   chaque lancement si quelque chose a changé.

Le tout est écrit en Python (Flask) et en JavaScript sans bibliothèque
d'interface. Le moteur 3D du village est maison.

### Vos données

| Système | Emplacement |
|---|---|
| Windows | `%LOCALAPPDATA%\Patrimoine` |
| macOS | `~/Bibliothèque/Application Support/Wealfy` |
| Linux | `~/.local/share/wealfy` |

Deux fonctions peuvent aller sur Internet, et sont **éteintes par défaut** : les
cours de marché et la lecture de Garmin. La liste exacte des adresses contactées
est dans [SECURITY.md](SECURITY.md).

**À savoir :** les données ne sont pas chiffrées, et l'application n'a pas de mot
de passe. Activez le chiffrement du disque (BitLocker, FileVault) pour les
protéger si l'ordinateur est volé.

## Versions

| Version | Date | Ce qui change |
|---|---|---|
| **2.0.0** | décembre 2026 | Le village : bibliothèque, hôpital, école, atelier et gare autour de la banque. Mode nuit par défaut |
| 1.3.0 | novembre 2026 | Interface en verre, versements du mois, répartition cible |
| 1.2.0 | septembre 2026 | Import des relevés fiabilisé, classement par marchand, frais par produit |
| 1.0.0 | août 2026 | Première version publique |

Le détail est dans [CHANGELOG.md](CHANGELOG.md). La version 2 reprend les données
de la version 1 sans rien convertir.

## Documentation

| | |
|---|---|
| [Installer et utiliser](docs/utilisation.md) | Emplacement des données, options, sauvegardes, construction |
| [Interface](docs/interface.md) | Les écrans, les graphiques, la saisie |
| [Données](docs/donnees.md) | Import de relevés, classement, cours de marché |
| [Architecture](docs/architecture.md) | Structure du code, calculs, modèle de données |
| [Sécurité](SECURITY.md) | Ce qui est protégé, ce qui ne l'est pas, signaler une faille |
| [Contribuer](CONTRIBUTING.md) | Mettre en route, ce qu'un changement doit respecter |
| [Composants tiers](THIRD-PARTY.md) | Police, icônes, cartes et bibliothèques embarquées |

Une question ou un problème : ouvrez une [issue](../../issues), sans jamais y
joindre vos données ni une capture de vos montants. Une faille de sécurité se
signale [en privé](SECURITY.md).

## Licence

[GNU Affero General Public License v3.0](LICENSE). Vous pouvez utiliser, modifier
et redistribuer Wealfy ; une version modifiée proposée en ligne doit publier son
code. Le logiciel est fourni sans garantie.

Copyright (C) 2026 The Wealfy Authors. Les composants tiers gardent leur
[propre licence](THIRD-PARTY.md).
