"""Connecteur Python adapté de BRUT en dance ; contrat relu le 26/11/2026.

Origine : src/lib/oriane.server.ts, barometre-presidentiel-2027.
Aucun secret ni corpus politique repris. Recherche explicite seulement.
"""
import hashlib
import json
import math
import os
import threading
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler

PAGE_SIZE, MAX_RESULTS = 30, 300
ENDPOINT = "https://connect.oriane.xyz/rest/contents/search"
SORTS = {"recent": "publishedAt:desc", "first": "publishedAt:asc", "audience": "viewsCount:desc"}

class OrianeError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status

def read_key(root: Path):
    if "ORIANE_API_KEY" in os.environ:
        return os.environ["ORIANE_API_KEY"].strip()
    env = root / ".env"
    if env.is_file():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            name, separator, value = line.strip().partition("=")
            if separator and name.strip() == "ORIANE_API_KEY":
                return value.strip().strip("\"'")
    return ""


def configuration_status(root: Path):
    present = bool(read_key(root))
    return {"key_present": present, "connected": False,
            "status": "configured" if present else "awaiting_configuration",
            "message": "Clé présente, aucune connexion déduite de sa présence." if present
            else "Ajoutez un accès dans Sources & API pour utiliser Oriane."}


def numeric(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0 else None


def source_url(value, platform):
    if not isinstance(value, str):
        return None
    try:
        parsed = urlsplit(value)
    except ValueError:
        return None
    domains = {"youtube": ("youtube.com", "youtu.be"), "instagram": ("instagram.com",), "tiktok": ("tiktok.com",)}
    host = (parsed.hostname or "").lower()
    if (parsed.scheme == "https" and not parsed.username and not parsed.password
            and any(host == domain or host.endswith("." + domain) for domain in domains.get(platform, ()))):
        return value[:2000]
    return None


def validate_input(payload):
    if not isinstance(payload, dict):
        raise OrianeError("Une recherche est requise.")
    query = payload.get("query", "")
    if not isinstance(query, str) or any(ord(char) < 32 for char in query):
        raise OrianeError("Recherche invalide.")
    query = " ".join(query.split())
    if not 2 <= len(query) <= 100:
        raise OrianeError("Saisissez de 2 à 100 caractères.")
    period, sort = payload.get("period", "30"), payload.get("sort", "recent")
    if not isinstance(period, str) or not isinstance(sort, str) or period not in {"1", "7", "30", "365", "all"} or sort not in SORTS:
        raise OrianeError("Période ou tri invalide.")
    offset = payload.get("offset", 0)
    if type(offset) is not int or not 0 <= offset < MAX_RESULTS:
        raise OrianeError("Page invalide.")
    platform = payload.get("platform", "all")
    if not isinstance(platform, str) or platform not in {"all", "youtube", "instagram", "tiktok"}:
        raise OrianeError("Plateforme invalide.")
    reference = payload.get("reference_day", datetime.now(timezone.utc).date().isoformat())
    try:
        if date.fromisoformat(reference).isoformat() != reference or reference > datetime.now(timezone.utc).date().isoformat():
            raise ValueError()
    except (ValueError, TypeError):
        raise OrianeError("Date de référence invalide.") from None
    return {"query": query, "period": period, "sort": sort, "offset": offset,
            "platform": platform, "reference_day": reference}


def build_request(params):
    filters = {"transcript": {"includesExactly": {"values": [params["query"]], "operator": "or"}}}
    if params["period"] != "all":
        end = date.fromisoformat(params["reference_day"])
        filters["publishedAt"] = {"after": (end - timedelta(days=int(params["period"]) - 1)).isoformat(), "before": end.isoformat()}
    if params["platform"] != "all":
        filters["platform"] = {"includes": [params["platform"]]}
    query = urlencode({"limit": min(PAGE_SIZE, MAX_RESULTS - params["offset"]), "offset": params["offset"],
                       "projection": "default", "sort": SORTS[params["sort"]]})
    return ENDPOINT + "?" + query, {"operator": "and", "filters": filters}


def normalize_response(payload, params, partial=False):
    if not isinstance(payload, dict) or not isinstance(payload.get("data"), dict) or not isinstance(payload["data"].get("results"), list):
        raise OrianeError("Réponse Oriane inexploitable. Aucun résultat inventé.", 502)
    rows = payload["data"]["results"][:min(PAGE_SIZE, MAX_RESULTS - params["offset"])]
    records, seen = [], set()
    for item in rows:
        if not isinstance(item, dict):
            continue
        platform = item.get("platform")
        if not isinstance(platform, str):
            continue
        url = source_url(item.get("url"), platform)
        platform_id = str(item.get("platformId", ""))[:200]
        if not url and platform == "youtube" and platform_id and all(char.isalnum() or char in "-_" for char in platform_id):
            url = "https://www.youtube.com/watch?v=" + platform_id
        if not url:
            continue
        identity = f"{platform}:{platform_id}" if platform_id else str(item.get("id") or url)
        if identity in seen or url in seen:
            continue
        seen.update((identity, url))
        media = item.get("media") if isinstance(item.get("media"), list) else []
        transcript = next((entry["transcript"] for entry in media if isinstance(entry, dict) and isinstance(entry.get("transcript"), str) and entry["transcript"]), "")
        published = item.get("publishedAt")
        try:
            parsed = datetime.fromisoformat(published.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                raise ValueError()
        except (ValueError, TypeError, AttributeError):
            published = None
        records.append({"id": identity, "provider_id": str(item.get("id", ""))[:120], "platform": platform,
                        "url": url, "author": str(item.get("profileDisplayName") or item.get("profileHandle") or "")[:160],
                        "published_at": published, "excerpt": str(transcript or item.get("caption") or "")[:1500],
                        "excerpt_type": "Transcription automatique" if transcript else "Légende",
                        "views": numeric(item.get("viewsCount")), "interactions": numeric(item.get("interactionsCount"))})
    metadata = payload.get("metadata") if isinstance(payload.get("metadata"), dict) else {}
    pagination = metadata.get("pagination") if isinstance(metadata.get("pagination"), dict) else {}
    total = numeric(pagination.get("totalCount"))
    following = params["offset"] + len(rows)
    has_more = bool(rows) and following < MAX_RESULTS and (following < total if total is not None else len(rows) == PAGE_SIZE)
    return {"source": "oriane", "query": params["query"], "records": records, "total_announced": total,
            "rows_scanned": following, "next_offset": following if has_more else None,
            "reference_day": params["reference_day"], "partial": partial,
            "collected_at": datetime.now(timezone.utc).isoformat(), "cached": False}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class OrianeClient:
    def __init__(self):
        self.lock = threading.Lock()
        self.slots = threading.BoundedSemaphore(2)
        self.cache = {}
        self.day, self.used = "", 0

    def search(self, key, payload):
        params = validate_input(payload)
        if not key:
            raise OrianeError("Ajoutez une clé Oriane côté serveur ou dans votre configuration privée.", 409)
        if not isinstance(key, str) or len(key) > 2048 or any(ord(char) < 33 or ord(char) > 126 for char in key):
            raise OrianeError("Format de clé invalide.")
        cache_key = hashlib.sha256((key + json.dumps(params, sort_keys=True)).encode()).hexdigest()
        now = time.monotonic()
        with self.lock:
            cached = self.cache.get(cache_key)
            if cached and cached[0] > now:
                return {**cached[1], "cached": True}
        if not self.slots.acquire(blocking=False):
            raise OrianeError("Deux recherches sont déjà en cours. Réessayez dans un instant.", 429)
        try:
            with self.lock:
                day = datetime.now(timezone.utc).date().isoformat()
                if day != self.day:
                    self.day, self.used = day, 0
                if self.used >= 100:
                    raise OrianeError("Budget de sécurité de 100 appels par jour atteint sur cette instance.", 429)
                self.used += 1
            url, body = build_request(params)
            request = Request(url, data=json.dumps(body).encode(), method="POST",
                              headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            try:
                with build_opener(NoRedirect()).open(request, timeout=15) as response:
                    raw = response.read(2_000_001)
                    if len(raw) > 2_000_000:
                        raise OrianeError("Réponse trop volumineuse. Réduisez la recherche.", 502)
                    result = normalize_response(json.loads(raw), params, response.status == 206)
            except HTTPError as error:
                messages = {401: "Clé Oriane refusée.", 403: "Accès Oriane refusé.",
                            402: "Crédits Oriane insuffisants.", 429: "Limite Oriane atteinte.",
                            416: "Cette page de résultats n'est plus disponible."}
                raise OrianeError(messages.get(error.code, "Le fournisseur Oriane est indisponible."), 502) from None
            except (URLError, TimeoutError, OSError, ValueError):
                raise OrianeError("La recherche Oriane n'a pas abouti. Aucun nouvel essai automatique.", 502) from None
            with self.lock:
                if len(self.cache) >= 40:
                    self.cache.pop(next(iter(self.cache)))
                self.cache[cache_key] = (now + 300, result)
            return result
        finally:
            self.slots.release()
