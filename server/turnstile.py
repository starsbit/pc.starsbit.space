"""Cloudflare Turnstile verification (anti-spam for guestbook posts and favorites, no accounts).

Enabled only when both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set, so local
development and the unit tests run without it. Tokens are single use and checked
server-side against Cloudflare's Siteverify API.
"""

from __future__ import annotations

import json
import logging
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

logger = logging.getLogger(__name__)

SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
MAX_TOKEN_LENGTH = 2048


def verify_turnstile(secret: str, token: object, remote_ip: str, action: str, *, timeout: float = 5.0) -> bool:
    """Return True if Cloudflare accepts the token for this action. Fails closed on errors."""
    if not isinstance(token, str) or not token or len(token) > MAX_TOKEN_LENGTH:
        return False
    body = urllib.parse.urlencode({"secret": secret, "response": token, "remoteip": remote_ip}).encode("ascii")
    request = urllib.request.Request(
        SITEVERIFY_URL, data=body, headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            result = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, OSError, ValueError) as exc:
        logger.warning("Turnstile siteverify unavailable: %s", exc)
        return False
    if not isinstance(result, dict) or result.get("success") is not True:
        codes = result.get("error-codes") if isinstance(result, dict) else None
        logger.info("Turnstile rejected a %s token: %s", action, codes)
        return False
    # Test keys report no action; real widgets echo the action set in the frontend.
    got_action = result.get("action")
    if got_action and got_action != action:
        logger.info("Turnstile action mismatch: expected %s, got %s", action, got_action)
        return False
    return True


class VerifiedVisitors:
    """Anonymous favorite visitors that passed Turnstile recently (in memory, lost on restart)."""

    def __init__(self, ttl_seconds: int = 86400, max_entries: int = 50000) -> None:
        self._ttl = ttl_seconds
        self._max = max_entries
        self._until: dict[str, float] = {}
        self._lock = threading.Lock()

    def is_verified(self, visitor: str) -> bool:
        with self._lock:
            until = self._until.get(visitor)
            if until is None:
                return False
            if until < time.monotonic():
                del self._until[visitor]
                return False
            return True

    def mark(self, visitor: str) -> None:
        now = time.monotonic()
        with self._lock:
            if len(self._until) >= self._max:
                self._until = {k: v for k, v in self._until.items() if v >= now}
                if len(self._until) >= self._max:
                    self._until.clear()
            self._until[visitor] = now + self._ttl
