"""Tests de bout en bout : API HTTP + persistance SQLite."""
import logging
import os
import sys
import tempfile
import unittest
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app, finance  # noqa: E402


def month_key(offset=0):
    d = finance.add_months(date.today(), offset)
    return f"{d.year:04d}-{d.month:02d}"


class ApiTestCase(unittest.TestCase):
    def setUp(self):
        fd, self.db_path = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        os.unlink(self.db_path)
        self.app = create_app(self.db_path)
        self.client = self.app.test_client()

    def tearDown(self):
        if os.path.exists(self.db_path):
            os.unlink(self.db_path)

    # -- helpers
    def post(self, url, payload):
        res = self.client.post(url, json=payload)
        self.assertIn(res.status_code, (200, 201), res.get_data(as_text=True))
        return res.get_json()

    def get(self, url):
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200, res.get_data(as_text=True))
        return res.get_json()


class TestDurcissement(ApiTestCase):
    """Le serveur n'ecoute que sur la boucle locale — ce qui ne suffit pas.

    Un site malveillant peut faire pointer son domaine vers 127.0.0.1 (DNS
    rebinding) : le navigateur traite alors ses requetes comme de meme origine
    et peut LIRE la reponse. Ces tests verrouillent les trois garde-fous.
    """

    def test_cle_api_jamais_renvoyee(self):
        self.client.put("/api/settings", json={"market_api_key": "SECRET-ABC123"})
        reglages = self.get("/api/settings")
        self.assertNotIn("market_api_key", reglages)
        self.assertTrue(reglages["market_api_key_configuree"])
        # La valeur n'apparait nulle part dans la reponse, pas meme sous une
        # autre cle : c'est le corps entier qu'on inspecte, pas un champ.
        self.assertNotIn("SECRET-ABC123",
                         self.client.get("/api/settings").get_data(as_text=True))

    def test_cle_absente_signalee_comme_non_configuree(self):
        self.assertFalse(self.get("/api/settings")["market_api_key_configuree"])
        self.client.put("/api/settings", json={"market_api_key": "   "})
        self.assertFalse(self.get("/api/settings")["market_api_key_configuree"])

    def test_cle_reste_lisible_par_le_serveur(self):
        """Masquee pour le navigateur, pas perdue : les cours en ont besoin."""
        from app.db import get_setting
        self.client.put("/api/settings", json={"market_api_key": "SECRET-ABC123"})
        with self.app.app_context():
            self.assertEqual(get_setting("market_api_key"), "SECRET-ABC123")

    def test_indicateur_calcule_non_ecrit(self):
        self.client.put("/api/settings", json={"market_api_key_configuree": True})
        with self.app.app_context():
            from app.db import get_setting
            self.assertIsNone(get_setting("market_api_key_configuree"))

    def test_hote_etranger_refuse(self):
        """Le scenario du DNS rebinding, reduit a son en-tete."""
        res = self.client.get("/api/meta", headers={"Host": "evil.example.com"})
        self.assertEqual(res.status_code, 403)

    def test_hotes_locaux_acceptes(self):
        for hote in ("127.0.0.1:5000", "localhost:5000", "127.0.0.1", "[::1]:5000"):
            with self.subTest(hote=hote):
                res = self.client.get("/api/meta", headers={"Host": hote})
                self.assertEqual(res.status_code, 200, hote)

    def test_origine_etrangere_refusee(self):
        res = self.client.post("/api/backups", headers={"Origin": "https://evil.example.com"})
        self.assertEqual(res.status_code, 403)

    def test_origine_locale_acceptee(self):
        res = self.client.get("/api/meta", headers={"Origin": "http://127.0.0.1:5000"})
        self.assertEqual(res.status_code, 200)

    def test_sans_origine_accepte(self):
        """curl, le sondage de run.py : hors navigateur, rien a comparer."""
        self.assertEqual(self.client.get("/api/meta").status_code, 200)


class TestCrud(ApiTestCase):
    def test_transaction_lifecycle(self):
        tx = self.post("/api/transactions", {
            "date": f"{month_key()}-05", "description": "Courses", "amount": -42.5,
            "category": "Alimentation",
        })
        self.assertEqual(tx["amount"], -42.5)

        self.client.put(f"/api/transactions/{tx['id']}", json={"category": "Restaurants"})
        again = self.get(f"/api/transactions?month={month_key()}")
        self.assertEqual(again[0]["category"], "Restaurants")

        self.client.delete(f"/api/transactions/{tx['id']}")
        self.assertEqual(self.get(f"/api/transactions?month={month_key()}"), [])

    def test_transaction_rejects_bad_input(self):
        res = self.client.post("/api/transactions", json={"date": "pas une date", "amount": 10})
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/api/transactions", json={"date": "2024-01-01", "amount": "abc"})
        self.assertEqual(res.status_code, 400)

    def test_asset_and_movements(self):
        asset = self.post("/api/assets", {
            "type": "PEA", "label": "PEA Trade Republic",
            "date_acquisition": "2024-01-02", "valeur_acquisition": 0,
        })
        for m in range(1, 4):
            self.post(f"/api/assets/{asset['id']}/movements", {
                "date": f"2024-0{m}-05", "montant": 200, "type": "versement",
                "quantite": 2, "prix_unitaire": 100, "ticker": "CW8",
            })
        detail = self.get(f"/api/assets/{asset['id']}")
        self.assertEqual(detail["asset"]["investi"], 600.0)
        self.assertEqual(detail["marche"]["pru"], 100.0)
        self.assertEqual(detail["marche"]["quantite"], 6.0)
        self.assertEqual(len(detail["movements"]), 3)

        # Valorisation : la valeur du jour prend le pas, le TRI devient calculable.
        self.post(f"/api/assets/{asset['id']}/valorisation", {"valeur": 700})
        detail = self.get(f"/api/assets/{asset['id']}")
        self.assertEqual(detail["asset"]["valeur"], 700.0)
        self.assertEqual(detail["asset"]["plus_value"], 100.0)
        self.assertIsNotNone(detail["marche"]["tri"])

    def test_custom_type_requires_nothing_extra(self):
        asset = self.post("/api/assets", {
            "type": "Custom", "label": "Collection de montres",
            "date_acquisition": "2023-05-01", "valeur_acquisition": 3000,
        })
        detail = self.get(f"/api/assets/{asset['id']}")
        self.assertEqual(detail["asset"]["famille"], "Autre")
        self.assertEqual(detail["asset"]["metadata"], {})

    def test_custom_asset_type_from_settings(self):
        self.client.put("/api/settings", json={
            "types_actifs_custom": [{"type": "Foret", "famille": "Immobilier"}]
        })
        meta = self.get("/api/meta")
        self.assertIn("Foret", [t["type"] for t in meta["asset_types"]])
        asset = self.post("/api/assets", {
            "type": "Foret", "label": "Parcelle Morvan", "valeur_acquisition": 15000,
        })
        detail = self.get(f"/api/assets/{asset['id']}")
        self.assertEqual(detail["asset"]["famille"], "Immobilier")


class TestQuickAdd(ApiTestCase):
    """Saisie initiale du patrimoine existant, en une seule fois."""

    def test_batch_creates_every_product(self):
        res = self.post("/api/assets/batch", {
            "date": "2026-08-01",
            "actifs": [
                {"type": "Livret", "label": "Livret A", "montant": 8200, "taux_annuel": 3},
                {"type": "LivretJeune", "label": "Livret Jeune", "montant": 1600,
                 "taux_annuel": 3.5},
                {"type": "AssuranceVie", "label": "Assurance vie", "montant": 12000},
            ],
        })
        self.assertEqual(res["crees"], 3)
        self.assertEqual(res["total"], 21800.0)

        snap = self.get("/api/assets")
        # Le total declare est le plancher : les deux livrets portent un taux et
        # capitalisent depuis la date de reference, sans qu'aucun reglage
        # supplementaire n'ait ete active.
        self.assertGreaterEqual(snap["total_actif"], 21800.0)
        self.assertEqual(snap["patrimoine_net"], snap["total_actif"])
        par_label = {a["label"]: a for a in snap["assets"]}
        self.assertEqual(par_label["Assurance vie"]["valeur"], 12000.0)
        self.assertEqual(par_label["Livret A"]["valeur_source"], "taux")
        self.assertEqual(par_label["Assurance vie"]["valeur_source"], "saisie")

    def test_plus_value_starts_at_zero(self):
        """On ne fabrique pas de performance sur un produit deja constitue."""
        self.post("/api/assets/batch", {
            "date": "2026-08-01",
            "actifs": [{"type": "Livret", "label": "Livret A", "montant": 8200}],
        })
        asset = self.get("/api/assets")["assets"][0]
        self.assertEqual(asset["valeur"], 8200.0)
        self.assertEqual(asset["investi"], 8200.0)
        self.assertEqual(asset["plus_value"], 0.0)

    def test_rate_is_stored_and_used(self):
        self.client.put("/api/settings", json={"market_enabled": True})
        self.post("/api/assets/batch", {
            "date": "2026-01-01",
            "actifs": [{"type": "LivretJeune", "label": "Livret Jeune",
                        "montant": 1000, "taux_annuel": 3.0}],
        })
        aid = self.get("/api/assets")["assets"][0]["id"]
        detail = self.get(f"/api/assets/{aid}?date=2026-12-31")
        self.assertEqual(detail["asset"]["metadata"]["taux_annuel"], 3.0)
        self.assertEqual(detail["asset"]["valeur_source"], "taux")
        self.assertAlmostEqual(detail["asset"]["valeur"], 1030.0, delta=1.0)

    def test_new_savings_types_are_available_and_liquid(self):
        types = [t["type"] for t in self.get("/api/meta")["asset_types"]]
        for expected in ("LivretJeune", "PEL", "CEL"):
            self.assertIn(expected, types)
        self.post("/api/assets/batch", {
            "actifs": [{"type": "LivretJeune", "label": "LJ", "montant": 1600}]})
        # Le Livret Jeune compte dans l'epargne de precaution.
        self.assertEqual(self.get("/api/metrics")["solde_livrets"], 1600.0)

    def test_empty_and_invalid_lines_are_skipped(self):
        res = self.post("/api/assets/batch", {
            "actifs": [
                {"type": "Livret", "label": "Livret A", "montant": 500},
                {"type": "LEP", "label": "LEP", "montant": None},
                {"type": "", "label": "sans type", "montant": 100},
            ]})
        self.assertEqual(res["crees"], 1)
        self.assertEqual(res["ignores"], 2)

    def test_batch_refuses_empty_payload(self):
        res = self.client.post("/api/assets/batch", json={"actifs": []})
        self.assertEqual(res.status_code, 400)


class TestNetWorth(ApiTestCase):
    def test_asset_minus_liability(self):
        asset = self.post("/api/assets", {
            "type": "Immobilier", "label": "Studio Nantes",
            "date_acquisition": "2024-01-15", "valeur_acquisition": 150000,
            "valeur_actuelle": 160000, "metadata": {"loue": True, "surface_m2": 28},
        })
        self.post("/api/liabilities", {
            "type": "PretImmobilier", "label": "Prêt studio", "asset_id": asset["id"],
            "montant_emprunte": 120000, "taux_annuel": 3.2, "duree_mois": 240,
            "date_debut": "2024-01-15", "assurance_mensuelle": 20,
        })
        snap = self.get("/api/assets")
        self.assertEqual(snap["total_actif"], 160000.0)
        self.assertGreater(snap["total_passif"], 0)
        self.assertLess(snap["total_passif"], 120000)
        self.assertAlmostEqual(
            snap["patrimoine_net"], snap["total_actif"] - snap["total_passif"], places=2)
        # Le brut n'est jamais additionné sans retrancher la dette.
        self.assertLess(snap["patrimoine_net"], 160000)

    def test_rendement_hors_capital_est_superieur_au_cashflow(self):
        """Le remboursement du capital n'est pas une charge : l'inclure fait
        paraitre le bien moins rentable qu'il ne l'est."""
        asset = self.post("/api/assets", {
            "type": "Immobilier", "label": "Studio", "date_acquisition": "2020-01-15",
            "valeur_acquisition": 150000, "valeur_actuelle": 200000,
        })
        self.post("/api/liabilities", {
            "type": "PretImmobilier", "label": "Pret studio", "asset_id": asset["id"],
            "montant_emprunte": 120000, "taux_annuel": 3.0, "duree_mois": 240,
            "date_debut": "2020-01-15", "assurance_mensuelle": 20,
        })
        for i in range(12):
            d = finance.add_months(date.today(), -i)
            self.post("/api/transactions", {
                "date": d.replace(day=5).isoformat(), "description": "Loyer",
                "amount": 800, "category": "Revenu locatif", "asset_id": asset["id"],
            })
        immo = self.get(f"/api/assets/{asset['id']}")["immobilier"]

        # Les interets sont une fraction de la mensualite : le rendement qui les
        # seuls retient est mecaniquement plus favorable.
        self.assertLess(immo["interets_12m"], immo["mensualites_12m"])
        self.assertGreater(immo["rendement_hors_capital_pct"], immo["rendement_net_pct"])
        # Et il reste en dessous du brut, qui ignore toute charge.
        self.assertLess(immo["rendement_hors_capital_pct"], immo["rendement_brut_pct"])

    def test_rental_yield(self):
        asset = self.post("/api/assets", {
            "type": "Immobilier", "label": "Studio", "date_acquisition": "2020-01-15",
            "valeur_acquisition": 100000, "valeur_actuelle": 200000,
        })
        for i in range(12):
            d = finance.add_months(date.today(), -i)
            self.post("/api/transactions", {
                "date": d.replace(day=5).isoformat(), "description": "Loyer",
                "amount": 800, "category": "Revenu locatif", "asset_id": asset["id"],
            })
        detail = self.get(f"/api/assets/{asset['id']}")
        immo = detail["immobilier"]
        self.assertGreaterEqual(immo["loyers_12m"], 8800)
        self.assertIsNotNone(immo["rendement_net_pct"])
        self.assertEqual(immo["valeur_nette"], 200000.0)


class TestImportFlow(ApiTestCase):
    CSV = (
        "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\n"
        "CARD_PAYMENT,Current,2024-03-02 09:12:00,2024-03-02 09:12:00,Carrefour City,-24.30,0.00,EUR,COMPLETED,1200.00\n"
        "TOPUP,Current,2024-03-05 08:00:00,2024-03-05 08:00:00,VIREMENT SALAIRE,2100.00,0.00,EUR,COMPLETED,3300.00\n"
    )

    def test_preview_then_confirm_then_dedup(self):
        self.post("/api/rules", {
            "pattern": "SALAIRE", "cible_type": "type_revenu", "valeur": "Salaire",
        })
        preview = self.post("/api/imports/preview", {"text": self.CSV})
        self.assertEqual(preview["total"], 2)
        self.assertEqual(preview["doublons"], 0)
        salaire = [l for l in preview["lignes"] if l["amount"] > 0][0]
        self.assertEqual(salaire["category"], "Salaire")
        self.assertEqual(salaire["origine"], "regle")

        result = self.post("/api/imports/confirm",
                           {"source": "Revolut", "lignes": preview["lignes"]})
        self.assertEqual(result["importees"], 2)

        txs = self.get("/api/transactions?month=2024-03")
        self.assertEqual(len(txs), 2)
        self.assertTrue(all(t["import_id"] == result["import_id"] for t in txs))

        # Deuxième passage du même relevé : tout est marqué doublon.
        again = self.post("/api/imports/preview", {"text": self.CSV})
        self.assertEqual(again["doublons"], 2)
        self.assertTrue(all(l["ignore"] for l in again["lignes"]))

        # Et si on force, l'index unique empêche l'insertion.
        for line in again["lignes"]:
            line["ignore"] = False
        forced = self.post("/api/imports/confirm",
                           {"source": "Revolut", "lignes": again["lignes"]})
        self.assertEqual(forced["importees"], 0)
        self.assertEqual(forced["ignorees"], 2)
        self.assertEqual(len(self.get("/api/transactions?month=2024-03")), 2)

    def test_journal_and_rollback(self):
        preview = self.post("/api/imports/preview", {"text": self.CSV})
        result = self.post("/api/imports/confirm",
                           {"source": "Revolut", "lignes": preview["lignes"]})
        journal = self.get("/api/imports")
        self.assertEqual(len(journal), 1)
        self.assertEqual(journal[0]["source"], "Revolut")
        self.assertEqual(journal[0]["periode_debut"], "2024-03-02")
        self.assertEqual(journal[0]["periode_fin"], "2024-03-05")
        self.assertEqual(journal[0]["nombre_lignes"], 2)

        self.client.delete(f"/api/imports/{result['import_id']}")
        self.assertEqual(self.get("/api/imports"), [])
        self.assertEqual(self.get("/api/transactions?month=2024-03"), [])

    def test_loan_instalment_classified_without_rule(self):
        loan = self.post("/api/liabilities", {
            "type": "PretImmobilier", "label": "Prêt", "montant_emprunte": 200000,
            "taux_annuel": 3.5, "duree_mois": 240, "date_debut": "2024-01-15",
        })
        detail = self.get(f"/api/liabilities/{loan['id']}")
        mensualite = detail["mensualite"]
        text = f"Date,Description,Amount\n2024-04-15,PRLV CREDIT 8891,-{mensualite:.2f}\n"
        preview = self.post("/api/imports/preview", {"text": text})
        line = preview["lignes"][0]
        self.assertEqual(line["category"], "Remboursement pret")
        self.assertEqual(line["liability_id"], loan["id"])

        self.post("/api/imports/confirm", {"source": "LCL", "lignes": preview["lignes"]})
        txs = self.get(f"/api/transactions?liability_id={loan['id']}")
        self.assertEqual(len(txs), 1)


RELEVE_PDF_TEXTE = """
Date       Libelle                    Debit      Credit
03/03/2024 CB CARREFOUR               45,30
07/03/2024 VIR SALAIRE                           2 450,00
"""

CSV_SIMPLE = """
Date;Montant
Cafe;-2,50
"""


def pypdf_silencieux(test):
    """pypdf journalise sur stderr quand il refuse un PDF. C'est son travail,
    mais dans une suite de tests cette ligne ressemble a un echec."""
    logger = logging.getLogger("pypdf")
    niveau = logger.level
    logger.setLevel(logging.CRITICAL)
    test.addCleanup(logger.setLevel, niveau)


class TestOperationsIdentiques(ApiTestCase):
    """Trois paiements identiques le même jour sont trois paiements."""

    RELEVE = ("Date;Libelle;Montant\n"
              "17/03/2023;CB PARKING EXEMPLE 16/03/23;-1,20\n"
              "17/03/2023;CB PARKING EXEMPLE 16/03/23;-1,20\n"
              "17/03/2023;CB PARKING EXEMPLE 16/03/23;-1,20\n"
              "18/03/2023;CB LIDL;-12,00\n")

    def test_aucune_n_est_un_doublon_au_premier_import(self):
        p = self.post("/api/imports/preview", {"text": self.RELEVE})
        self.assertEqual(p["doublons"], 0)
        res = self.post("/api/imports/confirm", {"lignes": p["lignes"], "source": "t"})
        self.assertEqual(res["importees"], 4)

    def test_le_meme_releve_reimporte_est_entierement_reconnu(self):
        p = self.post("/api/imports/preview", {"text": self.RELEVE})
        self.post("/api/imports/confirm", {"lignes": p["lignes"], "source": "t"})
        self.assertEqual(self.post("/api/imports/preview", {"text": self.RELEVE})["doublons"], 4)

    def test_un_releve_qui_n_en_avait_qu_une_laisse_passer_les_autres(self):
        une = "Date;Libelle;Montant\n17/03/2023;CB PARKING EXEMPLE 16/03/23;-1,20\n"
        p = self.post("/api/imports/preview", {"text": une})
        self.post("/api/imports/confirm", {"lignes": p["lignes"], "source": "t"})
        p = self.post("/api/imports/preview", {"text": self.RELEVE})
        self.assertEqual(p["doublons"], 1)


class TestDepotDeFichier(ApiTestCase):
    """Le fichier depose est converti en texte cote serveur, puis rendu a
    l'utilisateur pour qu'il le VOIE avant analyse : l'extraction d'un PDF est
    imparfaite par nature."""

    def depose(self, contenu, nom="releve.csv"):
        import io as _io
        return self.client.post(
            "/api/imports/text",
            data={"fichier": (_io.BytesIO(contenu), nom)},
            content_type="multipart/form-data",
        )

    def test_fichier_texte_rendu_tel_quel(self):
        res = self.depose(CSV_SIMPLE.encode("utf-8"))
        self.assertEqual(res.status_code, 200)
        corps = res.get_json()
        self.assertIn("Cafe", corps["text"])
        self.assertEqual(corps["nom"], "releve.csv")

    def test_encodage_windows_accepte(self):
        """Les exports bancaires francais sortent souvent en Windows-1252 :
        les refuser pour un accent serait absurde."""
        res = self.depose("Café de la Gare".encode("cp1252"))
        self.assertEqual(res.status_code, 200)
        self.assertIn("Café", res.get_json()["text"])

    def test_fichier_vide_refuse(self):
        self.assertEqual(self.depose(b"   ").status_code, 400)

    def test_sans_fichier_refuse(self):
        res = self.client.post("/api/imports/text",
                               data={}, content_type="multipart/form-data")
        self.assertEqual(res.status_code, 400)

    def test_pdf_illisible_explique_pourquoi(self):
        pypdf_silencieux(self)
        res = self.depose(b"%PDF-1.4 pas vraiment un pdf", nom="releve.pdf")
        self.assertEqual(res.status_code, 400)
        self.assertIn("PDF", res.get_json()["error"])

    def test_releve_aligne_bout_en_bout(self):
        """Le chemin complet : texte aligne a l'espace, colonnes debit et
        credit reconnues a leur alignement, puis import reel. Le nom du fichier
        devient la source du journal — le menu deroulant qui la demandait a
        disparu de l'interface."""
        texte = self.depose(RELEVE_PDF_TEXTE.encode("utf-8"),
                            nom="releve.pdf").get_json()["text"]
        apercu = self.post("/api/imports/preview", {"text": texte})
        self.assertEqual(apercu["total"], 2)
        self.assertEqual(sorted(l["amount"] for l in apercu["lignes"]),
                         [-45.30, 2450.00])
        out = self.post("/api/imports/confirm",
                        {"source": "releve.pdf", "lignes": apercu["lignes"]})
        self.assertEqual(out["importees"], 2)
        self.assertEqual(self.get("/api/imports")[0]["source"], "releve.pdf")


class TestAccueilBaseVide(ApiTestCase):
    """Sur une base neuve, la synthese n'a aucun chiffre a montrer : elle
    affichait un heros a zero, quatre indicateurs vides et deux camemberts
    « aucun actif », sans dire par ou commencer."""

    def test_base_neuve_signalee_vide(self):
        self.assertTrue(self.get("/api/overview")["aucune_donnee"])

    def test_un_seul_actif_suffit_a_remplir(self):
        self.post("/api/assets", {"type": "Livret", "label": "Livret A",
                                  "valeur_actuelle": 100})
        self.assertFalse(self.get("/api/overview")["aucune_donnee"])

    def test_une_seule_transaction_suffit_a_remplir(self):
        self.post("/api/transactions", {"date": "2024-03-01", "amount": -10,
                                        "description": "Cafe"})
        self.assertFalse(self.get("/api/overview")["aucune_donnee"])


class TestActionsGroupees(ApiTestCase):
    """Apres un import, reclasser trente lignes se faisait une par une :
    trente requetes, et un rechargement complet de l'onglet a chaque fois."""

    def trois_lignes(self):
        ids = []
        for jour, libelle in ((1, "Cafe"), (2, "Boulangerie"), (3, "Cinema")):
            res = self.post("/api/transactions", {
                "date": f"2024-03-0{jour}", "amount": -10, "description": libelle,
            })
            ids.append(res["id"])
        return ids

    def test_recategorise_plusieurs_lignes(self):
        ids = self.trois_lignes()
        res = self.post("/api/transactions/categorie",
                        {"ids": ids[:2], "category": "Loisirs"})
        self.assertEqual(res["modifiees"], 2)
        cats = {t["id"]: t["category"]
                for t in self.get("/api/transactions?month=2024-03")}
        self.assertEqual(cats[ids[0]], "Loisirs")
        self.assertEqual(cats[ids[1]], "Loisirs")
        self.assertNotEqual(cats[ids[2]], "Loisirs")

    def test_supprime_plusieurs_lignes(self):
        ids = self.trois_lignes()
        res = self.post("/api/transactions/suppression", {"ids": ids[:2]})
        self.assertEqual(res["supprimees"], 2)
        restantes = self.get("/api/transactions?month=2024-03")
        self.assertEqual([t["id"] for t in restantes], [ids[2]])

    def test_selection_vide_refusee(self):
        """Sans garde, un UPDATE sans clause `IN` toucherait toute la table."""
        for url in ("/api/transactions/categorie", "/api/transactions/suppression"):
            res = self.client.post(url, json={"ids": [], "category": "Loisirs"})
            self.assertEqual(res.status_code, 400, url)

    def test_categorie_manquante_refusee(self):
        ids = self.trois_lignes()
        res = self.client.post("/api/transactions/categorie", json={"ids": ids})
        self.assertEqual(res.status_code, 400)
        # Rien n'a bouge.
        self.assertEqual(len(self.get("/api/transactions?month=2024-03")), 3)


class TestEtendueArchive(ApiTestCase):
    """Un Livret A ouvert en 2003 faisait calculer 275 mois d'archive, dont
    265 sans la moindre transaction ni le moindre mouvement : 700 ms, et un
    tableau que personne ne lit. Une archive raconte ce qui s'est passe."""

    def test_ouverture_ancienne_ne_gonfle_pas_l_archive(self):
        self.post("/api/assets", {
            "type": "Livret", "label": "Livret A",
            "date_acquisition": "2003-01-15", "valeur_actuelle": 5000,
        })
        self.post("/api/transactions", {
            "date": "2024-03-01", "amount": -10, "description": "Cafe",
        })
        archive = self.get("/api/history")["archive"]
        # L'archive est rendue du plus recent au plus ancien : c'est sa DERNIERE
        # ligne qui porte le mois de depart.
        self.assertEqual(archive[-1]["mois"], "2024-03")
        # Sans la correction, l'ouverture de 2003 imposait plus de 250 mois.
        self.assertLess(len(archive), 60)

    def test_un_solde_declare_ancre_l_archive_a_la_saisie(self):
        """Declarer un produit ancien avec son solde du jour pose une
        valorisation datee d'aujourd'hui : c'est de ce jour que date la
        connaissance, pas de l'ouverture du produit."""
        self.post("/api/assets", {
            "type": "Livret", "label": "Livret A",
            "date_acquisition": "2024-01-15", "valeur_actuelle": 5000,
        })
        archive = self.get("/api/history")["archive"]
        self.assertEqual(archive[-1]["mois"], month_key())

    def test_sans_solde_declare_on_retombe_sur_les_ouvertures(self):
        """Mieux vaut une archive plate qu'une archive vide : sans solde du
        jour ni mouvement, la date d'ouverture reprend la main."""
        self.post("/api/assets", {
            "type": "Livret", "label": "Livret A",
            "date_acquisition": "2024-01-15", "valeur_acquisition": 5000,
        })
        archive = self.get("/api/history")["archive"]
        self.assertEqual(archive[-1]["mois"], "2024-01")

    def test_base_vide_ne_plante_pas(self):
        self.assertEqual(self.get("/api/history")["archive"][0]["mois"],
                         month_key())


class TestGainAnnuel(ApiTestCase):
    """Le gain de l'annee, versements exclus.

    L'indicateur donnait la plus-value CUMULEE depuis l'acquisition de chaque
    produit : un chiffre sans periode, qui ne bouge presque plus une fois le
    patrimoine constitue, et qui peut afficher un joli total pendant que
    l'annee en cours perd de l'argent.

    Les actifs sont crees SANS `valeur_actuelle` : leur valeur est alors
    reconstituee depuis les valorisations datees, ce qui est le mecanisme
    qu'on veut eprouver ici.
    """

    def compte(self, valeur_debut=1200):
        """Produit acquis 1 000 il y a deux ans, valorise au 31 decembre."""
        an = date.today().year
        actif = self.post("/api/assets", {
            "type": "CompteCourant", "label": "Support",
            "date_acquisition": f"{an - 2}-01-15", "valeur_acquisition": 1000,
        })
        self.post(f"/api/assets/{actif['id']}/valorisation",
                  {"date": f"{an - 1}-12-31", "valeur": valeur_debut})
        return actif["id"], an

    def gain(self):
        return self.get("/api/assets")["gain_annuel"]

    def test_gain_mesure_l_ecart_depuis_le_31_decembre(self):
        aid, an = self.compte()
        self.post(f"/api/assets/{aid}/valorisation",
                  {"date": f"{an}-06-30", "valeur": 1500})
        g = self.gain()
        self.assertEqual(g["montant"], 300.0)
        self.assertEqual(g["annee"], an)
        self.assertEqual(g["depuis"], f"{an}-01-01")

    def test_un_versement_n_est_pas_un_gain(self):
        """Le coeur de l'affaire : un euro verse augmente la valeur ET le
        capital investi. Le compter comme un gain serait se mentir."""
        aid, an = self.compte()
        self.post(f"/api/assets/{aid}/movements",
                  {"date": f"{an}-03-01", "type": "versement", "montant": 500})
        # 1200 au 31 decembre + 500 verses = 1700 sans le moindre gain.
        self.post(f"/api/assets/{aid}/valorisation",
                  {"date": f"{an}-06-30", "valeur": 1700})
        self.assertEqual(self.gain()["montant"], 0.0)

    def test_gain_par_dessus_un_versement(self):
        aid, an = self.compte()
        self.post(f"/api/assets/{aid}/movements",
                  {"date": f"{an}-03-01", "type": "versement", "montant": 500})
        self.post(f"/api/assets/{aid}/valorisation",
                  {"date": f"{an}-06-30", "valeur": 2000})
        self.assertEqual(self.gain()["montant"], 300.0)

    def test_annee_en_perte(self):
        aid, an = self.compte()
        self.post(f"/api/assets/{aid}/valorisation",
                  {"date": f"{an}-06-30", "valeur": 900})
        self.assertEqual(self.gain()["montant"], -300.0)

    def test_produit_ouvert_dans_l_annee(self):
        """Il n'existe pas dans la photo de reference : tout ce qu'il a
        gagne l'a ete cette annee."""
        an = date.today().year
        actif = self.post("/api/assets", {
            "type": "CompteCourant", "label": "Nouveau",
            "date_acquisition": f"{an}-02-01", "valeur_acquisition": 1000,
        })
        self.post(f"/api/assets/{actif['id']}/valorisation",
                  {"date": f"{an}-06-30", "valeur": 1150})
        self.assertEqual(self.gain()["montant"], 150.0)

    def test_base_vide(self):
        self.assertEqual(self.gain()["montant"], 0.0)


class TestResteAVivre(ApiTestCase):
    """`services.metrics()` produit vingt-deux grandeurs, l'interface en
    affichait sept. Le reste a vivre avait sa section dans la documentation et
    n'apparaissait nulle part, alors que la colonne « Charge fixe » des reglages
    n'existe que pour l'alimenter.
    """

    def un_mois(self):
        mois = month_key()
        self.post("/api/transactions", {
            "date": mois + "-01", "amount": 2000, "description": "Salaire",
            "category": "Salaire"})
        self.post("/api/transactions", {
            "date": mois + "-05", "amount": -700, "description": "Loyer",
            "category": "Logement"})
        self.post("/api/transactions", {
            "date": mois + "-06", "amount": -100, "description": "Courses",
            "category": "Alimentation"})
        return mois

    def metrics(self, mois):
        return self.get("/api/overview?month=" + mois)["metrics"]

    def test_les_six_grandeurs_sont_exposees(self):
        m = self.metrics(self.un_mois())
        for cle in ("reste_a_vivre_mois", "charges_fixes_mois", "part_charges_fixes",
                    "taux_endettement", "mensualites_mois", "revenus_mois"):
            self.assertIn(cle, m)

    def test_le_reste_a_vivre_suit_les_charges_fixes(self):
        """Le lien que l'interface ne montrait pas : cocher une categorie
        change le chiffre."""
        mois = self.un_mois()
        self.client.put("/api/settings", json={"categories_charges_fixes": []})
        sans = self.metrics(mois)
        self.assertEqual(sans["charges_fixes_mois"], 0)

        self.client.put("/api/settings", json={"categories_charges_fixes": ["Logement"]})
        avec = self.metrics(mois)
        self.assertEqual(avec["charges_fixes_mois"], 700.0)
        self.assertEqual(avec["reste_a_vivre_mois"], sans["reste_a_vivre_mois"] - 700.0)


class TestBudgets(ApiTestCase):
    """Le patrimoine avait ses cibles avec l'ecart affiche ; les depenses
    n'avaient ni objectif global ni plafond par categorie."""

    def test_vide_par_defaut(self):
        self.assertEqual(self.get("/api/meta")["budgets"], {})

    def test_aller_retour_du_reglage(self):
        self.client.put("/api/settings",
                        json={"budgets_categories": {"Alimentation": 400}})
        self.assertEqual(self.get("/api/meta")["budgets"], {"Alimentation": 400})
        self.assertEqual(
            self.get("/api/settings")["budgets_categories"], {"Alimentation": 400})

    def test_le_consomme_vient_de_par_categorie(self):
        """Aucun calcul serveur n'est ajoute : la comparaison se fait sur
        `par_categorie`, que `month_flows` renvoyait deja."""
        mois = month_key()
        self.post("/api/transactions", {
            "date": mois + "-03", "amount": -450, "description": "Courses",
            "category": "Alimentation"})
        flows = self.get("/api/month?month=" + mois)
        par_cat = {c["category"]: c["montant"] for c in flows["par_categorie"]}
        self.assertEqual(par_cat["Alimentation"], 450.0)


class TestCloture(ApiTestCase):
    """La colonne `archived`, la route et la pastille existaient ; aucun
    ecran ne permettait d'archiver quoi que ce soit."""

    def deux_actifs(self):
        a = self.post("/api/assets", {"type": "Livret", "label": "Ouvert",
                                      "valeur_actuelle": 1000})
        b = self.post("/api/assets", {"type": "Livret", "label": "A clore",
                                      "valeur_actuelle": 500})
        return a["id"], b["id"]

    def test_un_produit_cloture_sort_du_patrimoine(self):
        _, bid = self.deux_actifs()
        self.assertEqual(self.get("/api/assets")["total_actif"], 1500.0)
        self.client.put("/api/assets/" + bid, json={"archived": True})
        snap = self.get("/api/assets")
        self.assertEqual(snap["total_actif"], 1000.0)
        self.assertEqual(snap["nb_archives"], 1)
        self.assertNotIn("A clore", [a["label"] for a in snap["assets"]])

    def test_il_reste_consultable(self):
        _, bid = self.deux_actifs()
        self.client.put("/api/assets/" + bid, json={"archived": True})
        tous = self.get("/api/assets?archived=1")
        self.assertIn("A clore", [a["label"] for a in tous["assets"]])

    def test_rouvrir_le_ramene(self):
        _, bid = self.deux_actifs()
        self.client.put("/api/assets/" + bid, json={"archived": True})
        self.client.put("/api/assets/" + bid, json={"archived": False})
        snap = self.get("/api/assets")
        self.assertEqual(snap["total_actif"], 1500.0)
        self.assertEqual(snap["nb_archives"], 0)


class TestFrais(ApiTestCase):
    """Les frais n'avaient qu'un endroit ou vivre, et il etait global : deux
    montants tapes a la main pour tout le patrimoine. Rien ne rattachait un
    courtage au PEA qui l'avait paye.

    Deux ecritures, parce que l'argent ne circule pas pareil. Un courtage ne
    rentre jamais dans le produit : il part chez le courtier et gonfle le prix
    de revient. Des frais de gestion, eux, sortent du produit et font baisser
    sa valeur. Les deux baissent la plus-value du montant du frais.
    """

    def compte(self):
        return self.post("/api/assets", {
            "type": "CTO", "label": "Compte-titres",
            "date_acquisition": "2024-01-10", "valeur_acquisition": 0,
        })["id"]

    def fiche(self, aid):
        return self.get("/api/assets/" + aid)

    def test_un_courtage_gonfle_le_prix_de_revient(self):
        aid = self.compte()
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "CW8", "quantite": 10, "prix_unitaire": 100, "frais": 5,
            "date": "2024-02-01",
        })
        a = self.fiche(aid)["asset"]
        self.assertEqual(a["investi"], 1005.0)
        self.assertEqual(a["valeur"], 1000.0)
        self.assertEqual(a["plus_value"], -5.0)

    def test_un_frais_autonome_fait_baisser_la_valeur(self):
        """Et surtout : son montant N'ENTRE PAS dans le capital investi. L'y
        compter annulerait son effet et le ferait disparaitre des comptes."""
        aid = self.compte()
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "CW8", "quantite": 10, "prix_unitaire": 100,
            "date": "2024-02-01",
        })
        avant = self.fiche(aid)["asset"]
        self.post("/api/assets/" + aid + "/movements", {
            "date": "2024-06-30", "type": "frais", "montant": 12,
            "note": "Droits de garde",
        })
        apres = self.fiche(aid)["asset"]
        self.assertEqual(apres["investi"], avant["investi"])
        self.assertEqual(apres["valeur"], avant["valeur"] - 12)
        self.assertEqual(apres["plus_value"], avant["plus_value"] - 12)

    def test_un_frais_se_voit_meme_sur_un_solde_declare(self):
        """Pour la date du jour, `asset_value_at` rend `valeur_actuelle` sans
        regarder les mouvements : un frais y restait invisible."""
        aid = self.post("/api/assets", {
            "type": "AssuranceVie", "label": "AV", "valeur_actuelle": 5000,
        })["id"]
        avant = self.fiche(aid)["asset"]["valeur"]
        self.post("/api/assets/" + aid + "/movements", {
            "date": date.today().isoformat(), "type": "frais", "montant": 42.5,
        })
        self.assertEqual(self.fiche(aid)["asset"]["valeur"], round(avant - 42.5, 2))

    def test_le_courtage_entre_dans_le_pru(self):
        """Sans lui, le PRU affiche serait plus bas que celui du releve de
        courtier."""
        aid = self.compte()
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "CW8", "quantite": 10, "prix_unitaire": 100, "frais": 5,
            "date": "2024-02-01",
        })
        lignes = self.get("/api/assets/" + aid + "/positions")["lignes"]
        self.assertAlmostEqual(lignes[0]["pru"], 100.5, places=4)

    def test_frais_payes_remontes_sur_la_fiche(self):
        aid = self.compte()
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "CW8", "quantite": 10, "prix_unitaire": 100, "frais": 5,
            "date": "2024-02-01",
        })
        self.post("/api/assets/" + aid + "/movements", {
            "date": "2024-06-30", "type": "frais", "montant": 12,
        })
        self.assertEqual(self.fiche(aid)["frais_payes"], 17.0)

    def test_le_total_annuel_est_calcule_par_produit(self):
        """Il etait tape a la main pour tout le patrimoine."""
        aid = self.compte()
        annee = date.today().year
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "CW8", "quantite": 10, "prix_unitaire": 100, "frais": 7,
            "date": f"{annee}-02-01",
        })
        m = self.get("/api/metrics")
        self.assertEqual(m["frais_annuels"], 7.0)
        detail = m["frais_annuels_detail"]
        self.assertEqual(detail[0]["label"], "Compte-titres")
        self.assertEqual(detail[0]["payes"], 7.0)

    def test_le_ter_est_estime_et_compte_a_part(self):
        """Un TER n'est jamais preleve : il est integre au cours et ne sort
        d'aucun compte. Aucun mouvement ne peut le porter."""
        annee = date.today().year
        aid = self.post("/api/assets", {
            "type": "CTO", "label": "PEA ETF", "valeur_actuelle": 10000,
            "metadata": {"ter_annuel": 0.2},
        })["id"]
        detail = self.get("/api/metrics")["frais_annuels_detail"]
        ligne = next(f for f in detail if f["asset_id"] == aid)
        self.assertEqual(ligne["ter_estime"], 20.0)
        self.assertEqual(ligne["payes"], 0.0)


class TestReduireUneQuantite(ApiTestCase):
    """Une quantite ne pouvait qu'augmenter : l'ecran n'offrait que
    « + Achat ». Le serveur acceptait pourtant deja un type."""

    def portefeuille(self):
        aid = self.post("/api/assets", {
            "type": "Crypto", "label": "Crypto",
            "date_acquisition": "2024-01-10", "valeur_acquisition": 0,
        })["id"]
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "bitcoin", "quantite": 0.5, "prix_unitaire": 40000,
            "date": "2024-02-01",
        })
        return aid

    def test_une_vente_reduit_la_quantite(self):
        aid = self.portefeuille()
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "bitcoin", "quantite": 0.2, "prix_unitaire": 50000,
            "type": "retrait", "date": "2024-08-01",
        })
        ligne = self.get("/api/assets/" + aid + "/positions")["lignes"][0]
        self.assertAlmostEqual(ligne["quantite"], 0.3, places=8)

    def test_le_pru_ne_bouge_pas_a_la_vente(self):
        """Convention francaise, deja tenue par `pru_par_ligne`."""
        aid = self.portefeuille()
        avant = self.get("/api/assets/" + aid + "/positions")["lignes"][0]["pru"]
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "bitcoin", "quantite": 0.2, "prix_unitaire": 50000,
            "type": "retrait", "date": "2024-08-01",
        })
        apres = self.get("/api/assets/" + aid + "/positions")["lignes"][0]["pru"]
        self.assertAlmostEqual(avant, apres, places=4)

    def test_des_frais_en_nature_reduisent_la_quantite(self):
        """Les frais de reseau sont preleves EN crypto : ils reduisent le
        nombre de jetons, pas seulement un montant en euros."""
        aid = self.portefeuille()
        self.post("/api/assets/" + aid + "/movements", {
            "date": "2024-08-01", "type": "frais", "montant": 3,
            "ticker": "bitcoin", "quantite": 0.0001,
        })
        ligne = self.get("/api/assets/" + aid + "/positions")["lignes"][0]
        self.assertAlmostEqual(ligne["quantite"], 0.4999, places=8)


class TestEchange(ApiTestCase):
    """Un swap n'est ni un achat ni une vente : aucun euro n'entre ni ne
    sort du produit, deux lignes changent de taille. Faute de pouvoir
    l'exprimer, le frais de la plateforme n'avait nulle part ou se poser."""

    def portefeuille(self):
        aid = self.post("/api/assets", {
            "type": "Crypto", "label": "Crypto",
            "date_acquisition": "2026-01-01", "valeur_acquisition": 0,
        })["id"]
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "ethereum", "quantite": 1, "prix_unitaire": 3000,
            "date": "2026-01-10",
        })
        return aid

    def lignes(self, aid):
        return {l["ticker"]: l
                for l in self.get("/api/assets/" + aid + "/positions")["lignes"]}

    def echange(self, aid, **kw):
        base = {"de": "ethereum", "vers": "solana", "quantite_sortie": 0.5,
                "quantite_recue": 20, "valeur": 1600, "date": "2026-03-01"}
        base.update(kw)
        return self.post("/api/assets/" + aid + "/swap", base)

    def test_les_deux_quantites_bougent(self):
        aid = self.portefeuille()
        self.echange(aid)
        l = self.lignes(aid)
        self.assertAlmostEqual(l["ethereum"]["quantite"], 0.5, places=8)
        self.assertAlmostEqual(l["solana"]["quantite"], 20.0, places=8)

    def test_un_echange_ne_change_pas_le_capital_investi(self):
        """C'est le meme argent qui change de forme. Seuls les frais
        l'augmentent."""
        aid = self.portefeuille()
        avant = self.get("/api/assets/" + aid)["asset"]["investi"]
        self.echange(aid)
        self.assertEqual(self.get("/api/assets/" + aid)["asset"]["investi"], avant)

    def test_l_echange_ne_demande_pas_la_valeur(self):
        """Le prix de revient est simplement transfere : un echange entre
        cryptos ne realise rien. Demander la valeur, c'etait demander un chiffre
        que l'application connait deja."""
        aid = self.portefeuille()
        self.post("/api/assets/" + aid + "/swap", {
            "de": "ethereum", "vers": "solana",
            "quantite_sortie": 0.5, "quantite_recue": 20,
        })
        l = self.lignes(aid)
        # 0,5 ETH a 3 000 = 1 500, repartis sur 20 SOL.
        self.assertAlmostEqual(l["solana"]["pru"], 75.0, places=4)
        self.assertEqual(self.get("/api/assets/" + aid)["asset"]["investi"], 3000.0)

    def test_des_frais_en_jetons_ne_demandent_que_la_quantite(self):
        """Sur une plateforme crypto la commission est prise en jetons. Ce
        qu'elle valait en euros, c'est ce que ces jetons avaient coute."""
        aid = self.portefeuille()
        res = self.post("/api/assets/" + aid + "/frais-en-nature", {
            "ticker": "ethereum", "quantite": 0.01,
        })
        self.assertEqual(res["montant"], 30.0)          # 0,01 x 3 000
        self.assertAlmostEqual(self.lignes(aid)["ethereum"]["quantite"], 0.99, places=8)
        self.assertEqual(self.get("/api/assets/" + aid)["frais_payes"], 30.0)

    def test_on_ne_paie_pas_plus_de_frais_qu_on_ne_detient(self):
        aid = self.portefeuille()
        res = self.client.post("/api/assets/" + aid + "/frais-en-nature",
                               json={"ticker": "ethereum", "quantite": 99})
        self.assertEqual(res.status_code, 400)

    def test_les_frais_gonflent_le_prix_de_revient_de_la_ligne_recue(self):
        aid = self.portefeuille()
        self.echange(aid, frais=8)
        l = self.lignes(aid)
        # (1 600 + 8) / 20
        self.assertAlmostEqual(l["solana"]["pru"], 80.4, places=2)
        self.assertEqual(self.get("/api/assets/" + aid)["frais_payes"], 8.0)

    def test_le_pru_de_la_ligne_cedee_ne_bouge_pas(self):
        aid = self.portefeuille()
        avant = self.lignes(aid)["ethereum"]["pru"]
        self.echange(aid, frais=8)
        self.assertAlmostEqual(self.lignes(aid)["ethereum"]["pru"], avant, places=4)

    def test_on_ne_cede_pas_plus_qu_on_ne_detient(self):
        aid = self.portefeuille()
        res = self.client.post("/api/assets/" + aid + "/swap", json={
            "de": "ethereum", "vers": "solana", "quantite_sortie": 5,
            "quantite_recue": 20, "valeur": 1600,
        })
        self.assertEqual(res.status_code, 400)

    def test_echanger_une_ligne_contre_elle_meme_est_refuse(self):
        aid = self.portefeuille()
        res = self.client.post("/api/assets/" + aid + "/swap", json={
            "de": "ethereum", "vers": "ethereum", "quantite_sortie": 0.1,
            "quantite_recue": 0.1, "valeur": 300,
        })
        self.assertEqual(res.status_code, 400)


class TestFraisPorteParLeBonCote(ApiTestCase):
    """Un frais en euros doit etre porte par le cote qui peut le porter.

    Une valeur de marche est recalculee a chaque affichage depuis les cours du
    jour : elle ne garde aucune trace d'un prelevement passe. Un frais de
    plateforme sur un portefeuille crypto ne changeait donc RIEN — ni la
    valeur, ni la plus-value.
    """

    def test_sur_une_valeur_de_marche_le_frais_est_porte_par_l_investi(self):
        aid = self.post("/api/assets", {
            "type": "Crypto", "label": "Crypto",
            "date_acquisition": "2026-01-01", "valeur_acquisition": 0,
        })["id"]
        self.post("/api/assets/" + aid + "/positions", {
            "ticker": "ethereum", "quantite": 1, "prix_unitaire": 3000,
            "date": "2026-01-10",
        })
        avant = self.get("/api/assets/" + aid)["asset"]
        self.post("/api/assets/" + aid + "/movements", {
            "date": "2026-02-01", "type": "frais", "montant": 25,
        })
        apres = self.get("/api/assets/" + aid)["asset"]
        self.assertEqual(apres["plus_value"], avant["plus_value"] - 25)

    def test_un_solde_redeclare_ne_compte_pas_le_frais_deux_fois(self):
        """Le solde que vous declarez apres coup contient deja le frais :
        le porter aussi sur le capital investi le ferait payer deux fois."""
        aid = self.post("/api/assets", {
            "type": "AssuranceVie", "label": "AV",
            "date_acquisition": "2026-01-01",
            "valeur_acquisition": 4000, "valeur_actuelle": 5000,
        })["id"]
        self.post("/api/assets/" + aid + "/movements", {
            "date": date.today().isoformat(), "type": "frais", "montant": 42.5,
        })
        avec_frais = self.get("/api/assets/" + aid)["asset"]
        self.assertEqual(avec_frais["valeur"], 4957.5)
        self.post("/api/assets/" + aid + "/valorisation", {"valeur": 4957.5})
        apres = self.get("/api/assets/" + aid)["asset"]
        self.assertEqual(apres["valeur"], 4957.5)
        self.assertEqual(apres["plus_value"], avec_frais["plus_value"])


class TestTauxSansRevenuCredible(ApiTestCase):
    """Un taux dont le dénominateur n'est pas un revenu crédible n'est pas un
    taux : c'est du bruit affiché comme un fait.

    Le 1er du mois, le salaire n'est pas encore tombé. Rapporter la mensualité
    d'un prêt aux quelques centimes d'intérêts déjà crédités affichait un taux
    d'endettement de plusieurs milliers de pour cent — et un taux d'épargne du
    même acabit.
    """

    def test_endettement_ne_s_emballe_pas_sur_un_mois_a_peine_commence(self):
        self.post("/api/liabilities", {
            "type": "PretImmobilier", "label": "Pret", "montant_emprunte": 100000,
            "taux_annuel": 2.0, "duree_mois": 240, "date_debut": "2024-01-01",
        })
        # Quatre centimes d'interets, et rien d'autre, pour tout revenu du mois.
        self.post("/api/transactions", {
            "date": f"{month_key()}-01", "description": "Interets",
            "amount": 0.04, "category": "Interets",
        })
        m = self.get("/api/overview?month=" + month_key())["metrics"]
        self.assertGreater(m["mensualites_mois"], 0)
        self.assertIsNone(m["taux_endettement"])
        self.assertIsNone(m["part_charges_fixes"])

    def test_taux_epargne_muet_sans_revenu(self):
        pea = self.post("/api/assets", {
            "type": "PEA", "label": "PEA", "date_acquisition": "2023-01-01",
            "valeur_acquisition": 0,
        })
        self.post(f"/api/assets/{pea['id']}/movements", {
            "date": f"{month_key()}-01", "montant": 300, "type": "versement",
        })
        self.post("/api/transactions", {
            "date": f"{month_key()}-01", "description": "Interets",
            "amount": 0.04, "category": "Interets",
        })
        flux = self.get("/api/overview?month=" + month_key())["mois"]
        self.assertEqual(flux["epargne"], 300.0)
        self.assertIsNone(flux["taux_epargne"])   # et non 750 000 %

    def test_un_vrai_revenu_donne_bien_un_taux(self):
        """Le garde-fou ne doit pas faire taire les cas normaux."""
        self.post("/api/transactions", {
            "date": f"{month_key()}-01", "description": "Salaire",
            "amount": 2000, "category": "Salaire",
        })
        pea = self.post("/api/assets", {
            "type": "PEA", "label": "PEA", "date_acquisition": "2023-01-01",
            "valeur_acquisition": 0,
        })
        self.post(f"/api/assets/{pea['id']}/movements", {
            "date": f"{month_key()}-01", "montant": 400, "type": "versement",
        })
        flux = self.get("/api/overview?month=" + month_key())["mois"]
        self.assertAlmostEqual(flux["taux_epargne"], 0.2, places=6)


class TestAnalytics(ApiTestCase):
    def seed(self):
        self.post("/api/assets", {
            "type": "Livret", "label": "Livret A", "date_acquisition": "2023-01-01",
            "valeur_acquisition": 6000, "valeur_actuelle": 6000,
        })
        pea = self.post("/api/assets", {
            "type": "PEA", "label": "PEA", "date_acquisition": "2023-01-01",
            "valeur_acquisition": 0,
        })
        this_month = month_key()
        # Le 1er du mois : le patrimoine est value a la date du jour, et un
        # versement date du 3 n'a pas encore eu lieu. Dater du 1er rend le test
        # vrai tous les jours du mois plutot que vingt-huit jours sur trente.
        self.post(f"/api/assets/{pea['id']}/movements", {
            "date": f"{this_month}-01", "montant": 400, "type": "versement",
        })
        self.post("/api/transactions", {
            "date": f"{this_month}-01", "description": "Salaire", "amount": 2000,
            "category": "Salaire",
        })
        self.post("/api/transactions", {
            "date": f"{this_month}-04", "description": "Courses", "amount": -300,
            "category": "Alimentation",
        })
        return pea

    def test_overview_shape(self):
        self.seed()
        data = self.get(f"/api/overview?month={month_key()}")
        self.assertEqual(data["mois"]["revenus"], 2000.0)
        self.assertEqual(data["mois"]["depenses"], 300.0)
        self.assertEqual(data["mois"]["epargne"], 400.0)
        self.assertAlmostEqual(data["mois"]["taux_epargne"], 0.2, places=6)
        self.assertEqual(len(data["patrimoine_serie"]), 12)
        # Douze mois depuis l'ajout de la courbe de depenses ; l'histogramme
        # des flux n'en affiche que les six derniers, cote interface.
        self.assertEqual(len(data["depenses_serie"]), 12)
        self.assertEqual(data["metrics"]["patrimoine_net"], 6400.0)

    def test_repartition_par_famille(self):
        """Le camembert du patrimoine : actifs regroupes par famille."""
        self.seed()
        data = self.get(f"/api/overview?month={month_key()}")
        familles = {f["famille"]: f["montant"] for f in data["patrimoine_par_famille"]}
        self.assertEqual(familles["Epargne reglementee"], 6000.0)
        self.assertEqual(familles["Marches financiers"], 400.0)
        # La plus grosse famille d'abord : le camembert se lit dans cet ordre.
        self.assertEqual(data["patrimoine_par_famille"][0]["famille"], "Epargne reglementee")

    def test_une_famille_a_zero_ne_fait_pas_de_part(self):
        """Une part de camembert nulle n'apprend rien et brouille la legende."""
        self.post("/api/assets", {
            "type": "CompteCourant", "label": "Compte vide",
            "date_acquisition": "2023-01-01", "valeur_acquisition": 0,
            "valeur_actuelle": 0,
        })
        data = self.get(f"/api/overview?month={month_key()}")
        self.assertEqual(data["patrimoine_par_famille"], [])

    def test_savings_transfer_is_not_an_expense(self):
        self.post("/api/transactions", {
            "date": f"{month_key()}-06", "description": "Virement PEA", "amount": -500,
            "category": "Epargne/Investissement",
        })
        flows = self.get(f"/api/month?month={month_key()}")
        self.assertEqual(flows["depenses"], 0.0)
        self.assertEqual(flows["transferts_epargne"], 500.0)
        self.assertEqual(flows["epargne"], 500.0)

    def test_repartition_target_vs_real(self):
        """La cible se compare aux versements du mois, pas au patrimoine."""
        self.seed()
        ids = {a["type"]: a["id"] for a in self.get("/api/assets")["assets"]}
        lignes = {s["id"]: s["lignes"] for s in
                  self.get(f"/api/versements-du-mois?mois={month_key()}")["supports"]}
        versements = [{"asset_id": ids["Livret"], "montant": 300}]
        pea = {"asset_id": ids["PEA"], "montant": 100}
        if lignes.get(ids["PEA"]):
            pea.update(ticker=lignes[ids["PEA"]][0]["ticker"], quantite=1)
        versements.append(pea)
        self.post("/api/versements-du-mois",
                  {"date": date.today().isoformat(), "versements": versements})
        rep = self.get(f"/api/overview?month={month_key()}")["repartition"]
        self.assertEqual(rep["base"], 400.0)
        labels = {b["label"]: b for b in rep["buckets"]}
        self.assertIn("PEA", labels)
        self.assertIn("Livret", labels)
        self.assertAlmostEqual(sum(b["reel_pct"] for b in rep["buckets"]), 100.0, places=1)
        self.assertGreater(labels["Livret"]["reel_pct"], labels["PEA"]["reel_pct"])
        self.assertAlmostEqual(
            labels["Livret"]["ecart_pct"],
            labels["Livret"]["reel_pct"] - labels["Livret"]["cible_pct"], places=2)

    def test_history_is_recomputed_not_frozen(self):
        self.seed()
        before = self.get("/api/history")["archive"]
        current = [row for row in before if row["mois"] == month_key()][0]
        self.assertEqual(current["depenses"], 300.0)

        # On corrige une donnée du mois : l'archive doit suivre immédiatement.
        tx = self.get(f"/api/transactions?month={month_key()}&category=Alimentation")[0]
        self.client.put(f"/api/transactions/{tx['id']}", json={"amount": -500})
        after = self.get("/api/history")["archive"]
        current = [row for row in after if row["mois"] == month_key()][0]
        self.assertEqual(current["depenses"], 500.0)

    def test_emergency_coverage_uses_liquid_savings(self):
        self.seed()
        prev = finance.add_months(date.today(), -1)
        self.post("/api/transactions", {
            "date": prev.replace(day=10).isoformat(), "description": "Loyer",
            "amount": -900, "category": "Logement",
        })
        m = self.get("/api/metrics")
        self.assertEqual(m["solde_livrets"], 6000.0)
        self.assertAlmostEqual(m["depenses_moyennes_3m"], 300.0, places=2)
        self.assertAlmostEqual(m["mois_couverture_urgence"], 20.0, places=1)


class TestInternalTransfers(ApiTestCase):
    """Un virement LCL <-> Revolut n'est ni une depense ni un revenu."""

    def test_transfer_category_is_neutral_on_both_sides(self):
        month = month_key()
        self.post("/api/transactions", {
            "date": f"{month}-01", "description": "Salaire", "amount": 2000,
            "category": "Salaire"})
        self.post("/api/transactions", {
            "date": f"{month}-05", "description": "Courses", "amount": -100,
            "category": "Alimentation"})
        # Le meme virement, vu des deux cotes.
        self.post("/api/transactions", {
            "date": f"{month}-10", "description": "VIR REVOLUT", "amount": -500,
            "category": "Transfert interne"})
        self.post("/api/transactions", {
            "date": f"{month}-11", "description": "Top-Up", "amount": 500,
            "category": "Transfert interne"})

        flows = self.get(f"/api/month?month={month}")
        self.assertEqual(flows["revenus"], 2000.0)   # le +500 ne gonfle pas les revenus
        self.assertEqual(flows["depenses"], 100.0)   # le -500 ne gonfle pas les depenses
        self.assertEqual(flows["transferts_internes"], 500.0)
        self.assertEqual(flows["epargne"], 0.0)      # ce n'est pas de l'epargne non plus
        categories = [c["category"] for c in flows["par_categorie"]]
        self.assertNotIn("Transfert interne", categories)
        revenus_cat = [c["category"] for c in flows["revenus_par_categorie"]]
        self.assertNotIn("Transfert interne", revenus_cat)

    def test_savings_transfer_still_counts_as_savings(self):
        """La distinction avec l'epargne doit rester nette."""
        month = month_key()
        self.post("/api/transactions", {
            "date": f"{month}-01", "description": "Salaire", "amount": 1000,
            "category": "Salaire"})
        self.post("/api/transactions", {
            "date": f"{month}-06", "description": "Virement Livret A", "amount": -200,
            "category": "Epargne/Investissement"})
        flows = self.get(f"/api/month?month={month}")
        self.assertEqual(flows["depenses"], 0.0)
        self.assertEqual(flows["epargne"], 200.0)
        self.assertEqual(flows["transferts_internes"], 0.0)

    def test_keyword_detection_at_import(self):
        text = ("Date,Description,Amount\n"
                f"{month_key()}-10,VIR SEPA VERS REVOLUT,-500.00\n")
        preview = self.post("/api/imports/preview", {"text": text})
        line = preview["lignes"][0]
        self.assertEqual(line["category"], "Transfert interne")
        # Depuis la fusion, un motif de virement EST une regle : meme resultat,
        # mais annonce comme tel, et visible dans le tableau des regles.
        self.assertEqual(line["origine"], "regle")
        self.assertIn("revolut", [r["pattern"] for r in self.get("/api/rules")])

    def test_motif_de_virement_supprimable(self):
        """Ces motifs etaient caches dans un reglage : on ne pouvait ni les
        voir dans le tableau des regles, ni en retirer un seul."""
        regle = next(r for r in self.get("/api/rules") if r["pattern"] == "revolut")
        self.client.delete("/api/rules/" + regle["id"])
        text = ("Date,Description,Amount" + chr(10)
                + month_key() + "-10,VIR SEPA VERS REVOLUT,-500.00" + chr(10))
        preview = self.post("/api/imports/preview", {"text": text})
        self.assertNotEqual(preview["lignes"][0]["category"], "Transfert interne")

    def test_pair_detection_across_two_statements(self):
        month = month_key()
        lcl = self.post("/api/imports/confirm", {
            "source": "LCL",
            "lignes": [{"date": f"{month}-10", "description": "VIR EMIS",
                        "amount": -500, "category": "Non categorise"}]})
        self.post("/api/imports/confirm", {
            "source": "Revolut",
            "lignes": [{"date": f"{month}-11", "description": "Top-Up by card",
                        "amount": 500, "category": "Non categorise"}]})
        self.assertIsNotNone(lcl["import_id"])

        detected = self.get("/api/transfers/detect")
        self.assertEqual(detected["total"], 1)
        pair = detected["paires"][0]
        self.assertEqual(pair["montant"], 500.0)
        self.assertEqual(pair["ecart_jours"], 1)

        ids = [pair["sortie"]["id"], pair["entree"]["id"]]
        applied = self.post("/api/transfers/apply", {"ids": ids})
        self.assertEqual(applied["modifiees"], 2)

        flows = self.get(f"/api/month?month={month}")
        self.assertEqual(flows["depenses"], 0.0)
        self.assertEqual(flows["revenus"], 0.0)

    def test_same_statement_is_never_paired(self):
        """Garde-fou : un salaire et une depense du meme releve ne sont pas
        un virement entre comptes, meme au meme montant."""
        month = month_key()
        self.post("/api/imports/confirm", {
            "source": "LCL",
            "lignes": [
                {"date": f"{month}-10", "description": "SALAIRE", "amount": 500,
                 "category": "Salaire"},
                {"date": f"{month}-11", "description": "LOYER", "amount": -500,
                 "category": "Logement"},
            ]})
        self.assertEqual(self.get("/api/transfers/detect")["total"], 0)

    def test_manual_entries_are_never_paired(self):
        """Deux saisies manuelles (sans import) restent hors rapprochement."""
        month = month_key()
        self.post("/api/transactions", {
            "date": f"{month}-10", "description": "A", "amount": -300})
        self.post("/api/transactions", {
            "date": f"{month}-11", "description": "B", "amount": 300})
        self.assertEqual(self.get("/api/transfers/detect")["total"], 0)

    def test_migration_adds_category_to_an_existing_database(self):
        """Une base creee avant l'ajout doit recevoir la categorie."""
        # Simule une base anterieure : liste de categories sans « Transfert interne ».
        self.client.put("/api/settings", json={
            "categories_depenses": ["Alimentation", "Logement"]})
        self.assertNotIn("Transfert interne",
                         self.get("/api/meta")["categories_depenses"])
        # Relance de l'application sur la meme base.
        app = create_app(self.db_path)
        categories = app.test_client().get("/api/meta").get_json()["categories_depenses"]
        self.assertIn("Transfert interne", categories)
        self.assertIn("Alimentation", categories)   # les choix existants sont gardes

    def test_far_apart_dates_are_not_paired(self):
        month = month_key()
        self.post("/api/imports/confirm", {
            "source": "LCL",
            "lignes": [{"date": f"{month}-01", "description": "VIR", "amount": -500,
                        "category": "Non categorise"}]})
        self.post("/api/imports/confirm", {
            "source": "Revolut",
            "lignes": [{"date": f"{month}-25", "description": "Top-Up", "amount": 500,
                        "category": "Non categorise"}]})
        self.assertEqual(self.get("/api/transfers/detect")["total"], 0)


class TestRepartitionParNom(ApiTestCase):
    """Une poche sans type coche se reconnait au nom d'un type ou d'un produit."""

    def test_poche_au_nom_d_un_produit(self):
        ids = {}
        for typ, label in (("Livret", "Livret A"), ("Livret", "Revolut Epargne"), ("PEA", "Mon PEA")):
            ids[label] = self.post("/api/assets", {"type": typ, "label": label,
                                                   "date_acquisition": "2024-01-02",
                                                   "valeur_acquisition": 5000})["id"]
        for label, montant in (("Livret A", 500), ("Revolut Epargne", 100), ("Mon PEA", 400)):
            self.post(f"/api/assets/{ids[label]}/movements", {
                "date": "2024-03-31", "montant": montant, "type": "versement"})
        self.client.put("/api/settings", json={"repartition_cible": [
            {"label": "Livret A", "types": [], "pct": 50},
            {"label": "PEA", "types": [], "pct": 50},
        ]})
        rep = self.get("/api/overview?month=2024-03")["repartition"]
        par_nom = {b["label"]: b for b in rep["buckets"]}
        self.assertEqual(par_nom["Livret A"]["montant"], 500.0)
        self.assertEqual(par_nom["PEA"]["montant"], 400.0)
        self.assertEqual(rep["base"], 900.0)
        self.assertEqual(rep["hors_poches"], 100.0)

    def test_un_mois_declare_ne_compte_que_ses_saisies(self):
        """Le bouton fait foi : ni l'achat noté au fil du mois, ni l'écart lu
        sur la valorisation d'un livret ne s'ajoutent à ce qu'on a déclaré."""
        livret = self.post("/api/assets", {"type": "Livret", "label": "Livret A",
                                           "date_acquisition": "2024-01-02",
                                           "valeur_acquisition": 1300})["id"]
        pea = self.post("/api/assets", {"type": "PEA", "label": "PEA",
                                        "date_acquisition": "2024-01-02",
                                        "valeur_acquisition": 0})["id"]
        self.post(f"/api/assets/{livret}/movements", {
            "date": "2024-03-07", "montant": 1100, "type": "valorisation"})
        self.post(f"/api/assets/{pea}/movements", {
            "date": "2024-03-07", "montant": 150, "type": "versement"})
        self.post("/api/versements-du-mois", {"date": "2024-03-31", "versements": [
            {"asset_id": livret, "montant": 600},
            {"asset_id": pea, "montant": 700},
        ]})
        self.client.put("/api/settings", json={"repartition_cible": [
            {"label": "Livret A", "types": [], "pct": 50},
            {"label": "PEA", "types": [], "pct": 50}]})
        ov = self.get("/api/overview?month=2024-03")
        self.assertEqual(ov["mois"]["epargne"], 1300.0)
        self.assertEqual(ov["repartition"]["base"], 1300.0)
        par_nom = {b["label"]: b["montant"] for b in ov["repartition"]["buckets"]}
        self.assertEqual(par_nom, {"Livret A": 600.0, "PEA": 700.0})

    def test_mois_sans_versement(self):
        self.client.put("/api/settings", json={"repartition_cible": [
            {"label": "PEA", "types": ["PEA"], "pct": 100}]})
        rep = self.get("/api/overview?month=2024-03")["repartition"]
        self.assertEqual(rep["base"], 0)
        self.assertIsNone(rep["buckets"][0]["ecart_pct"])


class TestSettingsAndRules(ApiTestCase):
    def test_settings_round_trip(self):
        self.client.put("/api/settings", json={
            "repartition_cible": [{"label": "PEA", "types": ["PEA"], "pct": 100}],
            "frais_annuels": {"2026": {"ter": 45, "courtage": 12}},
        })
        settings = self.get("/api/settings")
        self.assertEqual(settings["repartition_cible"][0]["pct"], 100)
        # Les frais sont desormais CALCULES depuis les mouvements, produit par
        # produit. L'ancien reglage global ne se saisit plus, mais ce qu'il
        # portait deja n'est pas perdu : il est compte a part, sous son nom,
        # parce qu'on ne sait pas a quel produit l'attribuer.
        m = self.get("/api/metrics")
        self.assertEqual(m["frais_annuels"], 57.0)
        detail = m["frais_annuels_detail"]
        self.assertEqual([f["label"] for f in detail], ["Non rattaches (ancien reglage)"])

    def test_apply_rules_to_existing_transactions(self):
        self.post("/api/transactions", {
            "date": f"{month_key()}-08", "description": "VIR PAPA AIDE",
            "amount": 300, "category": "Non categorise",
        })
        self.post("/api/rules", {
            "pattern": "PAPA", "cible_type": "type_revenu", "valeur": "Argent parents",
        })
        res = self.post("/api/rules/apply", {"seulement_non_categorise": True})
        self.assertEqual(res["modifiees"], 1)
        txs = self.get(f"/api/transactions?month={month_key()}")
        self.assertEqual(txs[0]["category"], "Argent parents")


if __name__ == "__main__":
    unittest.main()


class TestVersementsDuMois(ApiTestCase):
    """Saisir en une fois ce qu'on a investi sur le mois ecoule."""

    def setUp(self):
        super().setUp()
        self.livret = self.post("/api/assets", {
            "type": "Livret", "label": "Livret A",
            "date_acquisition": "2024-01-02", "valeur_acquisition": 1000,
        })["id"]
        self.pea = self.post("/api/assets", {
            "type": "PEA", "label": "PEA",
            "date_acquisition": "2024-01-02", "valeur_acquisition": 0,
        })["id"]
        self.post(f"/api/assets/{self.pea}/positions", {
            "ticker": "CW8", "quantite": 2, "prix_unitaire": 100, "date": "2024-01-05",
        })

    def test_les_supports_et_leurs_lignes(self):
        res = self.get("/api/versements-du-mois?mois=2024-03")
        self.assertEqual(res["date"], "2024-03-31")
        par_id = {s["id"]: s for s in res["supports"]}
        self.assertEqual(par_id[self.livret]["lignes"], [])
        self.assertEqual([l["ticker"] for l in par_id[self.pea]["lignes"]], ["CW8"])

    def test_par_defaut_le_mois_ecoule(self):
        from datetime import date
        t = date.today()
        attendu = f"{t.year:04d}-{t.month - 1:02d}" if t.month > 1 else f"{t.year - 1}-12"
        self.assertEqual(self.get("/api/versements-du-mois")["mois"], attendu)

    def test_compte_dans_l_epargne_du_mois_choisi(self):
        res = self.post("/api/versements-du-mois", {"date": "2024-03-31", "versements": [
            {"asset_id": self.livret, "montant": 300},
            {"asset_id": self.pea, "montant": 210, "ticker": "CW8", "quantite": 2},
        ]})
        self.assertEqual((res["crees"], res["total"]), (2, 510.0))
        self.assertEqual(self.get("/api/overview?month=2024-03")["mois"]["epargne"], 510.0)
        self.assertEqual(self.get("/api/overview?month=2024-04")["mois"]["epargne"], 0)
        par_id = {s["id"]: s for s in self.get("/api/versements-du-mois?mois=2024-03")["supports"]}
        self.assertEqual(par_id[self.livret]["deja_verse"], 300.0)

    def test_plusieurs_lignes_d_un_meme_compte(self):
        self.post(f"/api/assets/{self.pea}/positions", {
            "ticker": "ESE", "quantite": 1, "prix_unitaire": 50, "date": "2024-01-05",
        })
        res = self.post("/api/versements-du-mois", {"date": "2024-03-31", "versements": [
            {"asset_id": self.pea, "montant": 100, "ticker": "CW8", "quantite": 1},
            {"asset_id": self.pea, "montant": 60, "ticker": "ESE", "quantite": 1},
        ]})
        self.assertEqual((res["crees"], res["total"]), (2, 160.0))
        par_id = {s["id"]: s for s in self.get("/api/versements-du-mois?mois=2024-03")["supports"]}
        self.assertEqual(par_id[self.pea]["deja_verse"], 160.0)

    def test_une_ligne_cotee_demande_ligne_et_quantite_et_rien_n_est_ecrit(self):
        for v in ({"asset_id": self.pea, "montant": 100},
                  {"asset_id": self.pea, "montant": 100, "ticker": "CW8"}):
            res = self.client.post("/api/versements-du-mois", json={
                "date": "2024-03-31",
                "versements": [{"asset_id": self.livret, "montant": 50}, v]})
            self.assertEqual(res.status_code, 400)
        self.assertEqual(self.get("/api/overview?month=2024-03")["mois"]["epargne"], 0)

    def test_un_versement_sans_ligne_n_invente_pas_de_ligne(self):
        av = self.post("/api/assets", {
            "type": "AssuranceVie", "label": "AV",
            "date_acquisition": "2024-01-02", "valeur_acquisition": 0,
        })["id"]
        self.post(f"/api/assets/{av}/movements",
                  {"type": "valorisation", "montant": 1000, "date": "2024-02-01"})
        self.post("/api/versements-du-mois", {"date": "2024-03-31", "versements": [
            {"asset_id": av, "montant": 200}]})
        self.assertEqual(self.get(f"/api/assets/{av}")["asset"]["valeur"], 1200.0)
        pos = self.get(f"/api/assets/{av}/positions")
        self.assertEqual(pos["lignes"], [])
        self.assertEqual(pos["investi_total"], 200.0)


class TestExportPng(ApiTestCase):
    """Un graphique enregistre en PNG, sans jamais sortir de son dossier."""

    PNG = "data:image/png;base64," + __import__("base64").b64encode(
        b"\x89PNG\r\n\x1a\n" + b"\x00" * 16).decode()

    def setUp(self):
        super().setUp()
        self.dossier = tempfile.mkdtemp()
        self.app.config["EXPORT_DIR"] = self.dossier

    def tearDown(self):
        __import__("shutil").rmtree(self.dossier, ignore_errors=True)
        super().tearDown()

    def test_ecrit_sans_ecraser(self):
        a = self.post("/api/export/png", {"image": self.PNG, "nom": "depenses-2026-10"})
        b = self.post("/api/export/png", {"image": self.PNG, "nom": "depenses-2026-10"})
        self.assertEqual(a["fichier"], "depenses-2026-10.png")
        self.assertEqual(b["fichier"], "depenses-2026-10 (2).png")
        self.assertEqual(sorted(os.listdir(self.dossier)), sorted([a["fichier"], b["fichier"]]))

    def test_le_nom_ne_sort_pas_du_dossier(self):
        res = self.post("/api/export/png", {"image": self.PNG, "nom": "../../evil"})
        self.assertEqual(os.path.dirname(res["chemin"]), self.dossier)

    def test_refuse_ce_qui_n_est_pas_un_png(self):
        for image in ("", "data:image/jpeg;base64,AAAA", "data:image/png;base64,QUJD"):
            res = self.client.post("/api/export/png", json={"image": image})
            self.assertEqual(res.status_code, 400)
        self.assertEqual(os.listdir(self.dossier), [])
