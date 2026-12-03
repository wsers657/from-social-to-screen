"""Récupérer les mesures publiques d'un flux partenaire autorisé, sans dépendance."""
import json
import os
import re
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "data/public/gipsy-audience.json"
PLATFORMS = {"webtoon", "wattpad", "royalroad", "globalcomix", "namicomi", "narou"}
METRICS = {"views", "reads", "readers", "subscribers", "likes"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def https(value):
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.fragment:
        raise ValueError("Adresse HTTPS publique attendue.")
    return url


def story_key(source):
    url = https(source)
    if url.hostname == "webtoons.com" or url.hostname.endswith(".webtoons.com"):
        number = parse_qs(url.query).get("title_no", [""])[0]
        if not re.fullmatch(r"title_no=[0-9]+", url.query) or not number:
            raise ValueError("Identifiant WEBTOON manquant.")
        return "webtoon:" + number
    if url.query:
        raise ValueError("L’adresse publique de l’œuvre ne doit pas contenir de paramètres privés.")
    royal_id = re.match(r"/fiction/(\d+)(?:/|$)", url.path)
    if url.hostname in ("www.royalroad.com", "royalroad.com") and royal_id:
        return "royalroad:" + royal_id[1]
    return url.hostname.removeprefix("www.") + url.path.rstrip("/")


def update(snapshot, feed, today):
    if feed.get("version") != 1 or not isinstance(feed.get("records"), list) or not feed["records"]:
        raise ValueError("Flux partenaire vide ou format non reconnu.")
    histories = snapshot.setdefault("series", {})
    catalog = {story_key(work["source"]): work for work in snapshot.get("catalog", [])}
    for record in feed["records"]:
        metadata = record["work"]
        if metadata["origin"] != "original":
            continue
        work = {field: metadata[field].strip() for field in ("title", "author", "genre", "subgenre", "format", "source")}
        if not all(work.values()):
            raise ValueError("Fiche d’œuvre incomplète.")
        key = story_key(work["source"])
        series = {field: record[field] for field in ("platform", "metric", "kind", "scope", "url", "exact")}
        proof = https(series["url"])
        if proof.query:
            raise ValueError("L'adresse de provenance publique doit être sans paramètres.")
        if (series["platform"] not in PLATFORMS or series["metric"] not in METRICS
                or series["kind"] not in {"weekly", "cumulative"} or series["exact"] is not True
                or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,40}", series["scope"])):
            raise ValueError("Type de mesure, périmètre ou précision non reconnus.")
        points = {}
        for day, count in record["points"]:
            if (date.fromisoformat(day).isoformat() != day or day > today or type(count) is not int
                    or not 0 <= count <= 2**53 - 1 or (day in points and points[day] != count)):
                raise ValueError("Mesure invalide ou contradictoire.")
            points[day] = count
        if not points:
            raise ValueError("Série vide.")
        entries = histories.setdefault(key, [])
        identity = ("platform", "metric", "scope")
        existing = next((entry for entry in entries if all(entry[name] == series[name] for name in identity)), None)
        if existing and existing["kind"] != series["kind"]:
            raise ValueError("Le mode de mesure a changé pour un périmètre existant.")
        if existing:
            points = {**dict(existing["points"]), **points}
            entries.remove(existing)
        entries.append({**series, "points": sorted(points.items())[-13:]})
        catalog[key] = work
    snapshot["catalog"] = list(catalog.values())
    snapshot["updated_at"] = today
    return snapshot


def main():
    feed_url = os.environ.get("GIPSY_AUDIENCE_FEED_URL")
    if not feed_url:
        raise SystemExit("Configurer GIPSY_AUDIENCE_FEED_URL avec l’adresse du flux autorisé.")
    token = os.environ.get("GIPSY_AUDIENCE_FEED_TOKEN")
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    https(feed_url)
    try:
        with build_opener(NoRedirect()).open(Request(feed_url, headers=headers), timeout=30) as reply:
            body = reply.read(4_000_001)
        if len(body) > 4_000_000:
            raise ValueError("Flux trop volumineux.")
        result = update(json.loads(TARGET.read_text(encoding="utf-8")), json.loads(body), date.today().isoformat())
    except (OSError, KeyError, TypeError, ValueError):
        raise SystemExit("Le flux n’a pas pu être validé. Le dernier relevé est conservé.") from None
    temporary = TARGET.with_suffix(".tmp")
    temporary.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(TARGET)
    print(f"{len(result['series'])} œuvres avec des mesures natives conservées.")


if __name__ == "__main__":
    main()
