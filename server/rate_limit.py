"""In-memory per-IP rate limiter for guestbook submissions."""

from __future__ import annotations

import hashlib
import math
import threading
import time
from collections import deque
from typing import Optional


class InMemoryRateLimiter:
    """Sliding-window + cooldown rate limiter keyed by salted SHA-256 IP hashes."""

    def __init__(
        self,
        window_seconds: int = 600,
        max_posts: int = 5,
        cooldown_seconds: int = 10,
        salt: str = "",
    ) -> None:
        self.window_seconds = window_seconds
        self.max_posts = max_posts
        self.cooldown_seconds = cooldown_seconds
        self.salt = salt
        self._lock = threading.Lock()
        self._entries: dict[str, deque[float]] = {}

    def hash_ip(self, raw_ip: str) -> str:
        """Hash a raw client IP with the process salt."""
        digest_input = f"{self.salt}:{raw_ip}".encode("utf-8")
        return hashlib.sha256(digest_input).hexdigest()

    def _prune_locked(self, cutoff: float) -> None:
        empty_keys: list[str] = []
        for key, timestamps in self._entries.items():
            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()
            if not timestamps:
                empty_keys.append(key)
        for key in empty_keys:
            del self._entries[key]

    def check_and_record(self, raw_ip: str, now: Optional[float] = None) -> tuple[bool, int]:
        """Check whether an IP may post at `now` and record the attempt if allowed."""
        current = time.monotonic() if now is None else float(now)
        cutoff = current - self.window_seconds
        key = self.hash_ip(raw_ip)

        with self._lock:
            self._prune_locked(cutoff)
            timestamps = self._entries.get(key)
            if timestamps:
                since_last = current - timestamps[-1]
                if since_last < self.cooldown_seconds:
                    retry_after = max(1, int(math.ceil(self.cooldown_seconds - since_last)))
                    return False, retry_after
                if len(timestamps) >= self.max_posts:
                    retry_after = max(1, int(math.ceil(self.window_seconds - (current - timestamps[0]))))
                    return False, retry_after

            if timestamps is None:
                timestamps = deque()
                self._entries[key] = timestamps
            timestamps.append(current)
            return True, 0
