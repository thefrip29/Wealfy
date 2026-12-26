"""L'atelier et l'ecole : projets, revisions, notes."""
import io
import os
import sys
import tempfile
import unittest
from datetime import date, timedelta
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
from app.village import documents, ecole, fsrs  # noqa: E402

JOUR = date.today()


def dans(n):
    return (JOUR + timedelta(days=n)).isoformat()


class TestFsrs(unittest.TestCase):
    def test_la_stabilite_est_le_delai_a_90_pour_cent(self):
        for s in (0.5, 3, 40, 700):
            self.assertAlmostEqual(fsrs.souvenir(s, s), 0.9, places=9)
        self.assertEqual(fsrs.intervalle(12, 0.9), 12)

    def test_viser_plus_haut_rapproche_les_revisions(self):
        self.assertLess(fsrs.intervalle(30, 0.95), fsrs.intervalle(30, 0.9))
        self.assertGreater(fsrs.intervalle(30, 0.8), fsrs.intervalle(30, 0.9))

    def test_le_souvenir_ne_fait_que_baisser(self):
        valeurs = [fsrs.souvenir(5, j) for j in range(100)]
        self.assertEqual(valeurs, sorted(valeurs, reverse=True))
        self.assertEqual(valeurs[0], 1)

    def test_une_meilleure_reponse_eloigne_plus(self):
        for depart in (None, 8.0):
            s = [fsrs.repondre(depart, 5.0, 8, r)[0] for r in (1, 2, 3, 4)]
            self.assertEqual(s, sorted(s))
            self.assertEqual(len(set(s)), 4)

    def test_oublier_raccourcit_reussir_allonge(self):
        self.assertLess(fsrs.repondre(20, 5, 20, 1)[0], 20)
        self.assertGreater(fsrs.repondre(20, 5, 20, 2)[0], 20)

    def test_la_difficulte_reste_entre_1_et_10(self):
        s, d = None, None
        for _ in range(60):
            s, d = fsrs.repondre(s, d, 1, 1)
        self.assertLessEqual(d, 10)
        for _ in range(60):
            s, d = fsrs.repondre(s, d, 5, 4)
        self.assertGreaterEqual(d, 1)
        self.assertLessEqual(fsrs.intervalle(s), fsrs.INTERVALLE_MAX)

    def test_premiere_reponse(self):
        self.assertEqual(fsrs.repondre(None, None, 0, 3)[0], 2.3065)
        self.assertAlmostEqual(fsrs.repondre(None, None, 0, 1)[1], 6.4133)


class CasVillage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.app = create_app(os.path.join(self.tmp.name, "patrimoine.db"))
        self.client = self.app.test_client()

    def appel(self, methode, url, corps=None, attendu=None):
        r = getattr(self.client, methode)(url, json=corps)
        self.addCleanup(r.close)
        if attendu:
            self.assertEqual(r.status_code, attendu, r.get_json())
        else:
            self.assertLess(r.status_code, 300, r.get_json(silent=True))
        return r.get_json(silent=True)

    def lire(self, url):
        return self.appel("get", url)

    def creer(self, table, **champs):
        return self.appel("post", f"/api/fiches/{table}", champs, 201)

    def supprimer(self, table, fiche):
        return self.appel("delete", f"/api/fiches/{table}/{fiche['id']}")["jeton"]


class TestFiches(CasVillage):
    def test_saisies_refusees(self):
        for table, corps in (("projets", {}), ("projets", {"nom": "  "}), ("projet_liens", {"projet_id": "absent", "cible": "https://a.fr"}),
                             ("projets", {"nom": "x", "statut": "perdu"}), ("ressources", {"titre": "x", "lien": "javascript:alert(1)"}),
                             ("examens", {"titre": "x"})):
            with self.subTest(table=table, corps=corps):
                self.assertIn("error", self.appel("post", f"/api/fiches/{table}", corps, 400))

    def test_table_et_colonnes_inconnues(self):
        self.appel("post", "/api/fiches/documents", {"titre": "x"}, 404)
        self.appel("post", "/api/fiches/reglages", {"cle": "x"}, 404)
        p = self.creer("projets", nom="A", cree_le="1900-01-01", id="pirate")
        self.assertNotEqual(p["id"], "pirate")
        self.assertEqual(p["cree_le"], JOUR.isoformat())

    def test_supprimer_un_projet_puis_annuler(self):
        p = self.creer("projets", nom="Vélo", resume="Deux roues.")
        self.creer("projet_liens", projet_id=p["id"], cible="https://exemple.fr/velo")
        jeton = self.supprimer("projets", p)
        self.assertEqual(self.lire("/api/atelier/projets"), [])
        self.appel("post", f"/api/annuler/{jeton}")
        projet = self.lire("/api/atelier/projets")[0]
        self.assertEqual((projet["nom"], projet["liens"][0]["genre"]), ("Vélo", "web"))
        self.appel("post", f"/api/annuler/{jeton}", attendu=404)

    def test_ranger(self):
        ids = [self.creer("projets", nom=n)["id"] for n in "abc"]
        self.appel("put", "/api/ordre/projets", {"ids": ids[::-1]})
        self.assertEqual([p["nom"] for p in self.lire("/api/atelier/projets")], ["c", "b", "a"])
        self.appel("put", "/api/ordre/projets", {"ids": ["absent"]}, 400)
        self.appel("put", "/api/ordre/projets", {"ids": [ids[0], ids[0]]}, 400)


class TestAtelier(CasVillage):
    def projet(self, *fichiers, **champs):
        p = self.creer("projets", nom="P", **champs)
        dossier = tempfile.mkdtemp(dir=self.tmp.name)
        for nom in fichiers:
            chemin = os.path.join(dossier, nom)
            os.makedirs(os.path.dirname(chemin), exist_ok=True)
            with open(chemin, "w", encoding="utf-8") as fh:
                fh.write("x")
        self.creer("projet_liens", projet_id=p["id"], cible=dossier)
        return next(x for x in self.lire("/api/atelier/projets") if x["id"] == p["id"])

    def test_un_projet_sans_superflu(self):
        self.assertEqual(set(self.projet()), {"id", "nom", "resume", "categorie", "statut", "liens"})

    def test_la_categorie_vient_des_fichiers(self):
        self.assertEqual(self.projet("CAO/bras.SLDASM", "photo.jpg", "note.py")["categorie"], "mecanique")
        self.assertEqual(self.projet("lampe.3mf")["categorie"], "impression")
        self.assertEqual(self.projet("app.py", "node_modules/x.sldasm")["categorie"], "logiciel")
        self.assertEqual(self.projet("lisez-moi.txt")["categorie"], "")

    def test_un_depot_git_est_un_logiciel(self):
        p = self.creer("projets", nom="Site")
        self.creer("projet_liens", projet_id=p["id"], cible="https://github.com/exemple/site")
        self.assertEqual(self.lire("/api/atelier/projets")[0]["categorie"], "logiciel")

    def test_la_categorie_choisie_reste(self):
        self.assertEqual(self.projet("lampe.3mf", categorie="electronique")["categorie"], "electronique")
        self.appel("post", "/api/fiches/projets", {"nom": "x", "categorie": "cuisine"}, 400)

    def test_ni_etapes_ni_habitudes(self):
        for table in ("taches", "habitudes", "objectifs"):
            self.appel("post", f"/api/fiches/{table}", {"nom": "x", "titre": "x"}, 404)


class TestRayons(CasVillage):
    def test_le_titre_dit_le_rayon(self):
        for titre, attendu in (("Chapitre 3 : flux", "cours"), ("Sujet d'examen, juin 2021", "examens"), ("Compte rendu de TP", "tp"),
                               ("Algèbre, assignment 2", "devoirs"), ("Fiche de révision", "fiches"), ("Synthèse des labs", "fiches"),
                               ("Guided Lab capteurs", "tp"), ("Exercice 1 : notes", "devoirs"), ("Collaboration", "cours")):
            self.assertEqual(documents.rayon({"titre": titre, "rayon": ""}), attendu, titre)

    def test_un_choix_l_emporte_et_se_verifie(self):
        r = self.client.post("/api/documents", data={"fichier": (io.BytesIO(b"texte"), "TP 1.txt"), "espace": "ecole"})
        doc = r.get_json()["document"]
        self.assertEqual(self.lire("/api/ecole/savoir")["elements"][0]["rayon"], "tp")
        self.appel("put", f"/api/documents/{doc['id']}", {"rayon": "cours"})
        self.assertEqual(self.lire("/api/ecole/savoir")["elements"][0]["rayon"], "cours")
        self.appel("put", f"/api/documents/{doc['id']}", {"rayon": "x"}, 400)

    def test_lache_sur_un_dossier_il_y_reste(self):
        r = self.client.post("/api/documents", data={"fichier": (io.BytesIO(b"rien de lisible"), "a.txt"), "espace": "sante", "type": "imagerie"})
        doc = r.get_json()["document"]
        self.assertEqual((doc["type"], doc["a_verifier"]), ("imagerie", False))


class TestEcole(CasVillage):
    def cartes(self):
        return {c["recto"]: c for c in self.lire("/api/ecole/cartes")}

    def test_une_note_fabrique_ses_cartes(self):
        texte = "# Titre\n- Capitale de l'Italie :: Rome\nrien ici\n```\ncode :: ignore\n```\nstd::vector\n2 + 2 :: 4"
        n = self.creer("notes", titre="Géo", texte=texte)
        self.assertEqual(set(self.cartes()), {"Capitale de l'Italie", "2 + 2"})
        rome = self.cartes()["Capitale de l'Italie"]
        self.appel("post", f"/api/ecole/revision/{rome['id']}", {"reponse": 3})
        self.appel("put", f"/api/fiches/notes/{n['id']}", {"texte": "La capitale italienne :: Rome\n2 + 2 :: quatre"})
        apres = self.cartes()
        self.assertEqual(apres["La capitale italienne"]["id"], rome["id"])
        self.assertIsNotNone(apres["La capitale italienne"]["due"])
        self.assertEqual(apres["2 + 2"]["verso"], "quatre")

    def test_la_note_est_aussi_un_fichier(self):
        m = self.creer("matieres", nom="Droit : civil")
        n = self.creer("notes", titre="Contrats", texte="Voir [[Obligations]]", matiere_id=m["id"])
        racine = os.path.join(self.tmp.name, "village", "documents", "École")
        chemin = os.path.join(racine, "Droit civil", "Contrats.md")
        with open(chemin, encoding="utf-8") as fh:
            self.assertIn("[[Obligations]]", fh.read())
        self.appel("put", f"/api/fiches/matieres/{m['id']}", {"nom": "Droit privé"})
        self.assertFalse(os.path.exists(chemin))
        self.assertTrue(os.path.exists(os.path.join(racine, "Droit privé", "Contrats.md")))
        jeton = self.supprimer("notes", n)
        self.assertFalse(os.path.exists(os.path.join(racine, "Droit privé", "Contrats.md")))
        self.appel("post", f"/api/annuler/{jeton}")
        self.assertTrue(os.path.exists(os.path.join(racine, "Droit privé", "Contrats.md")))
        self.supprimer("matieres", m)
        self.assertTrue(os.path.exists(os.path.join(racine, "Sans matière", "Contrats.md")))

    def test_liens_et_retroliens(self):
        a = self.creer("notes", titre="Obligations")
        b = self.creer("notes", titre="Contrats", texte="Suite de [[obligations]] et [[Preuve]]")
        self.assertEqual([x["id"] for x in self.lire(f"/api/ecole/notes/{a['id']}")["citee_par"]], [b["id"]])
        g = self.lire("/api/ecole/graphe")
        self.assertIn({"de": b["id"], "vers": a["id"]}, g["liens"])
        self.assertIn("Preuve", [x["libelle"] for x in g["noeuds"] if x["genre"] == "note"])

    def test_reviser_puis_annuler(self):
        c = self.creer("cartes", recto="q", verso="r")
        file_ = self.lire("/api/ecole/revision")
        self.assertEqual((file_[0]["nouvelle"], file_[0]["delais"]["1"]), (True, 0))
        promis = file_[0]["delais"]["3"]
        self.appel("post", f"/api/ecole/revision/{c['id']}", {"reponse": 3})
        self.assertEqual(self.cartes()["q"]["due"], dans(promis))
        self.assertEqual(self.lire("/api/ecole/revision"), [])
        self.appel("delete", f"/api/ecole/revision/{c['id']}")
        self.assertIsNone(self.cartes()["q"]["due"])
        self.assertEqual(len(self.lire("/api/ecole/revision")), 1)
        self.appel("delete", f"/api/ecole/revision/{c['id']}", attendu=404)
        self.appel("post", f"/api/ecole/revision/{c['id']}", {"reponse": 7}, 400)

    def test_oubliee_elle_revient_aujourd_hui(self):
        c = self.creer("cartes", recto="q", verso="r")
        self.appel("post", f"/api/ecole/revision/{c['id']}", {"reponse": 1})
        self.assertEqual([x["id"] for x in self.lire("/api/ecole/revision")], [c["id"]])

    def test_limite_de_nouvelles(self):
        cartes = [self.creer("cartes", recto=f"q{i}", verso="r") for i in range(4)]
        self.appel("put", "/api/ecole/reglages", {"nouvelles_par_jour": 2})
        self.assertEqual(len(self.lire("/api/ecole/revision")), 2)
        self.appel("post", f"/api/ecole/revision/{cartes[0]['id']}", {"reponse": 3})
        self.assertEqual(self.lire("/api/village")["ecole"]["cartes"], 1)

    def test_les_echeances_se_repartissent(self):
        charges = {dans(20): 9, dans(19): 9, dans(21): 0}
        self.assertEqual(ecole._echeance(20, charges).isoformat(), dans(21))
        self.assertEqual(ecole._echeance(1, {dans(1): 50}).isoformat(), dans(1))

    def test_import_anki_puis_export(self):
        anki = "#separator:tab\n#html:true\n#guid column:1\n#deck column:2\nx1\tGéo\t<b>Rome</b>&nbsp;?\tItalie<br>Europe\nx2\tGéo\tseul"
        r = self.client.post("/api/ecole/cartes/import", data={"fichier": (io.BytesIO(anki.encode()), "a.txt")})
        self.assertEqual(r.get_json(), {"ajoutees": 1})
        self.assertEqual(self.lire("/api/ecole/cartes")[0]["verso"], "Italie\nEurope")
        r = self.client.post("/api/ecole/cartes/import", data={"fichier": (io.BytesIO("un;deux\ntrois;quatre".encode()), "b.csv")})
        self.assertEqual(r.get_json(), {"ajoutees": 2})
        export = self.client.get("/api/ecole/cartes/export").get_data()
        self.assertEqual(self.client.post("/api/ecole/cartes/import", data={"fichier": (io.BytesIO(export), "c.txt")}).status_code, 400)

    def test_moyenne_ponderee_sur_20(self):
        m = self.creer("matieres", nom="Maths")
        self.creer("examens", titre="a", date=dans(-9), coefficient=3, resultat=16, matiere_id=m["id"])
        self.creer("examens", titre="b", date=dans(-5), coefficient=1, resultat=4, bareme=10)
        self.creer("examens", titre="c", date=dans(5))
        self.assertEqual(self.lire("/api/ecole/examens")["moyenne"], 14)
        self.assertEqual(self.lire("/api/ecole/matieres")[0]["moyenne"], 16)
        self.assertEqual(self.lire("/api/village")["ecole"]["examen"]["titre"], "c")

    def test_un_livre_termine_porte_sa_date(self):
        r = self.creer("ressources", titre="Livre", genre="livre", statut="termine")
        self.assertEqual(r["termine_le"], JOUR.isoformat())
        r = self.appel("put", f"/api/fiches/ressources/{r['id']}", {"statut": "en_cours"})
        self.assertIsNone(r["termine_le"])

    def test_statistiques(self):
        c = self.creer("cartes", recto="q", verso="r")
        with mock.patch.object(ecole, "_ecoule", return_value=0):
            self.appel("post", f"/api/ecole/revision/{c['id']}", {"reponse": 3})
        s = self.lire("/api/ecole/jour")["statistiques"]
        self.assertEqual((s["jours"], s["rappel"], s["total"]), ({dans(0): 1}, None, 1))


class TestDossiers(CasVillage):
    def setUp(self):
        super().setUp()
        self.dossier = os.path.join(self.tmp.name, "Projet")
        os.makedirs(os.path.join(self.dossier, "Plans"))
        os.makedirs(os.path.join(self.dossier, "node_modules"))
        for nom in ("lisez.md", ".env", "lancer.bat", os.path.join("Plans", "piece 10.stl"), os.path.join("Plans", "piece 2.stl")):
            with open(os.path.join(self.dossier, nom), "w") as fh:
                fh.write("x")
        self.projet = self.creer("projets", nom="Pièce", resume="Une pièce.")
        self.lien = self.creer("projet_liens", projet_id=self.projet["id"], cible=f'"{self.dossier}"')

    def contenu(self, sous=""):
        return [x["nom"] for x in self.lire(f"/api/atelier/liens/{self.lien['id']}/contenu?sous={sous}")["entrees"]]

    def test_arborescence_sans_secrets_ni_dependances(self):
        self.assertEqual(self.contenu(), ["Plans", "lancer.bat", "lisez.md"])
        self.assertEqual(self.contenu("Plans"), ["piece 2.stl", "piece 10.stl"])
        lien = self.lire("/api/atelier/projets")[0]["liens"][0]
        self.assertEqual((lien["genre"], lien["nom_affiche"], lien["absent"]), ("dossier", "Projet", False))

    def test_on_ne_sort_pas_du_dossier(self):
        for sous in ("..", "Plans/../..", ".env", "C:/Windows", "/etc"):
            self.appel("get", f"/api/atelier/liens/{self.lien['id']}/contenu?sous={sous}", attendu=400)
            self.appel("post", f"/api/atelier/liens/{self.lien['id']}/ouvrir", {"sous": sous}, 400)

    def test_un_programme_est_montre_jamais_lance(self):
        from app.village import dossiers
        with mock.patch.object(dossiers.os, "startfile", create=True) as lancer, \
                mock.patch.object(dossiers.subprocess, "Popen") as montrer:
            url = f"/api/atelier/liens/{self.lien['id']}/ouvrir"
            self.assertEqual(self.appel("post", url, {"sous": "lancer.bat"})["fait"], "montre")
            lancer.assert_not_called()
            montrer.reset_mock()
            self.assertEqual(self.appel("post", url, {"sous": "lisez.md"})["fait"], "ouvert")
            self.assertEqual(lancer.call_count + montrer.call_count, 1)

    def test_cibles_refusees(self):
        for cible in ("", "Projet", "javascript:alert(1)"):
            self.appel("post", "/api/fiches/projet_liens", {"projet_id": self.projet["id"], "cible": cible}, 400)
        web = self.creer("projet_liens", projet_id=self.projet["id"], cible="https://exemple.fr/")
        self.appel("get", f"/api/atelier/liens/{web['id']}/contenu", attendu=404)

    def test_une_base_d_avant_recoit_la_colonne(self):
        import sqlite3
        con = sqlite3.connect(os.path.join(self.tmp.name, "village", "vie.db"))
        con.execute("ALTER TABLE projets DROP COLUMN resume")
        con.commit()
        con.close()
        self.assertEqual(self.lire("/api/atelier/projets")[0]["resume"], "")


class TestSavoir(CasVillage):
    def deposer(self, nom, texte, matiere):
        r = self.client.post("/api/documents", data={"espace": "ecole", "matiere": matiere,
                                                     "fichier": (io.BytesIO(texte.encode()), nom)})
        self.addCleanup(r.close)
        return r.get_json()["document"]

    def savoir(self, q=""):
        return [(x["genre"], x["titre"]) for x in self.appel("get", "/api/ecole/savoir?q=" + q)["elements"]]

    def test_fiches_et_supports_se_rangent_ensemble(self):
        m = self.creer("matieres", nom="Chimie")
        self.creer("notes", titre="Mes acides", texte="Le pH mesure l'acidité.", matiere_id=m["id"])
        for n in (10, 2):
            # Meme une ordonnance d'exemple, deposee dans un cours, est un support.
            doc = self.deposer(f"Chapitre_{n}.txt", f"Ordonnance, posologie, comprimés. Partie {n}.", "Chimie")
            self.assertEqual((doc["espace"], doc["type"], doc["themes"], doc["a_verifier"]), ("ecole", "cours", ["Chimie"], False))
        self.assertEqual(self.savoir(), [("fiche", "Mes acides"), ("support", "Chapitre 2"), ("support", "Chapitre 10")])
        self.assertEqual(self.lire("/api/documents?espace=bibliotheque")["documents"], [])

    def test_chercher_dans_le_contenu(self):
        self.deposer("Cours.txt", "Introduction\nLa mitochondrie produit l'énergie\nFin", "")
        self.creer("notes", titre="Énergie", texte="Rien d'autre.")
        self.assertEqual(self.savoir("energie"), [("fiche", "Énergie"), ("support", "Cours")])
        trouve = self.lire("/api/ecole/savoir?q=MITOCHONDRIE")["elements"][0]
        self.assertTrue(trouve["passage"].startswith("La mitochondrie produit"))
        self.assertEqual(self.savoir("absent"), [])

    def test_renommer_une_matiere_garde_ses_supports(self):
        m = self.creer("matieres", nom="Chimie")
        self.deposer("Cours.txt", "Les atomes", "Chimie")
        self.appel("put", f"/api/fiches/matieres/{m['id']}", {"nom": "Chimie organique"})
        self.assertEqual(self.lire("/api/ecole/savoir")["elements"][0]["matiere_id"], m["id"])


class TestSemestres(CasVillage):
    def semestre(self, nom, debut, fin):
        return self.creer("semestres", nom=nom, debut=debut, fin=fin)

    def test_l_annee_scolaire_vient_du_debut(self):
        for nom, debut, fin in (("Automne", "2030-08-28", "2031-01-31"), ("Printemps", "2031-02-01", "2031-07-05"),
                                ("Suivant", "2031-09-01", "2032-01-31")):
            self.semestre(nom, debut, fin)
        self.assertEqual([(s["nom"], s["annee"]) for s in self.lire("/api/ecole/savoir")["semestres"]],
                         [("Suivant", "2031-2032"), ("Printemps", "2030-2031"), ("Automne", "2030-2031")])
        self.appel("post", "/api/fiches/semestres", {"nom": "X", "debut": "2031-02-01", "fin": "2030-02-01"}, 400)

    def test_la_carte_des_liens_par_annee(self):
        a, b = self.semestre("Automne", "2030-09-01", "2031-01-31"), self.semestre("Suivant", "2031-09-01", "2032-01-31")
        self.creer("matieres", nom="Chimie", semestre_id=a["id"])
        m = self.creer("matieres", nom="Droit", semestre_id=b["id"])
        self.creer("notes", titre="Contrats", matiere_id=m["id"], texte="Voir [[Bilan]].")
        self.creer("notes", titre="Bilan", semestre_id=a["id"])
        r = self.client.post("/api/documents", data={"espace": "ecole", "matiere": "Chimie",
                                                     "fichier": (io.BytesIO(b"Les atomes"), "Cours.txt")})
        self.addCleanup(r.close)

        def noms(annee=""):
            return {n["libelle"] for n in self.lire("/api/ecole/graphe?annee=" + annee)["noeuds"]}
        self.assertEqual(noms(), {"2030-2031", "2031-2032", "Automne", "Suivant", "Chimie", "Droit", "Contrats", "Bilan"})
        self.assertEqual(noms("2030-2031"), {"2030-2031", "Automne", "Chimie", "Bilan", "Cours"})
        self.assertEqual(noms("2031-2032"), {"2031-2032", "Suivant", "Droit", "Contrats"})

    def test_supprimer_un_semestre_garde_ses_cours(self):
        s = self.semestre("Automne", "2030-09-01", "2031-01-31")
        m = self.creer("matieres", nom="Chimie", semestre_id=s["id"])
        self.creer("notes", titre="Bilan", semestre_id=s["id"])
        jeton = self.supprimer("semestres", s)
        self.assertIsNone(self.lire("/api/ecole/matieres")[0]["semestre_id"])
        self.assertEqual(len(self.lire("/api/ecole/notes")), 1)
        if jeton:
            self.appel("post", f"/api/annuler/{jeton}")
            self.assertEqual(self.lire("/api/ecole/matieres")[0]["semestre_id"], s["id"])


class TestDemo(CasVillage):
    def test_la_demo_se_complete_sans_se_doubler(self):
        from app.village import demo_projets
        with self.app.app_context():
            self.assertTrue(demo_projets.installer())
            self.assertFalse(demo_projets.installer())
        self.assertEqual(len(self.lire("/api/atelier/projets")), 5)
        s = self.lire("/api/ecole/jour")["statistiques"]
        self.assertTrue(0.7 < s["rappel"] <= 1)
        self.assertEqual(self.lire("/api/village")["ecole"]["examen"]["titre"], "Partiel de biologie")

    def test_saison(self):
        self.assertEqual(self.lire("/api/village")["saison"], "auto")
        self.assertEqual(self.appel("put", "/api/village/reglages", {"saison": "hiver"})["saison"], "hiver")
        self.appel("put", "/api/village/reglages", {"saison": "mousson"}, 400)


if __name__ == "__main__":
    unittest.main()
