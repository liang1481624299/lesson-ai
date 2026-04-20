import tempfile
import unittest
from pathlib import Path

from lib.user_auth import UserAuthManager


class UserAuthManagerTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = str(Path(self.temp_dir.name) / "user_auth.db")
        self.manager = UserAuthManager(self.db_path, session_ttl_hours=24)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_session_persists_after_manager_restart(self):
        register_result = self.manager.register_user(
            username="student01",
            password="secret123",
            nickname="Student 01",
        )
        self.assertTrue(register_result["success"])

        login_result = self.manager.login_user("student01", "secret123")
        self.assertTrue(login_result["success"])

        restarted_manager = UserAuthManager(self.db_path, session_ttl_hours=24)
        session_state = restarted_manager.validate_session(login_result["session_id"])

        self.assertTrue(session_state["valid"])
        self.assertEqual(session_state["username"], "student01")
        self.assertEqual(session_state["user_id"], login_result["user_id"])

    def test_storage_health_reports_users_and_sessions_tables(self):
        health = self.manager.get_storage_health()

        self.assertTrue(health["ok"])
        self.assertIn("users", health["tables"])
        self.assertIn("sessions", health["tables"])


if __name__ == "__main__":
    unittest.main()
