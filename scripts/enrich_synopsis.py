"""Synopsis sourcés pour le catalogue Original Fiction, depuis la page Wikipédia de l'œuvre.

- Même règle que `wikiSynopsis` (backend/edge/work-synopsis.js) : section Synopsis, Plot,
  Premise, Story ou 줄거리, sinon une phrase narrative de l'introduction.
- Pages `ko:Titre` lues sur la Wikipédia coréenne, les autres sur l'anglaise.
- Chaque texte garde sa provenance dans `synopsisSource` (page, révision, licence, date).
- Une fiche qui a déjà un synopsis n'est jamais modifiée.
"""
import json
import re
import sys
import time
from datetime import date
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

PUBLIC = Path(__file__).resolve().parents[1] / "data" / "public"
AGENT = "FromSocialToScreen-Radar/1.0 (https://github.com/wsers657/from-social-to-screen)"
HEADING = re.compile(r"^(?:synopsis|plot(?: summary)?|premise|story|summary|intrigue|résumé|줄거리|시놉시스|개요|작품 소개|내용)\s*$", re.I)
NARRATIVE = re.compile(r"\b(?:follows?|centers? (?:on|around)|centres? (?:on|around)|tells? the story|revolves? around|set in|when)\b"
                       r"|이야기|그린|다룬|담은|그려낸", re.I)


def shorten(text, limit):
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= limit else re.sub(r"\s+\S*$", "", text[:limit + 1]) + "…"


def synopsis(extract):
    sections = re.split(r"^={2,}\s*(.+?)\s*={2,}\s*$", extract or "", flags=re.M)
    for index in range(1, len(sections), 2):
        body = sections[index + 1].strip() if index + 1 < len(sections) else ""
        if HEADING.match(sections[index]) and len(body) >= 70:
            return shorten(body, 620)
    for sentence in re.findall(r"[^.!?]+[.!?]?", sections[0]):
        if len(sentence.strip()) >= (40 if re.search(r"[가-힣]", sentence) else 70) and NARRATIVE.search(sentence):
            return shorten(sentence, 420)
    return ""


def page(lang, title):
    params = {"action": "query", "prop": "extracts|revisions", "titles": title.replace("_", " "), "explaintext": 1,
              "exsectionformat": "wiki", "rvprop": "ids", "redirects": 1, "format": "json", "formatversion": 2}
    request = Request(f"https://{lang}.wikipedia.org/w/api.php?" + urlencode(params), headers={"User-Agent": AGENT})
    for attempt in range(4):
        try:
            with urlopen(request, timeout=40) as response:
                return json.load(response)["query"]["pages"][0]
        except OSError:
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))


def main():
    target = PUBLIC / "gipsy.json"
    catalog = json.loads(target.read_text(encoding="utf-8"))
    today, found, tried = date.today().isoformat(), 0, 0
    for work in catalog:
        if work.get("synopsis") or not work.get("article"):
            continue
        lang, title = ("ko", work["article"][3:]) if work["article"].startswith("ko:") else ("en", work["article"])
        tried += 1
        current = page(lang, title)
        text = synopsis(current.get("extract", "")) if current and not current.get("missing") else ""
        if text:
            work["synopsis"] = text
            work["synopsisSource"] = {"provider": "wikipedia", "lang": lang, "date": today, "license": "CC BY-SA",
                                      "url": f"https://{lang}.wikipedia.org/wiki/" + quote(current["title"].replace(" ", "_")),
                                      **({"revision": current["revisions"][0]["revid"]} if current.get("revisions") else {})}
            found += 1
        time.sleep(0.1)
        if tried % 100 == 0:
            print(f"{tried} pages lues, {found} synopsis", flush=True)
    temporary = target.with_suffix(".tmp")
    temporary.write_text("[\n  " + ",\n  ".join(json.dumps(work, ensure_ascii=False, separators=(",", ":")) for work in catalog) + "\n]\n", encoding="utf-8")
    temporary.replace(target)
    print(f"{tried} pages lues ; {found} synopsis ajoutés ; {sum(bool(w.get('synopsis')) for w in catalog)}/{len(catalog)} fiches en ont un.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
