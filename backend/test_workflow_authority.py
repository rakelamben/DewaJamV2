import unittest

from core.auth import InternalUser
from workflow import resolve_workflow_routing


def _user(role: str, entity_id: str = "u-1") -> InternalUser:
    return InternalUser(
        auth_user_id=f"auth-{role}",
        name=role.title(),
        email=f"{role}@dewajam.id",
        role=role,
        entity_type="personnel",
        entity_id=entity_id,
        capabilities={"*"},
    )


class TestWorkflowAuthorityRouting(unittest.TestCase):
    def test_branch_replenishment_skip_authorization(self):
        staf_route = resolve_workflow_routing("branch_replenishment", _user("staf_operasional"))
        self.assertFalse(staf_route["auto_approve"])
        self.assertEqual(staf_route["approval_mode"], "standard")
        self.assertIn("manager", staf_route["required_approver_roles"])

        for role in ("manager", "executive", "admin"):
            route = resolve_workflow_routing("branch_replenishment", _user(role))
            self.assertTrue(route["auto_approve"], f"{role} should auto-approve replenishment")
            self.assertFalse(route["auto_execute"])
            self.assertEqual(route["approval_mode"], "auto_approved_authority")

    def test_sensitive_stock_mutation_escalation_and_override(self):
        for mut_type in ("adjustment", "damaged", "return_in", "return_out"):
            staf_route = resolve_workflow_routing(mut_type, _user("staf_gudang"))
            self.assertFalse(staf_route["auto_approve"])
            self.assertEqual(staf_route["approval_mode"], "standard")
            self.assertEqual(staf_route["required_approver_roles"], ["manager", "executive", "admin"])

            mgr_route = resolve_workflow_routing(mut_type, _user("manager"))
            self.assertFalse(mgr_route["auto_approve"])
            self.assertEqual(mgr_route["approval_mode"], "escalated_to_executive")
            self.assertEqual(mgr_route["required_approver_roles"], ["executive", "admin"])

            for top_role in ("executive", "admin"):
                top_route = resolve_workflow_routing(mut_type, _user(top_role))
                self.assertTrue(top_route["auto_approve"])
                self.assertTrue(top_route["auto_execute"])
                self.assertEqual(top_route["approval_mode"], "auto_approved_authority")


if __name__ == "__main__":
    unittest.main()
