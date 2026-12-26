"""La gare : lire les voyages. Les ecritures passent par `/api/fiches`."""
from flask import jsonify, request

from ..village import gare
from ._blueprint import bp
from ._helpers import fail


@bp.get("/api/gare/voyages")
def gare_voyages():
    return jsonify(gare.voyages())


@bp.get("/api/gare/voyages/<identifiant>")
def gare_voyage(identifiant):
    voyage = gare.un(identifiant)
    return jsonify(voyage) if voyage else fail("Voyage introuvable.", 404)


@bp.route("/api/gare/voyages/<identifiant>/documents/<document>", methods=["PUT", "DELETE"])
def gare_citer(identifiant, document):
    if not gare.citer(identifiant, document, request.method == "PUT"):
        return fail("Voyage ou document introuvable.", 404)
    return jsonify({"ok": True})
