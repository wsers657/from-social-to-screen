"""Webtoons et webromans coréens depuis la Wikipédia coréenne, notés via « ko:Titre ».

- Inventaire : catégories Naver, Kakao, Lezhin, Comico, webtoons et webromans sud-coréens.
- Règles : infobox « 만화애니 정보 » avec un auteur crédité (작가, 글 ou 그림).
- Adaptation retenue si l'infobox contient un bloc drame, film ou animation, si un article des
  catégories d'adaptations (drames et films tirés de webtoons ou webromans sud-coréens) cite
  l'œuvre dans son champ 원작 ou porte lui-même la fiche, ou si Wikidata la donne en P144.
- Genre : champ 장르, sinon catégories de la page (ex. « 로맨스 웹 만화 »).
- Le titre anglais vient du libellé Wikidata quand il existe ; sinon le titre coréen est gardé.
- « Profil K-drama » : sans adaptation connue, dans un genre comptant au moins MIN_PRECEDENTS
  œuvres de cet inventaire déjà adaptées en série. Indicateur de précédents, pas une prédiction.
"""
import json
import re
import time
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

PUBLIC = Path(__file__).resolve().parents[1] / "data" / "public"
AGENT = "FromSocialToScreen-Radar/1.0 (https://github.com/wsers657/from-social-to-screen)"
MIN_PRECEDENTS = 3
CATEGORIES = {"네이버 웹툰": "Webtoon", "완결된 네이버 웹툰": "Webtoon", "카카오 웹툰": "Webtoon", "대한민국의 웹툰": "Webtoon",
              "레진코믹스": "Webtoon", "Comico": "Webtoon", "웹소설": "Webroman"}
GENRES = [
    (r"무협", ("Action", "Arts martiaux (murim)")),
    (r"로맨틱\s*코미디|로코", ("Romance", "Comédie romantique")),
    (r"로맨스|순정|연애", ("Romance", "Relations et sentiments")),
    (r"스릴러|추리|미스터리|범죄|서스펜스", ("Thriller", "Enquête et suspense")),
    (r"공포|호러|좀비", ("Horreur", "Horreur surnaturelle")),
    (r"회귀|환생|빙의|이세계|타임\s*슬립", ("Fantasy", "Isekai")),
    (r"판타지", ("Fantasy", "Aventure et magie")),
    (r"SF|과학", ("Science-fiction", "Mondes et sciences")),
    (r"액션|격투", ("Action", "Action et aventure")),
    (r"학원", ("Drame", "Vie scolaire")),
    (r"드라마|휴먼|감성", ("Drame", "Relations et parcours")),
    (r"코미디|개그|일상", ("Comédie", "Humour et quotidien")),
]
SERIES_BLOCK = re.compile(r"\{\{\s*만화애니 정보/(?:드라마|TV\s*드라마|웹\s*드라마|TV\s*애니메이션|애니메이션)", re.I)
FILM_BLOCK = re.compile(r"\{\{\s*만화애니 정보/(?:영화|극장판)", re.I)
ADAPTATIONS = {"대한민국의 웹 만화의 텔레비전 드라마화 작품": "Série", "대한민국의 웹소설을 바탕으로 한 텔레비전 드라마": "Série",
               "웹소설을 바탕으로 한 텔레비전 드라마": "Série", "대한민국의 웹 만화를 바탕으로 한 영화": "Film",
               "웹 만화를 바탕으로 한 영화": "Film", "대한민국의 웹소설을 바탕으로 한 영화": "Film"}
# Catégories qui décrivent l'adaptation ou la plateforme, pas le genre de l'œuvre.
NOT_GENRE = re.compile(r"바탕으로|드라마화|영화화|애니메이션화|웹툰$|코믹스$|Comico|웹소설$|작품$|문서|위키데이터|출처")
SERIES_TYPES = re.compile(r"television|miniseries|drama|web series", re.I)


def api(host, **params):
    params.update(format="json", formatversion=2, maxlag=5)
    request = Request(f"https://{host}/w/api.php?" + urlencode(params), headers={"User-Agent": AGENT})
    for attempt in range(4):
        try:
            with urlopen(request, timeout=40) as response:
                return json.load(response)
        except OSError:
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))


def identity(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"\W+", " ", ascii_value.lower()).strip() or value.strip()


def plain(value):
    value = re.sub(r"<ref\b[^>]*(?:/>|>.*?</ref>)|<!--.*?-->", "", value, flags=re.I | re.S)
    value = re.sub(r"\[\[(?:[^\[\]|]+\|)?([^\[\]]+)\]\]", r"\1", value)
    value = re.sub(r"<br\s*/?>", ", ", value, flags=re.I)
    return re.sub(r"\{\{[^{}]*\}\}|'''?|\s+", " ", value).strip(" ,")


def field(text, *names):
    for name in names:
        found = re.search(r"\|\s*" + name + r"\s*=\s*([^\n]+)", text)
        if found and plain(found[1]):
            return plain(found[1])
    return ""


def classify(genre):
    for pattern, label in GENRES:
        if re.search(pattern, genre, re.I):
            return label
    return ("Autres récits", "Genre à préciser")


def members(category, kind="page"):
    cursor = {}
    while True:
        payload = api("ko.wikipedia.org", action="query", list="categorymembers", cmtitle="분류:" + category,
                      cmtype=kind, cmlimit=500, **cursor)
        yield from payload["query"]["categorymembers"]
        if "continue" not in payload:
            return
        cursor = {"cmcontinue": payload["continue"]["cmcontinue"]}


def resolve(titles):
    """Titres liés → identifiant de page, redirections suivies."""
    found = {}
    titles = list(titles)
    for start in range(0, len(titles), 50):
        batch = titles[start:start+50]
        query = api("ko.wikipedia.org", action="query", titles="|".join(batch), redirects=1)["query"]
        step = {item["from"]: item["to"] for item in query.get("normalized", []) + query.get("redirects", [])}
        pages = {page["title"]: page["pageid"] for page in query.get("pages", []) if "pageid" in page}
        for title in batch:
            final = title
            for _ in range(3):
                final = step.get(final, final)
            if final in pages:
                found[title] = pages[final]
    return found


def reverse_adaptations():
    """Pages d'œuvres (pageid) → adaptation, depuis les articles de drames et de films."""
    adapted, sources = {}, {}
    for category, kind in ADAPTATIONS.items():
        for page in members(category):
            adapted.setdefault(page["pageid"], {"status": "confirmed", "type": kind,
                                                "url": "https://ko.wikipedia.org/wiki/" + page["title"].replace(" ", "_")})
            sources[page["pageid"]] = (page["title"], kind)
    ids = list(sources)
    linked = {}
    for start in range(0, len(ids), 20):
        pages = api("ko.wikipedia.org", action="query", prop="revisions", pageids="|".join(map(str, ids[start:start+20])),
                    rvprop="content", rvslots="main")["query"]["pages"]
        for page in pages:
            if "revisions" not in page:
                continue
            text = page["revisions"][0]["slots"]["main"]["content"]
            origin = re.search(r"\|\s*원작\s*=\s*([^\n]+)", text)
            for target in re.findall(r"\[\[([^\[\]|#]+)", origin[1] if origin else ""):
                linked.setdefault(target.strip(), sources[page["pageid"]])
    resolved = resolve(linked)
    for target, (title, kind) in linked.items():
        pageid = resolved.get(target)
        if pageid is None:
            continue
        current = adapted.get(pageid)
        if not current or (current["type"] == "Film" and kind == "Série"):
            adapted[pageid] = {"status": "confirmed", "type": kind, "url": "https://ko.wikipedia.org/wiki/" + title.replace(" ", "_")}
    return adapted


def wikidata_adaptations(qids):
    adapted = {}
    for start in range(0, len(qids), 200):
        values = " ".join("wd:" + qid for qid in qids[start:start+200])
        query = f"""SELECT ?w ?d ?typeL WHERE {{ VALUES ?w {{ {values} }} ?d wdt:P144 ?w .
          OPTIONAL {{ ?d wdt:P31 ?t . ?t rdfs:label ?typeL FILTER(lang(?typeL)="en") }} }}"""
        request = Request("https://query.wikidata.org/sparql?" + urlencode({"query": query}),
                          headers={"User-Agent": AGENT, "Accept": "application/sparql-results+json"})
        with urlopen(request, timeout=120) as response:
            for item in json.load(response)["results"]["bindings"]:
                qid = item["w"]["value"].rsplit("/", 1)[-1]
                kind = item.get("typeL", {}).get("value", "")
                label = "Série" if SERIES_TYPES.search(kind) else "Film" if "film" in kind.lower() else None
                if label and (qid not in adapted or (adapted[qid]["type"] == "Film" and label == "Série")):
                    adapted[qid] = {"status": "confirmed", "type": label, "url": item["d"]["value"]}
    return adapted


def main():
    adapted = reverse_adaptations()
    print(f"{len(adapted)} pages reliées à une adaptation par les catégories coréennes", flush=True)
    inventory = {}
    for category, kind in CATEGORIES.items():
        for page in members(category):
            inventory.setdefault(page["pageid"], kind)
    print(f"{len(inventory)} pages coréennes inventoriées", flush=True)
    rows = []
    ids = list(inventory)
    for start in range(0, len(ids), 20):
        pages = api("ko.wikipedia.org", action="query", prop="revisions|pageprops|categories", pageids="|".join(map(str, ids[start:start+20])),
                    rvprop="content", rvslots="main", ppprop="wikibase_item", clshow="!hidden", cllimit="max")["query"]["pages"]
        for page in pages:
            if "revisions" not in page:
                continue
            text = page["revisions"][0]["slots"]["main"]["content"]
            if "만화애니 정보" not in text:
                continue
            author = field(text, "작가", "글", "원작", "그림")
            if not author or len(author) > 80:
                continue
            series, film = SERIES_BLOCK.search(text), FILM_BLOCK.search(text)
            article = "ko:" + page["title"].replace(" ", "_")
            adaptation = {"status": "confirmed", "type": "Série" if series else "Film",
                          "url": "https://ko.wikipedia.org/wiki/" + page["title"].replace(" ", "_")} if series or film else None
            reverse = adapted.get(page["pageid"])
            if reverse and (not adaptation or (adaptation["type"] == "Film" and reverse["type"] == "Série")):
                adaptation = reverse
            categories = " ".join(c["title"][3:] for c in page.get("categories", []) if not NOT_GENRE.search(c["title"][3:]))
            rows.append({"title_ko": re.sub(r" \([^)]*\)$", "", page["title"]), "article": article, "author": author,
                         "genre_ko": field(text, "장르"), "categories": categories, "kind": inventory[page["pageid"]],
                         "wikidata": page.get("pageprops", {}).get("wikibase_item", ""), "adaptation": adaptation})
    # Titres anglais et articles anglophones éventuels depuis Wikidata.
    labels, enwiki = {}, {}
    qids = [row["wikidata"] for row in rows if row["wikidata"]]
    for start in range(0, len(qids), 50):
        entities = api("www.wikidata.org", action="wbgetentities", ids="|".join(qids[start:start+50]),
                       props="labels|sitelinks", languages="en", sitefilter="enwiki")["entities"]
        for qid, entity in entities.items():
            labels[qid] = entity.get("labels", {}).get("en", {}).get("value", "")
            enwiki[qid] = entity.get("sitelinks", {}).get("enwiki", {}).get("title", "").replace(" ", "_")
    # Adaptations déclarées dans Wikidata (P144 « d'après » pointant vers l'œuvre).
    derived = wikidata_adaptations(qids)
    for row in rows:
        if not row["adaptation"] and derived.get(row["wikidata"]):
            row["adaptation"] = derived[row["wikidata"]]
        row["label"] = classify(row["genre_ko"])
        if row["label"][0] == "Autres récits":
            row["label"] = classify(row["categories"])
    precedents = Counter(row["label"] for row in rows if row["adaptation"] and row["adaptation"]["type"] == "Série")
    target = PUBLIC / "gipsy.json"
    catalog = json.loads(target.read_text(encoding="utf-8"))
    by_qid = {work["wikidata"].rsplit("/", 1)[-1]: work for work in catalog if work.get("wikidata")}
    articles = {work.get("article") for work in catalog}
    titles = {identity(work["title"]) for work in catalog}
    added = linked = profiles = 0
    for row in rows:
        qid = row["wikidata"]
        fit = not row["adaptation"] and row["label"][0] != "Autres récits" and precedents[row["label"]] >= MIN_PRECEDENTS
        extra = "corée du sud webtoon" + (" profil kdrama" if fit else "")
        known = by_qid.get(qid)
        if known or enwiki.get(qid) in articles:
            if known and not known.get("article"):
                known["article"] = row["article"]
                linked += 1
            continue
        title = labels.get(qid) or row["title_ko"]
        if identity(title) in titles or row["article"] in articles:
            continue
        genre, subgenre = row["label"]
        work = {"title": title, "author": row["author"], "format": row["kind"], "genre": genre, "subgenre": subgenre,
                "keywords": " ".join(filter(None, [row["title_ko"] if title != row["title_ko"] else "", row["genre_ko"], extra]))[:160],
                "article": row["article"], "source": "https://ko.wikipedia.org/wiki/" + row["article"][3:],
                "country": "Corée du Sud", "taxonomySource": "Wikipédia coréenne"}
        if qid:
            work["wikidata"] = "http://www.wikidata.org/entity/" + qid
        if row["adaptation"]:
            work["adaptation"] = row["adaptation"]
        catalog.append(work)
        titles.add(identity(title))
        articles.add(row["article"])
        added += 1
        profiles += fit
    temporary = target.with_suffix(".tmp")
    temporary.write_text("[\n  " + ",\n  ".join(json.dumps(work, ensure_ascii=False, separators=(",", ":")) for work in catalog) + "\n]\n", encoding="utf-8")
    temporary.replace(target)
    print(f"{len(rows)} fiches avec auteur ; {added} ajoutées, {linked} fiches existantes reliées à leur article coréen, {profiles} au profil K-drama.")
    print("Précédents en série par genre :", dict(precedents.most_common()))


if __name__ == "__main__":
    main()
