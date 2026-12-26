"""Le village : etat des batiments, documents, sante, reglages."""
import os
import subprocess
import sys

from flask import jsonify, request, send_file

from ..village import agenda, base, documents, ecole, gare, garmin, garmin_connect, lecture, tri
from ._blueprint import bp
from ._helpers import as_date, as_float, body, fail

# Seuls ces formats s'affichent dans la page. Tout le reste se telecharge : un
# document ne doit jamais pouvoir s'executer avec les droits de l'application.
AFFICHABLES = {"pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg",
               "jpeg": "image/jpeg", "webp": "image/webp", "bmp": "image/bmp",
               "txt": "text/plain; charset=utf-8", "md": "text/plain; charset=utf-8",
               "csv": "text/plain; charset=utf-8"}
SAISONS = ("auto", "printemps", "ete", "automne", "hiver")


# --- etat et reglages -------------------------------------------------------

@bp.get("/api/village")
def etat_village():
    """Ce que les batiments affichent de l'exterieur. Ne cree rien sur le disque."""
    etat = {"documents": {"sante": 0, "bibliotheque": 0, "ecole": 0},
            "a_verifier": {"sante": 0, "bibliotheque": 0, "ecole": 0},
            "ecole": {"cartes": 0, "examen": None},
            "gare": {"voyage": None}}
    if base.existe():
        for r in base.lire(
                "SELECT espace, COUNT(*) AS n, SUM(verifie = 0 AND confiance < ?) AS v "
                "FROM documents WHERE supprime = 0 GROUP BY espace", (tri.SEUIL_SUR,)):
            etat["documents"][r["espace"]] = r["n"]
            etat["a_verifier"][r["espace"]] = r["v"]
        etat["ecole"], etat["gare"] = ecole.reclame(), gare.reclame()
    etat.update({cle: base.reglage(cle) for cle in base.REGLAGES})
    return jsonify(etat)


@bp.put("/api/village/reglages")
def regler_village():
    d = body()
    if "accueil" in d:
        if d["accueil"] not in ("village", "classique"):
            return fail("Accueil inconnu.")
        base.poser_reglage("accueil", d["accueil"])
    if "saison" in d:
        if d["saison"] not in SAISONS:
            return fail("Saison inconnue.")
        base.poser_reglage("saison", d["saison"])
    if isinstance(d.get("personnage"), dict):
        p = {**base.REGLAGES["personnage"]}
        p["nom"] = str(d["personnage"].get("nom") or "").strip()[:24]
        for cle in ("tenue", "peau", "cheveux"):
            p[cle] = max(0, min(11, int(as_float(d["personnage"].get(cle), 0))))
        base.poser_reglage("personnage", p)
    return jsonify({cle: base.reglage(cle) for cle in base.REGLAGES})


# --- documents --------------------------------------------------------------

def _espace(valeur):
    return valeur if valeur in documents.ESPACES else "bibliotheque"


@bp.get("/api/documents")
def lister_documents():
    espace = _espace(request.args.get("espace"))
    comptes = documents.compte_par_type(espace)
    return jsonify({
        "documents": documents.liste(espace, request.args.get("q", ""), request.args.get("type")),
        "types": [{"type": t, "libelle": v[1], "pluriel": v[2], "nombre": comptes.get(t, 0)}
                  for t, v in tri.TYPES.items() if v[0] == espace],
        "tous_types": [{"type": t, "libelle": v[1], "espace": v[0]} for t, v in tri.TYPES.items()],
        "corbeille": len(documents.corbeille()),
        "ocr": lecture.ocr_disponible(),
    })


@bp.post("/api/documents")
def deposer_document():
    fichier = request.files.get("fichier")
    if not fichier:
        return fail("Aucun fichier reçu.")
    donnees = fichier.stream.read(documents.TAILLE_MAX + 1)
    doc, statut = documents.ajouter(fichier.filename, donnees, _espace(request.form.get("espace")))
    matiere = str(request.form.get("matiere") or "").strip()
    if matiere and doc["espace"] == "ecole" and not doc["themes"]:
        doc = documents.modifier(doc["id"], {"themes": [matiere]})
    # Lache sur un dossier precis : c'est l'utilisateur qui a trie.
    if request.form.get("type") in tri.TYPES and statut == "ajoute":
        doc = documents.modifier(doc["id"], {"type": request.form["type"]})
    return jsonify({"document": doc, "statut": statut}), 201 if statut == "ajoute" else 200


@bp.get("/api/documents/<identifiant>")
def lire_document(identifiant):
    doc = documents.un(identifiant)
    if not doc:
        return fail("Document introuvable.", 404)
    doc["voisins"] = documents.voisins(doc) if not doc["supprime"] else []
    doc["affichable"] = doc["extension"] in AFFICHABLES
    doc["extrait"] = doc.pop("texte")[:4000]
    return jsonify(doc)


@bp.put("/api/documents/<identifiant>")
def modifier_document(identifiant):
    d = body()
    for cle in ("date_document", "echeance"):
        if cle in d:
            if d[cle] and not as_date(d[cle]):
                return fail("Date invalide.")
            d[cle] = as_date(d[cle])
    doc = documents.modifier(identifiant, d)
    return jsonify(doc) if doc else fail("Document introuvable.", 404)


@bp.delete("/api/documents/<identifiant>")
def supprimer_document(identifiant):
    if not documents.supprimer(identifiant):
        return fail("Document introuvable.", 404)
    return jsonify({"ok": True})


@bp.post("/api/documents/<identifiant>/restaurer")
def restaurer_document(identifiant):
    doc = documents.restaurer(identifiant)
    return jsonify(doc) if doc else fail("Document introuvable.", 404)


@bp.get("/api/documents/<identifiant>/fichier")
def fichier_document(identifiant):
    doc = documents.un(identifiant)
    if not doc or not os.path.exists(documents.absolu(doc)):
        return fail("Fichier introuvable.", 404)
    mime = AFFICHABLES.get(doc["extension"])
    reponse = send_file(documents.absolu(doc), mimetype=mime or "application/octet-stream",
                        as_attachment=mime is None or request.args.get("telecharger") == "1",
                        download_name=doc["nom_original"], max_age=0)
    reponse.headers["X-Content-Type-Options"] = "nosniff"
    return reponse


@bp.get("/api/corbeille")
def lister_corbeille():
    return jsonify(documents.corbeille())


@bp.delete("/api/corbeille")
def vider_corbeille():
    return jsonify({"supprimes": documents.vider_corbeille()})


@bp.get("/api/graphe")
def graphe_documents():
    return jsonify(documents.graphe(_espace(request.args.get("espace"))))


def _ouvrir(chemin):
    """Confie un dossier ou un fichier au systeme. Rend un refus, ou None.

    Les extensions acceptees au depot ne comptent aucun programme ni aucun
    format a macros : rien ici ne peut s'executer.
    """
    try:
        if sys.platform == "win32":
            os.startfile(chemin)                  # noqa: S606 - chemin maitrise
        else:
            subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", chemin])
    except OSError as exc:
        return fail(f"Ouverture impossible : {exc}")
    return None


@bp.post("/api/documents/ouvrir-dossier")
def ouvrir_dossier_documents():
    dossier = documents.dossier_documents()
    return _ouvrir(dossier) or jsonify({"dossier": dossier})


@bp.post("/api/documents/<identifiant>/ouvrir")
def ouvrir_document(identifiant):
    doc = documents.un(identifiant)
    if not doc or not os.path.exists(documents.absolu(doc)):
        return fail("Fichier introuvable.", 404)
    return _ouvrir(documents.absolu(doc)) or jsonify({"ok": True})


# --- sante ------------------------------------------------------------------

@bp.get("/api/rendez-vous")
def lister_rendez_vous():
    return jsonify(agenda.liste())


@bp.post("/api/rendez-vous")
def ajouter_rendez_vous():
    d = body()
    jour, heure = as_date(d.get("date")), str(d.get("heure") or "00:00")
    titre = str(d.get("titre") or "").strip()
    if not jour or not titre:
        return fail("Indiquez au moins une date et un titre.")
    try:
        h, m = (int(x) for x in heure.split(":"))
        if not (0 <= h < 24 and 0 <= m < 60):
            raise ValueError
    except ValueError:
        return fail("Heure invalide. Format attendu : 14:30.")
    identifiant = agenda.ajouter(f"{jour}T{h:02d}:{m:02d}", titre,
                                 str(d.get("lieu") or "").strip(), str(d.get("note") or "").strip())
    return jsonify({"id": identifiant}), 201


@bp.delete("/api/rendez-vous/<identifiant>")
def supprimer_rendez_vous(identifiant):
    if not agenda.supprimer(identifiant):
        return fail("Rendez-vous introuvable.", 404)
    return jsonify({"ok": True})


@bp.post("/api/rendez-vous/import")
def importer_rendez_vous():
    fichier = request.files.get("fichier")
    if not fichier:
        return fail("Aucun fichier reçu.")
    nombre = agenda.importer(fichier.stream.read(20_000_000).decode("utf-8-sig", "replace"))
    if not nombre:
        return fail("Aucun rendez-vous trouvé dans ce fichier.")
    return jsonify({"importes": nombre})


@bp.get("/api/mesures")
def lister_mesures():
    jours = max(7, min(3660, int(as_float(request.args.get("jours"), 90))))
    return jsonify({**garmin.series(jours), "garmin": garmin_connect.etat(),
                    "cles": [{"cle": k, "libelle": v[0], "unite": v[1]} for k, v in garmin.MESURES.items()]})


@bp.post("/api/mesures")
def ajouter_mesure():
    d = body()
    jour, valeur = as_date(d.get("date")), as_float(d.get("valeur"))
    if not jour or valeur is None or d.get("cle") not in garmin.MESURES:
        return fail("Indiquez une date, une mesure et une valeur.")
    base.ecrire("INSERT OR REPLACE INTO mesures(date, cle, valeur, source) VALUES (?,?,?,'saisie')",
                (jour, d["cle"], valeur))
    return jsonify({"ok": True}), 201


@bp.errorhandler(garmin_connect.Echec)
def garmin_en_echec(exc):
    return fail(str(exc))


@bp.put("/api/garmin")
def connecter_garmin():
    garmin_connect.connecter(body().get("cle"))
    return jsonify(garmin_connect.etat())


@bp.delete("/api/garmin")
def deconnecter_garmin():
    garmin_connect.deconnecter()
    return jsonify(garmin_connect.etat())


@bp.post("/api/garmin/lire")
def lire_garmin():
    return jsonify(garmin_connect.synchroniser())


@bp.post("/api/mesures/garmin")
def importer_garmin():
    fichier = request.files.get("fichier")
    if not fichier:
        return fail("Aucun fichier reçu.")
    try:
        return jsonify(garmin.importer(fichier.filename or "", fichier.stream))
    except ValueError as exc:
        return fail(str(exc))
