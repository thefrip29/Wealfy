"""L'ecole : cours, notes, cartes de revision, examens."""
from flask import Response, jsonify, request

from ..village import base, ecole
from ._blueprint import bp
from ._helpers import as_float, as_int, body, fail

TAILLE_IMPORT = 10_000_000


@bp.get("/api/ecole/jour")
def ecole_du_jour():
    return jsonify(ecole.du_jour())


@bp.get("/api/ecole/savoir")
def ecole_savoir():
    return jsonify(ecole.savoir(request.args.get("q", "")))


@bp.get("/api/ecole/matieres")
def ecole_matieres():
    return jsonify(ecole.matieres())


@bp.get("/api/ecole/semestres")
def ecole_semestres():
    return jsonify(ecole.semestres())


@bp.get("/api/ecole/ressources")
def ecole_ressources():
    return jsonify(ecole.avec_matiere("ressources", "ORDER BY x.position"))


@bp.get("/api/ecole/notes")
def ecole_notes():
    return jsonify(ecole.notes(request.args.get("q", "")))


@bp.get("/api/ecole/notes/<identifiant>")
def ecole_note(identifiant):
    note = ecole.note(identifiant)
    return jsonify(note) if note else fail("Note introuvable.", 404)


@bp.get("/api/ecole/graphe")
def ecole_graphe():
    return jsonify(ecole.graphe(request.args.get("annee", "")))


@bp.get("/api/ecole/examens")
def ecole_examens():
    return jsonify({"examens": ecole.examens(), "moyenne": ecole.moyenne()})


@bp.get("/api/ecole/cartes")
def ecole_cartes():
    return jsonify(ecole.avec_matiere("cartes", "ORDER BY x.cree_le DESC, x.rowid DESC"))


@bp.get("/api/ecole/revision")
def ecole_revision():
    return jsonify(ecole.file_de_revision(request.args.get("matiere") or None))


@bp.post("/api/ecole/revision/<identifiant>")
def repondre_carte(identifiant):
    carte = ecole.repondre(identifiant, as_int(body().get("reponse")))
    return jsonify(carte) if carte else fail("Carte introuvable.", 404)


@bp.delete("/api/ecole/revision/<identifiant>")
def annuler_reponse(identifiant):
    carte = ecole.annuler_reponse(identifiant)
    return jsonify(carte) if carte else fail("Rien à annuler.", 404)


@bp.put("/api/ecole/reglages")
def regler_ecole():
    d = body()
    if "nouvelles_par_jour" in d:
        base.poser_reglage("nouvelles_par_jour", max(0, min(200, as_int(d["nouvelles_par_jour"], 15))))
    if "retention" in d:
        base.poser_reglage("retention", max(0.8, min(0.95, as_float(d["retention"], 0.9))))
    return jsonify({c: base.reglage(c) for c in ("nouvelles_par_jour", "retention")})


@bp.post("/api/ecole/cartes/import")
def importer_cartes():
    fichier = request.files.get("fichier")
    if not fichier:
        return fail("Aucun fichier reçu.")
    matiere = request.form.get("matiere") or None
    ajoutees = ecole.importer_cartes(fichier.stream.read(TAILLE_IMPORT).decode("utf-8-sig", "replace"), matiere)
    if not ajoutees:
        return fail("Aucune nouvelle carte dans ce fichier. Deux colonnes sont attendues : question, réponse.")
    return jsonify({"ajoutees": ajoutees})


@bp.get("/api/ecole/cartes/export")
def exporter_cartes():
    return Response(ecole.exporter_cartes(), mimetype="text/plain; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename=cartes-wealfy.txt"})
