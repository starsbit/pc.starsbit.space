"""Read-only Zukan album adapter and deployment changelog."""
from __future__ import annotations

import json
import re
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path


class ZukanFeed:
    def __init__(self, config):
        self.config = config
        self._lock = threading.Lock()
        self._expires = 0
        self._items = []
        self._media_ids = set()

    def _read(self, path, limit):
        # Cloudflare in front of Zukan rejects the default Python-urllib User-Agent (error 1010).
        headers = {
            "Accept": "application/json" if path.startswith("albums/") else "image/*",
            "User-Agent": "pc.starsbit.moe-gallery/1.0 (+https://pc.starsbit.moe/)",
        }
        if self.config.zukan_api_key:
            headers["Authorization"] = f"Bearer {self.config.zukan_api_key}"
        request = urllib.request.Request(f"https://zukan.starsbit.moe/api/v1/{path}", headers=headers)
        with urllib.request.urlopen(request, timeout=10) as response:
            body = response.read(limit + 1)
            if len(body) > limit:
                raise ValueError("Zukan response too large")
            return body, response.headers.get_content_type()

    def items(self):
        if not self.config.zukan_album_id:
            return {"items": [], "configured": False}
        with self._lock:
            if time.monotonic() < self._expires:
                return {"items": self._items, "configured": True}
            album_id = self.config.zukan_album_id
            if not re.fullmatch(r"[0-9a-fA-F-]{36}", album_id):
                raise ValueError("Invalid Zukan album ID")
            items, ids, cursors = [], set(), set()
            cursor = None
            # Bound work even if an upstream cursor is broken or an album is enormous.
            for _ in range(50):
                query = urllib.parse.urlencode({"page_size": 200, **({"after": cursor} if cursor else {})})
                body, _ = self._read(f"albums/{album_id}/media?{query}", 4 * 1024 * 1024)
                page = json.loads(body)
                for media in page["items"]:
                    media_id = str(media["id"])
                    if media.get("media_type") not in ("image", "gif") or media_id in ids:
                        continue
                    if not re.fullmatch(r"[0-9a-fA-F-]{36}", media_id):
                        raise ValueError("Invalid media ID")
                    ids.add(media_id)
                    metadata = media.get("metadata") or {}
                    filename = media.get("original_filename") or media.get("filename") or media_id
                    items.append({
                        "id": media_id, "title": filename, "filename": filename,
                        "src": f"/api/gallery/media/{media_id}/preview",
                        "thumbnail": f"/api/gallery/media/{media_id}/thumbnail" if media.get("thumbnail_status") == "done" else f"/api/gallery/media/{media_id}/preview",
                        "date": metadata.get("captured_at") or media.get("uploaded_at", ""),
                        "dimensions": f'{metadata["width"]} x {metadata["height"]}' if metadata.get("width") and metadata.get("height") else "",
                        "caption": ", ".join(str(tag) for tag in media.get("tags", [])),
                    })
                if not page.get("has_more"):
                    break
                cursor = page.get("next_cursor")
                if not cursor or cursor in cursors:
                    raise ValueError("Invalid Zukan pagination")
                cursors.add(cursor)
            else:
                raise ValueError("Zukan album exceeds gallery limit")
            self._items, self._media_ids = items, ids
            self._expires = time.monotonic() + 300
            return {"items": items, "configured": True}

    def image(self, media_id, variant):
        self.items()
        if variant not in ("preview", "thumbnail") or media_id not in self._media_ids:
            raise LookupError("Picture not in configured album")
        body, mime = self._read(f"media/{media_id}/{variant}", 25 * 1024 * 1024)
        if mime not in ("image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"):
            raise ValueError("Unsupported image response")
        return body, mime


def recent_commits(static_root: Path):
    """Images carry a build manifest; local development can read its git checkout."""
    manifest = static_root / "content" / "updates.json"
    if manifest.is_file():
        return json.loads(manifest.read_text(encoding="utf-8"))
    try:
        result = subprocess.run(
            ["git", "log", "-12", "--format=%H%x09%cs%x09%s"], cwd=static_root.parent,
            check=True, capture_output=True, text=True, timeout=3,
        )
        commits = [dict(zip(("id", "date", "subject"), line.split("\t", 2)))
                   for line in result.stdout.splitlines() if line.count("\t") >= 2]
        return {"version": commits[0]["id"] if commits else "", "commits": commits}
    except (OSError, subprocess.SubprocessError):
        return {"version": "", "commits": []}
