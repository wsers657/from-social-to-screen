"""Catalogue, configuration privée et collectes par compte, sans framework.

Le radar lit uniquement les collectes non simulées avec provenance. Aucune collecte ne devient un score Mediawan
sans historique comparable et validation de son interprétation.
"""
import csv
import io
import json
import re
import secrets
import threading
import time
import unicodedata
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

try:
    from .radar import is_real_collection
    from .oriane import OrianeClient, read_key, validate_input
except ImportError:
    from radar import is_real_collection
    from oriane import OrianeClient, read_key, validate_input

CATALOG = (
    {"id": "oriane", "name": "Oriane", "type": "Fournisseur de vidéos sociales", "mode": "Connecteur implémenté · appel réel à tester",
     "documentation": "https://connect.oriane.xyz/rest/docs", "purpose": "Observer les discours et pratiques de visionnage sur YouTube, TikTok et Instagram.",
     "requirement": "Clé privée et validation de l'utilisation d'Oriane dans le cadre Mediawan. Un intermédiaire ne compte pas comme une plateforme supplémentaire."},
    {"id": "google_trends", "name": "Google Trends", "type": "Intérêt de recherche", "mode": "Import CSV disponible · API alpha",
     "documentation": "https://developers.google.com/search/apis/trends", "purpose": "Recouper l'intérêt pour un usage avec une série de recherche datée.",
     "requirement": "L'API officielle demande un accès alpha. L'import d'un export officiel est disponible dès maintenant."},
    {"id": "wattpad", "name": "Wattpad", "type": "Pratiques de lecture", "mode": "Accès documenté à fournir",
     "documentation": "https://www.wattpad.com/", "purpose": "Étudier les usages de lecture en épisodes et les communautés, après validation de l'accès.",
     "requirement": "Aucune API publique actuelle vérifiée. Fournir documentation et autorisation avant de développer un adaptateur ; aucun scraping ajouté."},
    {"id": "youtube", "name": "YouTube", "type": "Vidéos et formats", "mode": "Adaptateur direct à préparer",
     "documentation": "https://developers.google.com/youtube/v3", "purpose": "Analyser les usages de découverte et de consommation des vidéos publiques.",
     "requirement": "Définir les requêtes, l'accès officiel et les quotas. Les résultats YouTube via Oriane restent une seule plateforme."},
    {"id": "reddit", "name": "Reddit", "type": "Discussions publiques", "mode": "Adaptateur direct à préparer",
     "documentation": "https://www.reddit.com/dev/api/", "purpose": "Recouper les habitudes exprimées par les communautés, sans les assimiler à des audiences.",
     "requirement": "Accès et conditions à vérifier avant collecte. Aucun endpoint non documenté utilisé."},
)
CATEGORIES = ("Rythme de visionnage", "Découverte", "Participation", "Choix de contenus")
STOP_WORDS = set("avec dans pour plus cette comme leur leurs nous vous sont aussi tout tous toute toutes entre avoir faire fait etre alors apres avant video videos quand pourquoi comment autre autres notre votre source contenu contenus".split())


class SourceError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def short_text(value, maximum=100):
    if not isinstance(value, str) or len(value.strip()) > maximum:
        raise SourceError("Champ invalide ou trop long.")
    return value.strip()


def https_url(value):
    try:
        parsed = urlsplit(short_text(value, 2000))
        if parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password:
            return value
    except ValueError:
        pass
    raise SourceError("Une URL HTTPS publique est attendue.")


def summary(records, query):
    normalized_query = unicodedata.normalize("NFD", query).lower()
    excluded = set(re.findall(r"[a-z]{3,}", "".join(char for char in normalized_query if not unicodedata.combining(char)))) | STOP_WORDS
    terms, authors, platforms = Counter(), set(), set()
    for record in records:
        normalized = unicodedata.normalize("NFD", record.get("excerpt", "")).lower()
        normalized = "".join(char for char in normalized if not unicodedata.combining(char))
        if record.get("platform") != "google_trends":
            terms.update(set(re.findall(r"[a-z]{4,}", normalized)) - excluded)
        if record.get("author"):
            authors.add((record["platform"], record["author"].casefold()))
        platforms.add(record["platform"])
    views = [record["views"] for record in records if record.get("views") is not None]
    dates = [record["published_at"] for record in records if record.get("published_at")]
    def date_key(value):
        complete = value + ("-01-01" if len(value) == 4 else "-01" if len(value) == 7 else "")
        parsed = datetime.fromisoformat(complete.replace("Z", "+00:00"))
        return parsed.replace(tzinfo=parsed.tzinfo or timezone.utc).timestamp()
    return {"records": len(records), "authors": len(authors), "platforms": sorted(platforms),
            "views_known_for": len(views), "views_sum": sum(views) if views else None,
            "first_observed_publication": min(dates, key=date_key) if dates else None,
            "last_observed_publication": max(dates, key=date_key) if dates else None,
            "terms": [{"term": term, "publications": count} for term, count in terms.most_common(5) if count >= 2]}


def parse_trends_csv(content, column):
    if not isinstance(content, str) or len(content.encode("utf-8")) > 1_000_000:
        raise SourceError("Export CSV absent ou supérieur à 1 Mo.")
    if type(column) is not int or not 1 <= column <= 8:
        raise SourceError("Choisissez une colonne de série entre 1 et 8.")
    sample = content.lstrip("\ufeff")
    reader = csv.reader(io.StringIO(sample), delimiter=";" if ";" in sample and "," not in sample else ",")
    try:
        rows = list(reader)
    except csv.Error:
        raise SourceError("Export CSV illisible ou champ trop long.") from None
    header, records, seen = None, [], set()
    for row in rows:
        if not row or not any(row):
            continue
        if header is None:
            if row[0].strip().casefold() in {"day", "week", "month", "year", "jour", "semaine", "mois", "année"}:
                if len(row) <= column or row[column].strip().casefold() == "ispartial":
                    raise SourceError("La colonne choisie ne correspond pas à une série de recherche.")
                if not row[column].strip() or len(row[column]) > 200:
                    raise SourceError("L'intitulé de la série est vide ou trop long.")
                header = row
            continue
        if len(row) <= column:
            raise SourceError("Ligne CSV incomplète.")
        day, raw = row[0].strip(), row[column].strip()
        try:
            if re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
                date.fromisoformat(day)
            elif re.fullmatch(r"\d{4}-\d{2}", day):
                date.fromisoformat(day + "-01")
            elif re.fullmatch(r"\d{4}", day):
                date(int(day), 1, 1)
            else:
                raise ValueError()
            value = None if raw in {"", "<1", "< 1"} else float(raw.replace(",", "."))
            if value is not None and not 0 <= value <= 100:
                raise ValueError()
        except ValueError:
            raise SourceError("Date ou indice invalide. Importez un export Intérêt dans le temps non modifié.") from None
        if day in seen:
            raise SourceError("L'export contient des dates dupliquées.")
        seen.add(day)
        records.append({"id": f"trends:{header[column]}:{day}", "platform": "google_trends", "author": "",
                        "published_at": day, "excerpt": header[column], "excerpt_type": "Série d'intérêt de recherche",
                        "views": None, "interactions": None, "value": value, "value_text": raw,
                        "unit": "indice de l'export / 100", "date_precision": {4: "year", 7: "month"}.get(len(day), "day")})
        if len(records) > 2000:
            raise SourceError("Import limité à 2 000 points par série.")
    if not header or not records:
        raise SourceError("Export non reconnu : en-tête Jour/Semaine/Mois/Année et série datée attendus.")
    return records, header[column].strip()


class Sources:
    def __init__(self, root: Path):
        self.root = root
        self.lock = threading.RLock()
        self.client = OrianeClient()
        self.selections = {}

    def path(self, user_id):
        if not re.fullmatch(r"[a-f0-9]{32}", user_id):
            raise SourceError("Compte invalide.")
        return self.root / "data" / "private" / "sources" / (user_id + ".json")

    def read(self, user_id):
        path = self.path(user_id)
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"settings": {}, "collections": {}}

    def write(self, user_id, data):
        path = self.path(user_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(path)

    def overview(self, user_id=None):
        with self.lock:
            data = self.read(user_id) if user_id else {"settings": {}, "collections": {}}
            items = []
            for source in CATALOG:
                settings = data["settings"].get(source["id"], {})
                credential_present = bool(settings.get("credential")) or bool(user_id and source["id"] == "oriane" and read_key(self.root))
                items.append({**source, "approved": settings.get("approved", False),
                              "credential_present": credential_present, "last_success_at": settings.get("last_success_at"),
                              "documentation_url": settings.get("documentation_url", source["documentation"])})
            collections = [{key: value for key, value in collection.items() if key != "records"}
                           | {"record_count": len(collection["records"])} for collection in data["collections"].values() if is_real_collection(collection)]
            return {"items": items, "collections": sorted(collections, key=lambda item: item["saved_at"], reverse=True)}

    def real_collections(self, user_id=None):
        if not user_id:
            return []
        with self.lock:
            return [item for item in self.read(user_id)["collections"].values() if is_real_collection(item)]

    def configure(self, user_id, payload):
        source = payload.get("source")
        if source not in [item["id"] for item in CATALOG] or type(payload.get("approved")) is not bool:
            raise SourceError("Source ou validation invalide.")
        with self.lock:
            data = self.read(user_id)
            settings = data["settings"].setdefault(source, {})
            settings["approved"] = payload["approved"]
            settings["documentation_url"] = https_url(payload.get("documentation_url", ""))
            credential = payload.get("credential", "")
            if credential:
                if source != "oriane" or not isinstance(credential, str) or len(credential) > 2048 or any(ord(char) < 33 or ord(char) > 126 for char in credential):
                    raise SourceError("Secret invalide ou non requis pour ce connecteur.")
                settings["credential"] = credential
                settings.pop("last_success_at", None)
            if payload.get("clear_credential") is True:
                settings.pop("credential", None)
                settings.pop("last_success_at", None)
            self.write(user_id, data)
            self.selections = {key: value for key, value in self.selections.items() if value["owner"] != user_id}
        return self.overview(user_id)

    def context(self, payload):
        query = short_text(payload.get("query", ""))
        category = payload.get("category", "Découverte")
        if len(query) < 2 or category not in CATEGORIES:
            raise SourceError("Indiquez un usage et une catégorie valides.")
        return {"query": query, "category": category,
                "decision": short_text(payload.get("decision", ""), 500)}

    def search(self, user_id, payload):
        context = self.context(payload)
        with self.lock:
            settings = self.read(user_id)["settings"].get("oriane", {})
            if not settings.get("approved"):
                raise SourceError("Validez d'abord l'utilisation de cette source avec votre équipe.", 409)
            params = validate_input(payload)
            selection_id = payload.get("selection_id")
            previous = self.selections.get(selection_id) if isinstance(selection_id, str) else None
            if params["offset"]:
                if not previous or previous["owner"] != user_id or previous["expires"] < time.time() or previous["result"]["next_offset"] != params["offset"]:
                    raise SourceError("La sélection a expiré ou la page n'est pas la suivante. Relancez la recherche.", 409)
                if any(params[key] != previous["params"][key] for key in ("query", "sort", "period", "platform")):
                    raise SourceError("Les paramètres ont changé : relancez la recherche.", 409)
                params["reference_day"] = previous["params"]["reference_day"]
            key = settings.get("credential") or read_key(self.root)
        page = self.client.search(key, params)
        with self.lock:
            old_records = previous["result"]["records"] if params["offset"] else []
            records, ids, urls = [], set(), set()
            for record in old_records + page["records"]:
                if record["id"] not in ids and record["url"] not in urls:
                    records.append(record)
                    ids.add(record["id"])
                    urls.add(record["url"])
            selection_id = selection_id if previous and params["offset"] else secrets.token_hex(16)
            result = {**page, **context, "records": records, "selection_id": selection_id,
                      "partial": page["partial"] or bool(previous and params["offset"] and previous["result"]["partial"]),
                      "provenance": "provider_api", "simulated": False, "summary": summary(records, params["query"])}
            self.selections = {key: value for key, value in self.selections.items() if value["expires"] > time.time()}
            if len(self.selections) >= 50:
                self.selections.pop(next(iter(self.selections)))
            self.selections[selection_id] = {"owner": user_id, "params": params, "result": result, "expires": time.time() + 1800}
            data = self.read(user_id)
            current = data["settings"].get("oriane", {})
            if current.get("approved") and (current.get("credential") or read_key(self.root)) == key:
                current["last_success_at"] = page["collected_at"]
                self.write(user_id, data)
            return {**result, "stored_count": len(data["collections"].get(selection_id, {}).get("records", []))}

    def save_selection(self, user_id, selection_id):
        with self.lock:
            selection = self.selections.get(selection_id) if isinstance(selection_id, str) else None
            if not selection or selection["owner"] != user_id or selection["expires"] < time.time():
                raise SourceError("Sélection expirée ou inaccessible. Relancez la recherche.", 404)
            data = self.read(user_id)
            if selection_id not in data["collections"] and len(data["collections"]) >= 20:
                raise SourceError("Limite locale de 20 collectes enregistrées atteinte.", 409)
            collection = {**selection["result"], "id": selection_id, "saved_at": datetime.now(timezone.utc).isoformat()}
            data["collections"][selection_id] = collection
            self.write(user_id, data)
            return {"id": selection_id, "stored_count": len(collection["records"])}

    def import_trends(self, user_id, payload):
        context = self.context(payload)
        if payload.get("simulated") is not False or payload.get("confirmed_official_export") is not True:
            raise SourceError("Seul un export officiel réel, non modifié et confirmé est accepté. Les simulations sont refusées.")
        url = https_url(payload.get("source_url", ""))
        if urlsplit(url).hostname != "trends.google.com":
            raise SourceError("Indiquez le lien de l'exploration Google Trends d'origine.")
        records, series = parse_trends_csv(payload.get("content"), payload.get("column", 1))
        for record in records:
            record["url"] = url
        with self.lock:
            data = self.read(user_id)
            if not data["settings"].get("google_trends", {}).get("approved"):
                raise SourceError("Validez d'abord l'utilisation de cette source avec votre équipe.", 409)
            if len(data["collections"]) >= 20:
                raise SourceError("Limite locale de 20 collectes enregistrées atteinte.", 409)
            collection_id = secrets.token_hex(16)
            now = datetime.now(timezone.utc).isoformat()
            collection = {**context, "id": collection_id, "source": "google_trends", "series": series,
                          "source_url": url, "records": records, "provenance": "user_official_export",
                          "simulated": False, "confirmed_official_export": True,
                          "collected_at": None, "imported_at": now, "saved_at": now, "partial": False,
                          "summary": summary(records, context["query"])}
            data["collections"][collection_id] = collection
            self.write(user_id, data)
            return collection

    def collection(self, user_id, collection_id):
        with self.lock:
            collection = self.read(user_id)["collections"].get(collection_id)
            if not collection or not is_real_collection(collection):
                raise SourceError("Collecte introuvable dans votre espace.", 404)
            return collection

    def delete_user(self, user_id):
        with self.lock:
            self.path(user_id).unlink(missing_ok=True)
            self.selections = {key: value for key, value in self.selections.items() if value["owner"] != user_id}
