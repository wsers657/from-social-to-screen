"""Importe les lauréats des Watty Awards cités dans les communiqués officiels de Wattpad.

Les Wattys sont sélectionnés par l'équipe éditoriale de Wattpad ; depuis 2022, les lauréats
reçoivent une « priority consideration for series, film, and publishing opportunities » auprès
de Wattpad WEBTOON Studios / WEBTOON Productions. C'est le signal d'adaptabilité retenu.

Seules les informations écrites dans les communiqués sont reprises : titre, auteur, prix,
résumé, lectures annoncées à la date du communiqué, statut d'adaptation déclaré. Sans résumé
dans le communiqué, le genre reste « à préciser ». Aucune page d'histoire wattpad.com n'est
collectée automatiquement (conditions d'utilisation).
"""
import json
import re
import unicodedata
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / "data" / "public"
R2025 = ("https://company.wattpad.com/blog/wattpad-unveils-winners-of-the-2025-watty-awards", "2025-12-03")
R2024 = ("https://company.wattpad.com/blog/wattpad-crowns-2024-watty-awards-winners", "2024-12-06")
R2023 = ("https://company.wattpad.com/blog/wattpad-unveils-2023-watty-awards-winners", "2023-12-01")
R2022 = ("https://company.wattpad.com/blog/nichole-cavas-the-vampire-always-bites-twice-wins-english-language-grand-prize-at-the-2022-watty-awards", "2022-11-21")
R2021 = ("https://company.wattpad.com/blog/groundbreaking-coming-of-age-asexual-romance-mask-of-celibacy-wins-top-prize-at-the-11th-annual-wattys-award", "2021-12-03")
UNKNOWN = ("Autres récits", "Genre à préciser")

# (titre, auteur, lien de l'histoire, prix, communiqué, langue, (genre, sous-genre), mots-clés, résumé, lectures, adaptation)
WINNERS = [
    ("Behind the Camera", "@honeyczmb", "https://www.wattpad.com/story/393392420", "Wattys 2025 · Grand prix anglais", R2025, "anglais",
     ("Romance", "Romance contemporaine"), "sapphique hockey faux couple scandale photographe",
     "Une star du hockey et une photographe simulent une relation pour étouffer un scandale, avant que de vrais sentiments s’installent.", None, None),
    ("Abrojo", "@Bankiva", "https://www.wattpad.com/story/332908433-abrojo", "Wattys 2025 · Grand prix espagnol", R2025, "espagnol",
     ("Fantasy", "Contes et mondes parallèles"), "animaux parlants liberté fable",
     "Un panda, un raton laveur et un coq s’allient pour leur liberté dans un monde où les animaux parlent et vivent avec les humains.", None, None),
    ("The Fallen Temptress", "@ad_sesa", "https://www.wattpad.com/story/392589193", "Wattys 2025 · Grand prix philippin", R2025, "philippin",
     ("Romance", "Romance contemporaine"), "star de cinéma célébrité guérison amour",
     "Une star de cinéma brisée quitte la célébrité et trouve, contre toute attente, le chemin de la guérison et de l’amour.", None, None),
    ("Assassinato no Parque Brito", "@LazMorcega", "https://www.wattpad.com/story/364501250-assassinato-no-parque-brito", "Wattys 2025 · Grand prix portugais", R2025, "portugais",
     ("Thriller", "Enquête criminelle"), "meurtre enquêtrice Brésil petite ville mystère",
     "Une enquêtrice découvre la vérité sur un corps retrouvé flottant dans les eaux d’une petite ville brésilienne tranquille.", None, None),
    ("Love at First Tracks", "@ccstarfield", "https://www.wattpad.com/story/346008843", "Wattys 2024 · Grand prix", R2024, "anglais",
     ("Romance", "Romance contemporaine"), "ski jeux olympiques sapphique sport rivales",
     "Deux skieuses professionnelles cherchent à retrouver leur passion avant les Jeux olympiques d’hiver et se découvrent une attirance gênante.", None, None),
    ("Behind the Limelight", "@howtosellmysoul", "https://www.wattpad.com/story/319781399-behind-the-limelight", "Wattys 2024 · Grand prix", R2024, "anglais",
     ("Romance", "Romance contemporaine"), "acteurs rivaux tournage célébrité",
     "Un acteur doit accepter un rôle décisif aux côtés de son rival ; le tournage attise leur concurrence puis les rapproche.", None, None),
    ("Charmed Too Deep", "@Mandie_Lee", "https://www.wattpad.com/story/324518906-charmed-too-deep-complete", "Wattys 2024 · Grand prix philippin", R2024, "philippin",
     ("Romance", "Romance surnaturelle"), "philtre d’amour âmes sœurs",
     "Un philtre d’amour mal dosé met à l’épreuve deux âmes sœurs.", None, None),
    ("Manual contra amores inmortales", "@AsCe010", "https://www.wattpad.com/story/368303578", "Wattys 2024 · Grand prix espagnol", R2024, "espagnol",
     ("Comédie", "Romance et surnaturel"), "antiquaire pacte créature autre monde comédie",
     "Une antiquaire conclut un pacte avec un être venu d’un autre monde.", None, None),
    ("Of Blood and Roses", "@KatWynter", "https://www.wattpad.com/story/303642930", "Wattys 2024 · Biggest Twist", R2024, "anglais", UNKNOWN, "", "", None, None),
    ("The Hollywood Homecoming", "@BookNrd", "https://www.wattpad.com/story/341159656", "Wattys 2024 · Catchiest Hook", R2024, "anglais", UNKNOWN, "", "", None, None),
    ("Her Witch, Her Demon", "@naa_torsh", "https://www.wattpad.com/story/334098274", "Wattys 2024 · Most Engaging World", R2024, "anglais", UNKNOWN, "", "", None, None),
    ("Below the Belt", "@ironjesterr", "https://www.wattpad.com/story/342680456", "Wattys 2024 · Best Characters", R2024, "anglais", UNKNOWN, "", "", None, None),
    ("Checkmate", "Rachael Rose", "https://www.wattpad.com/story/287848946-checkmate", "Wattys 2023 · Grand prix anglais", R2023, "anglais",
     ("Romance", "Romance adolescente"), "lycée présidente de classe scandale alliance opposés",
     "Après un scandale, une candidate à la présidence de sa classe s’allie à un fauteur de troubles ; l’arrangement fait éclater des secrets.", None, None),
    ("The Feeling Checklist", "Deanna Faison", "https://www.wattpad.com/story/306482959-the-feeling-checklist", "Wattys 2023 · Prix d’édition Wattpad WEBTOON Book Group", R2023, "anglais",
     ("Romance", "Romance adolescente"), "voisin liste émotions mère malade secrets",
     "Épuisée par la maladie de sa mère, Hazel reçoit de son voisin une liste pour retrouver ses émotions, et des secrets surgissent.", None, None),
    ("The Vampire Always Bites Twice", "Nichole Cava", "https://www.wattpad.com/story/247988210-the-vampire-always-bites-twice", "Wattys 2022 · Grand prix anglais", R2022, "anglais",
     ("Thriller", "Enquête surnaturelle"), "nécromancien vampire détective privé disparition",
     "Un nécromancien criminel et un vampire détective privé font équipe pour retrouver une barista disparue.", 55100, None),
    ("Two Weeks to Fall in Love", "@KatFeatherly", "https://www.wattpad.com/story/244092300-two-weeks-to-fall-in-love", "Wattys 2022 · Wattpad Books YA Award", R2022, "anglais",
     ("Romance", "Romance adolescente"), "lycée enquête séducteur deux semaines",
     "Skyler enquête sur un camarade qui ne sort avec les filles que deux semaines et reste en bons termes avec toutes.", 167000, None),
    ("The Heartbreak Hypothesis", "@DanielleTalbury", "https://www.wattpad.com/story/235254877-the-heartbreak-hypothesis", "Wattys 2022 · W by Wattpad Books Award", R2022, "anglais",
     ("Romance", "Romance new adult"), "cynisme amoureux applications de rencontre comédie",
     "Une cynique veut prouver que l’amour est une construction et que le chagrin est inévitable à l’ère des applications.", 530000, None),
    ("Everything Is Just Fine", "@DL_Sims_Books", "https://www.wattpad.com/story/287386257-everything-is-just-fine", "Wattys 2022 · Frayed Pages x Wattpad Books Award", R2022, "anglais",
     ("Romance", "Romance de campus"), "LGBTQ+ université triangle amoureux",
     "Un étudiant de première année s’éprend de deux camarades à la fois.", None, None),
    ("Tattered Paige", "@LLSanders", "https://www.wattpad.com/story/285099293-tattered-paige", "Wattys 2022 · Wattpad WEBTOON Studios Entertainment Prize", R2022, "anglais",
     ("Horreur", "Horreur méta"), "personnage de roman horreur écrivaine adolescente",
     "Une apprentie romancière découvre qu’elle est le personnage d’un roman d’horreur et tente d’en infléchir la fin.", 13800, None),
    ("Plagium", "@HaileyMorrisonBooks", "https://www.wattpad.com/story/26952907-plagium", "Wattys 2022 · Wattpad WEBTOON Animation Prize", R2022, "anglais",
     ("Aventure", "Quête et exploration"), "aventure patron disparu personnages excentriques animation",
     "Avec une bande de personnages excentriques, Tracey part à la recherche de son patron disparu.", 3200, None),
    ("Blend", "@AnnKReeves", "https://www.wattpad.com/story/300335992-blend", "Wattys 2022 · Best Characters", R2022, "anglais", UNKNOWN, "", "", 6700, None),
    ("Quill of Thieves", "@HeyLookTheSnitch", "https://www.wattpad.com/story/307261541-quill-of-thieves", "Wattys 2022 · Most Engaging World", R2022, "anglais", UNKNOWN, "", "", 2900, None),
    ("The Palmer Pool", "@AnnaWestley", "https://www.wattpad.com/story/263863376-the-palmer-pool", "Wattys 2022 · Catchiest Hook", R2022, "anglais", UNKNOWN, "", "", 6700, None),
    ("Your Best American Girl", "@whereagardenwas", "https://www.wattpad.com/story/230308916", "Wattys 2022 · Biggest Twist", R2022, "anglais", UNKNOWN, "", "", 31100, None),
    ("Mask of Celibacy", "Carolyn Hill", "https://www.wattpad.com/story/230913721-mask-of-celibacy", "Wattys 2021 · Grand prix", R2022, "anglais",
     ("Romance", "Romance adolescente"), "asexualité identité passage à l’âge adulte lycée",
     "Romance initiatique sur deux élèves qui découvrent leur identité, dont l’asexualité.", 121000, None),
    ("All that Remains", "@worldfrommywindow", "https://www.wattpad.com/story/217994913-all-that-remains", "Wattys 2021 · Best Characters", R2021, "anglais", UNKNOWN, "", "", 79800, None),
    ("The Plague Doctor’s Daughter", "@rskovach", "https://www.wattpad.com/story/215082526", "Wattys 2021 · Catchiest Hook", R2021, "anglais", UNKNOWN, "", "", 15900, None),
    ("The Key to Anchor Lake", "@lydiahephzibah", "https://www.wattpad.com/story/224446141", "Wattys 2021 · Biggest Twist", R2021, "anglais", UNKNOWN, "", "", 89400, None),
    # Anciens lauréats cités par Wattpad avec leurs lectures et, le cas échéant, leur adaptation.
    ("Culpa Mía", "Mercedes Ron", "https://www.wattpad.com/story/30579692", "Ancienne lauréate des Wattys", R2025, "espagnol",
     ("Romance", "Romance new adult"), "demi-frère romance interdite Prime Video", "", 76000000,
     {"status": "confirmed", "type": "Film", "url": R2024[0]}),
    ("Perfect Addiction", "Claudia Tan", "https://www.wattpad.com/story/33105325-perfect-addiction", "Ancienne lauréate des Wattys", R2025, "anglais",
     ("Romance", "Romance new adult"), "MMA combat trahison Prime Video", "", 86000000,
     {"status": "confirmed", "type": "Film", "url": R2024[0]}),
    ("Boot Camp", "Gina Musa", "https://www.wattpad.com/story/21530897-boot-camp", "Wattys 2015 · Talk of the Town", R2024, "anglais",
     UNKNOWN, "", "", None, {"status": "confirmed", "type": "Film", "url": R2024[0]}),
    ("I’m a Gay Wizard", "V.S. Santoni", "https://www.wattpad.com/story/99347340", "Ancien lauréat des Wattys", R2022, "anglais",
     ("Fantasy", "Magie et quête initiatique"), "sorcier LGBTQ+ école de magie", "", 683000,
     {"status": "optioned", "type": "Série en développement", "url": R2022[0]}),
    ("Kissing is the Easy Part", "Christine Duann", "https://www.wattpad.com/story/29737084-kissing-is-the-easy-part", "Ancienne lauréate des Wattys", R2025, "anglais",
     ("Romance", "Romance de campus"), "", "", 32000000, None),
    ("My Wattpad Love", "Ariana Godoy", "https://www.wattpad.com/story/1081752", "Wattys 2012", R2022, "anglais",
     ("Romance", "Romance adolescente"), "", "", 50400000, None),
    ("Death is My BFF", "Katerina E. Tonks", "https://www.wattpad.com/story/391172", "Wattys 2011", R2022, "anglais",
     UNKNOWN, "", "", 21200000, None),
]


def identity(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"\W+", " ", ascii_value.lower()).strip()


def reads_label(count):
    if count >= 1_000_000:
        text = f"{count / 1_000_000:.1f}".replace(".", ",").replace(",0", "") + " M"
    elif count >= 1000:
        text = f"{count / 1000:.1f}".replace(".", ",").replace(",0", "") + " k"
    else:
        text = str(count)
    return f"{text} lectures annoncées par Wattpad"


def main():
    target = PUBLIC / "gipsy.json"
    catalog = json.loads(target.read_text(encoding="utf-8"))
    known = {identity(work["title"]): work for work in catalog}
    added = updated = 0
    for title, author, url, award, (release, day), language, (genre, subgenre), keywords, synopsis, reads, adaptation in WINNERS:
        signal = {"label": award, "url": release, "date": day,
                  "note": "Lauréats examinés en priorité pour séries, films et édition par Wattpad WEBTOON Studios."}
        existing = known.get(identity(title))
        if existing:
            existing["award"] = signal
            if adaptation and not existing.get("adaptation"):
                existing["adaptation"] = adaptation
            updated += 1
            continue
        work = {"title": title, "author": author, "format": "Wattpad", "genre": genre, "subgenre": subgenre,
                "keywords": " ".join(filter(None, [keywords, "wattys adaptation streaming", language])),
                "source": url, "catalogue_source": "Wattys", "award": signal}
        if synopsis:
            work["synopsis"] = synopsis
        if reads:
            work["audience"] = {"label": reads_label(reads), "date": day, "url": release}
        if adaptation:
            work["adaptation"] = adaptation
        catalog.append(work)
        known[identity(title)] = work
        added += 1
    temporary = target.with_suffix(".tmp")
    temporary.write_text("[\n  " + ",\n  ".join(json.dumps(work, ensure_ascii=False, separators=(",", ":")) for work in catalog) + "\n]\n", encoding="utf-8")
    temporary.replace(target)
    print(f"{added} lauréats ajoutés, {updated} fiches existantes complétées.")


if __name__ == "__main__":
    main()
