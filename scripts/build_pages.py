"""Exporter le radar sans secrets, code serveur privé, documents fournis ou données de comptes."""
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
FRONT_FILES={"index.html","app.js","account.js","radar.js","ui.js","charts.js","details.js","connections.js","youtube-search.js","styles.css"}
SHARED_FILES={"model.js","discovery.js"}
LOGO_FILE="assets/logo-mediawan.svg"
PUBLIC_FILES=FRONT_FILES|SHARED_FILES|{"radar.json",".nojekyll","README.md","assets/radar.svg"}


def expected_files():
    return PUBLIC_FILES|({LOGO_FILE} if (ROOT/"frontend"/LOGO_FILE).is_file() else set())


def public_files(directory):
    return {path.relative_to(directory).as_posix() for path in directory.rglob("*") if path.is_file()}

RETIRED_FILES={"sources.js","transport.js","wikimedia.json","catalog.json","csv.js"}


def build_pages():
    destination=ROOT/"output/pages"
    destination.mkdir(parents=True,exist_ok=True)
    expected=expected_files()
    for name in RETIRED_FILES|({LOGO_FILE}-expected):
        path=destination/name
        if path.is_file():path.unlink()
    if public_files(destination)-expected or any(p.is_symlink() for p in destination.rglob("*")):
        raise RuntimeError("Fichier inattendu dans l’export : relire avant publication.")
    for name in FRONT_FILES:
        (destination/name).write_text((ROOT/"frontend"/name).read_text(encoding="utf-8"),encoding="utf-8",newline="\n")
    for name in SHARED_FILES:
        (destination/name).write_text((ROOT/"backend/edge"/name).read_text(encoding="utf-8"),encoding="utf-8",newline="\n")
    (destination/"radar.json").write_text((ROOT/"data/public/radar.json").read_text(encoding="utf-8"),encoding="utf-8",newline="\n")
    for name in expected:
        if name.startswith("assets/"):
            path=destination/name
            path.parent.mkdir(exist_ok=True)
            path.write_text((ROOT/"frontend"/name).read_text(encoding="utf-8"),encoding="utf-8",newline="\n")
    html=(destination/"index.html").read_text(encoding="utf-8")
    if LOGO_FILE in expected:
        html=html.replace('<span class="brand-context">Mediawan × Albert School</span>',
            '<span class="brand-context"><img class="brand-logo" src="./'+LOGO_FILE+'" alt="Mediawan">Albert School</span>')
    csp="default-src &apos;self&apos;; style-src &apos;self&apos; https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src &apos;self&apos; data:; connect-src &apos;self&apos; https://xlknwceaigsmhzsthldv.supabase.co; object-src &apos;none&apos;; base-uri &apos;self&apos;; form-action &apos;none&apos;"
    html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">')
    (destination/"index.html").write_text(html,encoding="utf-8",newline="\n")
    (destination/".nojekyll").write_text("",encoding="utf-8",newline="\n")
    (destination/"README.md").write_text("# Radar — From Social to Screen\n\nVersion web de veille culturelle : sujets suivis, découverte, preuves, modèle exponentiel et analyses privées. Comptes et persistance via Supabase. Clés API conservées côté serveur.\n\nLa branche main contient le code et la passation ; cette branche contient seulement les fichiers publics générés. Les sources nécessitant une clé ne sont actives qu’après configuration et réponse réelle. Aucun résultat simulé.\n",encoding="utf-8",newline="\n")
    if public_files(destination)!=expected:raise RuntimeError("Export incomplet.")
    return destination


if __name__=="__main__":print(build_pages())
