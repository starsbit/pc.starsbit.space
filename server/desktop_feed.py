"""Deployment changelog for the Windows Update easter egg."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path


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
