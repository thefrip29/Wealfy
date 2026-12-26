"""Le village : tri, rangement, liens, agenda, montre, et retour en arriere."""
import io
import json
import os
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from datetime import date, timedelta
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
from app.village import agenda, garmin, garmin_connect, lecture, tri  # noqa: E402

ORDONNANCE = """Dr Claire MARTIN
Médecin généraliste
Le 12 mars 2025
ORDONNANCE
Paracétamol 500 mg, 1 comprimé matin et soir pendant 5 jours
Patient né le 04/05/1998
"""
ANALYSE = """Laboratoire Bellevue
Laboratoire d'analyses médicales. Prélèvement du 03/02/2025, à jeun
Hémogramme, valeurs de référence. Glycémie 0,9
Prescripteur : Dr MARTIN
"""
IMPOTS = "Direction générale des finances publiques\nAvis d'impôt sur le revenu\nDate : 01/08/2025"


class TestTri(unittest.TestCase):
    def type_de(self, nom, texte="", **k):
        return tri.classer(nom, texte, **k)[0]

    def test_types_evidents(self):
        self.assertEqual(self.type_de("scan.pdf", ORDONNANCE), "ordonnance")
        self.assertEqual(self.type_de("scan.pdf", ANALYSE), "analyse")
        self.assertEqual(self.type_de("scan.pdf", IMPOTS), "impots")

    def test_le_nom_suffit_quand_le_texte_manque(self):
        self.assertEqual(self.type_de("Quittance_de_loyer_mars.pdf"), "logement")

    def test_un_mot_dans_un_autre_ne_compte_pas(self):
        """« irm » est dans « confirmation », « caf » dans « cafetiere »."""
        self.assertEqual(self.type_de("x.pdf", "confirmation cafetiere affirmer"), "autre")

    def test_sans_indice_on_ne_devine_pas(self):
        type_, confiance = tri.classer("doc.pdf", "bonjour a tous", espace="sante")
        self.assertEqual((type_, confiance), ("sante_autre", 0.0))

    def test_l_endroit_de_depot_ne_decide_pas(self):
        self.assertEqual(self.type_de("scan.pdf", ORDONNANCE, espace="bibliotheque"), "ordonnance")

    def test_une_correction_sert_au_suivant(self):
        texte = "Atelier Gutenberg planches numerotees tirage serigraphie encre papier coton signature artiste "
        self.assertEqual(self.type_de("a.pdf", texte), "autre")
        exemples = [("facture", tri.normaliser(texte + "exemplaire douze"))]
        self.assertEqual(self.type_de("b.pdf", texte + "exemplaire treize", exemples=exemples), "facture")

    def test_dates(self):
        self.assertEqual(tri.dates(ORDONNANCE), ("2025-03-12", None))
        self.assertEqual(tri.dates("Né le 01/02/1990"), (None, None))
        self.assertEqual(tri.dates("Fait le 02/01/2025. Valable jusqu'au 02/01/2035"),
                         ("2025-01-02", "2035-01-02"))
        self.assertEqual(tri.dates("le 31/02/2025"), (None, None))
        self.assertEqual(tri.dates("", "IMG_20250312.jpg")[0], "2025-03-12")

    def test_une_date_future_n_est_pas_celle_du_document(self):
        futur = date.today() + timedelta(days=40)
        self.assertIsNone(tri.dates(f"Reunion {futur:%d/%m/%Y}")[0])

    def test_praticien_et_lieu(self):
        self.assertEqual(tri.praticien("Dr Claire MARTIN Cardiologue"), "Dr Claire Martin")
        self.assertEqual(tri.praticien("Docteur Le Goff"), "Dr Le Goff")
        self.assertEqual(tri.lieu("CENTRE HOSPITALIER DE RENNES"), "Centre Hospitalier de Rennes")
        self.assertEqual(tri.lieu("Laboratoire d'analyses"), "")


class VillageTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.village = os.path.join(self.tmp.name, "village")
        self.app = create_app(os.path.join(self.tmp.name, "patrimoine.db"))
        self.client = self.app.test_client()
        # L'OCR lance PowerShell : lent, et absent des autres systemes.
        patch = mock.patch.object(lecture, "ocr", return_value="")
        patch.start()
        self.addCleanup(patch.stop)

    def deposer(self, nom, contenu, espace="bibliotheque", code=201):
        if isinstance(contenu, str):
            contenu = contenu.encode("utf-8")
        res = self.client.post("/api/documents", data={
            "fichier": (io.BytesIO(contenu), nom), "espace": espace})
        self.assertEqual(res.status_code, code, res.get_data(as_text=True))
        return res.get_json()

    def get(self, url, code=200):
        res = self.client.get(url)
        self.assertEqual(res.status_code, code, res.get_data(as_text=True))
        return res.get_json()

    def put(self, url, d, code=200):
        res = self.client.put(url, json=d)
        self.assertEqual(res.status_code, code, res.get_data(as_text=True))
        return res.get_json()

    def fichiers(self):
        racine = os.path.join(self.village, "documents")
        return sorted(os.path.relpath(os.path.join(d, f), racine).replace(os.sep, "/")
                      for d, _, noms in os.walk(racine) for f in noms)


class TestDocuments(VillageTestCase):
    def test_une_ordonnance_part_a_l_hopital(self):
        doc = self.deposer("scan.txt", ORDONNANCE)["document"]
        self.assertEqual((doc["espace"], doc["type"], doc["emetteur"], doc["date_document"]),
                         ("sante", "ordonnance", "Dr Claire Martin", "2025-03-12"))
        self.assertEqual(self.fichiers(), [
            "Santé/Ordonnances/2025-03-12 Ordonnance — Dr Claire Martin.md",
            "Santé/Ordonnances/2025-03-12 Ordonnance — Dr Claire Martin.txt"])

    def test_fiche_obsidian(self):
        self.deposer("scan.txt", ORDONNANCE)
        with open(os.path.join(self.village, "documents", "Santé", "Ordonnances",
                               "2025-03-12 Ordonnance — Dr Claire Martin.md"), encoding="utf-8") as fh:
            fiche = fh.read()
        self.assertIn("[[Dr Claire Martin]]", fiche)
        self.assertIn("date: 2025-03-12", fiche)

    def test_doublon(self):
        a = self.deposer("a.txt", ORDONNANCE)["document"]
        b = self.deposer("autre nom.txt", ORDONNANCE, code=200)
        self.assertEqual((b["statut"], b["document"]["id"]), ("doublon", a["id"]))

    def test_deux_documents_au_meme_titre_ne_s_ecrasent_pas(self):
        self.deposer("a.txt", ORDONNANCE)
        self.deposer("b.txt", ORDONNANCE + "bis")
        self.assertEqual(len([f for f in self.fichiers() if f.endswith(".txt")]), 2)

    def test_corriger_deplace_le_fichier_et_change_d_espace(self):
        doc = self.deposer("scan.txt", ORDONNANCE)["document"]
        maj = self.put(f"/api/documents/{doc['id']}", {"type": "facture", "titre": "Vélo : été/2025"})
        self.assertEqual(maj["espace"], "bibliotheque")
        self.assertFalse(maj["a_verifier"])
        self.assertEqual(self.fichiers(), ["Bibliothèque/Factures/2025-03-12 Vélo été 2025.md",
                                          "Bibliothèque/Factures/2025-03-12 Vélo été 2025.txt"])
        res = self.client.get(f"/api/documents/{doc['id']}/fichier")
        self.assertEqual(res.data.decode(), ORDONNANCE)
        res.close()

    def test_enregistrer_sans_rien_changer_ne_renomme_pas(self):
        doc = self.deposer("scan.txt", ORDONNANCE)["document"]
        avant = self.fichiers()
        self.put(f"/api/documents/{doc['id']}", {"note": "ok"})
        self.assertEqual(self.fichiers(), avant)

    def test_un_titre_ne_sort_pas_du_dossier(self):
        doc = self.deposer("scan.txt", ORDONNANCE)["document"]
        self.put(f"/api/documents/{doc['id']}", {"titre": "../../../evil", "date_document": None})
        self.assertFalse(os.path.exists(os.path.join(self.tmp.name, "evil.txt")))
        self.assertEqual(len(self.fichiers()), 2)

    def test_corbeille_et_restauration(self):
        doc = self.deposer("scan.txt", ORDONNANCE)["document"]
        avant = self.fichiers()
        self.client.delete(f"/api/documents/{doc['id']}")
        self.assertEqual(self.fichiers(), [])
        self.assertEqual(len(self.get("/api/corbeille")), 1)
        self.client.post(f"/api/documents/{doc['id']}/restaurer")
        self.assertEqual(self.fichiers(), avant)
        self.client.delete(f"/api/documents/{doc['id']}")
        self.assertEqual(self.client.delete("/api/corbeille").get_json(), {"supprimes": 1})
        self.get(f"/api/documents/{doc['id']}", 404)

    def test_redeposer_un_document_supprime_le_restaure(self):
        doc = self.deposer("scan.txt", ORDONNANCE)["document"]
        self.client.delete(f"/api/documents/{doc['id']}")
        self.assertEqual(self.deposer("scan.txt", ORDONNANCE, code=200)["statut"], "restaure")

    def test_recherche_sans_accents_et_dans_le_texte(self):
        self.deposer("scan.txt", ORDONNANCE)
        for q, n in (("paracetamol", 1), ("PARACÉTAMOL martin", 1), ("ibuprofene", 0)):
            self.assertEqual(len(self.get(f"/api/documents?espace=sante&q={q}")["documents"]), n, q)

    def test_formats_refuses(self):
        self.deposer("virus.exe", b"MZ", code=400)
        self.deposer("page.html", b"<script>", code=400)
        self.deposer("vide.pdf", b"", code=400)

    def test_un_pdf_illisible_est_range_quand_meme(self):
        doc = self.deposer("bail.pdf", b"%PDF-1.4 casse")["document"]
        self.assertEqual((doc["type"], doc["lecture"]), ("logement", "aucune"))

    def test_un_docx_se_telecharge_et_ne_s_affiche_pas(self):
        tampon = io.BytesIO()
        with zipfile.ZipFile(tampon, "w") as z:
            z.writestr("word/document.xml", "<w:p>Contrat de travail</w:p><w:p>Employeur</w:p>")
        doc = self.deposer("x.docx", tampon.getvalue())["document"]
        self.assertEqual(doc["type"], "travail")
        res = self.client.get(f"/api/documents/{doc['id']}/fichier")
        self.assertIn("attachment", res.headers["Content-Disposition"])
        self.assertEqual(res.headers["X-Content-Type-Options"], "nosniff")
        res.close()

    def test_diaporama_et_classeur_se_lisent(self):
        def archive(**parties):
            tampon = io.BytesIO()
            with zipfile.ZipFile(tampon, "w") as z:
                for nom, contenu in parties.items():
                    z.writestr(nom.replace("__", "/") + ".xml", contenu)
            return tampon.getvalue()
        diapo = archive(ppt__slides__slide10="<a:p>dixieme</a:p>", ppt__slides__slide2="<a:p>deuxieme &amp; suite</a:p>",
                        ppt__slides___rels__slide2="<a:p>pas lu</a:p>")
        self.assertEqual(lecture._bureautique(diapo, "pptx").split("\n"), ["deuxieme & suite", "", "dixieme", ""])
        classeur = archive(xl__sharedStrings="<si><t>Coefficient</t></si><si><t>Note</t></si>")
        self.assertEqual(lecture._bureautique(classeur, "xlsx").split(), ["Coefficient", "Note"])
        self.assertEqual(lecture._bureautique(b"pas une archive", "xlsx"), "")
        with mock.patch.object(lecture, "XML_MAX", 10):
            self.assertEqual(lecture._bureautique(classeur, "xlsx"), "")
        self.assertEqual(self.deposer("cours.pptx", diapo)["document"]["lecture"], "texte")

    def test_ouvrir_un_document_dans_son_logiciel(self):
        doc = self.deposer("bail.txt", "Bail de location")["document"]
        with mock.patch("app.routes.village.sys.platform", "linux"), \
                mock.patch("app.routes.village.subprocess.Popen") as lancer:
            self.assertEqual(self.client.post(f"/api/documents/{doc['id']}/ouvrir").status_code, 200)
            self.assertEqual(self.client.post("/api/documents/absent/ouvrir").status_code, 404)
        lancer.assert_called_once()
        self.assertTrue(os.path.isfile(lancer.call_args[0][0][1]))

    def test_graphe(self):
        a = self.deposer("a.txt", ORDONNANCE)["document"]
        b = self.deposer("b.txt", ANALYSE)["document"]
        self.assertEqual(b["emetteur"], "Dr Claire Martin")       # « Dr MARTIN » rejoint le connu
        self.put(f"/api/documents/{b['id']}", {"note": f"suite de [[{a['titre']}]] et [[Fatigue]]"})
        g = self.get("/api/graphe?espace=sante")
        liens = {(l["de"], l["vers"]) for l in g["liens"]}
        self.assertIn((b["id"], a["id"]), liens)
        self.assertIn((b["id"], "note:fatigue"), liens)
        connus = {n["id"] for n in g["noeuds"]}
        self.assertTrue(all(x in connus for l in liens for x in l))
        self.assertEqual(self.get(f"/api/documents/{a['id']}")["voisins"][0]["id"], b["id"])


class TestAgenda(VillageTestCase):
    def test_ics(self):
        ics = ("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART;TZID=Europe/Paris:20300312T143000\r\n"
               "SUMMARY:Dr Mar\r\n tin\\, contrôle\r\nBEGIN:VALARM\r\nSUMMARY:Rappel\r\nEND:VALARM\r\nEND:VEVENT\r\n"
               "BEGIN:VEVENT\r\nUID:2\r\nSTATUS:CANCELLED\r\nDTSTART:20300101\r\nEND:VEVENT\r\nEND:VCALENDAR")
        e = agenda.lire_ics(ics)
        self.assertEqual([(x["debut"], x["titre"]) for x in e], [("2030-03-12T14:30", "Dr Martin, contrôle")])
        for _ in range(2):          # reimporter ne double rien
            self.client.post("/api/rendez-vous/import", data={"fichier": (io.BytesIO(ics.encode()), "a.ics")})
        self.assertEqual(len(self.get("/api/rendez-vous")["a_venir"]), 1)

    def test_heure_invalide(self):
        res = self.client.post("/api/rendez-vous", json={"date": "2030-01-01", "titre": "x", "heure": "25:00"})
        self.assertEqual(res.status_code, 400)


class TestGarmin(VillageTestCase):
    def importer(self, nom, donnees):
        return self.client.post("/api/mesures/garmin", data={"fichier": (io.BytesIO(donnees), nom)})

    def test_archive(self):
        tampon = io.BytesIO()
        with zipfile.ZipFile(tampon, "w") as z:
            z.writestr("DI_CONNECT/a/UDSFile.json", json.dumps([
                {"calendarDate": "2025-03-01", "totalSteps": 8000, "restingHeartRate": 55,
                 "allDayStress": {"aggregatorList": [{"type": "TOTAL", "averageStressLevel": 30}]}},
                {"calendarDate": "2025-03-02", "totalSteps": 0, "restingHeartRate": -1}]))
            z.writestr("b/x_sleepData.json", json.dumps([
                {"calendarDate": "2025-03-01", "deepSleepSeconds": 3600, "lightSleepSeconds": 18000,
                 "remSleepSeconds": 5400, "sleepScores": {"overallScore": 81}}]))
            z.writestr("c/summarizedActivities.json", json.dumps([{"summarizedActivitiesExport": [
                {"activityId": 7, "activityType": "running", "beginTimestamp": 1740823200000,
                 "duration": 1800000, "distance": 500000}]}]))
            z.writestr("casse.json", "{")
        self.assertEqual(self.importer("export.zip", tampon.getvalue()).get_json(), {"jours": 1, "activites": 1})
        m = self.get("/api/mesures")
        valeurs = {s["cle"]: s["points"][0]["valeur"] for s in m["series"]}
        self.assertEqual(valeurs, {"pas": 8000, "fc_repos": 55, "stress": 30, "sommeil": 7.5, "score_sommeil": 81})
        self.assertEqual((m["activites"][0]["duree_s"], m["activites"][0]["distance_m"]), (1800, 5000))

    def test_csv(self):
        contenu = "Type d'activité,Date,Titre,Distance,Durée\nCourse,2025-03-01 08:00:00,Canal,\"5,02\",00:30:00\n"
        self.assertEqual(self.importer("Activities.csv", contenu.encode()).get_json()["activites"], 1)
        a = self.get("/api/mesures")["activites"][0]
        self.assertEqual((round(a["distance_m"]), a["duree_s"]), (5020, 1800))

    def test_nombres(self):
        self.assertEqual([garmin._decimal(x) for x in ("5,02", "1,234", "1 234", "--")], [5.02, 1234, 1234, None])

    def test_l_import_n_ecrase_pas_une_saisie(self):
        self.client.post("/api/mesures", json={"date": "2025-03-01", "cle": "pas", "valeur": 1})
        self.importer("a.json", b'{"calendarDate":"2025-03-01","totalSteps":9000}')
        self.assertEqual(self.get("/api/mesures")["series"][0]["points"][0]["valeur"], 1)

    def test_fichier_etranger(self):
        self.assertEqual(self.importer("a.json", b'{"x":1}').status_code, 400)


class TestGarminConnect(VillageTestCase):
    """Garmin est remplace : aucun appel ne sort pendant les tests."""

    def setUp(self):
        super().setUp()
        self.appels = []
        remplace = mock.patch.object(garmin_connect, "_appeler", self.repondre)
        remplace.start()
        self.addCleanup(remplace.stop)

    def repondre(self, chemin, autorisation, params=None, methode="GET"):
        self.appels.append((chemin, autorisation, params))
        if chemin == garmin_connect.JETON:
            if autorisation != "ApiKey bonne":
                raise garmin_connect.Echec("Garmin refuse cette clé.")
            return "jeton"
        jour = date.today().isoformat()
        dernier = (params or {}).get("endDate") == jour
        if "dailysummaries" in chemin:
            return json.dumps({"data": [{
                "calendarDate": jour, "movement": {"steps": {"value": 8000}}, "heartRate": {"restingValue": 52},
                "stress": {"avgLevel": 31}, "calories": {"total": 2400}}] if dernier else []})
        if "dailySleep" in chemin:
            return json.dumps([{"calendarDate": jour, "deepSleepSeconds": 3600, "lightSleepSeconds": 18000,
                                "remSleepSeconds": 5400, "sleepScores": {"overall": {"value": 80}}}] if dernier else [])
        if "maxmet" in chemin:
            return json.dumps([{"generic": {"calendarDate": jour, "vo2MaxPreciseValue": 51.3}, "cycling": None}])
        if "weight" in chemin:
            return json.dumps({"dailyWeightSummaries": [{"summaryDate": jour, "latestWeight": {"weight": 70500.0}}],
                               "previousDateWeight": {"weight": 1}})
        if params["start"]:
            return "[]"
        return json.dumps([{"activityId": n, "activityType": {"typeKey": "running"}, "activityName": "Canal",
                            "startTimeLocal": f"{jour} 07:01:00", "distance": 5000.0, "duration": 1800.0}
                           for n in range(100)])

    def test_connecter_lire_deconnecter(self):
        self.assertEqual(self.client.post("/api/garmin/lire").status_code, 400)
        self.assertEqual(self.client.put("/api/garmin", json={"cle": "fausse"}).status_code, 400)
        self.assertFalse(self.get("/api/mesures")["garmin"]["connecte"])
        self.assertEqual(self.client.put("/api/garmin", json={"cle": " bonne\n"}).status_code, 200)
        r = self.client.post("/api/garmin/lire").get_json()
        self.assertEqual(r, {"jours": 1, "activites": 100})
        m = self.get("/api/mesures")
        self.assertNotIn("bonne", json.dumps(m))
        self.assertEqual({s["cle"]: s["points"][0]["valeur"] for s in m["series"]},
                         {"pas": 8000, "fc_repos": 52, "stress": 31, "calories": 2400, "sommeil": 7.5,
                          "score_sommeil": 80, "vo2max": 51.3, "poids": 70.5})
        self.assertEqual((m["activites"][0]["duree_s"], m["activites"][0]["distance_m"]), (1800, 5000))
        # La cle ne sert qu'a obtenir le jeton, et la suite ne relit que les derniers jours.
        self.assertTrue(all(c == garmin_connect.JETON for c, a, _ in self.appels if "bonne" in a))
        self.appels.clear()
        self.client.post("/api/garmin/lire")
        self.assertEqual(sum("dailysummaries" in c for c, _, _ in self.appels), 1)
        self.client.delete("/api/garmin")
        m = self.get("/api/mesures")
        self.assertFalse(m["garmin"]["connecte"])
        self.assertTrue(m["series"])


class TestRetourEnArriere(VillageTestCase):
    def test_rien_n_est_cree_tant_qu_on_n_entre_pas(self):
        self.client.get("/")
        self.get("/api/village")
        self.get("/api/overview")
        self.assertFalse(os.path.exists(self.village))

    def test_la_base_du_patrimoine_ne_change_pas(self):
        """La version precedente doit retrouver sa base telle quelle."""
        def tables():
            con = sqlite3.connect(os.path.join(self.tmp.name, "patrimoine.db"))
            try:
                return con.execute("SELECT name, sql FROM sqlite_master ORDER BY name").fetchall()
            finally:
                con.close()
        avant = tables()
        self.deposer("scan.txt", ORDONNANCE)
        self.put("/api/village/reglages", {"accueil": "classique"})
        self.assertEqual(tables(), avant)

    def test_l_accueil_classique_est_memorise(self):
        def accueil():
            page = self.client.get("/").get_data(as_text=True)
            return "village" if 'data-lieu="village"' in page else "banque" if 'data-lieu="banque"' in page else None
        self.assertEqual(accueil(), "village")
        self.put("/api/village/reglages", {"accueil": "classique"})
        self.assertEqual(accueil(), "banque")
        self.put("/api/village/reglages", {"accueil": "ailleurs"}, 400)

    def test_les_cours_ne_se_melangent_pas_aux_etudes(self):
        self.assertEqual(tri.classer("Lecture 4.txt", "Lecture 4. Learning outcomes : describe a database.")[0], "cours")
        self.assertEqual(tri.classer("diplome.txt", "Diplôme d'ingénieur. Relevé de notes, université.")[0], "etudes")

    def test_demo(self):
        from app.village import demo
        self.assertTrue(demo.installer(self.app))
        self.assertFalse(demo.installer(self.app))
        types = {d["nom_original"]: d["type"] for e in ("sante", "bibliotheque")
                 for d in self.get(f"/api/documents?espace={e}")["documents"]}
        attendu = {"scan_001.pdf": "ordonnance", "resultats.pdf": "analyse", "IRM genou droit.pdf": "imagerie",
                   "cr-consultation.pdf": "compte_rendu", "carnet.pdf": "vaccin", "certificat.pdf": "certificat",
                   "releve_mutuelle.pdf": "remboursement", "passeport.pdf": "identite", "avis_2026.pdf": "impots",
                   "bail signé.pdf": "logement", "fiche paie.pdf": "travail", "facture velo.pdf": "facture",
                   "attestation habitation.pdf": "assurance", "diplome.pdf": "etudes", "doc_sans_nom.pdf": "autre"}
        try:
            import pypdf  # noqa: F401
        except ImportError:
            self.skipTest("pypdf absent : les PDF ne sont pas lus")
        self.assertEqual({k: types[k] for k in attendu}, attendu)


if __name__ == "__main__":
    unittest.main()
