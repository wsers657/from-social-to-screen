"""Supabase Auth et stockage privé via REST. Clés et jetons restent côté serveur."""
import hashlib
import json
import os
import re
import secrets
import time
from contextvars import ContextVar
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID

try:
    from .accounts import Accounts, AccountError, SESSION_SECONDS, text
    from .sources import Sources
except ImportError:
    from accounts import Accounts, AccountError, SESSION_SECONDS, text
    from sources import Sources

CONTEXT = ContextVar("supabase_owner", default=None)
REVISION = ContextVar("supabase_sources_revision", default=None)


class CloudError(AccountError):
    def __init__(self, status=503, code=""):
        messages = {401: "La connexion Supabase a expiré ou les identifiants sont incorrects.",
                    403: "Cette opération n’est pas autorisée pour ce compte.",
                    409: "Ces données ont changé sur un autre appareil. Rechargez avant de réessayer.",
                    429: "Le service limite les requêtes. Réessayez plus tard."}
        super().__init__(messages.get(status, "Supabase est indisponible ou sa configuration est incomplète. Aucune sauvegarde locale de secours effectuée."), status if status in messages else 503)
        self.code = code


def setting(root, name):
    if name in os.environ:
        return os.environ[name].strip()
    path = root / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            key, separator, value = line.strip().partition("=")
            if separator and key.strip() == name:
                return value.strip().strip("\"'")
    return ""


def clear_request_context():
    CONTEXT.set(None)
    REVISION.set(None)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class SupabaseClient:
    def __init__(self, root):
        self.url = setting(root, "SUPABASE_URL").rstrip("/")
        parsed = urlsplit(self.url)
        self.key = setting(root, "SUPABASE_PUBLISHABLE_KEY")
        self.secret = setting(root, "SUPABASE_SECRET_KEY")
        if (parsed.scheme != "https" or not re.fullmatch(r"[a-z0-9-]+\.supabase\.co", parsed.netloc)
                or parsed.path or parsed.query or parsed.fragment or not self.key or not self.secret):
            raise RuntimeError("Configuration Supabase incomplète : URL officielle HTTPS et clés serveur requises.")
        self.opener = build_opener(NoRedirect())

    def call(self, path, method="GET", payload=None, access=None, admin=False, prefer=""):
        if not path.startswith(("/auth/v1/", "/rest/v1/")) or "\r" in path or "\n" in path:
            raise CloudError()
        key = self.secret if admin else self.key
        headers = {"apikey": key, "Accept": "application/json", "Content-Type": "application/json"}
        if access:
            headers["Authorization"] = "Bearer " + access
        elif admin and key.count(".") == 2:
            headers["Authorization"] = "Bearer " + key
        if prefer:
            headers["Prefer"] = prefer
        request = Request(self.url + path, method=method, headers=headers,
                          data=json.dumps(payload).encode("utf-8") if payload is not None else None)
        try:
            with self.opener.open(request, timeout=15) as response:
                body = response.read(12_000_001)
                if len(body) > 12_000_000:
                    raise CloudError()
                return json.loads(body) if body else None
        except HTTPError as error:
            code = ""
            try:
                details = json.loads(error.read(16384))
                if isinstance(details, dict):
                    code = details.get("error_code", details.get("code", ""))
            except (ValueError, OSError):
                pass
            status = 409 if code == "40001" else error.code
            raise CloudError(status, code) from None
        except (URLError, TimeoutError, OSError, ValueError):
            raise CloudError() from None

    def owner(self, identifier):
        context = CONTEXT.get()
        if not context or UUID(context[0]).hex != identifier:
            raise AccountError("Contexte de compte non vérifié.", 403)
        return context


class SupabaseAccounts(Accounts):
    def __init__(self, root, client):
        super().__init__(root / "data/private/accounts.json")
        self.client = client

    def read(self):
        raise RuntimeError("Le mode Supabase n’utilise pas le fichier de comptes local.")

    def write(self, users):
        raise RuntimeError("Le mode Supabase n’écrit pas de comptes locaux.")

    def profile(self, remote):
        uid = str(UUID(remote["id"]))
        access = self.client.owner(UUID(uid).hex)[1]
        rows = self.client.call("/rest/v1/fsts_profiles?" + urlencode({"user_id": "eq." + uid, "select": "*"}), access=access)
        if not rows:
            name = text((remote.get("user_metadata") or {}).get("name", ""))
            if len(name) < 2:
                raise AccountError("Le profil Supabase ne contient pas de nom valide. Complétez le nom du compte.", 409)
            rows = self.client.call("/rest/v1/fsts_profiles?on_conflict=user_id", "POST",
                {"user_id": uid, "name": name}, access=access,
                prefer="return=representation,resolution=ignore-duplicates")
            if not rows:
                rows = self.client.call("/rest/v1/fsts_profiles?" + urlencode({"user_id": "eq." + uid, "select": "*"}), access=access)
            if not rows:
                raise CloudError()
        profile = rows[0]
        if profile["user_id"] != uid:
            raise CloudError()
        return {"id": UUID(uid).hex, "email": remote["email"], "name": profile["name"], "team": profile["team"],
                "created_at": int(datetime.fromisoformat(profile["created_at"].replace("Z", "+00:00")).timestamp())}

    def saved(self, identifier):
        uid, access = self.client.owner(identifier)
        rows = self.client.call("/rest/v1/fsts_watchlist?" + urlencode({"user_id": "eq." + uid, "select": "subject_id,note,saved_at", "limit": "1000"}), access=access)
        return {row["subject_id"]: {"note": row["note"], "saved_at": int(datetime.fromisoformat(row["saved_at"].replace("Z", "+00:00")).timestamp())} for row in rows}

    def accept_session(self, result):
        if not isinstance(result, dict) or not isinstance(result.get("access_token"), str) or not isinstance(result.get("refresh_token"), str):
            raise CloudError()
        remote = self.client.call("/auth/v1/user", access=result["access_token"])
        uid = str(UUID(remote["id"]))
        CONTEXT.set((uid, result["access_token"]))
        user = self.profile(remote)
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        entry = {"email": user["email"], "uid": uid, "access": result["access_token"], "refresh": result["refresh_token"],
                 "remote_expires": time.time() + int(result.get("expires_in", 3600)), "expires": time.time() + SESSION_SECONDS, "csrf": csrf}
        self.sessions = {key: value for key, value in self.sessions.items() if value["expires"] > time.time()}
        self.sessions[hashlib.sha256(token.encode()).hexdigest()] = entry
        return token, {"user": user, "csrf": csrf, "saved": self.saved(user["id"])}

    def authenticate(self, payload, register=False):
        email = text(payload.get("email"), 254).casefold()
        password = payload.get("password")
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email) or not isinstance(password, str) or not 12 <= len(password) <= 128:
            raise AccountError("Adresse e-mail ou mot de passe invalide (12 à 128 caractères).")
        with self.lock:
            if register:
                name = text(payload.get("name"))
                if len(name) < 2:
                    raise AccountError("Le nom doit contenir au moins deux caractères.")
                result = self.client.call("/auth/v1/signup", "POST", {"email": email, "password": password, "data": {"name": name}})
                if not result.get("access_token"):
                    return "", {"confirmation_required": True, "message": "L’inscription n’ouvre pas encore de session. Si une confirmation est requise pour cette adresse, consultez votre boîte mail puis connectez-vous."}
            else:
                result = self.client.call("/auth/v1/token?grant_type=password", "POST", {"email": email, "password": password})
            return self.accept_session(result)

    def session(self, token):
        with self.lock:
            key = hashlib.sha256(token.encode()).hexdigest()
            entry = self.sessions.get(key)
            if not entry or entry["expires"] <= time.time():
                self.sessions.pop(key, None)
                raise AccountError("Connectez-vous pour retrouver votre espace.", 401)
            if entry["remote_expires"] <= time.time() + 30:
                renewed = self.client.call("/auth/v1/token?grant_type=refresh_token", "POST", {"refresh_token": entry["refresh"]})
                entry.update(access=renewed["access_token"], refresh=renewed["refresh_token"], remote_expires=time.time() + int(renewed.get("expires_in", 3600)))
            remote = self.client.call("/auth/v1/user", access=entry["access"])
            if str(UUID(remote["id"])) != entry["uid"]:
                self.sessions.pop(key, None)
                raise AccountError("Identité de session incohérente.", 401)
            CONTEXT.set((entry["uid"], entry["access"]))
            return entry, self.profile(remote)

    def current(self, token):
        entry, user = self.session(token)
        return {"user": user, "csrf": entry["csrf"], "saved": self.saved(user["id"])}

    def logout(self, token):
        with self.lock:
            entry = self.sessions.pop(hashlib.sha256(token.encode()).hexdigest(), None)
            if entry:
                try:
                    self.client.call("/auth/v1/logout?scope=local", "POST", {}, access=entry["access"])
                except CloudError:
                    pass  # La session opaque de ce serveur est toujours retirée.

    def update_profile(self, token, payload):
        _, user = self.session(token)
        name, team = text(payload.get("name")), text(payload.get("team"))
        if len(name) < 2:
            raise AccountError("Le nom doit contenir au moins deux caractères.")
        uid, access = self.client.owner(user["id"])
        rows = self.client.call("/rest/v1/fsts_profiles?" + urlencode({"user_id": "eq." + uid}), "PATCH", {"name": name, "team": team}, access=access, prefer="return=representation")
        if len(rows) != 1:
            raise CloudError()
        return {**user, "name": rows[0]["name"], "team": rows[0]["team"]}

    def save_trend(self, token, payload, allowed_ids):
        _, user = self.session(token)
        subject = text(payload.get("trend_id"))
        if subject not in allowed_ids:
            raise AccountError("Ce sujet n’est pas disponible dans votre espace.", 404)
        uid, access = self.client.owner(user["id"])
        if payload.get("remove") is True:
            self.client.call("/rest/v1/fsts_watchlist?" + urlencode({"user_id": "eq." + uid, "subject_id": "eq." + subject}), "DELETE", access=access)
        else:
            previous = self.saved(user["id"]).get(subject, {})
            note = text(payload.get("note", previous.get("note", "")), 2000)
            row = {"user_id": uid, "subject_id": subject, "note": note}
            if previous.get("saved_at"):
                row["saved_at"] = datetime.fromtimestamp(previous["saved_at"], timezone.utc).isoformat()
            self.client.call("/rest/v1/fsts_watchlist?on_conflict=user_id,subject_id", "POST", row, access=access, prefer="resolution=merge-duplicates")
        return self.saved(user["id"])

    def password_proof(self, user, password):
        if not isinstance(password, str) or not 12 <= len(password) <= 128:
            raise AccountError("Le mot de passe actuel est incorrect.", 403)
        try:
            result = self.client.call("/auth/v1/token?grant_type=password", "POST", {"email": user["email"], "password": password})
        except CloudError as error:
            if error.status == 401:
                raise AccountError("Le mot de passe actuel est incorrect.", 403) from None
            raise
        if UUID(result["user"]["id"]).hex != user["id"]:
            raise AccountError("Le mot de passe ne vérifie pas ce compte.", 403)
        return result

    def change_password(self, token, payload):
        with self.lock:
            _, user = self.session(token)
            password = payload.get("new_password")
            if not isinstance(password, str) or not 12 <= len(password) <= 128 or password == payload.get("current_password"):
                raise AccountError("Choisissez un nouveau mot de passe différent, de 12 à 128 caractères.")
            proof = self.password_proof(user, payload.get("current_password"))
            self.client.call("/auth/v1/user", "PUT", {"password": password}, access=proof["access_token"])
            self.revoke_sessions(user["email"])
            notice = ""
            try:
                self.client.call("/auth/v1/logout?scope=others", "POST", {}, access=proof["access_token"])
            except CloudError:
                notice = "Mot de passe modifié. La déconnexion des sessions distantes n’a pas pu être confirmée."
            token, result = self.accept_session(proof)
            if notice:
                result["notice"] = notice
            return token, result

    def delete_account(self, token, payload):
        with self.lock:
            _, user = self.session(token)
            if payload.get("confirmation") != "SUPPRIMER":
                raise AccountError("Saisissez SUPPRIMER pour confirmer.")
            self.password_proof(user, payload.get("current_password"))
            self.client.call("/auth/v1/admin/users/" + str(UUID(user["id"])), "DELETE", admin=True)
            self.revoke_sessions(user["email"])


class SupabaseSources(Sources):
    def __init__(self, root, client):
        super().__init__(root)
        self.storage_client = client

    def read(self, user_id):
        uid, access = self.storage_client.owner(user_id)
        state = self.storage_client.call("/rest/v1/rpc/fsts_load_sources", "POST", {}, access=access)
        credentials = self.storage_client.call("/rest/v1/rpc/fsts_read_source_credentials", "POST", {"p_user_id": uid}, admin=True)
        REVISION.set((uid, state["revision"]))
        for source, credential in credentials.items():
            if source in state["settings"]:
                state["settings"][source]["credential"] = credential
        return {"settings": state["settings"], "collections": state["collections"]}

    def write(self, user_id, data):
        uid, access = self.storage_client.owner(user_id)
        revision = REVISION.get()
        if not revision or revision[0] != uid:
            raise AccountError("Rechargez l’espace des sources avant de modifier ses données.", 409)
        updated = self.storage_client.call("/rest/v1/rpc/fsts_save_sources", "POST", {"p_state": data, "p_revision": revision[1]}, access=access)
        REVISION.set((uid, updated))

    def delete_user(self, user_id):
        # La suppression Supabase Auth a déjà retiré les lignes par cascade SQL.
        with self.lock:
            self.selections = {key: value for key, value in self.selections.items() if value["owner"] != user_id}


def create_storage(root):
    provider = setting(root, "SIGNAL_STORAGE_PROVIDER") or "local"
    if provider == "local":
        return Accounts(root / "data/private/accounts.json"), Sources(root)
    if provider != "supabase":
        raise RuntimeError("SIGNAL_STORAGE_PROVIDER doit valoir local ou supabase.")
    client = SupabaseClient(root)
    return SupabaseAccounts(root, client), SupabaseSources(root, client)
