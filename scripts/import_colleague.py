"""Importer les observations du ZIP audité, sans exécuter son code ni exposer de secret."""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = "9d77db8f6ad4ddb76b0a67b28b8764928829712c6b34db8c39563d4519cdfe97"


def import_archive(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != EXPECTED:
        raise ValueError("Archive différente de celle auditée : la relire avant import.")
    with ZipFile(path) as archive:
        def rows(name):
            return list(csv.DictReader(io.StringIO(archive.read("radar_collegue/" + name).decode("utf-8-sig"))))
        subjects = [{"id": "s" + str(i + 1).zfill(2), "name": row["contenu"], "category": row["categorie"],
                     "article": row["wikipedia"], "aliases": row["alias"].split("|")}
                    for i, row in enumerate(rows("contenus.csv"))]
        lookup = {s["name"]: s["id"] for s in subjects}
        series = {}
        for source, file, cadence, unit in [("wikipedia", "wikipedia.csv", "daily", "consultations"),
                                            ("youtube", "youtube.csv", "daily", "vues des vidéos de la sélection")]:
            for row in rows("data/exports/" + file):
                identifier = lookup[row["sujet"]]
                key = identifier + ":" + source
                current = series.setdefault(key, {"subject": identifier, "source": source, "cadence": cadence,
                    "unit": unit, "provenance": "colleague_api_import", "collected_at": row["heure_collecte"] + "+01:00",
                    "source_url": row["url_source"], "points": []})
                value = float(row["valeur"])
                if value < 0: raise ValueError("Mesure négative.")
                current["points"].append([row["date"], value])
                if source == "youtube": current["selection_size"] = int(float(row["videos"]))
        for item in series.values():
            item["points"].sort()
            if len({p[0] for p in item["points"]}) != len(item["points"]): raise ValueError("Dates dupliquées.")
        videos = [{"id": r["video_id"], "title": r["titre"], "channel": r["chaine"], "tags": r["tags"].split("|"),
                   "views": int(float(r["vues"])), "rank": int(float(r["rang"])), "date": r["date"],
                   "url": "https://www.youtube.com/watch?v=" + r["video_id"]} for r in rows("data/exports/youtube_populaires.csv")]
        pages = [{"title": r["article"], "description": r["description"], "views": int(float(r["vues"])),
                  "rank": int(float(r["rang"])), "date": r["date"], "source_url": r["url_source"]}
                 for r in rows("data/exports/wikipedia_top.csv")]
        # Le référentiel est repris intégralement ; aucune étiquette n'est attribuée automatiquement.
        text = archive.read("radar_collegue/Etiquettes des trends.md").decode("utf-8")
        import re
        taxonomy = {}
        for section in re.split(r"\n### ", text)[1:]:
            title, _, rest = section.partition("\n")
            ids = re.findall(r"`([a-z0-9_]+)`", rest.split("\n\n")[0])
            if ids: taxonomy[title.strip()] = ids
        data = {"schema": 1, "imported_from": "radar_collegue.zip", "archive_sha256": EXPECTED,
                "collected_at": "2026-12-02T17:54:20+01:00", "simulated": False,
                "subjects": subjects, "series": series,
                "discovery": {"date": "2026-12-02", "videos": videos, "pages": pages, "provenance": "colleague_api_import"},
                "taxonomy": taxonomy}
    target = ROOT / "data/public/radar.json"
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return {"subjects": len(subjects), "measurements": sum(len(v["points"]) for v in series.values()),
            "videos": len(videos), "pages": len(pages), "taxonomy_categories": len(taxonomy)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    print(json.dumps(import_archive(parser.parse_args().archive), ensure_ascii=False))
