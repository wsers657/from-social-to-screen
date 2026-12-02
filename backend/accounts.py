"""Comptes locaux, sessions et veille personnelle. Python standard uniquement.

Stockage JSON atomique pour une instance locale ; pas une infrastructure d'entreprise.
Les sessions restent en mémoire et expirent au redémarrage du serveur.
"""

import hashlib
import hmac
import json
import re
import secrets
import threading
import time
from pathlib import Path

ITERATIONS = 600_000
SESSION_SECONDS = 8 * 60 * 60


class AccountError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def text(value, maximum=80):
    if not isinstance(value, str) or len(value.strip()) > maximum:
        raise AccountError("Valeur invalide ou trop longue.")
    return value.strip()


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), ITERATIONS).hex()


class Accounts:
    def __init__(self, path: Path):
        self.path = path
        self.lock = threading.RLock()
        self.sessions = {}
        self.attempts = {}

    def read(self):
        if not self.path.exists():
            return {}
        return json.loads(self.path.read_text(encoding="utf-8"))

    def write(self, users):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps(users, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(self.path)

    @staticmethod
    def public(user):
        return {key: user[key] for key in ("id", "name", "email", "team", "created_at")}

    def throttle(self, client):
        now = time.time()
        with self.lock:
            self.attempts = {key: values for key, values in self.attempts.items() if values[-1] > now - 900}
            recent = [stamp for stamp in self.attempts.get(client, []) if stamp > now - 900]
            if len(recent) >= 20:
                raise AccountError("Trop de tentatives. Réessayez dans 15 minutes.", 429)
            self.attempts[client] = recent + [now]

    def authenticate(self, payload, register=False):
        email = text(payload.get("email"), 254).casefold()
        password = payload.get("password")
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise AccountError("Renseignez une adresse e-mail valide.")
        if not isinstance(password, str) or not 12 <= len(password) <= 128:
            raise AccountError("Le mot de passe doit contenir entre 12 et 128 caractères.")
        with self.lock:
            users = self.read()
            if register:
                name = text(payload.get("name"))
                if len(name) < 2:
                    raise AccountError("Le nom doit contenir au moins deux caractères.")
                if email in users:
                    raise AccountError("Impossible de créer ce compte. Essayez de vous connecter.", 409)
                salt = secrets.token_hex(16)
                user = {"id": secrets.token_hex(16), "email": email, "name": name,
                        "team": "Équipe de veille", "created_at": int(time.time()),
                        "salt": salt, "password_hash": password_hash(password, salt), "saved": {}}
                users[email] = user
                self.write(users)
            else:
                user = users.get(email)
                # Calcul même quand l'adresse n'existe pas, pour limiter les différences de temps.
                candidate = password_hash(password, user["salt"] if user else "00" * 16)
                if not user or not hmac.compare_digest(candidate, user["password_hash"]):
                    raise AccountError("Adresse e-mail ou mot de passe incorrect.", 401)
            return self.new_session(user)

    def new_session(self, user):
        now = time.time()
        self.sessions = {key: session for key, session in self.sessions.items() if session["expires"] > now}
        token = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(32)
        self.sessions[hashlib.sha256(token.encode()).hexdigest()] = {
            "email": user["email"], "csrf": csrf, "expires": now + SESSION_SECONDS,
        }
        return token, {"user": self.public(user), "csrf": csrf, "saved": user["saved"]}

    def session(self, token):
        with self.lock:
            key = hashlib.sha256(token.encode()).hexdigest()
            session = self.sessions.get(key)
            if not session or session["expires"] <= time.time():
                self.sessions.pop(key, None)
                raise AccountError("Connectez-vous pour retrouver votre espace.", 401)
            user = self.read().get(session["email"])
            if not user:
                raise AccountError("Session expirée. Reconnectez-vous.", 401)
            return session, user

    def current(self, token):
        session, user = self.session(token)
        return {"user": self.public(user), "csrf": session["csrf"], "saved": user["saved"]}

    def require_csrf(self, token, csrf):
        session, user = self.session(token)
        if not isinstance(csrf, str) or not hmac.compare_digest(csrf, session["csrf"]):
            raise AccountError("Session non vérifiable. Rechargez la page.", 403)
        return user

    def logout(self, token):
        with self.lock:
            self.sessions.pop(hashlib.sha256(token.encode()).hexdigest(), None)

    def revoke_sessions(self, email):
        # Appelé sous self.lock lors d'un changement sensible du compte.
        self.sessions = {key: value for key, value in self.sessions.items() if value["email"] != email}

    @staticmethod
    def verify_current_password(user, password):
        if (not isinstance(password, str) or len(password) > 128
                or not hmac.compare_digest(password_hash(password, user["salt"]), user["password_hash"])):
            raise AccountError("Le mot de passe actuel est incorrect.", 403)

    def change_password(self, token, payload):
        with self.lock:
            _, user = self.session(token)
            self.verify_current_password(user, payload.get("current_password"))
            password = payload.get("new_password")
            if not isinstance(password, str) or not 12 <= len(password) <= 128:
                raise AccountError("Le nouveau mot de passe doit contenir entre 12 et 128 caractères.")
            if password == payload["current_password"]:
                raise AccountError("Choisissez un mot de passe différent du précédent.")
            users = self.read()
            user = users[user["email"]]
            salt = secrets.token_hex(16)
            user.update(salt=salt, password_hash=password_hash(password, salt))
            self.write(users)
            self.revoke_sessions(user["email"])
            return self.new_session(user)

    def delete_account(self, token, payload):
        with self.lock:
            _, user = self.session(token)
            if payload.get("confirmation") != "SUPPRIMER":
                raise AccountError("Saisissez SUPPRIMER pour confirmer la suppression.")
            self.verify_current_password(user, payload.get("current_password"))
            users = self.read()
            users.pop(user["email"])
            self.write(users)
            self.revoke_sessions(user["email"])

    def update_profile(self, token, payload):
        with self.lock:
            _, user = self.session(token)
            name = text(payload.get("name"))
            team = text(payload.get("team"))
            if len(name) < 2:
                raise AccountError("Le nom doit contenir au moins deux caractères.")
            users = self.read()
            users[user["email"]].update(name=name, team=team)
            self.write(users)
            return self.public(users[user["email"]])

    def save_trend(self, token, payload, allowed_ids):
        trend_id = text(payload.get("trend_id"))
        if trend_id not in allowed_ids:
            raise AccountError("Cette collecte n’existe pas dans votre espace réel.", 404)
        with self.lock:
            _, user = self.session(token)
            users = self.read()
            saved = users[user["email"]]["saved"]
            if payload.get("remove") is True:
                saved.pop(trend_id, None)
            else:
                note = text(payload.get("note", saved.get(trend_id, {}).get("note", "")), 2000)
                saved[trend_id] = {"note": note, "saved_at": saved.get(trend_id, {}).get("saved_at", int(time.time()))}
            self.write(users)
            return saved
