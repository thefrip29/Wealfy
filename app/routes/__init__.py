"""Routes HTTP, un module par domaine.

Un seul blueprint pour toute l'API : le decoupage sert la lecture du code, pas
l'adressage. Les URL n'ont donc pas bouge, et aucun prefixe n'est ajoute.

    page          la page unique et ses metadonnees
    transactions  depenses, revenus, virements
    assets        actifs (comptes, placements, biens)
    movements     apports, retraits, valorisations
    positions     lignes detenues dans un actif (PEA, cryptos)
    liabilities   prets et dettes
    bank_imports  import de releves bancaires
    analytics     synthese, historique, conseils
    quotes        cours de marche
    settings      parametres et regles de categorisation
    backups       sauvegardes CSV
    exports       images PNG des graphiques
    transfers     virements internes
    subscriptions abonnements et prelevements recurrents
    village       batiments, documents, sante
    fiches        gestes communs a l'atelier, a l'ecole et a la gare
    atelier       projets, dossiers lies
    ecole         cours, notes, cartes de revision, examens
    gare          voyages, etapes, papiers cites

Importer un module suffit a enregistrer ses routes : c'est le decorateur
`@bp.get`/`@bp.post` qui fait le travail, a l'import. D'ou la liste ci-dessous,
sans laquelle les routes n'existeraient tout simplement pas.
"""
from ._blueprint import bp

from . import (                                                  # noqa: F401
    analytics,
    assets,
    atelier,
    backups,
    bank_imports,
    ecole,
    exports,
    fiches,
    gare,
    liabilities,
    movements,
    page,
    positions,
    quotes,
    settings,
    subscriptions,
    transactions,
    transfers,
    village,
)

__all__ = ["bp"]
