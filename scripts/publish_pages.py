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
from build_pages import build_pages, PUBLIC_FILES, RETIRED_FILES

ROOT = Path(__file__).resolve().parents[1]
OWNER, REPOSITORY = "wsers657", "from-social-to-screen"
DESCRIPTION = "From Social to Screen : prototype public de veille culturelle pour le cas Mediawan × Albert School."
STATE = ROOT / "output/github-pages-publication.json"
ALLOWED = PUBLIC_FILES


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
    STATE.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding="utf-8")


def publish(api):
    export = build_pages()
    files = list(export.iterdir())
    if {item.name for item in files} != ALLOWED or any(not item.is_file() for item in files):
        raise RuntimeError("Liste de publication inattendue.")
    base = f"/repos/{OWNER}/{REPOSITORY}"
    repo = api.call(base,missing_ok=True)
    if repo is None:
        repo = api.call("/user/repos","POST",{"name":REPOSITORY,"description":DESCRIPTION,"private":False,"auto_init":True,"has_wiki":False,"has_projects":False})
        save_state({"repository":repo["html_url"],"repository_id":repo["id"],"status":"created, not yet deployed"})
    if repo["owner"]["login"] != OWNER or repo["description"] != DESCRIPTION or repo["private"]:
        raise RuntimeError("Le dépôt existant ne correspond pas au projet public attendu. Écriture refusée.")
    branch = repo["default_branch"]
    reference = api.call(base + "/git/ref/heads/" + branch)
    parent = api.call(base + "/git/commits/" + reference["object"]["sha"])
    previous = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    if previous.get("commit") and previous["commit"] != parent["sha"]:
        raise RuntimeError("Le dépôt a changé depuis la dernière publication connue. Relisez et intégrez ses changements avant de republier.")
    old_tree = api.call(base + "/git/trees/" + parent["tree"]["sha"] + "?recursive=1")
    if any(item["path"] not in ALLOWED | RETIRED_FILES for item in old_tree["tree"] if item["type"]=="blob"):
        raise RuntimeError("Le dépôt contient des fichiers étrangers à cet export. Écriture refusée.")
    entries = [{"path":item.name,"mode":"100644","type":"blob","content":item.read_text(encoding="utf-8")} for item in sorted(files)]
    # Retirer les anciens fichiers publics au lieu de les laisser accessibles dans la nouvelle version.
    entries.extend({"path":item["path"],"mode":"100644","type":"blob","sha":None}
                   for item in old_tree["tree"] if item["type"] == "blob" and item["path"] in RETIRED_FILES)
    tree = api.call(base+"/git/trees","POST",{"base_tree":parent["tree"]["sha"],"tree":entries})
    commit = api.call(base+"/git/commits","POST",{"message":"Enable real Supabase signup login and logout in minimal workspace","tree":tree["sha"],"parents":[parent["sha"]]})
    api.call(base+"/git/refs/heads/"+branch,"PATCH",{"sha":commit["sha"],"force":False})
    state={"repository":repo["html_url"],"repository_id":repo["id"],"commit":commit["sha"],"branch":branch,
        "published_files":sorted(ALLOWED),"index_sha256":hashlib.sha256((export/"index.html").read_text(encoding="utf-8").encode("utf-8")).hexdigest(),
        "requested_at":datetime.now(timezone.utc).isoformat(),"status":"code uploaded; Pages setup pending"}
    save_state(state)
    pages = api.call(base+"/pages",missing_ok=True)
    if pages is None:
        pages=api.call(base+"/pages","POST",{"source":{"branch":branch,"path":"/"},"build_type":"legacy"})
    elif pages.get("source") != {"branch":branch,"path":"/"}:
        raise RuntimeError("La source Pages existante diffère. Aucune configuration existante écrasée.")
    state.update(url=pages["html_url"],status=pages.get("status","pending"))
    save_state(state)
    return state


def status(api):
    base=f"/repos/{OWNER}/{REPOSITORY}"
    pages=api.call(base+"/pages")
    build=api.call(base+"/pages/builds/latest",missing_ok=True)
    state=json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    state.update(repository=f"https://github.com/{OWNER}/{REPOSITORY}",url=pages["html_url"],status=pages.get("status"),
                 build_status=build.get("status") if build else None, build_error=build.get("error") if build else None)
    save_state(state)
    return state


if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Publier ou vérifier seulement le site public From Social to Screen.")
    parser.add_argument("--publish",action="store_true",help="Créer le dépôt dédié et publier les fichiers publics.")
    args=parser.parse_args()
    result=publish(GitHub()) if args.publish else status(GitHub())
    print(json.dumps({key:result.get(key) for key in ("repository","url","commit","status","build_status","build_error")},ensure_ascii=False))
