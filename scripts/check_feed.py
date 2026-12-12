"""Read-only smoke check. A failed run triggers GitHub Actions notifications."""
import json
import time
import urllib.request
from datetime import datetime, timezone
from urllib.error import URLError

BASE = "https://n2qx0wcyg8.execute-api.us-east-1.amazonaws.com/api/v1/"


def get(path):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(BASE + path, timeout=20) as response:
                return json.load(response)
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(3)


def check():
    rows = get("consultant/workspace")["data_freshness"]
    feed = next(r for r in rows if r["source_system"] == "SAM.gov" and r["dataset_name"] == "Opportunities")
    age = datetime.now(timezone.utc) - datetime.fromisoformat(feed["last_successful_sync_at"])
    if feed["source_mode"] == "daily_extract":
        print("::warning::SAM.gov search unavailable. Using the daily extract. Check the key.")
        hours = 36
    elif feed["source_mode"] == "live_api":
        hours = 8
    else:
        raise RuntimeError("Unexpected SAM.gov source")
    if not (0 <= age.total_seconds() <= hours * 3600 and feed["freshness_state"] == "fresh"
            and feed["sync_status"] in ("ready", "syncing") and feed["record_count"] > 0):
        raise RuntimeError("SAM.gov opportunity feed stale or unhealthy")
    pipeline = get("opportunities/active?limit=10")
    if not pipeline["items"]:
        raise RuntimeError("No visible opportunities")
    print(feed["source_mode"], feed["last_successful_sync_at"], pipeline["pagination"]["total"], "active")


if __name__ == "__main__":
    check()
