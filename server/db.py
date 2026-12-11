"""SQLite persistence layer for guestbook entries with ephemeral fallback."""

from __future__ import annotations

import logging
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS guestbook_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author TEXT NOT NULL,
    website TEXT,
    avatar TEXT NOT NULL,
    mood TEXT NOT NULL,
    message TEXT NOT NULL,
    drawing_data_url TEXT,
    created_at TEXT NOT NULL,
    country_code TEXT
);
CREATE INDEX IF NOT EXISTS idx_guestbook_id_desc ON guestbook_entries(id DESC);
CREATE TABLE IF NOT EXISTS favorites (
    kind TEXT NOT NULL CHECK (kind IN ('guestbook', 'blog')),
    post_id TEXT NOT NULL,
    visitor TEXT NOT NULL,
    PRIMARY KEY (kind, post_id, visitor)
);
CREATE TABLE IF NOT EXISTS site_stats (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    visits INTEGER NOT NULL DEFAULT 0 CHECK (visits >= 0)
);
INSERT OR IGNORE INTO site_stats (id, visits) VALUES (1, 0);
"""

_FALLBACK_TMP_PATH = Path("/tmp/pc-starsbit-guestbook.db")


class GuestbookStore:
    """Thread-safe SQLite store for guestbook entries."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        self.storage_mode = "persistent"
        self._conn: Optional[sqlite3.Connection] = self._open_with_fallback(db_path)

    def _init_connection(self, target: str, is_memory: bool) -> sqlite3.Connection:
        conn = sqlite3.connect(target, check_same_thread=False)
        try:
            conn.execute("PRAGMA busy_timeout=5000;")
            if not is_memory:
                conn.execute("PRAGMA journal_mode=WAL;")
            conn.executescript(_SCHEMA_SQL)
            # Existing entries predate country detection; keep their location unknown.
            columns = {row[1] for row in conn.execute("PRAGMA table_info(guestbook_entries)")}
            if "country_code" not in columns:
                conn.execute("ALTER TABLE guestbook_entries ADD COLUMN country_code TEXT")
            # One-time privacy migration: all pre-option posts use the generic flag.
            # Mark it complete so later restarts preserve new posters' choices.
            if conn.execute("PRAGMA user_version").fetchone()[0] < 1:
                conn.execute("UPDATE guestbook_entries SET country_code = NULL")
                conn.execute("PRAGMA user_version = 1")
            conn.commit()
            return conn
        except Exception:
            conn.close()
            raise

    def _open_with_fallback(self, primary_path: Path) -> sqlite3.Connection:
        if str(primary_path) == ":memory:":
            self.storage_mode = "ephemeral"
            return self._init_connection(":memory:", is_memory=True)

        try:
            primary_path.parent.mkdir(parents=True, exist_ok=True)
            conn = self._init_connection(str(primary_path), is_memory=False)
            self.storage_mode = "persistent"
            return conn
        except (OSError, sqlite3.Error) as exc:
            logger.warning(
                "Primary guestbook DB %s unavailable (%s); falling back to %s",
                primary_path,
                exc,
                _FALLBACK_TMP_PATH,
            )

        self.storage_mode = "ephemeral"
        try:
            _FALLBACK_TMP_PATH.parent.mkdir(parents=True, exist_ok=True)
            return self._init_connection(str(_FALLBACK_TMP_PATH), is_memory=False)
        except (OSError, sqlite3.Error) as exc:
            logger.warning(
                "Temporary guestbook DB %s unavailable (%s); falling back to :memory:",
                _FALLBACK_TMP_PATH,
                exc,
            )
            return self._init_connection(":memory:", is_memory=True)

    @staticmethod
    def _row_to_dict(row: tuple[Any, ...]) -> dict[str, Any]:
        return {
            "id": row[0],
            "author": row[1],
            "website": row[2],
            "avatar": row[3],
            "mood": row[4],
            "message": row[5],
            "drawing_data_url": row[6],
            "created_at": row[7],
            "country_code": row[8],
        }

    def list_entries(self, limit: int = 20, offset: int = 0, visitor: str = "", sort: str = "recent", drawings_only: bool = False) -> tuple[list[dict[str, Any]], int]:
        """Return entries sorted before pagination, with newest-first ties."""
        with self._lock:
            assert self._conn is not None
            where = """
                WHERE drawing_data_url IS NOT NULL AND drawing_data_url != ''
                AND (SELECT COUNT(*) FROM favorites
                     WHERE kind = 'guestbook'
                     AND post_id = CAST(guestbook_entries.id AS TEXT)) >= 2
            """ if drawings_only else ""
            total_row = self._conn.execute(f"SELECT COUNT(*) FROM guestbook_entries {where}").fetchone()
            total = int(total_row[0]) if total_row else 0
            order = "id DESC"
            if sort == "favorites":
                order = """(SELECT COUNT(*) FROM favorites
                    WHERE kind = 'guestbook'
                    AND post_id = CAST(guestbook_entries.id AS TEXT)) DESC, id DESC"""
            rows = self._conn.execute(
                f"""
                SELECT id, author, website, avatar, mood, message, drawing_data_url, created_at, country_code
                FROM guestbook_entries
                {where}
                ORDER BY {order}
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            ).fetchall()
            entries = [self._row_to_dict(row) for row in rows]
            for entry in entries:
                entry.update(self._favorite_summary_locked("guestbook", str(entry["id"]), visitor))
            return entries, total

    def create_entry(
        self,
        *,
        author: str,
        website: Optional[str],
        avatar: str,
        mood: str,
        message: str,
        drawing_data_url: Optional[str],
        country_code: Optional[str] = None,
    ) -> dict[str, Any]:
        """Insert a validated guestbook entry and return its serialized representation."""
        created_at = (
            datetime.now(timezone.utc)
            .replace(microsecond=0)
            .isoformat()
            .replace("+00:00", "Z")
        )
        with self._lock:
            assert self._conn is not None
            cursor = self._conn.execute(
                """
                INSERT INTO guestbook_entries
                    (author, website, avatar, mood, message, drawing_data_url, created_at, country_code)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (author, website, avatar, mood, message, drawing_data_url, created_at, country_code),
            )
            self._conn.commit()
            entry_id = int(cursor.lastrowid)
            return {
                "id": entry_id,
                "author": author,
                "website": website,
                "avatar": avatar,
                "mood": mood,
                "message": message,
                "drawing_data_url": drawing_data_url,
                "created_at": created_at,
                "country_code": country_code,
            }

    def delete_entry(self, entry_id: int) -> bool:
        """Delete a guestbook entry by ID; return True if a row was removed."""
        with self._lock:
            assert self._conn is not None
            cursor = self._conn.execute(
                "DELETE FROM guestbook_entries WHERE id = ?",
                (entry_id,),
            )
            removed = cursor.rowcount > 0
            self._conn.execute(
                "DELETE FROM favorites WHERE kind = 'guestbook' AND post_id = ?", (str(entry_id),),
            )
            self._conn.commit()
            return removed

    def _favorite_summary_locked(self, kind: str, post_id: str, visitor: str) -> dict[str, Any]:
        assert self._conn is not None
        row = self._conn.execute(
            "SELECT COUNT(*), COALESCE(MAX(visitor = ?), 0) FROM favorites WHERE kind = ? AND post_id = ?",
            (visitor, kind, post_id),
        ).fetchone()
        return {"favorite_count": int(row[0]), "favorited": bool(row[1])}

    def favorite_summary(self, kind: str, post_id: str, visitor: str) -> Optional[dict[str, Any]]:
        with self._lock:
            assert self._conn is not None
            if kind == "guestbook" and not self._conn.execute(
                "SELECT 1 FROM guestbook_entries WHERE id = ?", (post_id,),
            ).fetchone():
                return None
            return self._favorite_summary_locked(kind, post_id, visitor)

    def favorite_summaries(self, kind: str, visitor: str) -> dict[str, dict[str, Any]]:
        """Fetch all counts for a kind in one query; missing posts have zero favorites."""
        with self._lock:
            assert self._conn is not None
            rows = self._conn.execute(
                "SELECT post_id, COUNT(*), MAX(visitor = ?) FROM favorites WHERE kind = ? GROUP BY post_id",
                (visitor, kind),
            ).fetchall()
            return {row[0]: {"favorite_count": int(row[1]), "favorited": bool(row[2])} for row in rows}

    def set_favorite(self, kind: str, post_id: str, visitor: str, favorited: bool) -> Optional[dict[str, Any]]:
        """Set desired state atomically; duplicate requests cannot inflate counts."""
        with self._lock:
            assert self._conn is not None
            if kind == "guestbook" and not self._conn.execute(
                "SELECT 1 FROM guestbook_entries WHERE id = ?", (post_id,),
            ).fetchone():
                return None
            with self._conn:
                if favorited:
                    self._conn.execute(
                        "INSERT OR IGNORE INTO favorites (kind, post_id, visitor) VALUES (?, ?, ?)",
                        (kind, post_id, visitor),
                    )
                else:
                    self._conn.execute(
                        "DELETE FROM favorites WHERE kind = ? AND post_id = ? AND visitor = ?",
                        (kind, post_id, visitor),
                    )
            return self._favorite_summary_locked(kind, post_id, visitor)

    def visit_count(self, *, increment: bool = False) -> int:
        """Read or atomically increment the shared page-visit counter."""
        with self._lock:
            assert self._conn is not None
            with self._conn:
                if increment:
                    self._conn.execute("UPDATE site_stats SET visits = visits + 1 WHERE id = 1")
                row = self._conn.execute("SELECT visits FROM site_stats WHERE id = 1").fetchone()
                return int(row[0])

    def close(self) -> None:
        """Close the underlying SQLite connection."""
        with self._lock:
            if self._conn is not None:
                self._conn.close()
                self._conn = None
