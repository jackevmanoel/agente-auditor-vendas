import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.domain import audit_prices, consolidate, morning_report  # noqa: E402
from app.pipeline import load_seed, run_agent  # noqa: E402


def mini_seed():
    return {
        "brand": "Teste", "endDate": "2026-12-24", "monthlyGoal": 30000,
        "channels": [{"id": "loja-propria", "name": "Loja própria"},
                     {"id": "marketplace", "name": "Marketplaces"}],
        "products": [{"id": "p1", "name": "Produto 1", "sitePrice": 100.0}],
        "sellers": ["Ana"],
        "orders": [
            {"id": "1", "date": "2026-12-24", "channelId": "loja-propria", "productId": "p1",
             "seller": "Ana", "qty": 2, "revenue": 200.0, "cost": 100.0},
            {"id": "2", "date": "2026-12-20", "channelId": "marketplace", "productId": "p1",
             "seller": None, "qty": 1, "revenue": 100.0, "cost": 60.0},
            {"id": "3", "date": "2026-11-20", "channelId": "loja-propria", "productId": "p1",
             "seller": "Ana", "qty": 1, "revenue": 150.0, "cost": 75.0},
        ],
        "ads": [{"date": "2026-12-24", "channelId": "loja-propria", "investment": 30.0}],
        "listings": [],
    }


class ConsolidateTest(unittest.TestCase):
    def test_kpis_and_comparison(self):
        kpis = consolidate(mini_seed(), days=30)
        self.assertEqual(kpis["revenue"], 300.0)
        self.assertEqual(kpis["previousRevenue"], 150.0)
        self.assertEqual(kpis["revenueDeltaPct"], 100.0)
        self.assertEqual(kpis["margin"], 140.0)
        self.assertEqual(kpis["roas"], 10.0)
        self.assertEqual(kpis["roi"], round((140 - 30) / 30, 2))
        self.assertEqual(kpis["goalPct"], 1.0)
        self.assertEqual(kpis["byChannel"][0]["channelId"], "loja-propria")
        self.assertEqual(kpis["sellers"][0], {"name": "Ana", "revenue": 200.0, "orders": 1})

    def test_seed_real_shape(self):
        result = run_agent(load_seed(), days=30)
        self.assertGreater(result["kpis"]["revenue"], 0)
        self.assertEqual(len(result["steps"]), 5)
        self.assertIn("Relatório da manhã", result["report"])


class AuditTest(unittest.TestCase):
    def listing(self, listed, reseller="r1"):
        return {"resellerId": reseller, "resellerName": reseller, "responsibleSeller": "Ana",
                "productId": "p1", "productName": "Produto 1", "sitePrice": 100.0,
                "listedPrice": listed, "marketplace": "Marketplace A", "checkedAt": "2026-12-24"}

    def test_tolerance_and_severity(self):
        audit = audit_prices([self.listing(100.0), self.listing(100.4, "r2"),
                              self.listing(90.0, "r3"), self.listing(112.0, "r3")])
        self.assertEqual(audit["checked"], 4)
        self.assertEqual(audit["infractionCount"], 2)
        self.assertEqual(audit["compliantPct"], 50.0)
        self.assertEqual(audit["byReseller"][0]["resellerId"], "r3")
        self.assertEqual(audit["byReseller"][0]["infractions"], 2)
        self.assertTrue(all(i["severity"] == "alta" for i in audit["infractions"]))
        self.assertTrue(all(i["alertTo"] == "Ana" for i in audit["infractions"]))


class ReportTest(unittest.TestCase):
    def test_report_mentions_core_numbers(self):
        kpis = consolidate(mini_seed(), days=30)
        audit = audit_prices([])
        report = morning_report(kpis, audit)
        self.assertIn("R$ 300,00", report)
        self.assertIn("ROAS 10.00x", report)


if __name__ == "__main__":
    unittest.main()
