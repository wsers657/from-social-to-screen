"""Vérifier le schéma distant sans afficher de donnée privée ni de clé."""
import json
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.cloud import SupabaseClient, CloudError, setting

if (setting(ROOT, "SIGNAL_STORAGE_PROVIDER") or "local") != "supabase":
    print(json.dumps({"provider": "local", "remote_verified": False}))
    raise SystemExit(0)
try:
    client = SupabaseClient(ROOT)
    for table in ("fsts_profiles", "fsts_watchlist", "fsts_collections", "fsts_source_connections"):
        client.call("/rest/v1/" + table + "?select=user_id&limit=0", admin=True)
    client.call("/rest/v1/rpc/fsts_read_source_credentials", "POST", {"p_user_id": "00000000-0000-0000-0000-000000000000"}, admin=True)
    print(json.dumps({"provider": "supabase", "schema_reachable": True, "private_rows_read": 0,
                      "user_isolation_live_tested": False}))
except (CloudError, RuntimeError):
    print(json.dumps({"provider": "supabase", "schema_reachable": False, "message": "Vérifiez URL, clés serveur et application du schéma SQL."}))
    raise SystemExit(1)
