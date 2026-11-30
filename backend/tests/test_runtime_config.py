import os
import unittest
from unittest.mock import patch

from lib.runtime_config import get_server_port, get_session_ttl_hours, is_neo4j_required


class RuntimeConfigTests(unittest.TestCase):
    def test_get_server_port_uses_valid_env_value(self):
        with patch.dict(os.environ, {"SERVER_PORT": "18080"}, clear=False):
            self.assertEqual(get_server_port(), 18080)

    def test_get_server_port_falls_back_when_invalid(self):
        with patch.dict(os.environ, {"SERVER_PORT": "99999"}, clear=False):
            self.assertEqual(get_server_port(), 8000)

    def test_session_ttl_hours_defaults_to_168(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(get_session_ttl_hours(), 168)

    def test_neo4j_required_parses_boolean(self):
        with patch.dict(os.environ, {"NEO4J_REQUIRED": "true"}, clear=False):
            self.assertTrue(is_neo4j_required())


if __name__ == "__main__":
    unittest.main()
