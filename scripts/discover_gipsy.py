"""Import credited original web storytelling from Wikimedia categories, before any scoring."""
import json
import re
import time
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

PUBLIC = Path(__file__).resolve().parents[1] / "data" / "public"
AGENT = "FromSocialToScreen-Radar/1.0 (https://github.com/wsers657/from-social-to-screen)"
CATEGORIES = {
    "Web novels": ("", ""),
    "Webtoons": ("", ""),
    "Horror webcomics": ("Horreur", "Horreur surnaturelle"),
    "Romance webcomics": ("Romance", "Relations et sentiments"),
    "Science fiction webcomics": ("Science-fiction", "Mondes et sciences"),
    "Fantasy webcomics": ("Fantasy", "Aventure et magie"),
    "Drama webcomics": ("Drame", "Relations et parcours"),
    "Comedy webcomics": ("Comédie", "Humour et quotidien"),
    "Superhero webcomics": ("Action", "Super-héros"),
    "Adventure webcomics": ("Aventure", "Quête et exploration"),
    # Élargissement du 04/12 : catégories par genre, puis inventaires sans genre.
    # Le premier libellé rencontré dans cet ordre l'emporte pour une page.
    "Horror webtoons": ("Horreur", "Horreur surnaturelle"),
    "Romance webtoons": ("Romance", "Relations et sentiments"),
    "Science fiction webtoons": ("Science-fiction", "Mondes et sciences"),
    "Fantasy webtoons": ("Fantasy", "Aventure et magie"),
    "Drama webtoons": ("Drame", "Relations et parcours"),
    "Comedy webtoons": ("Comédie", "Humour et quotidien"),
    "Action webtoons": ("Action", "Action et aventure"),
    "Action webcomics": ("Action", "Action et aventure"),
    "Adventure webtoons": ("Aventure", "Quête et exploration"),
    "Post-apocalyptic webcomics": ("Science-fiction", "Survie postapocalyptique"),
    "School webtoons": ("Drame", "Vie scolaire"),
    "School webcomics": ("Drame", "Vie scolaire"),
    "Coming-of-age webcomics": ("Drame", "Passage à l’âge adulte"),
    "Historical webcomics": ("Drame", "Récit historique"),
    "Sports webcomics": ("Drame", "Sport"),
    "Workplace webcomics": ("Comédie", "Vie au travail"),
    "LGBTQ-related webcomics": ("Drame", "Identités LGBTQ+"),
    "Webtoons in print": ("", ""),
    "South Korean webtoons": ("", ""),
    "Japanese webtoons": ("", ""),
    "Long-form webcomics": ("", ""),
    "Short form webcomics": ("", ""),
    "Webcomics in print": ("", ""),
    "South Korean web novels": ("", ""),
    "Novels first published online": ("", ""),
    "Kakuyomu": ("", ""),
    "Shōsetsuka ni Narō": ("", ""),
    # Élargissement vers 1 000 œuvres adaptables : récits publiés d'abord en ligne.
    "Light novels first published online": ("", ""),
    "Isekai novels and light novels": ("", ""),
    "Japanese webcomics": ("", ""),
    "American webcomics": ("", ""),
    "Canadian webcomics": ("", ""),
    "British webcomics": ("", ""),
    "Chinese webcomics": ("", ""),
    "French webcomics": ("", ""),
    "Anime and manga inspired webcomics": ("", ""),
    "Video game webcomics": ("", ""),
    "Feminist webcomics": ("", ""),
    "Infinite canvas webcomics": ("", ""),
    "2017 webtoon debuts": ("", ""),
    "2018 webtoon debuts": ("", ""),
    "2019 webtoon debuts": ("", ""),
    "2020 webtoon debuts": ("", ""),
    "2021 webtoon debuts": ("", ""),
    "2022 webtoon debuts": ("", ""),
}
GENRE_LABELS = {
    "fantasy": CATEGORIES["Fantasy webcomics"],
    "isekai": ("Fantasy", "Isekai"),
    "science fiction": CATEGORIES["Science fiction webcomics"],
    "romance": CATEGORIES["Romance webcomics"],
    "horror": CATEGORIES["Horror webcomics"],
    "supernatural": ("Fantastique", "Surnaturel"),
    "drama": CATEGORIES["Drama webcomics"],
    "comedy": CATEGORIES["Comedy webcomics"],
    "slice of life": ("Comédie", "Humour et quotidien"),
    "action": ("Action", "Action et aventure"),
    "adventure": CATEGORIES["Adventure webcomics"],
    "thriller": ("Thriller", "Enquête et suspense"),
    "mystery": ("Policier", "Enquête et suspense"),
    "historical": CATEGORIES["Historical webcomics"],
}
# Catégories où la première publication en ligne est garantie : « manga » ou « light novel »
# suffit alors à identifier le support, même sans le mot « webcomic » dans l'introduction.
ONLINE_FIRST = {"Light novels first published online", "Isekai novels and light novels", "Japanese webcomics",
                "Shōsetsuka ni Narō", "Kakuyomu", "Novels first published online"}
DERIVATIVE = re.compile(r"\b(?:fan[\s-]?(?:fiction|comic)|fan[- ]made|sprite comic|spin[- ]off|unofficial|parody of|based on (?:the|a|an) (?:manga|film|series|television|video game|game|comic)|(?:marvel|dc) comics|betty boop)\b", re.I)


def wikipedia(**params):
    params.update(format="json", formatversion=2, maxlag=5)
    request = Request("https://en.wikipedia.org/w/api.php?" + urlencode(params),
                      headers={"User-Agent": AGENT})
    for attempt in range(4):
        try:
            with urlopen(request, timeout=40) as response:
                payload = json.load(response)
            break
        except (OSError, TimeoutError):
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))
    if "error" in payload:
        raise RuntimeError(payload["error"]["code"])
    return payload


def identity(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"\W+", " ", ascii_value.lower()).strip()


def wiki_text(value):
    value = re.sub(r"<ref\b[^>]*(?:/>|>.*?</ref>)", "", value, flags=re.I)
    value = re.sub(r"\[\[(?:[^\[\]|]+\|)?([^\[\]]+)\]\]", r"\1", value)
    value = re.sub(r"<br\s*/?\s*>", " et ", value, flags=re.I)
    value = re.sub(r"''+|<!--.*?-->", "", value)
    return value.strip()


def metadata(page, category_labels, online_first=False):
    title = re.sub(r" \([^)]+\)$", "", page["title"])
    opening = (page.get("extract") or "").strip().split("\n")[0]
    if not opening or DERIVATIVE.search(opening) or re.match(r"^(List|Category|Template)\b", title):
        return None
    medium = re.search(r"\b(web ?comics?|webtoons?|web ?novels?|web serials?|online (?:comic|novel))\b", opening[:500], re.I)
    if not medium and online_first:
        medium = re.search(r"\b(light novels?|novels?|manga)\b", opening[:500], re.I)
    if not medium or re.match(r"^(?:.{0,90} is an? (?:.{0,55} )?(?:film|television series|video game)\b)", opening, re.I):
        return None
    revision = page["revisions"][0]
    wikitext = revision["slots"]["main"]["content"][:6500]
    infobox = re.search(r"\{\{Infobox\s+(?:webcomic|comic book title|animanga[^|\n]*|book)\b", wikitext, re.I)
    if not infobox:
        return None
    if infobox[0].lower().startswith("{{infobox animanga"):
        # L'auteur d'un webroman figure dans le bloc animanga/Print, après l'en-tête.
        end = wikitext.find("{{Infobox animanga/Footer", infobox.end())
        fields = wikitext[infobox.end():end if end > 0 else len(wikitext)]
    else:
        end = wikitext.find("\n}}", infobox.end())
        fields = wikitext[infobox.end():end if end > 0 else infobox.end()+1000]
    if re.search(r"\|\s*(?:based_on|adapted_from)\s*=\s*[^|\s}]", fields, re.I):
        return None
    field = re.search(r"\|\s*(?:author[s]?|creator[s]?|writer[s]?|written by)\s*=\s*([^\n]+)", fields, re.I)
    if not field:
        return None
    author = re.split(r"\s*\|\s*[\w ]+=", wiki_text(field[1]), maxsplit=1)[0].strip(" }")
    if not re.fullmatch(r"[\w .,'’&/+()\-–]+", author) or len(author) > 95:
        return None
    if not any(len(part) > 2 and f" {part} " in f" {identity(opening)} " for part in identity(author).split()):
        return None
    medium = medium[0].lower()
    work_format = "Webtoon" if "webtoon" in medium else "Webroman" if re.search(r"novel|serial", medium) else "Webcomic"
    if medium == "manga":
        work_format = "Manga web"
    genre_field = re.search(r"\|\s*genres?\s*=\s*([^\n]+)", fields, re.I)
    tags = wiki_text(genre_field[1]) if genre_field else ""
    choices = [item for item in category_labels if item[0]]
    if not choices:
        choices = [label for keyword, label in GENRE_LABELS.items() if re.search(r"\b" + keyword + r"\b", tags, re.I)]
    genre, subgenre = choices[0] if choices else ("Autres récits", "Genre à préciser")
    article = page["title"].replace(" ", "_")
    source = "https://en.wikipedia.org/wiki/" + quote(article, safe="")
    return {"title": title, "author": author, "format": work_format, "genre": genre, "subgenre": subgenre,
            "keywords": " ".join(tags.split())[:130], "article": article, "source": source,
            "taxonomySource": "Wikimedia", "metadataRevision": revision["revid"],
            **adaptation_of(revision["slots"]["main"]["content"], source)}


def adaptation_of(wikitext, source):
    """Adaptation explicite dans l'infobox Wikipédia : bloc animanga/Video ou série en prises de vues réelles."""
    for block in re.finditer(r"\{\{Infobox animanga/Video\b(.{0,1500}?)(?:\n\}\}|\{\{Infobox)", wikitext, re.I | re.S):
        kind = re.search(r"\|\s*type\s*=\s*([^\n|]+)", block[1], re.I)
        kind = (kind[1].strip().lower() if kind else "")
        if re.search(r"live|drama", kind):
            label = "Film en prises de vues réelles" if "film" in kind else "Série en prises de vues réelles"
        elif "film" in kind:
            label = "Film d’animation"
        else:
            label = "Série d’animation"
        return {"adaptation": {"status": "confirmed", "type": label, "url": source}}
    return {}


def main():
    target = PUBLIC / "gipsy.json"
    baseline = json.loads(target.read_text(encoding="utf-8"))
    evidence = json.loads((PUBLIC / "gipsy-audience.json").read_text(encoding="utf-8"))
    known = baseline + evidence.get("catalog", []) + evidence.get("watchlist", [])
    titles = {identity(work["title"]) for work in known}
    inventory, online = {}, set()
    for category, label in CATEGORIES.items():
        cursor = {}
        while True:
            payload = wikipedia(action="query", list="categorymembers", cmtitle="Category:" + category,
                                cmtype="page", cmlimit=500, **cursor)
            for page in payload["query"]["categorymembers"]:
                inventory.setdefault(page["pageid"], []).append(label)
                if category in ONLINE_FIRST:
                    online.add(page["pageid"])
            if "continue" not in payload:
                break
            cursor = {"cmcontinue": payload["continue"]["cmcontinue"]}
    print(f"{len(inventory)} distinct listings before classification", flush=True)
    imported = []
    ids = list(inventory)
    for start in range(0, len(ids), 10):
        pages = wikipedia(action="query", prop="extracts|revisions", pageids="|".join(map(str, ids[start:start+10])),
                          exintro=1, explaintext=1, exlimit=10, exchars=650, rvprop="ids|content",
                          rvslots="main")["query"]["pages"]
        for page in pages:
            if "revisions" not in page:
                continue
            work = metadata(page, inventory[page["pageid"]], page["pageid"] in online)
            if not work or identity(work["title"]) in titles:
                continue
            titles.add(identity(work["title"]))
            imported.append(work)
    if imported:
        stable_baseline = target.read_text(encoding="utf-8").rstrip()
        rows = [json.dumps(work, ensure_ascii=False, separators=(",", ":")) for work in sorted(imported, key=lambda row: row["title"])]
        temporary = target.with_suffix(".tmp")
        temporary.write_text(stable_baseline[:-1].rstrip() + ",\n  " + ",\n  ".join(rows) + "\n]\n", encoding="utf-8")
        temporary.replace(target)
    print(f"{len(imported)} new credited works: {dict(Counter(work['genre'] for work in imported))}")


if __name__ == "__main__":
    main()
