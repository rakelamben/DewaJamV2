import unittest

from core.config import (
    SCHEMA_CORE,
    SCHEMA_EIS,
    SCHEMA_ISS,
    SCHEMA_KMS,
    SCHEMA_MIS,
    SCHEMA_OAS,
    SCHEMA_TPS,
)
from core.db import TABLE_SCHEMA_MAP, resolve_schema
from core.permissions import (
    ALLOWED_INTERNAL_ROLES,
    CAPABILITY_CATALOG,
    ROLE_CAPABILITIES,
    get_role_capabilities,
)


class RbacAndSchemaTest(unittest.TestCase):
    def test_all_schemas_have_toko_jam_suffix(self):
        schemas = {
            SCHEMA_CORE,
            SCHEMA_TPS,
            SCHEMA_OAS,
            SCHEMA_KMS,
            SCHEMA_MIS,
            SCHEMA_ISS,
            SCHEMA_EIS,
        }
        self.assertEqual(len(schemas), 7)
        for schema in schemas:
            self.assertTrue(schema.endswith("_toko_jam"), f"Schema {schema} missing _toko_jam suffix")

    def test_all_76_active_tables_mapped(self):
        self.assertEqual(len(TABLE_SCHEMA_MAP), 76)
        self.assertEqual(resolve_schema("user_profiles"), SCHEMA_CORE)
        self.assertEqual(resolve_schema("executives"), SCHEMA_CORE)
        self.assertEqual(resolve_schema("transactions"), SCHEMA_TPS)
        self.assertEqual(resolve_schema("mis_stock_movements"), SCHEMA_TPS)
        self.assertEqual(resolve_schema("workflow_requests"), SCHEMA_OAS)
        self.assertEqual(resolve_schema("knowledge_policies"), SCHEMA_KMS)
        self.assertEqual(resolve_schema("mis_daily_sales_summary"), SCHEMA_MIS)
        self.assertEqual(resolve_schema("iss_dss_scenarios"), SCHEMA_ISS)
        self.assertEqual(resolve_schema("iss_es_rules"), SCHEMA_ISS)
        self.assertEqual(resolve_schema("sales_daily_facts"), SCHEMA_EIS)

    def test_five_canonical_roles_matrix(self):
        self.assertEqual(
            ALLOWED_INTERNAL_ROLES,
            {"admin", "executive", "manager", "staf_operasional", "staf_gudang"},
        )
        catalog_codes = {code for code, *_ in CAPABILITY_CATALOG}
        for role in ALLOWED_INTERNAL_ROLES:
            self.assertIn(role, ROLE_CAPABILITIES)
            caps = ROLE_CAPABILITIES[role]
            if "*" not in caps:
                unknown = caps - catalog_codes
                self.assertEqual(unknown, set(), f"Role {role} has unknown capabilities: {unknown}")

        # Admin: SysAdmin (IAM + System Console + Global Read-Only Diagnostics, NO POS/physical/business decisions)
        admin_caps = set(get_role_capabilities("admin"))
        self.assertNotIn("*", admin_caps)
        self.assertIn("core.users.manage", admin_caps)
        self.assertIn("core.system.manage", admin_caps)
        self.assertIn("oas.activity_logs.view", admin_caps)
        self.assertIn("eis.etl.run", admin_caps)
        self.assertIn("mis.dashboard.view", admin_caps)
        self.assertIn("tps.warehouse.view", admin_caps)
        self.assertNotIn("tps.pos.create", admin_caps)
        self.assertNotIn("tps.warehouse.create", admin_caps)
        self.assertNotIn("tps.purchases.receive", admin_caps)
        self.assertNotIn("dss.decide", admin_caps)
        self.assertNotIn("eis.decision.manage", admin_caps)

        # Executive: full EIS, read/export MIS, decide DSS, no POS/Warehouse/Master manage
        exec_caps = set(get_role_capabilities("executive"))
        self.assertIn("eis.view", exec_caps)
        self.assertIn("eis.etl.run", exec_caps)
        self.assertIn("eis.decision.manage", exec_caps)
        self.assertIn("eis.scenario.manage", exec_caps)
        self.assertIn("mis.profitability.view", exec_caps)
        self.assertIn("dss.decide", exec_caps)
        self.assertIn("oas.workflows.approve", exec_caps)
        self.assertIn("tps.replenishment.view", exec_caps)
        self.assertIn("tps.replenishment.create", exec_caps)
        self.assertNotIn("tps.pos.access", exec_caps)
        self.assertNotIn("tps.warehouse.create", exec_caps)
        self.assertNotIn("tps.products.manage", exec_caps)
        self.assertNotIn("es.rules.manage", exec_caps)
        self.assertNotIn("core.users.manage", exec_caps)
        self.assertNotIn("core.system.manage", exec_caps)

        # Manager: full tactical (MIS, DSS, ES, KMS, OAS, TPS), no EIS
        mgr_caps = set(get_role_capabilities("manager"))
        self.assertIn("mis.kpi.manage", mgr_caps)
        self.assertIn("dss.weights.manage", mgr_caps)
        self.assertIn("es.rules.manage", mgr_caps)
        self.assertIn("oas.workflows.approve", mgr_caps)
        self.assertIn("oas.shifts.manage", mgr_caps)
        self.assertNotIn("eis.view", mgr_caps)
        self.assertNotIn("eis.decision.manage", mgr_caps)
        self.assertNotIn("eis.scenario.manage", mgr_caps)
        self.assertNotIn("core.users.manage", mgr_caps)
        self.assertNotIn("core.system.manage", mgr_caps)

        # Staf operasional restrictions (front-office only: no MIS, DSS, EIS, or correspondence create)
        ops_caps = set(get_role_capabilities("staf_operasional"))
        self.assertIn("tps.pos.access", ops_caps)
        self.assertIn("tps.pos.view", ops_caps)
        self.assertIn("tps.replenishment.view", ops_caps)
        self.assertIn("tps.replenishment.create", ops_caps)
        self.assertNotIn("tps.replenishment.fulfill", ops_caps)
        self.assertNotIn("tps.purchases.view", ops_caps)
        self.assertNotIn("tps.fulfillment.view", ops_caps)
        self.assertIn("tps.stores.view", ops_caps)
        self.assertIn("tps.products.view", ops_caps)
        self.assertIn("oas.workflows.create", ops_caps)
        self.assertIn("es.view", ops_caps)
        self.assertIn("oas.correspondence.disposition", ops_caps)
        self.assertIn("oas.shifts.view", ops_caps)
        self.assertNotIn("oas.shifts.manage", ops_caps)
        self.assertNotIn("mis.dashboard.view", ops_caps)
        self.assertNotIn("mis.sales.view", ops_caps)
        self.assertNotIn("oas.correspondence.create", ops_caps)
        self.assertNotIn("tps.products.manage", ops_caps)
        self.assertNotIn("tps.warehouse.view", ops_caps)
        self.assertNotIn("oas.workflows.approve", ops_caps)
        self.assertNotIn("oas.activity_logs.view", ops_caps)
        self.assertNotIn("dss.view", ops_caps)
        self.assertNotIn("eis.view", ops_caps)

        from workflow import APPROVAL_TYPES
        self.assertIn("branch_replenishment", APPROVAL_TYPES)

        # Staf gudang restrictions (back-office only: no MIS, DSS, EIS, workflow approve, or correspondence create)
        gudang_caps = set(get_role_capabilities("staf_gudang"))
        self.assertIn("tps.warehouse.view", gudang_caps)
        self.assertIn("tps.warehouse.create", gudang_caps)
        self.assertIn("tps.replenishment.view", gudang_caps)
        self.assertIn("tps.replenishment.fulfill", gudang_caps)
        self.assertNotIn("tps.replenishment.create", gudang_caps)
        self.assertIn("tps.purchases.view", gudang_caps)
        self.assertIn("tps.purchases.receive", gudang_caps)
        self.assertNotIn("tps.purchases.create", gudang_caps)
        self.assertIn("tps.fulfillment.view", gudang_caps)
        self.assertIn("tps.fulfillment.manage", gudang_caps)
        self.assertIn("es.view", gudang_caps)
        self.assertIn("oas.correspondence.disposition", gudang_caps)
        self.assertIn("oas.shifts.view", gudang_caps)
        self.assertNotIn("oas.shifts.manage", gudang_caps)
        self.assertNotIn("mis.dashboard.view", gudang_caps)
        self.assertNotIn("mis.inventory.view", gudang_caps)
        self.assertNotIn("dss.view", gudang_caps)
        self.assertNotIn("dss.run", gudang_caps)
        self.assertNotIn("oas.correspondence.create", gudang_caps)
        self.assertNotIn("oas.workflows.approve", gudang_caps)
        self.assertNotIn("oas.correspondence.manage", gudang_caps)
        self.assertNotIn("tps.pos.access", gudang_caps)
        self.assertNotIn("mis.sales.view", gudang_caps)
        self.assertNotIn("eis.view", gudang_caps)


if __name__ == "__main__":
    unittest.main()
