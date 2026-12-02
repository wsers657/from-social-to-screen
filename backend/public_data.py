"""Instantané public Wikimedia : requêtes bornées, provenance et remplacement atomique."""
import json
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

DOCS = "https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/"
TOPICS = (
    ("binge-watching", "Binge-watching", "Visionnage en rafale", "Rythme de visionnage", "regarder série marathon binge watching"),
    ("slow-television", "Slow_television", "Télévision au temps long", "Rythme de visionnage", "slow tv regarder rythme lent"),
    ("second-screen", "Second_screen", "Usage du second écran", "Participation", "écran smartphone simultané regarder"),
    ("audiobook", "Audiobook", "Livres audio", "Choix de contenus", "lecture écouter audio livre audiobook"),
)
LOCK = threading.Lock()


def load_public(root):
    path = root / "data/public/wikimedia.json"
    if not path.exists():
        return []
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    if snapshot.get("simulated") is not False or snapshot.get("source") != "wikimedia":
        return []
    return snapshot["collections"]


def snapshot_status(root):
    collections = load_public(root)
    return {"available": bool(collections), "topics": len(collections),
            "reference_day": collections[0]["reference_day"] if collections else None,
            "collected_at": collections[0]["collected_at"] if collections else None,
            "documentation": DOCS, "source": "wikimedia"}


def normalize_days(data, article, start, end):
    """Refuser une série non conforme ; ne jamais compléter les journées manquantes."""
    points, seen = [], set()
    for item in data.get("items", []):
        day = datetime.strptime(item["timestamp"], "%Y%m%d%H").date()
        if (item.get("project") not in {"en.wikipedia", "en.wikipedia.org"}
                or item.get("article") != article or item.get("agent") != "user"
                or item.get("access") != "all-access" or item.get("granularity") != "daily"
                or type(item.get("views")) is not int or item["views"] < 0
                or not start <= day <= end or day in seen):
            raise ValueError("Série Wikimedia incohérente : instantané précédent conservé.")
        seen.add(day)
        points.append((day.isoformat(), item["views"]))
    if not points:
        raise ValueError("Aucune journée Wikimedia disponible. Instantané précédent conservé.")
    return sorted(points)


def refresh_snapshot(root: Path, reference_day=None):
    if not LOCK.acquire(blocking=False):
        raise ValueError("Une actualisation est déjà en cours.")
    try:
        end = date.fromisoformat(reference_day) if reference_day else datetime.now(timezone.utc).date() - timedelta(days=2)
        if end > datetime.now(timezone.utc).date() - timedelta(days=1):
            raise ValueError("Choisissez une journée terminée.")
        start = end - timedelta(days=729)
        collections = []
        for identifier, article, title, category, keywords in TOPICS:
            url = ("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"
                   f"en.wikipedia.org/all-access/user/{quote(article, safe='')}/daily/{start:%Y%m%d}/{end:%Y%m%d}")
            request = Request(url, headers={"User-Agent": "FromSocialToScreen/1.0 (local educational prototype)", "Accept": "application/json"})
            with urlopen(request, timeout=15) as response:
                raw = response.read(2_000_001)
                if len(raw) > 2_000_000:
                    raise ValueError("Réponse Wikimedia trop volumineuse.")
                points = normalize_days(json.loads(raw), article, start, end)
            fetched = datetime.now(timezone.utc).isoformat()
            page = "https://en.wikipedia.org/wiki/" + quote(article, safe='')
            records = [{"id": f"wikimedia:{identifier}:{day}", "platform": "wikimedia",
                        "published_at": day, "date_precision": "day", "excerpt": title,
                        "excerpt_type": "Consultations quotidiennes d’un article", "author": "",
                        "url": page, "value": count, "value_text": str(count),
                        "unit": "consultations de l’article", "views": None, "interactions": None} for day, count in points]
            collections.append({"id": "public-" + identifier, "query": title, "category": category,
                "keywords": keywords.split(), "decision": "Évaluer si cette pratique mérite une étude de format, après recoupement avec des observations de consommation.",
                "source": "wikimedia", "provenance": "public_api", "simulated": False,
                "reference_day": end.isoformat(), "collected_at": fetched, "saved_at": fetched,
                "records": records, "source_url": url, "article_url": page, "documentation": DOCS,
                "project": "en.wikipedia.org", "agent": "user", "access": "all-access", "partial": len(points) != 730,
                "selection_method": "Sujets de pratiques établies sélectionnés manuellement pour démontrer la lecture des données ; aucune détection automatique d’émergence.",
                "summary": {"records": len(records), "platforms": ["wikimedia"], "authors": 0, "views_known_for": 0, "views_sum": None, "terms": [], "first_observed_publication": points[0][0], "last_observed_publication": points[-1][0]},
                "license": "CC0 1.0", "scope": "Wikipedia en anglais ; aucune localisation des lecteurs déduite."})
        path = root / "data/public/wikimedia.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps({"source": "wikimedia", "simulated": False, "collections": collections}, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(path)
        return snapshot_status(root)
    finally:
        LOCK.release()


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Actualiser les quatre séries publiques Wikimedia, sans clé.")
    parser.add_argument("--end", help="Jour de référence AAAA-MM-JJ ; par défaut avant-hier UTC.")
    args = parser.parse_args()
    print(json.dumps(refresh_snapshot(Path(__file__).resolve().parents[1], args.end), ensure_ascii=False))
