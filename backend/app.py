"""Serveur local : python backend/app.py (Python standard uniquement)."""

import argparse
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

try:
    from .accounts import Accounts, AccountError, SESSION_SECONDS
    from .cloud import create_storage, clear_request_context, SupabaseAccounts
    from .oriane import configuration_status
    from .public_data import load_public, snapshot_status, refresh_snapshot
    from .radar import get_radar
    from .sources import Sources, SourceError
    from .oriane import OrianeError
except ImportError:
    from accounts import Accounts, AccountError, SESSION_SECONDS
    from cloud import create_storage, clear_request_context, SupabaseAccounts
    from oriane import configuration_status
    from public_data import load_public, snapshot_status, refresh_snapshot
    from radar import get_radar
    from sources import Sources, SourceError
    from oriane import OrianeError

ROOT = Path(__file__).resolve().parent.parent
ACCOUNTS, SOURCES = create_storage(ROOT)
def available_collections(user_id=None):
    return load_public(ROOT) + SOURCES.real_collections(user_id)


ASSETS = {
    '/': ('frontend/index.html', 'text/html; charset=utf-8'),
    '/app.js': ('frontend/app.js', 'text/javascript; charset=utf-8'),
    '/account.js': ('frontend/account.js', 'text/javascript; charset=utf-8'),
    '/radar.js': ('frontend/radar.js', 'text/javascript; charset=utf-8'),
    '/ui.js': ('frontend/ui.js', 'text/javascript; charset=utf-8'),
    '/youtube-search.js': ('frontend/youtube-search.js', "text/javascript; charset=utf-8"),
    '/google-trends.js': ('frontend/google-trends.js', "text/javascript; charset=utf-8"),
    '/cross-search.js': ('frontend/cross-search.js', "text/javascript; charset=utf-8"),
    '/fiction-charts.js': ('frontend/fiction-charts.js', "text/javascript; charset=utf-8"),
    '/gipsy.js': ('frontend/gipsy.js', "text/javascript; charset=utf-8"),
    '/gipsy-model.js': ('backend/edge/gipsy-model.js', "text/javascript; charset=utf-8"),
    '/gipsy-scores.js': ('backend/edge/gipsy-scores.js', "text/javascript; charset=utf-8"),
    '/charts.js': ('frontend/charts.js', 'text/javascript; charset=utf-8'),
    '/details.js': ('frontend/details.js', 'text/javascript; charset=utf-8'),
    '/connections.js': ('frontend/connections.js', 'text/javascript; charset=utf-8'),
    '/assets/logo-mediawan.svg': ('frontend/assets/logo-mediawan.svg', 'image/svg+xml'),
    '/styles.css': ('frontend/styles.css', 'text/css; charset=utf-8'),
    '/model.js': ('backend/edge/model.js', "text/javascript; charset=utf-8"),
    '/discovery.js': ('backend/edge/discovery.js', "text/javascript; charset=utf-8"),
    "/radar.json": ("data/public/radar.json", "application/json; charset=utf-8"),
    "/gipsy.json": ("data/public/gipsy.json", "application/json; charset=utf-8"),
    "/gipsy-audience.json": ("data/public/gipsy-audience.json", "application/json; charset=utf-8"),
    "/gipsy-history.json": ("data/public/gipsy-history.json", "application/json; charset=utf-8"),
}


def public_origin():
    """Origine HTTPS explicite de l'hébergement, jamais déduite d'un en-tête proxy."""
    value = os.environ.get("SIGNAL_PUBLIC_ORIGIN", "").strip().rstrip("/")
    if not value:
        return ""
    try:
        parsed = urlsplit(value)
        parsed.port
    except ValueError:
        raise AccountError("Origine publique invalide dans la configuration serveur.", 503) from None
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or parsed.path or parsed.query or parsed.fragment or any(char.isspace() for char in value)):
        raise AccountError("Origine publique invalide dans la configuration serveur.", 503)
    return value


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Ne pas journaliser les paramètres envoyés par le navigateur.
        pass

    def do_GET(self):
        self.dispatch()

    def do_HEAD(self):
        self.dispatch(head=True)

    def token(self):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
            return cookies["signal_session"].value if "signal_session" in cookies else ""
        except Exception:
            return ""

    def do_POST(self):
        """Écritures JSON de même origine ; CSRF requis après connexion."""
        clear_request_context()
        try:
            origin = public_origin()
            host = self.headers.get("Host", "")
            if origin:
                allowed_hosts = {urlsplit(origin).netloc.casefold()}
                expected_origin = origin
            else:
                allowed_hosts = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
                expected_origin = f"http://{host}"
            invalid_origin = host.casefold() not in allowed_hosts or self.headers.get("Origin") != expected_origin
            if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
                raise AccountError("Un corps JSON est attendu.", 415)
            route = urlsplit(self.path).path
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= (2_000_000 if route == "/api/sources/import-trends" else 16384):
                raise AccountError("Requête vide ou trop volumineuse.", 413)
            raw = self.rfile.read(length)
            # Consommer le corps borné évite un reset TCP Windows avant la réponse 403.
            # Le contrôle précède toujours le parsing et toute mutation.
            if invalid_origin:
                raise AccountError("Origine non autorisée.", 403)
            payload = json.loads(raw)
            if not isinstance(payload, dict):
                raise AccountError("Objet JSON attendu.")
            route = urlsplit(self.path).path
            if route in {"/api/auth/register", "/api/auth/login"}:
                ACCOUNTS.throttle(self.client_address[0])
                old_token = self.token()
                token, result = ACCOUNTS.authenticate(payload, register=route.endswith("register"))
                if result.get("confirmation_required"):
                    self.json_response(202, result)
                    return
                ACCOUNTS.logout(old_token)
                cookie = f"signal_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={SESSION_SECONDS}"
                self.json_response(200, result, cookie=cookie)
                return
            token = self.token()
            user = ACCOUNTS.require_csrf(token, self.headers.get("X-CSRF-Token"))
            if route in {"/api/account/password", "/api/account/delete"}:
                ACCOUNTS.throttle(f"sensitive:{self.client_address[0]}:{user['id']}")
            if route == "/api/auth/logout":
                ACCOUNTS.logout(token)
                self.json_response(200, {"ok": True}, cookie="signal_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0")
            elif route == "/api/account":
                self.json_response(200, {"user": ACCOUNTS.update_profile(token, payload)})
            elif route == "/api/account/password":
                token, result = ACCOUNTS.change_password(token, payload)
                cookie = f"signal_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={SESSION_SECONDS}"
                self.json_response(200, result, cookie=cookie)
            elif route == "/api/account/delete":
                ACCOUNTS.delete_account(token, payload)
                SOURCES.delete_user(user["id"])
                self.json_response(200, {"ok": True}, cookie="signal_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0")
            elif route == "/api/sources/configure":
                self.json_response(200, SOURCES.configure(user["id"], payload))
            elif route == "/api/sources/search-oriane":
                ACCOUNTS.throttle("sources:" + user["id"])
                self.json_response(200, SOURCES.search(user["id"], payload))
            elif route == "/api/sources/save":
                self.json_response(200, SOURCES.save_selection(user["id"], payload.get("selection_id")))
            elif route == "/api/sources/import-trends":
                self.json_response(200, SOURCES.import_trends(user["id"], payload))
            elif route == "/api/snapshot/refresh":
                ACCOUNTS.throttle("snapshot:" + user["id"])
                try:
                    refreshed = refresh_snapshot(ROOT)
                except (OSError, ValueError, KeyError, TypeError):
                    raise SourceError("Actualisation Wikimedia impossible. L’instantané précédent est conservé.", 502) from None
                self.json_response(200, refreshed)
            elif route == "/api/saved":
                allowed_ids = {item["id"] for item in available_collections(user["id"]) if item["records"]}
                saved = ACCOUNTS.save_trend(token, payload, allowed_ids)
                self.json_response(200, {"saved": {key: value for key, value in saved.items() if key in allowed_ids}})
            else:
                self.json_response(404, {"error": "Ressource introuvable."})
        except AccountError as error:
            self.json_response(error.status, {"error": str(error)})
        except (SourceError, OrianeError) as error:
            self.json_response(error.status, {"error": str(error)})
        except (ValueError, UnicodeError):
            self.json_response(400, {"error": "Requête JSON invalide."})
        except OSError:
            self.json_response(500, {"error": "Impossible d’enregistrer. Vérifiez la disponibilité du stockage configuré."})

    def dispatch(self, head=False):
        clear_request_context()
        request = urlsplit(self.path)
        if request.path in ASSETS:
            name, content_type = ASSETS[request.path]
            self.respond(200, (ROOT / name).read_bytes(), content_type, head)
            return
        try:
            if request.path == "/api/health":
                payload = {"ok": True, "mode": "real_only"}
            elif request.path == "/api/config":
                payload = {"mode": "real_only", "oriane": configuration_status(ROOT),
                           "storage": {"provider": "supabase" if isinstance(ACCOUNTS, SupabaseAccounts) else "local",
                                       "remote_verified": False}}
            elif request.path == "/api/account":
                payload = ACCOUNTS.current(self.token())
            elif request.path == "/api/sources":
                try:
                    _, user = ACCOUNTS.session(self.token())
                except AccountError as error:
                    if error.status != 401:
                        raise
                    user = None
                payload = {**SOURCES.overview(user["id"] if user else None), "public_snapshot": snapshot_status(ROOT)}
            elif request.path == "/api/sources/collection":
                collection_id = parse_qs(request.query).get("id", [""])[0]
                public = next((item for item in load_public(ROOT) if item["id"] == collection_id), None)
                if public:
                    payload = public
                else:
                    _, user = ACCOUNTS.session(self.token())
                    payload = SOURCES.collection(user["id"], collection_id)
            elif request.path == "/api/trends":
                params = parse_qs(request.query)
                try:
                    _, user = ACCOUNTS.session(self.token())
                except AccountError as error:
                    if error.status != 401:
                        raise
                    user = None
                payload = get_radar(
                    available_collections(user["id"] if user else None),
                    period=params.get("period", ["weekly"])[0],
                    query=params.get("query", [""])[0],
                    category=params.get("category", [""])[0],
                    authenticated=bool(user),
                )
            else:
                self.json_response(404, {"error": "Ressource introuvable."}, head)
                return
            self.json_response(200, payload, head)
        except AccountError as error:
            self.json_response(error.status, {"error": str(error)}, head)
        except (SourceError, OrianeError) as error:
            self.json_response(error.status, {"error": str(error)}, head)
        except ValueError as error:
            self.json_response(400, {"error": str(error)}, head)
        except (OSError, KeyError, TypeError):
            self.json_response(500, {"error": "Collectes locales illisibles. Vérifiez le stockage privé."}, head)

    def json_response(self, status, payload, head=False, cookie=None):
        if "saved" in payload and "user" in payload:
            allowed = {item["id"] for item in available_collections(payload["user"]["id"]) if item["records"]}
            payload = {**payload, "saved": {key: value for key, value in payload["saved"].items() if key in allowed}}
        self.respond(status, json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                     "application/json; charset=utf-8", head, cookie)

    def respond(self, status, body, content_type, head=False, cookie=None):
        try:
            self.send_output(status, body, content_type, head, cookie)
        except ConnectionError:
            # Un fetch annulé ne doit pas déclencher une seconde réponse 500.
            self.close_connection = True

    def send_output(self, status, body, content_type, head=False, cookie=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        if cookie:
            if public_origin():
                cookie += "; Secure"
            self.send_header("Set-Cookie", cookie)
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://xlknwceaigsmhzsthldv.supabase.co; object-src 'none'; frame-src 'self' https://trends.google.com; frame-ancestors 'none'")
        self.end_headers()
        if not head:
            self.wfile.write(body)


class PreviewHandler(Handler):
    """Entrée du site actuel : fichiers publics et santé uniquement.

    Handler et les modules antérieurs sont conservés pour préserver leur travail,
    mais ne forment pas le backend des comptes ou de la veille du radar livré.
    """
    def dispatch(self, head=False):
        path = urlsplit(self.path).path
        if path not in ASSETS and path != "/api/health":
            self.json_response(404, {"error": "Ressource introuvable."}, head)
            return
        super().dispatch(head)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if 0 < length <= 1200000:
                self.rfile.read(length)
        except (ValueError, OSError):
            pass
        self.json_response(405, {"error": "Les comptes et collectes utilisent le service Supabase de la page."})

    def send_header(self, keyword, value):
        if keyword.casefold() == "content-security-policy":
            value += "; base-uri 'self'; form-action 'none'"
        super().send_header(keyword, value)


def main():
    parser = argparse.ArgumentParser(description="Maquette locale From Social to Screen")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), PreviewHandler)
    print(f"Radar local : http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
