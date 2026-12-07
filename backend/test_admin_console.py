import unittest

from fastapi import HTTPException

from core.admin_console import _is_banned, role_target_config, validate_account_update_guard


class TestAdminConsoleHelpers(unittest.TestCase):
    def test_role_target_config_mapping(self):
        self.assertEqual(role_target_config("admin"), ("admins", "admin", None))
        self.assertEqual(role_target_config("executive"), ("executives", "executive", None))
        self.assertEqual(role_target_config("manager"), ("managers", "manager", None))
        self.assertEqual(role_target_config("staf_operasional"), ("staff", "staff", "staf_operasional"))
        self.assertEqual(role_target_config("staf_gudang"), ("staff", "staff", "staf_gudang"))
        with self.assertRaises(HTTPException):
            role_target_config("unknown_role")

    def test_self_lockout_guards(self):
        with self.assertRaises(HTTPException) as ctx1:
            validate_account_update_guard(
                actor_entity_id="p-1",
                target_personnel_id="p-1",
                new_role=None,
                is_active=False,
            )
        self.assertEqual(ctx1.exception.status_code, 400)

        with self.assertRaises(HTTPException) as ctx2:
            validate_account_update_guard(
                actor_entity_id="p-1",
                target_personnel_id="p-1",
                new_role="manager",
                is_active=True,
            )
        self.assertEqual(ctx2.exception.status_code, 400)

        # Updating another user is allowed
        validate_account_update_guard(
            actor_entity_id="p-1",
            target_personnel_id="p-2",
            new_role="manager",
            is_active=False,
        )

    def test_is_banned_helper(self):
        self.assertFalse(_is_banned(None))
        self.assertTrue(_is_banned("2099-01-01T00:00:00Z"))
        self.assertFalse(_is_banned("2020-01-01T00:00:00Z"))


if __name__ == "__main__":
    unittest.main()
