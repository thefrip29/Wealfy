"""Creer, modifier, ranger, supprimer une fiche : atelier, ecole, gare.

Une seule serie de routes pour toutes les tables declarees : voir
`app/village/fiches.py`.
"""
from flask import jsonify

from ..village import atelier, ecole, fiches, gare                # noqa: F401 - ils declarent leurs tables
from ._blueprint import bp
from ._helpers import body, fail


@bp.errorhandler(fiches.Refus)
def saisie_refusee(exc):
    return fail(str(exc))


def _introuvable():
    return fail("Cet élément n'existe plus.", 404)


@bp.post("/api/fiches/<table>")
def creer_fiche(table):
    if table not in fiches.FICHES:
        return _introuvable()
    return jsonify(fiches.creer(table, body())), 201


@bp.put("/api/fiches/<table>/<identifiant>")
def modifier_fiche(table, identifiant):
    fiche = table in fiches.FICHES and fiches.modifier(table, identifiant, body())
    return jsonify(fiche) if fiche else _introuvable()


@bp.delete("/api/fiches/<table>/<identifiant>")
def supprimer_fiche(table, identifiant):
    jeton = table in fiches.FICHES and fiches.supprimer(table, identifiant)
    return jsonify({"jeton": jeton}) if jeton else _introuvable()


@bp.post("/api/annuler/<jeton>")
def annuler_suppression(jeton):
    return jsonify({"ok": True}) if fiches.annuler(jeton) else fail("Suppression déjà définitive.", 404)


@bp.put("/api/ordre/<table>")
def ranger_fiches(table):
    ids = body().get("ids")
    if table not in fiches.FICHES or not fiches.FICHES[table].rangeable:
        return _introuvable()
    if not isinstance(ids, list) or not ids or len(ids) > 900 or len({str(i) for i in ids}) != len(ids):
        return fail("Ordre invalide.")
    fiches.ranger(table, [str(i) for i in ids])
    return jsonify({"ok": True})
