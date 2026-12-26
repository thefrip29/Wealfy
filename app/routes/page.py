"""Page unique et metadonnees de demarrage."""
import os
from datetime import date

from flask import jsonify, render_template

from ..db import LIABILITY_TYPES, all_asset_types, get_setting
from ..version import VERSION
from ..village import base as village
from ._blueprint import bp


def en_demo():
    return os.environ.get("WEALFY_DEMO") == "1"


@bp.get("/")
def index():
    # L'accueil est connu du serveur, donc pose dans la page AVANT le premier
    # rendu : le lire ensuite montrerait la banque un instant, puis le village.
    return render_template("index.html", accueil=village.reglage("accueil"),
                           demo=en_demo())


@bp.get("/api/meta")
def meta():
    return jsonify({
        "today": date.today().isoformat(),
        "version": VERSION,
        "demo": en_demo(),
        "asset_types": all_asset_types(),
        "liability_types": LIABILITY_TYPES,
        "categories_depenses": get_setting("categories_depenses"),
        "categories_revenus": get_setting("categories_revenus"),
        "categories_non_depense": get_setting("categories_non_depense"),
        # Sert a distinguer « pas encore configure » de « rien ce mois-ci » :
        # deux situations que le meme zero ne permet pas de separer.
        "categories_charges_fixes": get_setting("categories_charges_fixes") or [],
        "budgets": get_setting("budgets_categories", {}) or {},
        # Le seuil sous lequel l'epargne de precaution est signalee. L'indicateur
        # de la synthese et l'observation le lisent au meme endroit.
        "mois_precaution_cible": float(get_setting("mois_precaution_cible", 4) or 4),
    })
