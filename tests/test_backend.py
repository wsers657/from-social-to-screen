"""Cas limites du radar et séparation entre fichiers privés et frontend public."""

import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from unittest.mock import patch, Mock
from http.server import ThreadingHTTPServer

from backend.app import Handler, ROOT
from backend.oriane import configuration_status, OrianeClient, OrianeError
from backend.radar import get_radar
from datetime import datetime, timezone


class RadarTests(unittest.TestCase):
    # Fixtures isolées : aucune observation de test n'est servie par le site normal.
    def setUp(self):
        self.now = datetime(2026, 11, 26, 12, tzinfo=timezone.utc)
        self.collection = {"id": "fixture", "query": "Découverte collective", "category": "Découverte",
            "source": "oriane", "provenance": "provider_api", "simulated": False,
            "saved_at": "2026-11-25T12:00:00Z", "records": [{"platform": "youtube"}]}

    def test_empty_radar_has_no_synthetic_fallback(self):
        result = get_radar([], now=self.now)
        self.assertEqual(result["trends"], [])
        self.assertEqual(result["sources"], [])
        self.assertEqual(result["record_count"], 0)
        self.assertEqual(result["metadata"]["mode"], "real_only")
        self.assertFalse(result["metadata"]["simulated"])

    def test_simulations_unknown_origin_and_empty_records_are_excluded(self):
        variants = [{**self.collection, "simulated": value} for value in [True, None, 0]]
        variants += [{**self.collection, "provenance": "unknown"},
                     {**self.collection, "source": "unknown"}, {**self.collection, "records": []}]
        result = get_radar(variants + [self.collection], now=self.now)
        self.assertEqual(len(result["trends"]), 1)
        self.assertNotIn("score", result["trends"][0])
        self.assertNotIn("growth_pct", result["trends"][0])

    def test_periods_do_not_mistake_conservation_for_observation_windows(self):
        old = {**self.collection, "id": "old", "saved_at": "2025-01-01T00:00:00Z"}
        future = {**self.collection, "id": "future", "saved_at": "2027-01-01T00:00:00Z"}
        undated = {**self.collection, "saved_at": "invalid"}
        for period in ['daily', 'weekly', 'monthly', 'yearly']:
            result = get_radar([old, self.collection, future, undated], period, now=self.now)
            self.assertEqual({item['id'] for item in result['trends']}, {'fixture', 'old'})
            self.assertTrue(all(item['comparison'] is None for item in result['trends']))
            self.assertEqual(result['total_in_snapshot'], 2)
            self.assertEqual(result['metadata']['period_basis'], 'observation_window')
        self.assertEqual(len(get_radar([old, self.collection], now=self.now)['trends']), 2)
        with self.assertRaises(ValueError):
            get_radar([], period='invalid')

    def test_search_category_and_observed_platform_counts(self):
        result = get_radar([self.collection], query='DECOUVERTE', category='Découverte', now=self.now)
        self.assertEqual(result['filtered_count'], 1)
        self.assertEqual(result['record_count'], 1)
        self.assertEqual(result['sources'], [{'id': 'youtube', 'name': 'YouTube'}])
        self.assertEqual(get_radar([self.collection], query='absent', now=self.now)['trends'], [])


class OrianeTests(unittest.TestCase):
    def test_secret_presence_never_means_connected_and_never_exposes_value(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / ".env").write_text('ORIANE_API_KEY="sentinel-private-key"\n', encoding="utf-8")
            with patch.dict(os.environ, {}, clear=True):
                status = configuration_status(root)
                self.assertTrue(status["key_present"])
                self.assertFalse(status["connected"])
                self.assertNotIn("sentinel-private-key", json.dumps(status))
            with patch.dict(os.environ, {"ORIANE_API_KEY": ""}, clear=True):
                self.assertFalse(configuration_status(root)["key_present"])
        with self.assertRaises(OrianeError):
            OrianeClient().search("", {"query": "usage culturel"})


class HttpTests(unittest.TestCase):
    def test_disconnected_browser_does_not_trigger_a_second_response(self):
        handler = Handler.__new__(Handler)
        handler.send_response = Mock()
        handler.send_header = Mock()
        handler.end_headers = Mock()
        handler.wfile = Mock()
        handler.wfile.write.side_effect = ConnectionAbortedError("Browser cancelled request")
        handler.respond(200, b"response", "application/json")
        handler.send_response.assert_called_once_with(200)
        self.assertTrue(handler.close_connection)

    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def test_static_page_and_radar_respond(self):
        for route in ["/", "/app.js", "/styles.css", "/api/health", "/api/trends?period=monthly"]:
            with urlopen(self.base + route, timeout=3) as response:
                self.assertEqual(response.status, 200)
                self.assertTrue(response.read())

    def test_private_paths_are_not_served_and_invalid_period_is_rejected(self):
        for route in ["/.env", "/backend/oriane.py", "/data/demo.json", "/../.env", "/README.md"]:
            with self.assertRaises(HTTPError) as context:
                urlopen(self.base + route, timeout=3)
            self.assertEqual(context.exception.code, 404)
        with self.assertRaises(HTTPError) as context:
            urlopen(self.base + "/api/trends?period=invalid", timeout=3)
        self.assertEqual(context.exception.code, 400)

    def test_config_endpoint_does_not_return_secret(self):
        with patch.dict(os.environ, {"ORIANE_API_KEY": "sentinel-api-secret"}):
            with urlopen(self.base + "/api/config", timeout=3) as response:
                body = response.read().decode()
                self.assertNotIn("sentinel-api-secret", body)
                self.assertFalse(json.loads(body)["oriane"]["connected"])


if __name__ == "__main__":
    unittest.main()
