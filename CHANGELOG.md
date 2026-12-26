# Historique des versions

Les fichiers de chaque version sont sur [la page des versions](../../releases).

## 2.0.0 (décembre 2026)

**Wealfy devient un village.** L'application s'ouvre sur un village en 3D, et
chaque partie de la vie a son bâtiment. L'interface de la version 1 est devenue
la banque, inchangée.

- **Bibliothèque** : les papiers importants, lus et rangés tout seuls.
- **Hôpital** : documents de santé, rendez-vous et mesures. Lecture de Garmin
  Connect avec une clé personnelle, ou import d'un fichier.
- **École** : cours et fiches par année, semestre et matière, carte des liens,
  cartes de révision (FSRS-6), suivi et examens.
- **Atelier** : une carte par projet, avec son dépôt Git et ses dossiers.
- **Gare** : carte du monde des voyages, étapes, réservations et budget.
- Mode nuit par défaut. Le mode clair reste dans les paramètres.
- Un achat de crypto se saisit aussi en dollars, au taux du jour de l'achat.
- Correction : un relevé LCL dont les dates n'ont pas d'année ne donnait aucune ligne.
- Mode démo, avec des données inventées : `python run.py --demo`.

**Mise à jour depuis la version 1** : rien à convertir. `patrimoine.db` garde
le même format, et le village crée son propre dossier à côté. Pour retrouver
l'ouverture directe sur le patrimoine : Paramètres, Affichage, Accueil,
« Interface d'avant ».

## 1.3.0 (novembre 2026)

- Nouvelle interface en verre clair, avec moins de cadres et de clics.
- Versements du mois saisis dans Patrimoine, sur plusieurs lignes d'un compte.
- Répartition cible, comparée aux versements du mois.
- Import d'un CSV LCL sans en-tête, export des dépenses du mois en PNG.
- Paramètres regroupés en sept rubriques, cours Euronext par Yahoo Finance.
- Windows : un dossier d'application au lieu d'un exe unique, que des antivirus
  bloquaient.

## 1.2.0 (septembre 2026)

- Import des relevés PDF fiabilisé : dates en toutes lettres, solde courant
  reconnu, libellés sur plusieurs lignes.
- Classement des dépenses par marchand, avec un classifieur local.
- Frais rattachés au produit qui les cause, échanges de cryptomonnaies.
- Corrections de calcul : intérêts des livrets, plus-values passées, taux du mois.

## 1.0.0 (août 2026)

- Première version publique : dépenses, patrimoine, prêts et historique, sur
  Windows et macOS, sous licence AGPL-3.0.
