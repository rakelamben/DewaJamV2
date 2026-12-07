import unittest
from datetime import date

from eis.analytics import (
    build_exception_candidates,
    compute_forecast,
    compute_rfm_segments,
    evaluate_kpi_status,
    simulate_what_if,
)


class TestEisAnalytics(unittest.TestCase):
    def test_kpi_status_higher_and_lower(self):
        status, ach, var = evaluate_kpi_status(120, 100, 80, 60, "higher")
        self.assertEqual(status, "green")
        self.assertEqual(ach, 120.0)
        self.assertEqual(var, 20.0)

        status_y, _, _ = evaluate_kpi_status(85, 100, 80, 60, "higher")
        self.assertEqual(status_y, "yellow")

        status_r, _, _ = evaluate_kpi_status(55, 100, 80, 60, "higher")
        self.assertEqual(status_r, "red")

        status_low_g, _, _ = evaluate_kpi_status(3, 5, 10, 15, "lower")
        self.assertEqual(status_low_g, "green")

        status_low_r, _, _ = evaluate_kpi_status(18, 5, 10, 15, "lower")
        self.assertEqual(status_low_r, "red")

        status_u, ach_u, _ = evaluate_kpi_status(50, None, None, None, "higher")
        self.assertEqual(status_u, "unknown")
        self.assertIsNone(ach_u)

    def test_rfm_segmentation(self):
        customers = [
            {"customer_id": "c1", "nama": "Budi"},
            {"customer_id": "c2", "nama": "Siti"},
            {"customer_id": "c3", "nama": "Andi"},
        ]
        transactions = [
            {"customer_id": "c1", "tanggal_transaksi": "2026-11-25", "total_harga": 10000000, "status": "completed"},
            {"customer_id": "c1", "tanggal_transaksi": "2026-11-20", "total_harga": 8000000, "status": "completed"},
            {"customer_id": "c1", "tanggal_transaksi": "2026-11-10", "total_harga": 7000000, "status": "completed"},
            {"customer_id": "c2", "tanggal_transaksi": "2026-11-24", "total_harga": 1500000, "status": "completed"},
            {"customer_id": "c3", "tanggal_transaksi": "2026-02-01", "total_harga": 500000, "status": "completed"},
        ]
        result = compute_rfm_segments(transactions, customers, date(2026, 11, 26))
        self.assertEqual(len(result), 3)
        self.assertEqual(result[0]["customer_id"], "c1")
        self.assertEqual(result[0]["segment"], "Champions")

    def test_forecasting_moving_average_and_exponential_smoothing(self):
        history = [
            (date(2026, 7, 1), 100.0),
            (date(2026, 8, 1), 120.0),
            (date(2026, 9, 1), 140.0),
            (date(2026, 10, 1), 160.0),
        ]
        ma = compute_forecast(history, periode_tipe="monthly", method="moving_average", periods_ahead=2, window=3)
        self.assertEqual(len(ma), 2)
        self.assertEqual(ma[0]["periode_mulai"], "2026-11-01")
        self.assertAlmostEqual(ma[0]["forecast_value"], 140.0, places=2)
        self.assertLessEqual(ma[0]["lower_bound"], ma[0]["forecast_value"])
        self.assertGreaterEqual(ma[0]["upper_bound"], ma[0]["forecast_value"])

        es = compute_forecast(history, periode_tipe="quarterly", method="exponential_smoothing", periods_ahead=2, alpha=0.5)
        self.assertEqual(len(es), 2)
        self.assertGreater(es[0]["forecast_value"], 100.0)

    def test_what_if_simulation(self):
        product_facts = [
            {"product_id": "p1", "product_name": "Diver 200M", "category": "Jam Tangan Pria", "quantity_sold": 10, "revenue": 10000000, "total_cost": 6000000},
            {"product_id": "p2", "product_name": "Smart Watch", "category": "Smartwatch", "quantity_sold": 5, "revenue": 5000000, "total_cost": 3000000},
        ]
        assumptions = [
            {"assumption_type": "discount_change", "kategori": "Smartwatch", "nilai_persen": 10},
            {"assumption_type": "quantity_change", "kategori": "Smartwatch", "nilai_persen": 20},
        ]
        sim = simulate_what_if(product_facts, assumptions)
        self.assertEqual(sim["base_revenue"], 15000000.0)
        self.assertEqual(sim["base_profit"], 6000000.0)
        # Smartwatch: qty 5 -> 6, price 1,000,000 -> 900,000 => rev 5,400,000, cost 3,600,000
        self.assertEqual(sim["projected_revenue"], 15400000.0)
        self.assertEqual(sim["projected_cost"], 9600000.0)
        self.assertEqual(sim["projected_profit"], 5800000.0)

    def test_exception_detection_with_dedupe_keys(self):
        rules = [
            {"rule_id": "r1", "kode_rule": "LOW_STOCK", "severity_default": "warning", "is_active": True},
            {"rule_id": "r2", "kode_rule": "NEGATIVE_MARGIN", "severity_default": "critical", "is_active": True},
            {"rule_id": "r3", "kode_rule": "HIGH_CANCELLATION", "severity_default": "warning", "parameter": {"cancellation_rate_percent": 10}, "is_active": True},
            {"rule_id": "r4", "kode_rule": "PENDING_WORKFLOW", "severity_default": "warning", "parameter": {"max_pending_days": 3}, "is_active": True},
            {"rule_id": "r5", "kode_rule": "LATE_SUPPLIER_PO", "severity_default": "warning", "is_active": True},
        ]
        cands = build_exception_candidates(
            rules=rules,
            inventory_snapshots=[{"product_id": "p1", "product_name": "Watch A", "stock_quantity": 0, "reorder_point": 5}],
            product_facts=[{"product_id": "p2", "product_name": "Watch B", "revenue": 1000, "total_cost": 1500, "profit": -500}],
            sales_facts=[{"transaction_count": 8, "cancelled_transaction_count": 2}],
            pending_workflows=[
                {"request_id": "wf1", "title": "Adjust Stok", "tipe_request": "stock_adjustment", "current_status": "pending", "created_at": "2026-11-20T00:00:00Z"},
                {"request_id": "wf2", "title": "Suplai Cabang", "tipe_request": "branch_replenishment", "current_status": "pending", "created_at": "2026-11-20T00:00:00Z"},
            ],
            supplier_purchases=[{"purchase_id": "po1", "no_po": "PO-99", "status": "dipesan", "tanggal_estimasi_terima": "2026-11-18"}],
            as_of_date=date(2026, 11, 26),
        )
        self.assertEqual(len(cands), 5)
        self.assertEqual(len({c["dedupe_key"] for c in cands}), 5)
        ref_tables = {c["reference_table"] for c in cands}
        self.assertIn("tps_toko_jam.products", ref_tables)
        self.assertIn("oas_toko_jam.workflow_requests", ref_tables)
        self.assertIn("tps_toko_jam.supplier_purchases", ref_tables)


if __name__ == "__main__":
    unittest.main()
