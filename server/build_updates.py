"""Generate the production update manifest from the checked-out git history."""
import json
from pathlib import Path
from server.desktop_feed import recent_commits

if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent / "site"
    manifest = root / "content" / "updates.json"
    # Always derive a fresh manifest when rebuilding an existing checkout.
    manifest.unlink(missing_ok=True)
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text(json.dumps(recent_commits(root), ensure_ascii=False), encoding="utf-8")
