"""Vérifications des parcours réels de compte, isolation et protections HTTP."""

import http.client
import json
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from backend.accounts import Accounts, AccountError
from backend.app import Handler
from backend.sources import Sources


class AccountTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = Accounts(Path(self.temp.name) / "accounts.json")
        self.override = patch("backend.app.ACCOUNTS", self.store)
        self.override.start()
        self.sources = Sources(Path(self.temp.name))
        self.sources_override = patch("backend.app.SOURCES", self.sources)
        self.sources_override.start()
        self.public_override = patch("backend.app.load_public", return_value=[])
        self.public_override.start()
        self.cookie = ""
        self.csrf = ""

    def tearDown(self):
        self.public_override.stop()
        self.sources_override.stop()
        self.override.stop()
        self.temp.cleanup()

    def request(self, route, body=None, extra_headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        headers = {"Cookie": self.cookie}
        if body is not None:
            headers.update({"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.server.server_port}", "X-CSRF-Token": self.csrf})
        headers.update(extra_headers or {})
        connection.request("POST" if body is not None else "GET", route,
                           json.dumps(body) if body is not None else None, headers)
        response = connection.getresponse()
        status, cookie = response.status, response.getheader("Set-Cookie")
        result = json.loads(response.read())
        connection.close()
        if cookie:
            self.cookie = cookie.split(";", 1)[0]
        if "csrf" in result:
            self.csrf = result["csrf"]
        return status, result, cookie

    def register(self, email="analyst@example.test"):
        result = self.request("/api/auth/register", {"name": "Analyste test", "email": email, "password": "phrase-secrete-de-test-2026"})
        # Anciennes clés utilisées uniquement comme fixtures privées dans le dossier temporaire.
        if result[0] == 200:
            collections = {key: {"id": key, "query": "Fixture de test", "category": "Découverte", "source": "oriane",
                "provenance": "provider_api", "simulated": False, "saved_at": "2026-11-01T00:00:00Z",
                "records": [{"platform": "youtube"}]} for key in ["short-sessions", "comfort-rewatch"]}
            self.sources.write(result[1]["user"]["id"], {"settings": {}, "collections": collections})
        return result

    def test_account_is_hashed_and_cookie_is_http_only(self):
        status, result, cookie = self.register()
        self.assertEqual(status, 200)
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Strict", cookie)
        self.assertNotIn("password", json.dumps(result))
        stored = self.store.path.read_text(encoding="utf-8")
        self.assertNotIn("phrase-secrete-de-test-2026", stored)
        self.assertNotIn(self.cookie.split("=", 1)[1], stored)

    def test_guest_cannot_read_account_or_write_saved_items(self):
        self.assertEqual(self.request("/api/account")[0], 401)
        self.assertEqual(self.request("/api/saved", {"trend_id": "short-sessions"})[0], 401)

    def test_origin_and_csrf_are_both_required(self):
        self.register()
        payload = {"trend_id": "short-sessions"}
        self.assertEqual(self.request("/api/saved", payload, {"Origin": "https://external.test"})[0], 403)
        self.assertEqual(self.request("/api/saved", payload, {"X-CSRF-Token": "wrong"})[0], 403)
        self.assertEqual(self.request("/api/saved", payload)[0], 200)

    def test_notes_persist_after_restart_but_sessions_do_not(self):
        self.register()
        status, _, _ = self.request("/api/saved", {"trend_id": "short-sessions", "note": "Analyser la persistance."})
        self.assertEqual(status, 200)
        restarted = Accounts(self.store.path)
        with self.assertRaises(AccountError):
            restarted.current(self.cookie.split("=", 1)[1])
        _, result = restarted.authenticate({"email": "analyst@example.test", "password": "phrase-secrete-de-test-2026"})
        self.assertEqual(result["saved"]["short-sessions"]["note"], "Analyser la persistance.")

    def test_two_accounts_have_separate_saved_items(self):
        self.register("first@example.test")
        self.request("/api/saved", {"trend_id": "short-sessions", "note": "Privé au premier compte"})
        first_cookie, first_csrf = self.cookie, self.csrf
        self.cookie, self.csrf = "", ""
        _, second, _ = self.register("second@example.test")
        self.assertEqual(second["saved"], {})
        self.request("/api/saved", {"trend_id": "comfort-rewatch"})
        self.cookie, self.csrf = first_cookie, first_csrf
        _, first, _ = self.request("/api/account")
        self.assertEqual(set(first["saved"]), {"short-sessions"})

    def test_legacy_example_favorites_are_hidden_without_deleting_notes(self):
        self.register()
        token = self.cookie.split("=", 1)[1]
        self.store.save_trend(token, {"trend_id": "legacy-example", "note": "Ancienne note privée"}, {"legacy-example"})
        before = self.store.path.read_bytes()
        status, account, _ = self.request("/api/account")
        self.assertEqual(status, 200)
        self.assertNotIn("legacy-example", account["saved"])
        self.assertEqual(self.store.path.read_bytes(), before)
        self.assertEqual(self.store.current(token)["saved"]["legacy-example"]["note"], "Ancienne note privée")
        self.assertEqual(self.request("/api/saved", {"trend_id": "legacy-example"})[0], 404)

    def test_profile_update_and_logout(self):
        self.register()
        status, result, _ = self.request("/api/account", {"name": "Équipe éditoriale", "team": "Développement"})
        self.assertEqual(status, 200)
        self.assertEqual(result["user"]["name"], "Équipe éditoriale")
        old_cookie = self.cookie
        self.assertEqual(self.request("/api/auth/logout", {})[0], 200)
        self.cookie = old_cookie
        self.assertEqual(self.request("/api/account")[0], 401)

    def test_invalid_credentials_and_unknown_trend_are_rejected(self):
        self.assertEqual(self.request("/api/auth/register", {"name": "T", "email": "invalid", "password": "short"})[0], 400)
        self.register()
        self.assertEqual(self.request("/api/auth/login", {"email": "analyst@example.test", "password": "wrong-password-12345"})[0], 401)
        self.assertEqual(self.request("/api/saved", {"trend_id": "unknown"})[0], 404)
        self.assertEqual(self.request("/api/saved", {"trend_id": "short-sessions", "note": "x" * 2001})[0], 400)
        self.assertEqual(self.request("/api/auth/register", {"name": "Test", "email": "ANALYST@example.test", "password": "phrase-secrete-de-test-2026"})[0], 409)

    def test_attempt_limit_is_enforced(self):
        for _ in range(20):
            self.store.throttle("local-test")
        with self.assertRaises(AccountError) as context:
            self.store.throttle("local-test")
        self.assertEqual(context.exception.status, 429)

    def test_password_change_rotates_all_sessions_and_preserves_saved_notes(self):
        self.register()
        self.request("/api/saved", {"trend_id": "short-sessions", "note": "À conserver"})
        old_cookie = self.cookie
        other_token, _ = self.store.authenticate({"email": "analyst@example.test", "password": "phrase-secrete-de-test-2026"})
        status, result, _ = self.request("/api/account/password", {
            "current_password": "phrase-secrete-de-test-2026", "new_password": "nouvelle-phrase-été-2026",
        })
        self.assertEqual(status, 200)
        self.assertNotEqual(self.cookie, old_cookie)
        self.assertEqual(result["saved"]["short-sessions"]["note"], "À conserver")
        with self.assertRaises(AccountError):
            self.store.current(other_token)
        new_cookie = self.cookie
        self.cookie = old_cookie
        self.assertEqual(self.request("/api/account")[0], 401)
        self.cookie = new_cookie
        self.assertEqual(self.request("/api/account")[0], 200)
        self.assertEqual(self.request("/api/auth/login", {
            "email": "analyst@example.test", "password": "phrase-secrete-de-test-2026",
        })[0], 401)
        self.assertEqual(self.request("/api/auth/login", {
            "email": "analyst@example.test", "password": "nouvelle-phrase-été-2026",
        })[0], 200)

    def test_rejected_password_change_does_not_invalidate_session(self):
        self.register()
        for current, new, expected in [
            ("incorrect-password", "a-new-long-password", 403),
            ("phrase-secrete-de-test-2026", "short", 400),
            ("phrase-secrete-de-test-2026", "phrase-secrete-de-test-2026", 400),
        ]:
            self.assertEqual(self.request("/api/account/password", {
                "current_password": current, "new_password": new,
            })[0], expected)
            self.assertEqual(self.request("/api/account")[0], 200)

    def test_deletion_requires_confirmation_and_current_password(self):
        self.register()
        for confirmation, password, expected in [
            ("", "phrase-secrete-de-test-2026", 400),
            ("SUPPRIMER", "wrong-password-12345", 403),
        ]:
            self.assertEqual(self.request("/api/account/delete", {
                "confirmation": confirmation, "current_password": password,
            })[0], expected)
            self.assertEqual(self.request("/api/account")[0], 200)

    def test_deletion_removes_own_data_and_preserves_other_accounts(self):
        self.register("first@example.test")
        self.request("/api/saved", {"trend_id": "short-sessions", "note": "Note à effacer"})
        first_cookie, first_csrf = self.cookie, self.csrf
        token, _ = self.store.authenticate({"email": "first@example.test", "password": "phrase-secrete-de-test-2026"})
        self.cookie, self.csrf = "", ""
        self.register("second@example.test")
        self.request("/api/saved", {"trend_id": "comfort-rewatch", "note": "À préserver"})
        second_cookie, second_csrf = self.cookie, self.csrf
        self.cookie, self.csrf = first_cookie, first_csrf
        status, _, cookie = self.request("/api/account/delete", {
            "confirmation": "SUPPRIMER", "current_password": "phrase-secrete-de-test-2026",
        })
        self.assertEqual(status, 200)
        self.assertIn("Max-Age=0", cookie)
        self.assertNotIn("first@example.test", self.store.path.read_text(encoding="utf-8"))
        self.assertNotIn("Note à effacer", self.store.path.read_text(encoding="utf-8"))
        with self.assertRaises(AccountError):
            self.store.current(token)
        self.cookie, self.csrf = second_cookie, second_csrf
        _, result, _ = self.request("/api/account")
        self.assertEqual(result["saved"]["comfort-rewatch"]["note"], "À préserver")

    def test_sensitive_routes_reject_wrong_origin_or_csrf(self):
        self.register()
        for route in ["/api/account/password", "/api/account/delete"]:
            self.assertEqual(self.request(route, {}, {"X-CSRF-Token": "invalid"})[0], 403)
            self.assertEqual(self.request(route, {}, {"Origin": "https://outside.test"})[0], 403)
        self.assertEqual(self.request("/api/account")[0], 200)

    def test_storage_failure_preserves_password_and_session(self):
        self.register()
        with patch.object(self.store, "write", side_effect=OSError("Test d'échec d'écriture")):
            self.assertEqual(self.request("/api/account/password", {
                "current_password": "phrase-secrete-de-test-2026", "new_password": "a-new-long-password",
            })[0], 500)
        self.assertEqual(self.request("/api/account")[0], 200)
        self.assertEqual(self.request("/api/auth/login", {
            "email": "analyst@example.test", "password": "phrase-secrete-de-test-2026",
        })[0], 200)


if __name__ == "__main__":
    unittest.main()
