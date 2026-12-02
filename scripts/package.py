"""Créer une livraison locale sans secrets, comptes, corpus privés ou dépendances."""
import hashlib
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent.parent


def build_delivery():
    files = [ROOT / name for name in ("README.md", "AGENTS.md", "CLAUDE.md", ".env.example", ".gitignore", "requirements.txt")]
    for directory, suffixes in {"backend": {".py", ".js"}, "frontend": {".html", ".css", ".js"}, "tests": {".py", ".js"}, "database": {".sql"}}.items():
        files.extend(path for path in (ROOT / directory).rglob("*") if path.is_file() and path.suffix in suffixes)
    files.append(ROOT / "data/public/wikimedia.json")
    files.extend((ROOT / "scripts/package.py", ROOT / "scripts/check_supabase.py", ROOT / "scripts/build_pages.py", ROOT / "scripts/publish_pages.py", ROOT / ".github/copilot-instructions.md"))
    receipt = ROOT / "output/github-pages-publication.json"
    if receipt.exists():
        files.append(receipt)
    destination = ROOT / "output/signal-mediawan-livraison.zip"
    destination.parent.mkdir(exist_ok=True)
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        for path in sorted(files):
            path.resolve().relative_to(ROOT)
            archive.write(path, "signal-mediawan/" + path.relative_to(ROOT).as_posix())
    return destination


if __name__ == "__main__":
    destination = build_delivery()
    print(destination)
    print("SHA-256 :", hashlib.sha256(destination.read_bytes()).hexdigest())
