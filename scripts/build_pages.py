"""Exporter l’interface minimale et son client de compte, sans secret ni donnée privée."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_FILES = {"index.html", "app.js", "styles.css", "account.js", ".nojekyll", "README.md"}
RETIRED_FILES = { "sources.js", "transport.js", "wikimedia.json", "catalog.json"}


def build_pages():
    destination = ROOT / "output/pages"
    destination.mkdir(parents=True, exist_ok=True)
    # Retirer seulement les fichiers connus de l'ancien export, jamais un dossier arbitraire.
    for name in RETIRED_FILES:
        path = destination / name
        if path.is_file():
            path.unlink()
    for name in ("app.js", "account.js", "styles.css"):
        shutil.copyfile(ROOT / "frontend" / name, destination / name)
    html = (ROOT / "frontend/index.html").read_text(encoding="utf-8")
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;self&apos;; img-src &apos;self&apos; data:; connect-src &apos;self&apos; https://xlknwceaigsmhzsthldv.supabase.co; object-src &apos;none&apos;; base-uri &apos;self&apos;; form-action &apos;self&apos;">')
    (destination / "index.html").write_text(html, encoding="utf-8")
    (destination / ".nojekyll").write_text("", encoding="utf-8")
    (destination / "README.md").write_text("# From Social to Screen\n\nInterface minimale : accueil vide, Ma veille et Connexions à gauche, Compte en haut à droite.\n\nCréation de compte, connexion et déconnexion via Supabase. Les clés restent dans la fonction serveur. Inscription immédiate sans vérification e-mail dans cette version. La session utilisateur reste dans l’onglet.\n\nAucune donnée métier prédéfinie. Ma veille et Connexions restent à concevoir. Aucun secret, document fourni, compte ou donnée privée dans ce dépôt.\n", encoding="utf-8")
    if {path.name for path in destination.iterdir()} != PUBLIC_FILES or any(not path.is_file() for path in destination.iterdir()):
        raise RuntimeError("L’export contient un fichier inattendu. Publication refusée.")
    return destination


if __name__ == "__main__":
    print(build_pages())
