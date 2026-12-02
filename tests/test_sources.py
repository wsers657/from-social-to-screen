"""Contrats Oriane, données manquantes, séparation des comptes et imports sans réseau."""
import http.client
import io
import json
import tempfile
import threading
import unittest
from copy import deepcopy
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from backend import app
from backend.accounts import Accounts
from backend.oriane import OrianeClient, OrianeError, build_request, normalize_response, validate_input
from backend.sources import Sources, SourceError, parse_trends_csv, summary

CSV = 'Category: DEMO FICTIVE\n\nDay,Usage de test\n2026-11-01,10\n2026-11-02,<1\n2026-11-03,0\n'
UID, OTHER = "1" * 32, "2" * 32


def raw_post(identifier="abc", **fields):
    return {"id": identifier, "platform": "youtube", "platformId": identifier,
            "url": "https://www.youtube.com/watch?v=" + identifier, "profileHandle": "demo",
            "publishedAt": "2026-11-01T12:00:00Z", "media": [{"transcript": "Regarder une série avec une communauté"}], **fields}


class OrianeContractTests(unittest.TestCase):
    def test_input_and_inclusive_windows(self):
        params = validate_input({"query": "watch party", "period": "7", "reference_day": "2026-11-20", "platform": "youtube"})
        url, body = build_request(params)
        self.assertEqual(body["filters"]["publishedAt"], {"after": "2026-11-14", "before": "2026-11-20"})
        self.assertEqual(body["filters"]["platform"], {"includes": ["youtube"]})
        self.assertEqual(parse_qs(urlsplit(url).query)["limit"], ["30"])
        for invalid in [{"query": "x"}, {"query": "demo", "offset": True}, {"query": "demo", "sort": []}, {"query": "demo", "platform": {}}, {"query": "demo", "reference_day": "2026-02-30"}]:
            with self.assertRaises(OrianeError):
                validate_input(invalid)

    def test_pagination_uses_raw_rows_and_unknowns_remain_unknown(self):
        rows = [raw_post(str(index), viewsCount=None) for index in range(30)]
        rows[1] = rows[0]
        rows[2] = raw_post("bad", url="http://127.0.0.1/private", platformId="")
        result = normalize_response({"data": {"results": rows}, "metadata": {"pagination": {"totalCount": 100}}}, validate_input({"query": "demo"}), True)
        self.assertEqual(result["next_offset"], 30)
        self.assertEqual(result["rows_scanned"], 30)
        self.assertEqual(len(result["records"]), 28)
        self.assertTrue(result["partial"])
        self.assertIsNone(result["records"][0]["views"])
        self.assertIsNone(result["records"][0]["interactions"])

    def test_server_only_transport_cache_and_sanitized_errors(self):
        client = OrianeClient()
        response = Mock()
        response.status = 200
        response.read.return_value = json.dumps({"data": {"results": [raw_post()]}}).encode()
        response.__enter__ = Mock(return_value=response)
        response.__exit__ = Mock(return_value=False)
        with patch("backend.oriane.build_opener") as opener:
            opener.return_value.open.return_value = response
            first = client.search("sentinel-private-key", {"query": "watch party"})
            second = client.search("sentinel-private-key", {"query": "watch party"})
            self.assertEqual(opener.return_value.open.call_count, 1)
            self.assertFalse(first["cached"])
            self.assertTrue(second["cached"])
            self.assertNotIn("sentinel-private-key", json.dumps(first))
        with patch("backend.oriane.build_opener") as opener:
            opener.return_value.open.side_effect = HTTPError("https://connect.oriane.xyz", 402, "PRIVATE BODY", {}, io.BytesIO(b"PRIVATE BODY"))
            with self.assertRaises(OrianeError) as error:
                client.search("sentinel-private-key", {"query": "another usage"})
            self.assertNotIn("PRIVATE BODY", str(error.exception))
            self.assertIn("Crédits", str(error.exception))


class SourcesTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.sources = Sources(Path(self.directory.name))

    def tearDown(self):
        self.directory.cleanup()

    def configure(self, source="oriane", approved=True):
        return self.sources.configure(UID, {"source": source, "approved": approved,
            "documentation_url": "https://example.test/docs", "credential": "sentinel-private-key" if source == "oriane" else ""})

    def test_private_configuration_is_not_returned_and_is_isolated(self):
        result = self.configure()
        self.assertNotIn("sentinel-private-key", json.dumps(result))
        self.assertTrue(result["items"][0]["credential_present"])
        self.assertIsNone(result["items"][0]["last_success_at"])
        self.assertFalse(self.sources.overview(OTHER)["items"][0]["credential_present"])

    def test_approval_required_before_search(self):
        self.configure(approved=False)
        with patch.object(self.sources.client, "search") as search:
            with self.assertRaises(SourceError):
                self.sources.search(UID, {"query": "watch party"})
            search.assert_not_called()

    def test_selection_pagination_storage_and_other_account_access(self):
        self.configure()
        params = validate_input({"query": "watch party"})
        first = normalize_response({"data": {"results": [raw_post(str(index)) for index in range(30)]}, "metadata": {"pagination": {"totalCount": 40}}}, params)
        second = normalize_response({"data": {"results": [raw_post("29"), raw_post("new")]}, "metadata": {"pagination": {"totalCount": 32}}}, {**params, "offset": 30})
        with patch.object(self.sources.client, "search", side_effect=[first, second]):
            result = self.sources.search(UID, {"query": "watch party"})
            selection_id = result["selection_id"]
            self.assertEqual(result["stored_count"], 0)
            result = self.sources.search(UID, {"query": "watch party", "offset": 30, "selection_id": selection_id})
        self.assertEqual(len(result["records"]), 31)
        self.assertEqual(self.sources.save_selection(UID, selection_id)["stored_count"], 31)
        with self.assertRaises(SourceError):
            self.sources.collection(OTHER, selection_id)
        with self.assertRaises(SourceError):
            self.sources.save_selection(OTHER, selection_id)
        self.sources.selections[selection_id]["expires"] = 0
        with self.assertRaises(SourceError):
            self.sources.save_selection(UID, selection_id)

    def test_csv_unknown_values_provenance_and_invalid_data(self):
        self.configure("google_trends")
        collection = self.sources.import_trends(UID, {"query": "lecture courte", "source_url": "https://trends.google.com/trends/explore", "content": CSV, "simulated": False, "confirmed_official_export": True})
        self.assertFalse(collection["simulated"])
        self.assertEqual(collection["records"][1]["value_text"], "<1")
        self.assertIsNone(collection["records"][1]["value"])
        self.assertEqual(collection["records"][2]["value"], 0)
        self.assertIsNone(collection["summary"]["views_sum"])
        self.assertIsNone(collection["collected_at"])
        self.assertIn("imported_at", collection)
        self.assertEqual(collection["summary"]["terms"], [])
        for content in [CSV.replace('10\n', '110\n'), CSV.replace('2026-11-01', '2026-02-30'), 'Unknown,header\n1,2', CSV + '2026-11-01,5\n']:
            with self.assertRaises(SourceError):
                parse_trends_csv(content, 1)
        for content in ['Year,Test\n0000,10\n', 'Day,' + 'x' * 201 + '\n2026-11-01,1\n']:
            with self.assertRaises(SourceError):
                parse_trends_csv(content, 1)

    def test_simulated_or_unconfirmed_imports_are_refused(self):
        self.configure("google_trends")
        payload = {"query": "fixture test", "source_url": "https://trends.google.com/trends/explore", "content": CSV}
        for nature in [{"simulated": True, "confirmed_official_export": True},
                       {"simulated": False}, {"simulated": 0, "confirmed_official_export": True}]:
            with self.assertRaises(SourceError):
                self.sources.import_trends(UID, {**payload, **nature})
        self.assertEqual(self.sources.overview(UID)["collections"], [])

    def test_legacy_simulations_are_hidden_but_not_deleted(self):
        path = self.sources.path(UID)
        data = {"settings": {}, "collections": {"old": {"id": "old", "simulated": True,
            "source": "google_trends", "provenance": "user_official_export", "records": []}}}
        self.sources.write(UID, data)
        before = path.read_bytes()
        self.assertEqual(self.sources.overview(UID)["collections"], [])
        self.assertEqual(self.sources.real_collections(UID), [])
        with self.assertRaises(SourceError):
            self.sources.collection(UID, "old")
        self.assertEqual(path.read_bytes(), before)

    def test_summary_uses_loaded_records_and_orders_timezones(self):
        records = normalize_response({"data": {"results": [raw_post("one", publishedAt="2026-11-01T10:00:00+02:00"), raw_post("two", publishedAt="2026-11-01T09:00:00Z")]}}, validate_input({"query": "demo"}))["records"]
        result = summary(records, "demo")
        self.assertEqual(result["records"], 2)
        self.assertEqual(result["authors"], 1)
        self.assertEqual(result["first_observed_publication"], "2026-11-01T10:00:00+02:00")


class SourcesHttpTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        root = Path(self.directory.name)
        self.accounts = Accounts(root / "accounts.json")
        self.sources = Sources(root)
        self.overrides = [patch.object(app, "ACCOUNTS", self.accounts), patch.object(app, "SOURCES", self.sources), patch.object(app, "load_public", return_value=[])]
        for override in self.overrides:
            override.start()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.cookie, self.csrf = "", ""

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        for override in self.overrides:
            override.stop()
        self.directory.cleanup()

    def request(self, route, body=None, csrf=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        headers = {"Cookie": self.cookie}
        if body is not None:
            headers.update({"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.server.server_port}", "X-CSRF-Token": self.csrf if csrf is None else csrf})
        connection.request("POST" if body is not None else "GET", route, json.dumps(body) if body is not None else None, headers)
        response = connection.getresponse()
        status, cookie = response.status, response.getheader("Set-Cookie")
        data = json.loads(response.read())
        connection.close()
        if cookie:
            self.cookie = cookie.split(";", 1)[0]
        self.csrf = data.get("csrf", self.csrf)
        return status, data

    def test_public_refresh_requires_session_and_csrf(self):
        self.assertEqual(self.request('/api/snapshot/refresh', {})[0], 401)
        self.request('/api/auth/register', {"name": "Refresh test", "email": "refresh@example.test", "password": "long-test-password-2026"})
        with patch.object(app, 'refresh_snapshot', return_value={'available': True, 'source': 'wikimedia'}) as refresh:
            self.assertEqual(self.request('/api/snapshot/refresh', {}, csrf='wrong')[0],403)
            refresh.assert_not_called()
            status, result=self.request('/api/snapshot/refresh', {})
            self.assertEqual(status,200)
            self.assertTrue(result['available'])
            refresh.assert_called_once_with(app.ROOT)
        with patch.object(app,'refresh_snapshot',side_effect=OSError('Private technical detail')):
            status,result=self.request('/api/snapshot/refresh', {})
            self.assertEqual(status,502)
            self.assertNotIn('Private technical detail',json.dumps(result))

    def test_authenticated_import_and_delete_cleanup(self):
        self.assertEqual(self.request('/api/sources')[0], 200)
        self.assertEqual(self.request('/api/sources/configure', {})[0], 401)
        _, registered = self.request('/api/auth/register', {"name": "Source test", "email": "test@example.test", "password": "long-test-password-2026"})
        user_id = registered['user']['id']
        settings = {"source": "google_trends", "approved": True, "documentation_url": "https://developers.google.com/search/apis/trends"}
        self.assertEqual(self.request('/api/sources/configure', settings, csrf='invalid')[0], 403)
        self.assertEqual(self.request('/api/sources/configure', settings)[0], 200)
        status, collection = self.request('/api/sources/import-trends', {"query": "usage test", "content": CSV, "source_url": "https://trends.google.com/trends/explore", "simulated": False, "confirmed_official_export": True})
        self.assertEqual(status, 200)
        self.assertEqual(self.request('/api/sources/collection?id=' + collection['id'])[0], 200)
        self.assertTrue(self.sources.path(user_id).exists())
        status, radar = self.request('/api/trends')
        self.assertEqual(status, 200)
        self.assertEqual(radar['trends'][0]['id'], collection['id'])
        self.assertEqual(radar['record_count'], 3)
        self.assertNotIn('score', radar['trends'][0])
        owner_cookie, owner_csrf = self.cookie, self.csrf
        self.cookie, self.csrf = '', ''
        self.assertEqual(self.request('/api/trends')[1]['trends'], [])
        self.request('/api/auth/register', {"name": "Other test", "email": "other@example.test", "password": "long-test-password-2026"})
        self.assertEqual(self.request('/api/trends')[1]['trends'], [])
        self.assertEqual(self.request('/api/saved', {"trend_id": collection['id']})[0], 404)
        self.cookie, self.csrf = owner_cookie, owner_csrf
        self.assertEqual(self.request('/api/account/delete', {"confirmation": "SUPPRIMER", "current_password": "long-test-password-2026"})[0], 200)
        self.assertFalse(self.sources.path(user_id).exists())
