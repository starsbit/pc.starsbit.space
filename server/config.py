"""Runtime configuration for the starsbit.moe server."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Config:
    """Server configuration loaded from environment variables."""

    host: str
    port: int
    static_dir: Path
    data_dir: Path
    db_path: Path
    admin_token: str
    rate_limit_salt: str
    max_body_bytes: int = 196608
    max_png_bytes: int = 131072
    rate_limit_window_seconds: int = 600
    rate_limit_max_posts: int = 5
    rate_limit_cooldown_seconds: int = 10
    request_limit_per_minute: int = 600
    zukan_album_id: str = ""
    zukan_api_key: str = ""
    turnstile_site_key: str = ""
    turnstile_secret_key: str = ""

    @property
    def turnstile_enabled(self) -> bool:
        return bool(self.turnstile_site_key and self.turnstile_secret_key)

    @classmethod
    def from_env(cls) -> Config:
        """Build a Config instance using environment overrides and safe defaults."""
        repo_root = Path(__file__).resolve().parent.parent
        host = os.environ.get("HOST", "0.0.0.0").strip() or "0.0.0.0"
        port_raw = os.environ.get("PORT", "8080").strip() or "8080"
        port = int(port_raw)

        static_raw = os.environ.get("STATIC_DIR", "").strip()
        static_dir = Path(static_raw) if static_raw else (repo_root / "site")

        data_raw = os.environ.get("DATA_DIR", "").strip()
        data_dir = Path(data_raw) if data_raw else (repo_root / "data")

        db_raw = os.environ.get("DB_PATH", "").strip()
        db_path = Path(db_raw) if db_raw else (data_dir / "guestbook.db")

        admin_token = os.environ.get("ADMIN_TOKEN", "")
        rate_limit_salt = os.environ.get("RATE_LIMIT_SALT", "").strip() or secrets.token_hex(16)

        return cls(
            host=host,
            port=port,
            static_dir=static_dir,
            data_dir=data_dir,
            db_path=db_path,
            admin_token=admin_token,
            rate_limit_salt=rate_limit_salt,
            request_limit_per_minute=max(0, int(os.environ.get("REQUEST_LIMIT_PER_MINUTE", "600"))),
            zukan_album_id=os.environ.get("ZUKAN_ALBUM_ID", "").strip(),
            zukan_api_key=os.environ.get("ZUKAN_API_KEY", "").strip(),
            turnstile_site_key=os.environ.get("TURNSTILE_SITE_KEY", "").strip(),
            turnstile_secret_key=os.environ.get("TURNSTILE_SECRET_KEY", "").strip(),
        )
