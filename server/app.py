"""Standard-library HTTP server for static assets and the guestbook API."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import mimetypes
import os
import posixpath
import re
import secrets
import urllib.parse
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Optional

from .bots import is_blocked_crawler
from .config import Config
from .db import GuestbookStore
from .desktop_feed import ZukanFeed, recent_commits
from .rate_limit import InMemoryRateLimiter
from .turnstile import VerifiedVisitors, verify_turnstile
from .validation import AuthorNameError, ValidationError, validate_guestbook_payload

logger = logging.getLogger(__name__)

_CSP_HEADER = (
    "default-src 'self'; "
    "script-src 'self' https://challenges.cloudflare.com; "
    "frame-src https://challenges.cloudflare.com https://bardle.starsbit.moe https://aniranker.starsbit.moe; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; "
    "media-src 'self' blob:; "
    "font-src 'self'; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'self'"
)

_MIME_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
}

_NO_CACHE_EXTS = frozenset({".html", ".htm", ".js", ".mjs", ".css", ".json", ".xml", ".txt", ".md"})
_MEDIA_CACHE_EXTS = frozenset(
    {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".mp3", ".ogg", ".wav", ".woff", ".woff2", ".ttf"}
)
_STREAM_CHUNK_BYTES = 65536


def _guess_mime_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in _MIME_TYPES:
        return _MIME_TYPES[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"


def _cache_control_for(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in _MEDIA_CACHE_EXTS:
        return "public, max-age=86400"
    if ext in _NO_CACHE_EXTS:
        return "no-cache"
    return "no-cache"


def _etag_matches(header_value: str, current_etag: str) -> bool:
    for candidate in header_value.split(","):
        token = candidate.strip()
        if token == "*":
            return True
        if token.startswith("W/"):
            token = token[2:].strip()
        if token == current_etag:
            return True
    return False


def _parse_byte_range(range_header: str, file_size: int) -> Optional[tuple[int, int]]:
    """Parse a single HTTP byte Range header.

    Returns `(start, end)` inclusive, or `None` if unsatisfiable/invalid.
    """
    if file_size <= 0:
        return None
    value = range_header.strip()
    if not value.lower().startswith("bytes="):
        return None
    spec = value[6:].strip()
    if not spec or "," in spec or "-" not in spec:
        return None

    start_raw, _, end_raw = spec.partition("-")
    start_raw = start_raw.strip()
    end_raw = end_raw.strip()

    try:
        if not start_raw and end_raw:
            suffix = int(end_raw)
            if suffix <= 0:
                return None
            start = max(0, file_size - suffix)
            end = file_size - 1
        elif start_raw and not end_raw:
            start = int(start_raw)
            end = file_size - 1
        elif start_raw and end_raw:
            start = int(start_raw)
            end = min(int(end_raw), file_size - 1)
        else:
            return None
    except ValueError:
        return None

    if start < 0 or start >= file_size or end < start:
        return None
    return start, end


class GuestbookHTTPServer(ThreadingHTTPServer):
    """Threaded HTTP server carrying isolated config, store, and rate limiter state."""

    allow_reuse_address = True
    daemon_threads = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_class: type[GuestbookRequestHandler],
        *,
        config: Config,
        store: GuestbookStore,
        rate_limiter: InMemoryRateLimiter,
    ) -> None:
        self.config = config
        self.store = store
        self.rate_limiter = rate_limiter
        self.favorite_limiter = InMemoryRateLimiter(
            window_seconds=60, max_posts=30, cooldown_seconds=0, salt=config.rate_limit_salt,
        )
        self.request_limiter = InMemoryRateLimiter(
            window_seconds=60,
            max_posts=config.request_limit_per_minute,
            cooldown_seconds=0,
            salt=config.rate_limit_salt,
        ) if config.request_limit_per_minute > 0 else None
        self.static_root = config.static_dir.resolve()
        self.zukan_feed = ZukanFeed(config)
        self.desktop_updates = recent_commits(self.static_root)
        # Replaceable in tests; called as verify(secret, token, remote_ip, action).
        self.turnstile_verify = verify_turnstile
        self.turnstile_visitors = VerifiedVisitors()
        super().__init__(server_address, handler_class)


class GuestbookRequestHandler(BaseHTTPRequestHandler):
    """HTTP/1.1 handler for static assets, /healthz, and /api/guestbook."""

    protocol_version = "HTTP/1.1"
    server: GuestbookHTTPServer  # type: ignore[assignment]

    def version_string(self) -> str:
        return "pc-starsbit"

    def log_message(self, format: str, *args: Any) -> None:
        logger.info("%s - %s", self.address_string(), format % args)

    def _send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Content-Security-Policy", _CSP_HEADER)
        if urllib.parse.urlsplit(self.path).path.startswith("/api/"):
            self.send_header("X-Robots-Tag", "noindex, nofollow")

    def _send_bytes(
        self,
        status: int,
        body: bytes,
        content_type: str,
        *,
        head_only: bool = False,
        extra_headers: Optional[dict[str, str]] = None,
    ) -> None:
        self.send_response(status)
        self._send_security_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for name, value in extra_headers.items():
                self.send_header(name, value)
        self.end_headers()
        if not head_only and body:
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _send_json(
        self,
        status: int,
        payload: dict[str, Any],
        *,
        head_only: bool = False,
        extra_headers: Optional[dict[str, str]] = None,
    ) -> None:
        headers = {"Cache-Control": "no-store"}
        if extra_headers:
            headers.update(extra_headers)
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self._send_bytes(
            status,
            body,
            "application/json; charset=utf-8",
            head_only=head_only,
            extra_headers=headers,
        )

    def _send_error_json(self, status: int, message: str) -> None:
        self._send_json(status, {"error": message})

    def _client_ip(self) -> str:
        cf_ip = (self.headers.get("CF-Connecting-IP") or "").strip()
        if cf_ip:
            return cf_ip
        xff = self.headers.get("X-Forwarded-For") or ""
        if xff:
            first = xff.split(",")[0].strip()
            if first:
                return first
        return self.client_address[0]

    def _allow_request(self, path: str, *, head_only: bool = False) -> bool:
        # Let any crawler read its policy and keep health probes independent.
        if self.command in ("GET", "HEAD") and path in ("/robots.txt", "/healthz"):
            return True
        if is_blocked_crawler(self.headers.get("User-Agent", "")):
            self.close_connection = True
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Crawler access is disabled."}, head_only=head_only)
            return False
        if self.server.request_limiter:
            allowed, retry_after = self.server.request_limiter.check_and_record(self._client_ip())
            if not allowed:
                self.close_connection = True
                self._send_json(
                    HTTPStatus.TOO_MANY_REQUESTS,
                    {"error": "Too many requests. Please slow down."},
                    head_only=head_only,
                    extra_headers={"Retry-After": str(retry_after)},
                )
                return False
        return True

    def _read_chunked_body(self, max_bytes: int) -> Optional[bytes]:
        chunks: list[bytes] = []
        total = 0
        while True:
            size_line = self.rfile.readline(128)
            if not size_line:
                return None
            size_str = size_line.split(b";", 1)[0].strip()
            try:
                chunk_size = int(size_str, 16)
            except ValueError:
                return None
            if chunk_size < 0:
                return None
            if chunk_size == 0:
                while True:
                    trailer = self.rfile.readline(256)
                    if not trailer or trailer in (b"\r\n", b"\n"):
                        break
                break
            total += chunk_size
            if total > max_bytes:
                raise OverflowError("Chunked payload exceeds limit")
            data = self.rfile.read(chunk_size)
            if len(data) != chunk_size:
                return None
            chunks.append(data)
            crlf = self.rfile.read(2)
            if crlf not in (b"\r\n", b"\n\r") and not crlf.endswith(b"\n"):
                return None
        return b"".join(chunks)

    def _read_request_body(self) -> Optional[bytes]:
        max_bytes = self.server.config.max_body_bytes
        transfer_encoding = (self.headers.get("Transfer-Encoding") or "").lower()
        content_length_hdr = self.headers.get("Content-Length")

        if "chunked" in transfer_encoding:
            try:
                body = self._read_chunked_body(max_bytes)
            except OverflowError:
                self.close_connection = True
                self._send_error_json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Payload too large.")
                return None
            if body is None:
                self.close_connection = True
                self._send_error_json(HTTPStatus.BAD_REQUEST, "Malformed chunked body.")
                return None
            return body

        if content_length_hdr is None:
            self._send_error_json(HTTPStatus.LENGTH_REQUIRED, "Content-Length header is required.")
            return None

        try:
            content_length = int(content_length_hdr.strip())
        except ValueError:
            self.close_connection = True
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Invalid Content-Length header.")
            return None

        if content_length < 0:
            self.close_connection = True
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Invalid Content-Length header.")
            return None

        if content_length > max_bytes:
            self.close_connection = True
            self._send_error_json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Payload too large.")
            return None

        body = self.rfile.read(content_length)
        if len(body) != content_length:
            self.close_connection = True
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Incomplete request body.")
            return None
        return body

    def _handle_healthz(self, *, head_only: bool) -> None:
        self._send_bytes(
            HTTPStatus.OK,
            b"ok\n",
            "text/plain; charset=utf-8",
            head_only=head_only,
            extra_headers={"Cache-Control": "no-store"},
        )

    def _handle_guestbook_list(self, query: str, *, head_only: bool) -> None:
        params = urllib.parse.parse_qs(query, keep_blank_values=True)
        try:
            limit_raw = params.get("limit", ["20"])[0]
            offset_raw = params.get("offset", ["0"])[0]
            limit = int(limit_raw) if limit_raw != "" else 20
            offset = int(offset_raw) if offset_raw != "" else 0
        except ValueError:
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Invalid pagination parameters.")
            return

        limit = max(1, min(50, limit))
        offset = max(0, offset)
        sort = params.get("sort", ["recent"])[0]
        if sort not in ("recent", "favorites"):
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Invalid sort order.")
            return
        visitor, cookie_headers = self._favorite_visitor()
        entries, total = self.server.store.list_entries(limit=limit, offset=offset, visitor=visitor, sort=sort)
        self._send_json(
            HTTPStatus.OK,
            {
                "entries": entries,
                "total": total,
                "limit": limit,
                "offset": offset,
                "storage_mode": self.server.store.storage_mode,
            },
            head_only=head_only,
            extra_headers=cookie_headers,
        )

    def _turnstile_ok(self, token: object, action: str) -> bool:
        config = self.server.config
        if not config.turnstile_enabled:
            return True
        return self.server.turnstile_verify(config.turnstile_secret_key, token, self._client_ip(), action)

    def _send_turnstile_error(self, code: str, message: str) -> None:
        self._send_json(HTTPStatus.FORBIDDEN, {"error": message, "code": code})

    def _handle_client_config(self, *, head_only: bool) -> None:
        config = self.server.config
        self._send_json(HTTPStatus.OK, {
            "turnstile_site_key": config.turnstile_site_key if config.turnstile_enabled else None,
        }, head_only=head_only)

    def _favorite_visitor(self) -> tuple[str, dict[str, str]]:
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
        except CookieError:
            pass
        morsel = cookies.get("starbook_visitor")
        token = morsel.value if morsel else ""
        headers: dict[str, str] = {}
        if not re.fullmatch(r"[0-9a-f]{64}", token):
            token = secrets.token_hex(32)
            secure = "; Secure" if self.headers.get("X-Forwarded-Proto", "").lower() == "https" else ""
            headers["Set-Cookie"] = (
                f"starbook_visitor={token}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax{secure}"
            )
        # Store only a digest of the random browser identifier, never raw cookies or IPs.
        return hashlib.sha256(token.encode("ascii")).hexdigest(), headers

    def _valid_favorite_target(self, kind: object, post_id: object) -> bool:
        if kind not in ("guestbook", "blog") or not isinstance(post_id, str) or not 1 <= len(post_id) <= 200:
            return False
        if kind == "guestbook":
            return bool(re.fullmatch(r"[1-9][0-9]{0,18}", post_id)) and int(post_id) <= 9223372036854775807
        try:
            index = json.loads((self.server.static_root / "content/blog/index.json").read_text(encoding="utf-8"))
            return any(post.get("id") == post_id for post in index["posts"])
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            return False

    def _handle_favorites(self, query: str = "", *, head_only: bool = False) -> None:
        writing = self.command == "POST"
        if writing:
            origin = self.headers.get("Origin")
            try:
                origin_host = urllib.parse.urlsplit(origin).netloc if origin else None
            except ValueError:
                origin_host = "invalid"
            if self.headers.get("Sec-Fetch-Site") == "cross-site" or (
                origin is not None and origin_host != self.headers.get("Host")
            ):
                self.close_connection = True
                self._send_error_json(HTTPStatus.FORBIDDEN, "Favorites must be changed from this site.")
                return
            if (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower() != "application/json":
                self.close_connection = True
                self._send_error_json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Content-Type must be application/json.")
                return
            raw = self._read_request_body()
            if raw is None:
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                payload = None
            if not isinstance(payload, dict) or type(payload.get("favorited")) is not bool:
                self._send_error_json(HTTPStatus.BAD_REQUEST, "Expected a JSON object with a boolean favorited field.")
                return
            kind, post_id = payload.get("kind"), payload.get("post_id")
        else:
            params = urllib.parse.parse_qs(query, keep_blank_values=True)
            kind, post_id = params.get("kind", [None])[0], params.get("post_id", [None])[0]
            if kind == "blog" and "post_id" not in params:
                visitor, cookie_headers = self._favorite_visitor()
                self._send_json(HTTPStatus.OK, {
                    "favorites": self.server.store.favorite_summaries("blog", visitor),
                }, head_only=head_only, extra_headers=cookie_headers)
                return
        if not self._valid_favorite_target(kind, post_id):
            self._send_error_json(HTTPStatus.NOT_FOUND, "Post not found.")
            return
        if writing:
            allowed, retry_after = self.server.favorite_limiter.check_and_record(self._client_ip())
            if not allowed:
                self._send_json(HTTPStatus.TOO_MANY_REQUESTS, {
                    "error": "Too many favorite requests. Please wait before trying again.",
                }, extra_headers={"Retry-After": str(retry_after)})
                return
            # Require the cookie from a prior read so a failed/retried first write cannot
            # mint another identity and increment twice.
            visitor, cookie_headers = self._favorite_visitor()
            if cookie_headers:
                self._send_json(HTTPStatus.CONFLICT, {
                    "error": "Please enable cookies and refresh before favoriting.",
                }, extra_headers=cookie_headers)
                return
            # One Turnstile pass per anonymous visitor cookie, then favorites stay one click for a day.
            if self.server.config.turnstile_enabled and not self.server.turnstile_visitors.is_verified(visitor):
                token = payload.get("turnstile_token")
                if not token:
                    self._send_turnstile_error("turnstile_required", "Please confirm you are human first.")
                    return
                if not self._turnstile_ok(token, "favorite"):
                    self._send_turnstile_error("turnstile_failed", "Anti-spam check failed. Please try again.")
                    return
                self.server.turnstile_visitors.mark(visitor)
            result = self.server.store.set_favorite(kind, post_id, visitor, payload["favorited"])
        else:
            visitor, cookie_headers = self._favorite_visitor()
            result = self.server.store.favorite_summary(kind, post_id, visitor)
        if result is None:
            self._send_error_json(HTTPStatus.NOT_FOUND, "Post not found.")
            return
        self._send_json(HTTPStatus.OK, result, head_only=head_only, extra_headers=cookie_headers)

    def _handle_visit_create(self) -> None:
        content_type = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if content_type != "application/json":
            self.close_connection = True
            self._send_error_json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Content-Type must be application/json.")
            return
        raw_body = self._read_request_body()
        if raw_body is None:
            return
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Invalid JSON body.")
            return
        if payload != {}:
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Expected an empty JSON object.")
            return
        self._send_json(HTTPStatus.OK, {
            "visits": self.server.store.visit_count(increment=True),
            "storage_mode": self.server.store.storage_mode,
        })

    def _handle_guestbook_create(self) -> None:
        content_type = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if content_type != "application/json":
            self.close_connection = True
            self._send_error_json(
                HTTPStatus.UNSUPPORTED_MEDIA_TYPE,
                "Content-Type must be application/json.",
            )
            return

        raw_body = self._read_request_body()
        if raw_body is None:
            return

        try:
            data = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_error_json(HTTPStatus.BAD_REQUEST, "Invalid JSON body.")
            return

        turnstile_token = data.pop("turnstile_token", None) if isinstance(data, dict) else None

        # Authenticate only from the message prefix, before validation or storage.
        # No client-supplied identity flag or HTTP header grants owner posting.
        owner_authenticated = False
        admin_token = self.server.config.admin_token
        if admin_token and isinstance(data, dict) and isinstance(data.get("message"), str):
            message = data["message"]
            prefix = message[:len(admin_token)]
            remainder = message[len(admin_token):]
            if hmac.compare_digest(
                prefix.encode("utf-8", "surrogatepass"), admin_token.encode("utf-8", "surrogatepass"),
            ) and (
                not remainder or remainder[0].isspace()
            ):
                owner_authenticated = True
                data["message"] = remainder.lstrip()

        try:
            cleaned = validate_guestbook_payload(
                data,
                max_png_bytes=self.server.config.max_png_bytes,
                owner_authenticated=owner_authenticated,
            )
            # Reject misplaced or repeated credentials rather than publishing them.
            if admin_token and any(
                admin_token in value for value in cleaned.values() if isinstance(value, str)
            ):
                raise ValidationError("Invalid submission.")
        except AuthorNameError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {
                "error": str(exc), "code": exc.code, "field": "author",
            })
            return
        except ValidationError as exc:
            self._send_error_json(HTTPStatus.BAD_REQUEST, str(exc))
            return

        # Owner posts are authenticated by the admin token; everyone else passes Turnstile.
        if not owner_authenticated and not self._turnstile_ok(turnstile_token, "guestbook"):
            self._send_turnstile_error("turnstile_failed", "Anti-spam check failed. Please try again.")
            return

        client_ip = self._client_ip()
        allowed, retry_after = self.server.rate_limiter.check_and_record(client_ip)
        if not allowed:
            self._send_json(
                HTTPStatus.TOO_MANY_REQUESTS,
                {
                    "error": "Too many guestbook posts. Please wait before posting again.",
                    "retry_after": retry_after,
                },
                extra_headers={"Retry-After": str(retry_after)},
            )
            return

        entry = self.server.store.create_entry(
            author=cleaned["author"],
            website=cleaned["website"],
            avatar=cleaned["avatar"],
            mood=cleaned["mood"],
            message=cleaned["message"],
            drawing_data_url=cleaned["drawing_data_url"],
        )
        self._send_json(HTTPStatus.CREATED, {"entry": entry})

    def _handle_guestbook_delete(self, entry_id_str: str) -> None:
        if not (entry_id_str.isascii() and entry_id_str.isdigit()):
            self._send_error_json(HTTPStatus.NOT_FOUND, "Entry not found.")
            return
        entry_id = int(entry_id_str)
        if entry_id <= 0 or entry_id > 9223372036854775807:
            self._send_error_json(HTTPStatus.NOT_FOUND, "Entry not found.")
            return

        admin_token = self.server.config.admin_token
        if not admin_token:
            self._send_error_json(HTTPStatus.FORBIDDEN, "Admin deletion is disabled.")
            return

        auth_header = (self.headers.get("Authorization") or "").strip()
        scheme, _, token = auth_header.partition(" ")
        if scheme.lower() != "bearer" or not token or not hmac.compare_digest(token, admin_token):
            self._send_json(
                HTTPStatus.UNAUTHORIZED,
                {"error": "Unauthorized."},
                extra_headers={"WWW-Authenticate": "Bearer"},
            )
            return

        deleted = self.server.store.delete_entry(entry_id)
        if not deleted:
            self._send_error_json(HTTPStatus.NOT_FOUND, "Entry not found.")
            return
        self._send_json(HTTPStatus.OK, {"deleted": True, "id": entry_id})

    def _resolve_static_file(self, raw_path: str) -> tuple[Optional[Path], int]:
        if "\x00" in raw_path:
            return None, HTTPStatus.BAD_REQUEST

        unquoted = urllib.parse.unquote(raw_path)
        if "\x00" in unquoted or "\\" in unquoted:
            return None, HTTPStatus.FORBIDDEN

        normalized = posixpath.normpath(unquoted)
        stripped = unquoted.lstrip("/")
        if not stripped:
            rel_parts: list[str] = ["index.html"]
        else:
            rel_parts = [part for part in stripped.split("/") if part != ""]

        for part in rel_parts:
            if part in (".", "..") or part.startswith("."):
                return None, HTTPStatus.FORBIDDEN

        if ".." in normalized.split("/"):
            return None, HTTPStatus.FORBIDDEN

        static_root = self.server.static_root
        candidate = static_root.joinpath(*rel_parts)
        try:
            resolved = candidate.resolve()
        except OSError:
            return None, HTTPStatus.NOT_FOUND

        try:
            resolved.relative_to(static_root)
        except ValueError:
            return None, HTTPStatus.FORBIDDEN

        if resolved.is_dir():
            index_candidate = (resolved / "index.html").resolve()
            try:
                index_candidate.relative_to(static_root)
            except ValueError:
                return None, HTTPStatus.FORBIDDEN
            if index_candidate.is_file():
                return index_candidate, HTTPStatus.OK
            return None, HTTPStatus.NOT_FOUND

        if not resolved.is_file():
            return None, HTTPStatus.NOT_FOUND

        return resolved, HTTPStatus.OK

    def _handle_static(self, raw_path: str, *, head_only: bool) -> None:
        target, status = self._resolve_static_file(raw_path)
        if target is None:
            self._send_bytes(
                status,
                b"Not Found\n" if status == HTTPStatus.NOT_FOUND else b"Forbidden\n",
                "text/plain; charset=utf-8",
                head_only=head_only,
                extra_headers={"Cache-Control": "no-store"},
            )
            return

        try:
            stat_result = target.stat()
        except OSError:
            self._send_bytes(
                HTTPStatus.NOT_FOUND,
                b"Not Found\n",
                "text/plain; charset=utf-8",
                head_only=head_only,
                extra_headers={"Cache-Control": "no-store"},
            )
            return

        file_size = stat_result.st_size
        etag = f'"{stat_result.st_mtime_ns:x}-{file_size:x}"'
        cache_control = _cache_control_for(target)
        mime_type = _guess_mime_type(target)

        if_none_match = self.headers.get("If-None-Match")
        if if_none_match and _etag_matches(if_none_match, etag):
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self._send_security_headers()
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache_control)
            self.end_headers()
            return

        range_header = self.headers.get("Range")
        if range_header is not None:
            parsed_range = _parse_byte_range(range_header, file_size)
            if parsed_range is None:
                self._send_bytes(
                    HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE,
                    b"",
                    mime_type,
                    head_only=head_only,
                    extra_headers={
                        "Accept-Ranges": "bytes",
                        "Content-Range": f"bytes */{file_size}",
                        "Cache-Control": cache_control,
                        "ETag": etag,
                    },
                )
                return

            start, end = parsed_range
            content_length = end - start + 1
            self.send_response(HTTPStatus.PARTIAL_CONTENT)
            self._send_security_headers()
            self.send_header("Content-Type", mime_type)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
            self.send_header("Content-Length", str(content_length))
            self.send_header("Cache-Control", cache_control)
            self.send_header("ETag", etag)
            self.end_headers()

            if not head_only:
                self._stream_file_range(target, start, content_length)
            return

        self.send_response(HTTPStatus.OK)
        self._send_security_headers()
        self.send_header("Content-Type", mime_type)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(file_size))
        self.send_header("Cache-Control", cache_control)
        self.send_header("ETag", etag)
        self.end_headers()

        if not head_only:
            self._stream_file_range(target, 0, file_size)

    def _stream_file_range(self, target: Path, offset: int, remaining: int) -> None:
        try:
            with target.open("rb") as handle:
                if offset:
                    handle.seek(offset)
                left = remaining
                while left > 0:
                    chunk = handle.read(min(_STREAM_CHUNK_BYTES, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _dispatch_read(self, *, head_only: bool) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        raw_path = parsed.path
        if not self._allow_request(raw_path, head_only=head_only):
            return

        if raw_path == "/healthz":
            self._handle_healthz(head_only=head_only)
            return

        if raw_path == "/api/visits":
            self._send_json(HTTPStatus.OK, {
                "visits": self.server.store.visit_count(),
                "storage_mode": self.server.store.storage_mode,
            }, head_only=head_only)
            return

        if raw_path == "/api/updates":
            self._send_json(HTTPStatus.OK, self.server.desktop_updates, head_only=head_only)
            return

        if raw_path == "/api/gallery" or raw_path.startswith("/api/gallery/media/"):
            try:
                if raw_path == "/api/gallery":
                    self._send_json(HTTPStatus.OK, self.server.zukan_feed.items(), head_only=head_only)
                else:
                    match = re.fullmatch(r"/api/gallery/media/([0-9a-fA-F-]{36})/(preview|thumbnail)", raw_path)
                    if not match:
                        raise LookupError("Picture not found")
                    body, mime = self.server.zukan_feed.image(*match.groups())
                    self.send_response(HTTPStatus.OK)
                    self._send_security_headers()
                    self.send_header("Content-Type", mime)
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "public, max-age=300")
                    self.end_headers()
                    if not head_only:
                        self.wfile.write(body)
            except LookupError:
                self._send_error_json(HTTPStatus.NOT_FOUND, "Picture not found.")
            except Exception:
                logger.warning("Zukan gallery request failed")
                self._send_error_json(HTTPStatus.BAD_GATEWAY, "Zukan is unavailable. Please try again later.")
            return

        if raw_path == "/api/config":
            self._handle_client_config(head_only=head_only)
            return
        if raw_path == "/api/favorites":
            self._handle_favorites(parsed.query, head_only=head_only)
            return

        if raw_path == "/api/guestbook":
            self._handle_guestbook_list(parsed.query, head_only=head_only)
            return

        if raw_path.startswith("/api/"):
            self._send_error_json(HTTPStatus.NOT_FOUND, "Not found.")
            return

        self._handle_static(raw_path, head_only=head_only)

    def do_GET(self) -> None:
        self._dispatch_read(head_only=False)

    def do_HEAD(self) -> None:
        self._dispatch_read(head_only=True)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if not self._allow_request(parsed.path):
            return
        if parsed.path == "/api/favorites":
            self._handle_favorites()
            return
        if parsed.path == "/api/visits":
            self._handle_visit_create()
            return
        if parsed.path == "/api/guestbook":
            self._handle_guestbook_create()
            return
        self._send_error_json(HTTPStatus.NOT_FOUND, "Not found.")

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if not self._allow_request(parsed.path):
            return
        prefix = "/api/guestbook/"
        if parsed.path.startswith(prefix):
            suffix = parsed.path[len(prefix) :]
            if "/" not in suffix and suffix:
                self._handle_guestbook_delete(suffix)
                return
        self._send_error_json(HTTPStatus.NOT_FOUND, "Not found.")

    def do_OPTIONS(self) -> None:
        self._send_bytes(
            HTTPStatus.NO_CONTENT,
            b"",
            "text/plain; charset=utf-8",
            head_only=True,
            extra_headers={"Allow": "GET, HEAD, POST, DELETE, OPTIONS"},
        )


def create_server(config: Config) -> tuple[GuestbookHTTPServer, GuestbookStore]:
    """Create a configured HTTP server instance and its backing SQLite store."""
    store = GuestbookStore(config.db_path)
    rate_limiter = InMemoryRateLimiter(
        window_seconds=config.rate_limit_window_seconds,
        max_posts=config.rate_limit_max_posts,
        cooldown_seconds=config.rate_limit_cooldown_seconds,
        salt=config.rate_limit_salt,
    )
    server = GuestbookHTTPServer(
        (config.host, config.port),
        GuestbookRequestHandler,
        config=config,
        store=store,
        rate_limiter=rate_limiter,
    )
    return server, store
