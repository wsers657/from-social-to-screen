"""Webtoons et webromans sud-coréens depuis Wikidata, avec leurs adaptations documentées.

- Complète les fiches existantes (rattachées par article Wikipédia) : pays et adaptation.
- Ajoute les œuvres sud-coréennes dont l'auteur est crédité dans Wikidata.
- « Profil K-drama » : œuvre coréenne sans adaptation connue dont le genre compte au moins
  MIN_PRECEDENTS œuvres coréennes déjà adaptées en série dans ce même jeu de données.
  C'est un indicateur de précédents, pas une prédiction ni une disponibilité des droits.
"""
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen

PUBLIC = Path(__file__).resolve().parents[1] / "data" / "public"
AGENT = "FromSocialToScreen-Radar/1.0 (https://github.com/wsers657/from-social-to-screen)"
MIN_PRECEDENTS = 3
QUERY = """SELECT ?w ?kind ?en ?ko ?enwiki ?kowiki
 (GROUP_CONCAT(DISTINCT ?authorL;separator="|") AS ?authors) (GROUP_CONCAT(DISTINCT ?genreL;separator="|") AS ?genres)
 (GROUP_CONCAT(DISTINCT ?countryL;separator="|") AS ?countries)
 (GROUP_CONCAT(DISTINCT CONCAT(STR(?d),"~",COALESCE(?dTypeL,"")) ;separator="|") AS ?derived) WHERE {
  VALUES ?kind { wd:Q7978994 wd:Q104902491 }
  ?w wdt:P31|wdt:P7937|wdt:P136 ?kind .
  OPTIONAL { ?w rdfs:label ?en FILTER(lang(?en)="en") }
  OPTIONAL { ?w rdfs:label ?ko FILTER(lang(?ko)="ko") }
  OPTIONAL { ?enwiki schema:about ?w; schema:isPartOf <https://en.wikipedia.org/> }
  OPTIONAL { ?kowiki schema:about ?w; schema:isPartOf <https://ko.wikipedia.org/> }
  OPTIONAL { ?w wdt:P50|wdt:P170 ?a . ?a rdfs:label ?authorL FILTER(lang(?authorL)="en") }
  OPTIONAL { ?w wdt:P136 ?g . ?g rdfs:label ?genreL FILTER(lang(?genreL)="en") }
  OPTIONAL { ?w wdt:P495 ?c . ?c rdfs:label ?countryL FILTER(lang(?countryL)="en") }
  OPTIONAL { ?d wdt:P144 ?w . OPTIONAL { ?d wdt:P31 ?dt . ?dt rdfs:label ?dTypeL FILTER(lang(?dTypeL)="en") } }
} GROUP BY ?w ?kind ?en ?ko ?enwiki ?kowiki"""
# Ordre de priorité : le premier genre reconnu donne le sous-genre.
GENRES = [
    (r"boys' love|yaoi", ("Romance", "Boys’ love")),
    (r"romantic comedy", ("Romance", "Comédie romantique")),
    (r"romance|romantic", ("Romance", "Relations et sentiments")),
    (r"thriller|crime|mystery|suspense", ("Thriller", "Enquête et suspense")),
    (r"horror|zombie", ("Horreur", "Horreur surnaturelle")),
    (r"time-travel|isekai|regression|reincarnation", ("Fantasy", "Isekai")),
    (r"wulin|martial arts|murim|wuxia", ("Action", "Arts martiaux (murim)")),
    (r"fantasy|vampire", ("Fantasy", "Aventure et magie")),
    (r"science fiction|space opera", ("Science-fiction", "Mondes et sciences")),
    (r"action", ("Action", "Action et aventure")),
    (r"drama", ("Drame", "Relations et parcours")),
    (r"comedy|slice of life", ("Comédie", "Humour et quotidien")),
]
SERIES = re.compile(r"television|miniseries|drama|web series", re.I)


def identity(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"\W+", " ", ascii_value.lower()).strip()


def value(row, key):
    return row.get(key, {}).get("value", "")


def classify(genres):
    for pattern, label in GENRES:
        if re.search(pattern, genres, re.I):
            return label
    return ("Autres récits", "Genre à préciser")


def adaptation_of(derived):
    items = [item.split("~", 1) for item in derived.split("|") if item]
    if not items:
        return None
    url, kind = next(((u, k) for u, k in items if SERIES.search(k)), items[0])
    label = "Série" if SERIES.search(kind) else "Film" if "film" in kind.lower() else "Série d’animation" if "anim" in kind.lower() else "Adaptation"
    return {"status": "confirmed", "type": label, "url": url}


def main():
    request = Request("https://query.wikidata.org/sparql?" + urlencode({"query": QUERY}),
                      headers={"User-Agent": AGENT, "Accept": "application/sparql-results+json"})
    with urlopen(request, timeout=120) as response:
        rows = json.load(response)["results"]["bindings"]
    korean = [row for row in rows if "South Korea" in value(row, "countries").split("|")]
    for row in korean:
        row["label"] = classify(value(row, "genres"))
        row["adaptation"] = adaptation_of(value(row, "derived"))
    precedents = Counter(row["label"] for row in korean if row["adaptation"] and row["adaptation"]["type"] == "Série")
    target = PUBLIC / "gipsy.json"
    catalog = json.loads(target.read_text(encoding="utf-8"))
    by_article = {work.get("article"): work for work in catalog if work.get("article")}
    titles = {identity(work["title"]) for work in catalog}
    added = enriched = profiles = 0
    for row in korean:
        # Les articles du catalogue sont stockés décodés, avec des tirets bas.
        article = unquote(value(row, "enwiki").rsplit("/", 1)[-1]) if value(row, "enwiki") else ""
        fit = not row["adaptation"] and row["label"][0] != "Autres récits" and precedents[row["label"]] >= MIN_PRECEDENTS
        extra = "corée du sud" + (" profil kdrama" if fit else "")
        work = by_article.get(article) if article else None
        if work:
            work["country"] = "Corée du Sud"
            if extra not in work.get("keywords", ""):
                work["keywords"] = (work.get("keywords", "") + " " + extra).strip()
            if row["adaptation"] and not work.get("adaptation"):
                work["adaptation"] = row["adaptation"]
            enriched += 1
            profiles += fit
            continue
        title = value(row, "en") or value(row, "ko")
        author = value(row, "authors").replace("|", " et ")
        if not title or not author or identity(title) in titles:
            continue
        genre, subgenre = row["label"]
        source = value(row, "enwiki") or value(row, "kowiki") or value(row, "w")
        work = {"title": title, "author": author, "format": "Webtoon" if value(row, "kind").endswith("Q7978994") else "Webroman",
                "genre": genre, "subgenre": subgenre, "keywords": (value(row, "genres").replace("|", " ") + " " + extra).strip()[:160],
                "source": source, "country": "Corée du Sud", "taxonomySource": "Wikidata", "wikidata": value(row, "w")}
        if article:
            work["article"] = article
        if row["adaptation"]:
            work["adaptation"] = row["adaptation"]
        catalog.append(work)
        titles.add(identity(title))
        added += 1
        profiles += fit
    temporary = target.with_suffix(".tmp")
    temporary.write_text("[\n  " + ",\n  ".join(json.dumps(work, ensure_ascii=False, separators=(",", ":")) for work in catalog) + "\n]\n", encoding="utf-8")
    temporary.replace(target)
    print(f"{len(korean)} œuvres sud-coréennes dans Wikidata ; {enriched} fiches complétées, {added} ajoutées, {profiles} au profil K-drama.")
    print("Précédents en série par genre :", dict(precedents.most_common()))


if __name__ == "__main__":
    main()
