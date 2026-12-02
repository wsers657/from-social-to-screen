"""Vue factuelle des collectes privées. Aucun jeu de démonstration ni score."""
from datetime import date, datetime, timedelta, timezone
import unicodedata

PERIODS = {"all": None, "daily": 1, "weekly": 7, "monthly": 30, "yearly": 365}
PLATFORMS = {"youtube": "YouTube", "instagram": "Instagram", "tiktok": "TikTok", "google_trends": "Google Trends", "wikimedia": "Wikimedia"}


def search_text(value):
    normalized = unicodedata.normalize("NFD", value)
    return "".join(char for char in normalized if not unicodedata.combining(char)).casefold().replace("œ", "oe")


def is_real_collection(collection):
    """Exclure les anciennes simulations et les origines inconnues, sans les effacer."""
    return (collection.get("simulated") is False
            and (collection.get("source"), collection.get("provenance")) in {
                ("oriane", "provider_api"), ("google_trends", "user_official_export"), ("wikimedia", "public_api")}
            and isinstance(collection.get("records"), list))


def compare_windows(collection, period):
    """Deux fenêtres consécutives complètes, une unité, un article et un périmètre."""
    days = PERIODS.get(period)
    if collection.get("source") != "wikimedia" or not days:
        return None
    end = date.fromisoformat(collection["reference_day"])
    start = end - timedelta(days=days - 1)
    previous_start, previous_end = start - timedelta(days=days), start - timedelta(days=1)
    points = {record["published_at"]: record.get("value") for record in collection["records"]}
    def total(first, last):
        values = [points.get((first + timedelta(days=index)).isoformat()) for index in range((last-first).days + 1)]
        return (sum(values) if all(type(value) is int and value >= 0 for value in values) else None,
                sum(type(value) is int and value >= 0 for value in values))
    current, current_days = total(start, end)
    previous, previous_days = total(previous_start, previous_end)
    change = None
    if current is not None and previous is not None and previous > 0:
        # Arrondi exact au dixième, demis éloignés de zéro, sans biais flottant.
        scaled = (abs(current - previous) * 2000 + previous) // (2 * previous)
        change = (scaled if current >= previous else -scaled) / 10
    return {"current": current, "previous": previous, "change_pct": change, "days": days,
            "current_start": start.isoformat(), "current_end": end.isoformat(),
            "previous_start": previous_start.isoformat(), "previous_end": previous_end.isoformat(),
            "current_days": current_days, "previous_days": previous_days,
            "unit": "consultations de l’article", "reference_day": end.isoformat()}


def get_radar(collections, period="weekly", query="", category="", now=None, authenticated=False):
    if period not in PERIODS:
        raise ValueError("Période invalide : all, daily, weekly, monthly ou yearly.")
    now = now or datetime.now(timezone.utc)
    all_items, trends = [], []
    for collection in collections:
        if not is_real_collection(collection) or not collection["records"]:
            continue
        try:
            saved = datetime.fromisoformat(collection["saved_at"].replace("Z", "+00:00"))
            if saved.tzinfo is None or saved > now:
                continue
        except (KeyError, ValueError, TypeError):
            continue
        records = collection["records"]
        platforms = sorted({record["platform"] for record in records})
        comparison = compare_windows(collection, period)
        item = {
            "id": collection["id"], "title": collection["query"], "category": collection["category"],
            "decision": collection.get("decision", ""), "source": collection["source"],
            "provenance": collection["provenance"], "keywords": collection.get("keywords", []),
            "summary": collection.get("selection_method", "Requête renseignée par l’utilisateur ; aucune émergence déduite automatiquement."),
            "record_count": len(records), "source_count": len(platforms),
            "evidence": [{"id": key, "name": PLATFORMS.get(key, key)} for key in platforms],
            "saved_at": collection["saved_at"], "collected_at": collection.get("collected_at"),
            "imported_at": collection.get("imported_at"), "partial": collection.get("partial", False),
            "comparison": comparison, "change_pct": comparison["change_pct"] if comparison else None,
            "public": collection.get("provenance") == "public_api", "simulated": False,
            "reference_day": collection.get("reference_day"), "source_url": collection.get("source_url"),
        }
        all_items.append(item)
        searchable = search_text(" ".join([item["title"], item["category"], item["decision"], *item["keywords"]]))
        if (not category or item["category"] == category) and search_text(query) in searchable:
            trends.append(item)
    trends.sort(key=lambda item: item["change_pct"] if item["change_pct"] is not None else float('-inf'), reverse=True)
    platforms = sorted({evidence["id"] for item in trends for evidence in item["evidence"]})
    references = [item["reference_day"] for item in trends if item["reference_day"]]
    return {
        "metadata": {"mode": "real_only", "simulated": False, "as_of": now.isoformat(),
                     "authenticated": authenticated, "period_basis": "observation_window",
                     "reference_day": min(references) if references else None,
                     "label": "Variations de consultation observées sur des sujets choisis manuellement ; aucune émergence établie."},
        "period": period, "trends": trends, "total_in_snapshot": len(all_items), "filtered_count": len(trends),
        "record_count": sum(item["record_count"] for item in trends),
        "sources": [{"id": key, "name": PLATFORMS.get(key, key)} for key in platforms],
        "categories": sorted({item["category"] for item in all_items}),
    }
