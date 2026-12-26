"""L'atelier : projets et dossiers."""
from datetime import date

from flask import jsonify, request

from ..village import atelier, dossiers
from ._blueprint import bp
from ._helpers import body, fail


@bp.get("/api/atelier/projets")
def atelier_projets():
    return jsonify(atelier.projets())


@bp.get("/api/atelier/liens/<identifiant>/contenu")
def contenu_du_lien(identifiant):
    trouve = dossiers.contenu(identifiant, request.args.get("sous", ""))
    return jsonify(trouve) if trouve else fail("Lien introuvable.", 404)


@bp.post("/api/atelier/liens/<identifiant>/ouvrir")
def ouvrir_le_lien(identifiant):
    d = body()
    fait = dossiers.ouvrir(identifiant, str(d.get("sous") or ""), bool(d.get("montrer")))
    return jsonify({"fait": fait}) if fait else fail("Lien introuvable.", 404)


@bp.post("/api/seances")
def ajouter_seance():
    return jsonify(atelier.ajouter_seance({"date": date.today().isoformat(), **body()})), 201
