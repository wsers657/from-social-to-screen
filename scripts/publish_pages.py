"""Publier l'export public dédié. Le jeton GitHub reste en mémoire du processus."""
import argparse
import hashlib
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPRedirectHandler
from build_pages import build_pages, PUBLIC_FILES

ROOT = Path(__file__).resolve().parents[1]
OWNER, REPOSITORY = "wsers657", "from-social-to-screen"
DESCRIPTION = "From Social to Screen : prototype public de veille culturelle pour le cas Mediawan × Albert School."
STATE = ROOT / "output/github-pages-publication.json"
ALLOWED = PUBLIC_FILES
BRANCH = "gh-pages"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class GitHub:
    def __init__(self):
        result = subprocess.run(["git","credential","fill"], input=f"protocol=https\nhost=github.com\nusername={OWNER}\n\n", text=True,
            capture_output=True, timeout=15, env={**os.environ,"GIT_TERMINAL_PROMPT":"0","GCM_INTERACTIVE":"never"})
        credential = dict(line.split("=",1) for line in result.stdout.splitlines() if "=" in line)
        self.token = credential.get("password")
        if not self.token:
            raise RuntimeError("Authentification GitHub native indisponible.")
        self.opener = build_opener(NoRedirect())
        if self.call("/user")["login"] != OWNER:
            raise RuntimeError("Le compte GitHub ne correspond pas au propriétaire prévu.")

    def call(self, path, method="GET", payload=None, missing_ok=False):
        request = Request("https://api.github.com" + path, method=method,
            headers={"Authorization":"Bearer " + self.token,"Accept":"application/vnd.github+json", "X-GitHub-Api-Version":"2026-03-10","User-Agent":"FromSocialToScreen-publisher"},
            data=json.dumps(payload).encode("utf-8") if payload is not None else None)
        try:
            with self.opener.open(request,timeout=30) as response:
                body=response.read()
                return json.loads(body) if body else None
        except HTTPError as error:
            if missing_ok and error.code==404:
                return None
            raise RuntimeError(f"GitHub HTTP {error.code} sur {path}. Aucune donnée d’authentification affichée.") from None


def save_state(state):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding="utf-8")


def git(*args):
    result = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, timeout=30)
    if result.returncode:
        raise RuntimeError("Git : opération impossible. Vérifier la branche et les changements locaux.")
    return result.stdout.strip()


def publish(api):
    export = build_pages()
    files = list(export.iterdir())
    if {item.name for item in files} != ALLOWED or any(not item.is_file() for item in files):
        raise RuntimeError("Liste de publication inattendue.")
    base = f"/repos/{OWNER}/{REPOSITORY}"
    repo = api.call(base)
    if repo["owner"]["login"] != OWNER or repo["description"] != DESCRIPTION or repo["private"]:
        raise RuntimeError("Le dépôt existant ne correspond pas au projet public attendu. Écriture refusée.")
    if git("status", "--porcelain"):
        raise RuntimeError("Enregistrer le lot et le README dans Git avant publication.")
    source_commit = git("rev-parse", "HEAD")
    # La source doit déjà être consultable dans une branche du dépôt avant publication.
    api.call(base + "/git/commits/" + source_commit)
    pages = api.call(base+"/pages", missing_ok=True)
    if pages and pages.get("source") not in ({"branch":"main","path":"/"}, {"branch":BRANCH,"path":"/"}):
        raise RuntimeError("Source Pages différente du projet connu. Configuration conservée.")
    reference = api.call(base + "/git/ref/heads/" + BRANCH, missing_ok=True)
    previous = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    if reference:
        parent_sha = reference["object"]["sha"]
        expected = previous.get("commit") if previous.get("branch")==BRANCH else git("rev-parse", "refs/remotes/origin/"+BRANCH)
        if expected != parent_sha:
            raise RuntimeError("La branche publique a changé. Relire ses modifications et exécuter git fetch origin avant publication.")
        parent = api.call(base+"/git/commits/"+parent_sha)
        old_tree = api.call(base+"/git/trees/"+parent["tree"]["sha"]+"?recursive=1")
        if old_tree.get("truncated") or any(item["path"] not in ALLOWED | {"csv.js"} for item in old_tree["tree"] if item["type"]=="blob"):
            raise RuntimeError("Fichiers étrangers dans la branche publique. Écriture refusée.")
    else:
        # La nouvelle branche publique part du commit source, sans modifier main.
        parent_sha = source_commit
    entries = [{"path":item.name,"mode":"100644","type":"blob","content":item.read_text(encoding="utf-8")} for item in sorted(files)]
    # Arbre fermé : aucun fichier serveur, document fourni, secret ou compte exporté.
    tree = api.call(base+"/git/trees","POST",{"tree":entries})
    commit = api.call(base+"/git/commits","POST",{"message":"Publish working cultural radar from "+source_commit[:12],"tree":tree["sha"],"parents":[parent_sha]})
    if reference:
        api.call(base+"/git/refs/heads/"+BRANCH,"PATCH",{"sha":commit["sha"],"force":False})
    else:
        api.call(base+"/git/refs","POST",{"ref":"refs/heads/"+BRANCH,"sha":commit["sha"]})
    state={"repository":repo["html_url"],"repository_id":repo["id"],"commit":commit["sha"],"source_commit":source_commit,"branch":BRANCH,
        "published_files":sorted(ALLOWED),"index_sha256":hashlib.sha256((export/"index.html").read_text(encoding="utf-8").encode("utf-8")).hexdigest(),
        "requested_at":datetime.now(timezone.utc).isoformat(),"status":"code uploaded; Pages setup pending"}
    save_state(state)
    if pages is None:
        pages=api.call(base+"/pages","POST",{"source":{"branch":BRANCH,"path":"/"},"build_type":"legacy"})
    elif pages.get("source") != {"branch":BRANCH,"path":"/"}:
        api.call(base+"/pages","PUT",{"source":{"branch":BRANCH,"path":"/"},"build_type":"legacy"})
        # La mise à jour renvoie 204 sans corps ; relire la ressource configurée.
        pages=api.call(base+"/pages")
    state.update(url=pages["html_url"],status=pages.get("status","pending"))
    build = api.call(base+"/pages/builds", "POST", {})
    state.update(build_status=build.get("status"), verified_build=False)
    save_state(state)
    return state


def status(api):
    base=f"/repos/{OWNER}/{REPOSITORY}"
    pages=api.call(base+"/pages")
    build=api.call(base+"/pages/builds/latest",missing_ok=True)
    state=json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    state.update(repository=f"https://github.com/{OWNER}/{REPOSITORY}",url=pages["html_url"],status=pages.get("status"),
                 build_status=build.get("status") if build else None, build_error=build.get("error") if build else None,
                 build_commit=build.get("commit") if build else None)
    state["verified_build"] = bool(build and build.get("commit")==state.get("commit") and build.get("status")=="built")
    save_state(state)
    return state


if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Publier ou vérifier seulement le site public From Social to Screen.")
    parser.add_argument("--publish",action="store_true",help="Créer le dépôt dédié et publier les fichiers publics.")
    args=parser.parse_args()
    result=publish(GitHub()) if args.publish else status(GitHub())
    print(json.dumps({key:result.get(key) for key in ("repository","url","branch","source_commit","commit","status","build_status","build_commit","verified_build","build_error")},ensure_ascii=False))
