"""La gare : voyages, etapes, budget, passeport, et la carte embarquee."""
import io
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOUR = date.today()


def dans(n):
    return (JOUR + timedelta(days=n)).isoformat()


class TestGare(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = os.path.join(self.tmp.name, "patrimoine.db")
        self.client = create_app(self.base).test_client()

    def appel(self, methode, url, corps=None, attendu=None):
        r = getattr(self.client, methode)(url, json=corps)
        self.addCleanup(r.close)
        if attendu:
            self.assertEqual(r.status_code, attendu, r.get_json())
        else:
            self.assertLess(r.status_code, 300, r.get_json(silent=True))
        return r.get_json(silent=True)

    def creer(self, table, **champs):
        return self.appel("post", f"/api/fiches/{table}", champs, 201)

    def voyage(self, v):
        return self.appel("get", f"/api/gare/voyages/{v['id']}")

    def deposer(self, nom, **champs):
        r = self.client.post("/api/documents", data={"fichier": (io.BytesIO(nom.encode()), nom + ".txt")})
        self.addCleanup(r.close)
        doc = r.get_json()["document"]
        return self.appel("put", f"/api/documents/{doc['id']}", {"titre": nom, "type": "identite", **champs})

    def contenu(self):
        con = sqlite3.connect(self.base)
        try:
            return list(con.iterdump())
        finally:
            con.close()

    # --- dates ---

    def test_le_moment_se_deduit_des_dates(self):
        for debut, fin, moment in ((None, None, "idee"), (dans(3), dans(9), "a_venir"), (dans(-2), dans(0), "en_cours"),
                                   (dans(0), None, "en_cours"), (dans(-9), dans(-1), "passe")):
            v = self.creer("voyages", nom=str(moment), debut=debut, fin=fin)
            self.assertEqual(self.voyage(v)["moment"], moment, (debut, fin))

    def test_un_voyage_sans_dates_prend_celles_de_ses_etapes(self):
        v = self.creer("voyages", nom="A")
        self.creer("etapes", voyage_id=v["id"], lieu="Brest", pays="FR", arrivee=dans(-3), depart=dans(-1))
        self.creer("etapes", voyage_id=v["id"], lieu="Quimper", pays="FR")
        self.creer("etapes", voyage_id=v["id"], lieu="Ouessant", pays="FR", arrivee=dans(-6))
        lu = self.voyage(v)
        self.assertEqual((lu["du"], lu["au"], lu["pays"]), (dans(-6), dans(-1), ["FR"]))
        # Une etape sans date vient apres celles qui en ont.
        self.assertEqual([e["lieu"] for e in lu["etapes"]], ["Ouessant", "Brest", "Quimper"])

    def test_l_ordre_du_plus_pressant_au_plus_ancien(self):
        for nom, n in (("vieux", -50), ("loin", 40), ("recent", -9), ("bientot", 4)):
            self.creer("voyages", nom=nom, debut=dans(n), fin=dans(n + 2))
        self.creer("voyages", nom="un jour")
        noms = [v["nom"] for v in self.appel("get", "/api/gare/voyages")]
        self.assertEqual(noms, ["bientot", "loin", "un jour", "recent", "vieux"])

    def test_une_saisie_refusee_n_ecrit_rien(self):
        v = self.creer("voyages", nom="A", debut=dans(1), fin=dans(3))
        self.appel("post", "/api/fiches/voyages", {"nom": "B", "debut": dans(3), "fin": dans(1)}, 400)
        self.appel("put", f"/api/fiches/voyages/{v['id']}", {"fin": dans(0)}, 400)
        for table, corps in (("etapes", {"lieu": "x"}), ("etapes", {"voyage_id": "absent", "lieu": "x"}),
                             ("etapes", {"voyage_id": v["id"], "lieu": "x", "lat": 91}),
                             ("reservations", {"voyage_id": v["id"], "titre": "x", "heure": "25:00"}),
                             ("reservations", {"voyage_id": v["id"], "titre": "x", "genre": "fusee"})):
            with self.subTest(corps=corps):
                self.appel("post", f"/api/fiches/{table}", corps, 400)
        self.assertEqual(len(self.appel("get", "/api/gare/voyages")), 1)
        lu = self.voyage(v)
        self.assertEqual((lu["fin"], lu["etapes"], lu["reservations"]), (dans(3), [], []))

    def test_supprimer_puis_annuler_rend_tout(self):
        v = self.creer("voyages", nom="A", debut=dans(1))
        self.creer("etapes", voyage_id=v["id"], lieu="Rome", pays="IT", lat=41.9, lon=12.5)
        self.creer("preparatifs", voyage_id=v["id"], titre="Billets")
        doc = self.deposer("Billet")
        self.appel("put", f"/api/gare/voyages/{v['id']}/documents/{doc['id']}")
        avant = self.voyage(v)
        jeton = self.appel("delete", f"/api/fiches/voyages/{v['id']}")["jeton"]
        self.appel("get", f"/api/gare/voyages/{v['id']}", None, 404)
        self.appel("post", f"/api/annuler/{jeton}")
        self.assertEqual(self.voyage(v), avant)
        self.assertEqual([d["titre"] for d in avant["documents"]], ["Billet"])

    # --- papiers ---

    def test_citer_un_papier_ne_le_deplace_pas(self):
        v, doc = self.creer("voyages", nom="A"), self.deposer("Billet")
        lien = f"/api/gare/voyages/{v['id']}/documents/{doc['id']}"
        self.appel("put", lien)
        self.appel("put", lien)
        self.assertEqual(len(self.voyage(v)["documents"]), 1)
        self.appel("delete", lien)
        self.assertEqual(self.voyage(v)["documents"], [])
        self.appel("get", f"/api/documents/{doc['id']}")
        self.appel("put", f"/api/gare/voyages/{v['id']}/documents/absent", None, 404)

    def test_le_passeport_previent_quand_il_faut(self):
        v = self.creer("voyages", nom="A", debut=dans(10), fin=dans(20))
        self.creer("etapes", voyage_id=v["id"], lieu="Tokyo", pays="JP")
        self.assertIsNone(self.voyage(v)["passeport"])                 # aucun passeport connu
        doc = self.deposer("Passeport", echeance=dans(15))
        self.assertTrue(self.voyage(v)["passeport"]["expire"])
        self.appel("put", f"/api/documents/{doc['id']}", {"echeance": dans(60)})
        self.assertFalse(self.voyage(v)["passeport"]["expire"])        # valable, mais moins de six mois
        self.appel("put", f"/api/documents/{doc['id']}", {"echeance": dans(400)})
        self.assertIsNone(self.voyage(v)["passeport"])
        self.appel("put", f"/api/documents/{doc['id']}", {"echeance": dans(15)})
        france = self.creer("voyages", nom="B", debut=dans(10), fin=dans(20))
        self.creer("etapes", voyage_id=france["id"], lieu="Brest", pays="FR")
        self.assertIsNone(self.voyage(france)["passeport"])

    # --- argent ---

    def test_le_budget_lit_la_banque_sans_y_toucher(self):
        for n, montant, categorie in ((-30, -5, "Restaurants"), (-8, -40, "Restaurants"), (-7, -600, "Logement"), (-7, 1500, "Salaire"), (-1, -9, "Restaurants")):
            self.appel("post", "/api/transactions", {"date": dans(n), "label": "x", "amount": montant, "category": categorie}, 201)
        v = self.creer("voyages", nom="A", debut=dans(-9), fin=dans(-6), budget=300, hors_budget=["Logement"])
        self.creer("reservations", voyage_id=v["id"], titre="Train", montant=80, avant=True)
        self.creer("reservations", voyage_id=v["id"], titre="Hotel", montant=70, avant=False)     # paye sur place : la banque le voit
        avant = self.contenu()
        b = self.voyage(v)["budget_reel"]
        self.assertEqual((b["couvert"], b["sur_place"], b["prepaye"], b["total"]), (True, 40, 80, 120))
        self.assertEqual({c["nom"]: (c["montant"], c["compte"]) for c in b["categories"]},
                         {"Restaurants": (40, True), "Logement": (600, False)})
        self.assertEqual(self.contenu(), avant)

    def test_sans_releve_a_ces_dates_le_budget_le_dit(self):
        self.appel("post", "/api/transactions", {"date": dans(-3), "label": "x", "amount": -5, "category": "Restaurants"}, 201)
        v = self.creer("voyages", nom="A", debut=dans(-90), fin=dans(-80))
        self.assertFalse(self.voyage(v)["budget_reel"]["couvert"])

    # --- facade, demo, carte ---

    def test_le_village_annonce_le_prochain_depart(self):
        self.assertIsNone(self.appel("get", "/api/village")["gare"]["voyage"])
        self.creer("voyages", nom="Loin", debut=dans(40))
        v = self.creer("voyages", nom="Bientôt", debut=dans(4))
        self.creer("preparatifs", voyage_id=v["id"], titre="Billets")
        self.creer("preparatifs", voyage_id=v["id"], titre="Valise", fait=True)
        self.assertEqual(self.appel("get", "/api/village")["gare"]["voyage"]["nom"], "Bientôt")

    def test_la_carte_embarquee_est_complete(self):
        with open(os.path.join(RACINE, "app", "static", "geo", "monde.json"), encoding="utf-8") as fh:
            monde = json.load(fh)
        codes = {p[0] for p in monde["pays"]}
        self.assertGreater(len(codes), 190)
        self.assertGreater(len(monde["villes"]), 5000)
        for nom, _, code, lat, lon in monde["villes"]:
            # Un territoire dispute n'a pas de code : la ville reste trouvable.
            self.assertTrue(nom and len(code) in (0, 2) and -90 <= lat <= 90 and -180 <= lon <= 180, (nom, code, lat, lon))
        noms = {v[0] for v in monde["villes"]}
        self.assertTrue({"Paris", "Londres", "Pékin", "Tokyo"} <= noms)


if __name__ == "__main__":
    unittest.main()
