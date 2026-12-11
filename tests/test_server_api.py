"""Integration and unit tests for the starsbit.moe HTTP server."""

from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
import sqlite3
import struct
import tempfile
import threading
import unittest
import urllib.robotparser
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path
from typing import Any, Optional

from server.app import create_server
from server.config import Config
from server.db import GuestbookStore
from server.rate_limit import InMemoryRateLimiter
from server.validation import AuthorNameError, validate_guestbook_payload


def _make_png_bytes(width: int = 2, height: int = 2) -> bytes:
    """Build a minimal valid PNG header+IHDR payload of the requested dimensions."""
    ihdr_data = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    ihdr_len = struct.pack(">I", len(ihdr_data))
    ihdr_crc = b"\x00\x00\x00\x00"
    iend = b"\x00\x00\x00\x00IEND\xaeB`\x82"
    return b"\x89PNG\r\n\x1a\n" + ihdr_len + b"IHDR" + ihdr_data + ihdr_crc + iend


def _make_png_data_url(width: int = 2, height: int = 2) -> str:
    return "data:image/png;base64," + base64.b64encode(_make_png_bytes(width, height)).decode("ascii")


class ServerTestHarness:
    """Spin up an isolated server instance on an ephemeral localhost port."""

    def __init__(
        self,
        static_dir: Path,
        data_dir: Path,
        *,
        db_path: Optional[Path] = None,
        admin_token: str = "test-admin-secret",
        rate_limit_cooldown_seconds: int = 10,
        rate_limit_max_posts: int = 5,
        max_body_bytes: int = Config.max_body_bytes,
        request_limit_per_minute: int = 600,
        turnstile_secret_key: str = "",
    ) -> None:
        self.config = Config(
            host="127.0.0.1",
            port=0,
            static_dir=static_dir,
            data_dir=data_dir,
            db_path=db_path or (data_dir / "guestbook.db"),
            admin_token=admin_token,
            rate_limit_salt="test-salt",
            max_body_bytes=max_body_bytes,
            request_limit_per_minute=request_limit_per_minute,
            rate_limit_cooldown_seconds=rate_limit_cooldown_seconds,
            rate_limit_max_posts=rate_limit_max_posts,
            turnstile_site_key="test-site-key" if turnstile_secret_key else "",
            turnstile_secret_key=turnstile_secret_key,
        )
        self.server, self.store = create_server(self.config)
        self.port = int(self.server.server_address[1])
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def request(
        self,
        method: str,
        path: str,
        *,
        body: Optional[bytes] = None,
        headers: Optional[dict[str, str]] = None,
    ) -> tuple[int, dict[str, str], bytes]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, path, body=body, headers=headers or {})
            resp = conn.getresponse()
            resp_body = resp.read()
            resp_headers = {k.lower(): v for k, v in resp.getheaders()}
            return resp.status, resp_headers, resp_body
        finally:
            conn.close()

    def post_json(
        self,
        path: str,
        payload: Any,
        *,
        headers: Optional[dict[str, str]] = None,
    ) -> tuple[int, dict[str, str], dict[str, Any]]:
        merged = {"Content-Type": "application/json"}
        if headers:
            merged.update(headers)
        raw = json.dumps(payload).encode("utf-8")
        status, resp_headers, resp_body = self.request("POST", path, body=raw, headers=merged)
        parsed = json.loads(resp_body.decode("utf-8")) if resp_body else {}
        return status, resp_headers, parsed

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.store.close()
        self.thread.join(timeout=3)


class TestServerAPI(unittest.TestCase):
    """Comprehensive tests for static serving, security headers, and guestbook API."""

    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.static_dir = self.root / "site"
        self.data_dir = self.root / "data"
        self.static_dir.mkdir(parents=True)
        self.data_dir.mkdir(parents=True)

        (self.static_dir / "index.html").write_text("<html><body>home</body></html>", encoding="utf-8")
        (self.static_dir / "app.js").write_text("console.log('hi');", encoding="utf-8")
        (self.static_dir / "style.css").write_text("body { color: #000; }", encoding="utf-8")
        (self.static_dir / ".secret").write_text("hidden", encoding="utf-8")
        sub = self.static_dir / "sub"
        sub.mkdir()
        (sub / ".env").write_text("TOKEN=nope", encoding="utf-8")
        audio_dir = self.static_dir / "audio"
        audio_dir.mkdir()
        (audio_dir / "track.mp3").write_bytes(b"0123456789ABCDEF")
        fonts_dir = self.static_dir / "fonts"
        fonts_dir.mkdir()
        (fonts_dir / "tahoma.ttf").write_bytes(b"\x00\x01\x00\x00FONT")
        (self.root / "outside.txt").write_text("outside", encoding="utf-8")

        self.harness = ServerTestHarness(self.static_dir, self.data_dir)

    def tearDown(self) -> None:
        self.harness.close()
        self.tmp.cleanup()

    def test_healthz_and_static_routes(self) -> None:
        for path in ("/healthz", "/", "/index.html"):
            status, headers, body = self.harness.request("GET", path)
            self.assertEqual(status, 200, msg=f"Unexpected status for {path}")
            self.assertEqual(headers.get("server"), "pc-starsbit")
            self.assertEqual(headers.get("x-content-type-options"), "nosniff")
            self.assertEqual(headers.get("x-frame-options"), "SAMEORIGIN")
            self.assertEqual(headers.get("referrer-policy"), "strict-origin-when-cross-origin")
            self.assertIn("default-src 'self'", headers.get("content-security-policy", ""))
            if path == "/healthz":
                self.assertEqual(body, b"ok\n")
                self.assertEqual(headers.get("content-type"), "text/plain; charset=utf-8")

        head_status, head_headers, head_body = self.harness.request("HEAD", "/healthz")
        self.assertEqual(head_status, 200)
        self.assertEqual(head_body, b"")
        self.assertEqual(head_headers.get("content-length"), "3")

    def test_static_traversal_dotfiles_and_404(self) -> None:
        for bad_path in (
            "/../outside.txt",
            "/%2e%2e/outside.txt",
            "/sub/../../outside.txt",
            "/.secret",
            "/sub/.env",
            "/%2esecret",
        ):
            status, _, _ = self.harness.request("GET", bad_path)
            self.assertIn(status, (403, 404), msg=f"Path {bad_path} should be blocked")

        status, _, _ = self.harness.request("GET", "/sub/")
        self.assertEqual(status, 404)

        status, _, _ = self.harness.request("GET", "/does-not-exist.html")
        self.assertEqual(status, 404)

    def test_etag_cache_control_and_mime_types(self) -> None:
        status, headers, _ = self.harness.request("GET", "/app.js")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("content-type"), "application/javascript; charset=utf-8")
        self.assertEqual(headers.get("cache-control"), "no-cache")
        etag = headers.get("etag")
        self.assertIsNotNone(etag)

        status_304, _, body_304 = self.harness.request(
            "GET",
            "/app.js",
            headers={"If-None-Match": etag or ""},
        )
        self.assertEqual(status_304, 304)
        self.assertEqual(body_304, b"")

        status_mp3, mp3_headers, _ = self.harness.request("HEAD", "/audio/track.mp3")
        self.assertEqual(status_mp3, 200)
        self.assertEqual(mp3_headers.get("content-type"), "audio/mpeg")
        self.assertEqual(mp3_headers.get("cache-control"), "public, max-age=86400")
        self.assertEqual(mp3_headers.get("accept-ranges"), "bytes")

        status_ttf, ttf_headers, _ = self.harness.request("GET", "/fonts/tahoma.ttf")
        self.assertEqual(status_ttf, 200)
        self.assertEqual(ttf_headers.get("content-type"), "font/ttf")
        self.assertEqual(ttf_headers.get("cache-control"), "public, max-age=86400")

    def test_byte_range_audio_serving(self) -> None:
        status, headers, body = self.harness.request(
            "GET",
            "/audio/track.mp3",
            headers={"Range": "bytes=4-9"},
        )
        self.assertEqual(status, 206)
        self.assertEqual(body, b"456789")
        self.assertEqual(headers.get("content-range"), "bytes 4-9/16")
        self.assertEqual(headers.get("content-length"), "6")
        self.assertEqual(headers.get("accept-ranges"), "bytes")

        status_suffix, suffix_headers, suffix_body = self.harness.request(
            "GET",
            "/audio/track.mp3",
            headers={"Range": "bytes=-4"},
        )
        self.assertEqual(status_suffix, 206)
        self.assertEqual(suffix_body, b"CDEF")
        self.assertEqual(suffix_headers.get("content-range"), "bytes 12-15/16")

        status_bad, bad_headers, _ = self.harness.request(
            "GET",
            "/audio/track.mp3",
            headers={"Range": "bytes=999-1000"},
        )
        self.assertEqual(status_bad, 416)
        self.assertEqual(bad_headers.get("content-range"), "bytes */16")

    def test_robots_sitemap_and_training_crawler_filter(self) -> None:
        source = Path(__file__).resolve().parent.parent / "site"
        for name in ("robots.txt", "sitemap.xml"):
            (self.static_dir / name).write_bytes((source / name).read_bytes())

        status, headers, body = self.harness.request("GET", "/robots.txt", headers={"User-Agent": "GPTBot/1.0"})
        self.assertEqual(status, 200)
        self.assertTrue(headers["content-type"].startswith("text/plain"))
        robots = urllib.robotparser.RobotFileParser()
        robots.parse(body.decode().splitlines())
        for crawler in ("Googlebot", "bingbot", "OAI-SearchBot", "Claude-SearchBot"):
            self.assertTrue(robots.can_fetch(crawler, "/"))
            self.assertTrue(robots.can_fetch(crawler, "/js/main.js"))
            self.assertFalse(robots.can_fetch(crawler, "/api/guestbook"))
            status, _, _ = self.harness.request("GET", "/", headers={"User-Agent": crawler})
            self.assertEqual(status, 200)
        for crawler in ("GPTBot", "ClaudeBot", "CCBot", "Bytespider", "meta-externalagent", "Google-Extended", "Applebot-Extended"):
            self.assertFalse(robots.can_fetch(crawler, "/"))
        for crawler in ("GPTBot/1.0", "Mozilla/5.0 (compatible; ClaudeBot/1.0)", "ccbot/2.0", "Bytespider", "meta-externalagent/1.0"):
            status, _, _ = self.harness.request("GET", "/", headers={"User-Agent": crawler})
            self.assertEqual(status, 403)
        status, _, body = self.harness.request("HEAD", "/", headers={"User-Agent": "GPTBot/1.0"})
        self.assertEqual(status, 403)
        self.assertEqual(body, b"")
        status, _, _ = self.harness.post_json("/api/visits", {}, headers={"User-Agent": "GPTBot/1.0"})
        self.assertEqual(status, 403)
        status, headers, body = self.harness.request("GET", "/api/visits")
        self.assertEqual(json.loads(body)["visits"], 0)
        self.assertEqual(headers.get("x-robots-tag"), "noindex, nofollow")

        status, headers, body = self.harness.request("GET", "/sitemap.xml")
        self.assertEqual(status, 200)
        self.assertEqual(headers["content-type"], "application/xml; charset=utf-8")
        self.assertEqual(headers["cache-control"], "no-cache")
        root = ET.fromstring(body)
        urls = [node.text for node in root.findall("{http://www.sitemaps.org/schemas/sitemap/0.9}url/{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
        self.assertEqual(urls, ["https://starsbit.moe/"])
        self.assertEqual(robots.site_maps(), ["https://starsbit.moe/sitemap.xml"])
        status, _, body = self.harness.request("HEAD", "/sitemap.xml")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")

    def test_origin_request_limit_uses_cloudflare_client_ip(self) -> None:
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, request_limit_per_minute=2)
        client = {"CF-Connecting-IP": "198.51.100.91"}
        self.assertEqual(self.harness.request("GET", "/", headers=client)[0], 200)
        self.assertEqual(self.harness.post_json("/api/visits", {}, headers=client)[0], 200)
        status, headers, _ = self.harness.post_json("/api/visits", {}, headers=client)
        self.assertEqual(status, 429)
        self.assertGreater(int(headers["retry-after"]), 0)
        status, _, body = self.harness.request("HEAD", "/", headers=client)
        self.assertEqual(status, 429)
        self.assertEqual(body, b"")
        self.assertEqual(self.harness.request("GET", "/healthz", headers=client)[0], 200)
        status, _, body = self.harness.request("GET", "/api/visits", headers={"CF-Connecting-IP": "198.51.100.92"})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["visits"], 1)

    def test_visit_counter_reads_increments_concurrency_and_persistence(self) -> None:
        status, headers, body = self.harness.request("GET", "/api/visits")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("cache-control"), "no-store")
        self.assertEqual(json.loads(body)["visits"], 0)
        status, _, head_body = self.harness.request("HEAD", "/api/visits")
        self.assertEqual(status, 200)
        self.assertEqual(head_body, b"")

        for payload in ({"visits": 9999}, [], None):
            status, _, _ = self.harness.post_json("/api/visits", payload)
            self.assertEqual(status, 400)
        status, _, body = self.harness.request("GET", "/api/visits")
        self.assertEqual(json.loads(body)["visits"], 0)

        status, _, data = self.harness.post_json("/api/visits", {})
        self.assertEqual(status, 200)
        self.assertEqual(data["visits"], 1)

        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.harness.post_json("/api/visits", {}), range(12)))
        self.assertTrue(all(result[0] == 200 for result in results))
        self.assertEqual(sorted(result[2]["visits"] for result in results), list(range(2, 14)))

        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir)
        status, _, body = self.harness.request("GET", "/api/visits")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["visits"], 13)

    def test_author_name_normalization_and_non_reserved_names(self) -> None:
        owner_variants = [
            "stars", "StarsBit", " STARS ", "s.t.a.r.s.b.i.t", "stars_bit123",
            "ｓｔａｒｓｂｉｔ", "sta\u200brsbit", "stársbit", "st4rsb1t", "ѕtаrsbіt",
        ]
        staff_variants = [
            "admin", " ROOT ", "Administrator", "mod", "moderator", "staff",
            "support", "system", "webmaster", "sysadmin", "superuser", "official",
            "ＡＤＭＩＮ", "a.d.m.i.n", "ad\u200dmin", "r00t", "admin42",
        ]
        for names, code in ((owner_variants, "author_reserved"), (staff_variants, "author_forbidden")):
            for name in names:
                with self.subTest(name=name):
                    with self.assertRaises(AuthorNameError) as raised:
                        validate_guestbook_payload({"author": name, "message": "Hello"})
                    self.assertEqual(raised.exception.code, code)
        for name in ("Alice", "RootBeer", "Modern Art", "Stargazer", "星の旅人", "София"):
            with self.subTest(name=name):
                result = validate_guestbook_payload({"author": name, "message": "Hello"})
                self.assertEqual(result["author"], name)

    def test_reserved_names_return_field_errors_without_spending_post_quota(self) -> None:
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, rate_limit_max_posts=1)
        headers = {
            "CF-Connecting-IP": "198.51.100.70",
            "Authorization": "Bearer test-admin-secret",
            "Cf-Access-Authenticated-User-Email": "stars@example.com",
        }
        for name, code in (("stars", "author_reserved"), ("STARSBIT", "author_reserved"), ("admin", "author_forbidden"), ("r00t", "author_forbidden")):
            status, _, data = self.harness.post_json(
                "/api/guestbook",
                {"author": name, "message": "Hello", "is_owner": True},
                headers=headers,
            )
            self.assertEqual(status, 400)
            self.assertEqual(data["field"], "author")
            self.assertEqual(data["code"], code)
            self.assertIn("choose another name", data["error"])
        _, _, body = self.harness.request("GET", "/api/guestbook")
        self.assertEqual(json.loads(body)["total"], 0)
        status, _, data = self.harness.post_json(
            "/api/guestbook", {"author": "Visitor", "message": "Hello"}, headers=headers,
        )
        self.assertEqual(status, 201)
        self.assertEqual(data["entry"]["author"], "Visitor")

    def test_owner_message_prefix_is_stripped_before_response_and_persistence(self) -> None:
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, rate_limit_cooldown_seconds=0)
        token = self.harness.config.admin_token
        with self.assertLogs("server.app", level="INFO") as logs:
            for separator in (" ", "\n", "\r\n", "\t"):
                status, _, data = self.harness.post_json("/api/guestbook", {
                    "author": "stars", "message": token + separator + "Hello from me!",
                })
                self.assertEqual(status, 201)
                self.assertEqual(data["entry"]["author"], "starsbit")
                self.assertEqual(data["entry"]["message"], "Hello from me!")
                self.assertNotIn(token, json.dumps(data))
        self.assertNotIn(token, "\n".join(logs.output))
        self.harness.close()
        for path in self.data_dir.iterdir():
            if path.is_file():
                self.assertNotIn(token.encode(), path.read_bytes())
        self.harness = ServerTestHarness(self.static_dir, self.data_dir)
        _, _, body = self.harness.request("GET", "/api/guestbook")
        entries = json.loads(body)["entries"]
        self.assertEqual(len(entries), 4)
        self.assertTrue(all(entry["author"] == "starsbit" for entry in entries))
        self.assertNotIn(token.encode(), body)

    def test_owner_prefix_retains_message_and_drawing_validation(self) -> None:
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, rate_limit_cooldown_seconds=0)
        token = self.harness.config.admin_token
        for message in (token, token + " " + "x" * 501):
            status, _, data = self.harness.post_json("/api/guestbook", {
                "author": "stars", "message": message,
            })
            self.assertEqual(status, 400)
            self.assertNotIn(token, json.dumps(data))
        status, _, data = self.harness.post_json("/api/guestbook", {
            "author": "Visitor", "message": token + " " + "x" * 500,
        })
        self.assertEqual(status, 201)
        self.assertEqual(data["entry"]["author"], "starsbit")
        self.assertEqual(data["entry"]["message"], "x" * 500)
        status, _, data = self.harness.post_json("/api/guestbook", {
            "author": "starsbit", "message": token,
            "drawing_data_url": _make_png_data_url(),
        })
        self.assertEqual(status, 201)
        self.assertEqual(data["entry"]["message"], "")

    def test_misplaced_or_repeated_admin_token_is_never_published(self) -> None:
        token = self.harness.config.admin_token
        for fields in (
            {"message": "Hello " + token},
            {"message": token + "suffix hello"},
            {"message": token + " Hello " + token},
            {"message": "Hello", "author": token},
            {"message": "Hello", "website": "https://example.com/" + token},
        ):
            status, _, data = self.harness.post_json("/api/guestbook", {
                "author": "Visitor", **fields,
            })
            self.assertEqual(status, 400)
            self.assertNotIn(token, json.dumps(data))
        _, _, body = self.harness.request("GET", "/api/guestbook")
        self.assertEqual(json.loads(body)["total"], 0)

    def test_wrong_or_disabled_prefix_cannot_post_as_owner(self) -> None:
        for message in ("wrong-token Hello", "TEST-ADMIN-SECRET Hello", "\ud800 Hello"):
            status, _, data = self.harness.post_json("/api/guestbook", {
                "author": "stars", "message": message, "owner_authenticated": True,
            })
            self.assertEqual(status, 400)
            self.assertEqual(data["code"], "author_reserved")
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, admin_token="")
        status, _, data = self.harness.post_json("/api/guestbook", {
            "author": "stars", "message": "test-admin-secret Hello",
        })
        self.assertEqual(status, 400)
        self.assertEqual(data["code"], "author_reserved")

    def test_guestbook_country_detection_and_persistence(self) -> None:
        cases = [(" de ", "DE"), ("US", "US"), ("XX", None), ("T1", None),
                 ("ZZ", None), ("../de", None), ("", None)]
        for index, (header, expected) in enumerate(cases):
            with self.subTest(header=header):
                status, _, data = self.harness.post_json(
                    "/api/guestbook",
                    {"author": "Visitor", "message": "Hello", "country_code": "FR"},
                    headers={"CF-IPCountry": header, "CF-Connecting-IP": f"198.51.100.{index + 1}"},
                )
                self.assertEqual(status, 201)
                self.assertEqual(data["entry"]["country_code"], expected)
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir)
        _, _, raw = self.harness.request("GET", "/api/guestbook")
        self.assertEqual([e["country_code"] for e in json.loads(raw)["entries"]],
                         [expected for _, expected in reversed(cases)])

    def test_guestbook_country_migrates_existing_database(self) -> None:
        path = self.data_dir / "legacy.db"
        with sqlite3.connect(path) as conn:
            conn.execute("""CREATE TABLE guestbook_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL, website TEXT,
                avatar TEXT NOT NULL, mood TEXT NOT NULL, message TEXT NOT NULL,
                drawing_data_url TEXT, created_at TEXT NOT NULL)""")
            conn.execute("""INSERT INTO guestbook_entries VALUES
                (1, 'Old visitor', NULL, 'duck', 'happy', 'Hello', NULL, '2026-12-01T00:00:00Z')""")
        # Reopening also verifies migration is idempotent.
        for _ in range(2):
            store = GuestbookStore(path)
            try:
                entries, total = store.list_entries()
                self.assertEqual(total, 1)
                self.assertEqual(entries[0]["message"], "Hello")
                self.assertIsNone(entries[0]["country_code"])
            finally:
                store.close()

    def test_guestbook_hidden_country_is_not_stored(self) -> None:
        status, _, data = self.harness.post_json(
            "/api/guestbook",
            {"author": "Private visitor", "message": "Hello", "hide_country": True},
            headers={"CF-IPCountry": "DE"},
        )
        self.assertEqual(status, 201)
        self.assertIsNone(data["entry"]["country_code"])
        entries, _ = self.harness.store.list_entries()
        self.assertIsNone(entries[0]["country_code"])

    def test_guestbook_country_privacy_migration_runs_once(self) -> None:
        path = self.data_dir / "before-privacy.db"
        store = GuestbookStore(path)
        entry = store.create_entry(author="Visitor", website=None, avatar="duck", mood="happy",
                                   message="Hello", drawing_data_url=None, country_code="DE")
        store.close()
        # Simulate the country-aware schema before the privacy option was added.
        with sqlite3.connect(path) as conn:
            conn.execute("PRAGMA user_version = 0")
        store = GuestbookStore(path)
        self.assertIsNone(store.list_entries()[0][0]["country_code"])
        store.create_entry(author="New visitor", website=None, avatar="duck", mood="happy",
                           message="Hello", drawing_data_url=None, country_code="JP")
        store.close()
        store = GuestbookStore(path)
        try:
            entries, _ = store.list_entries()
            self.assertEqual(entries[0]["country_code"], "JP")
            self.assertEqual(entries[1]["id"], entry["id"])
            self.assertIsNone(entries[1]["country_code"])
        finally:
            store.close()

    def test_guestbook_crud_pagination_and_persistence(self) -> None:
        status, headers, raw = self.harness.request("GET", "/api/guestbook")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("cache-control"), "no-store")
        data = json.loads(raw.decode("utf-8"))
        self.assertEqual(data["entries"], [])
        self.assertEqual(data["total"], 0)
        self.assertEqual(data["storage_mode"], "persistent")

        # 1. Text-only entry
        s1, _, r1 = self.harness.post_json(
            "/api/guestbook",
            {
                "author": "Alice",
                "website": "https://example.com",
                "avatar": "cat",
                "mood": "anxious",
                "message": "Hello\r\nworld!",
            },
            headers={"CF-Connecting-IP": "198.51.100.1"},
        )
        self.assertEqual(s1, 201)
        self.assertEqual(r1["entry"]["author"], "Alice")
        self.assertEqual(r1["entry"]["mood"], "anxious")
        self.assertEqual(r1["entry"]["message"], "Hello\nworld!")
        self.assertIsNone(r1["entry"]["drawing_data_url"])

        # 2. Text + PNG doodle from another IP
        png_url = _make_png_data_url(32, 24)
        s2, _, r2 = self.harness.post_json(
            "/api/guestbook",
            {
                "author": "Bob",
                "avatar": "astronaut",
                "mood": "excited",
                "message": "Nice desktop!",
                "drawing_data_url": png_url,
            },
            headers={"CF-Connecting-IP": "198.51.100.2"},
        )
        self.assertEqual(s2, 201)
        self.assertEqual(r2["entry"]["mood"], "excited")
        self.assertEqual(r2["entry"]["drawing_data_url"], png_url)

        # 3. Doodle-only entry (empty message allowed when drawing present)
        s3, _, r3 = self.harness.post_json(
            "/api/guestbook",
            {
                "author": "Doodler",
                "drawing_data_url": png_url,
            },
            headers={"CF-Connecting-IP": "198.51.100.3"},
        )
        self.assertEqual(s3, 201)
        self.assertEqual(r3["entry"]["message"], "")
        self.assertEqual(r3["entry"]["avatar"], "duck")
        self.assertEqual(r3["entry"]["mood"], "happy")

        # Pagination: newest first (Doodler, Bob, Alice)
        _, _, page1_raw = self.harness.request("GET", "/api/guestbook?limit=2&offset=0")
        page1 = json.loads(page1_raw.decode("utf-8"))
        self.assertEqual(page1["total"], 3)
        self.assertEqual([e["author"] for e in page1["entries"]], ["Doodler", "Bob"])

        _, _, page2_raw = self.harness.request("GET", "/api/guestbook?limit=2&offset=2")
        page2 = json.loads(page2_raw.decode("utf-8"))
        self.assertEqual([e["author"] for e in page2["entries"]], ["Alice"])

        # Persistence across server restart
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir)
        status_after, _, raw_after = self.harness.request("GET", "/api/guestbook")
        self.assertEqual(status_after, 200)
        after = json.loads(raw_after.decode("utf-8"))
        self.assertEqual(after["total"], 3)
        self.assertEqual([e["author"] for e in after["entries"]], ["Doodler", "Bob", "Alice"])

    def test_full_resolution_drawing_preserved(self) -> None:
        # A valid PNG at Paint's maximum dimensions, larger than both old caps.
        width, height = 1600, 1200

        def chunk(kind: bytes, data: bytes) -> bytes:
            return (struct.pack(">I", len(data)) + kind + data
                    + struct.pack(">I", zlib.crc32(kind + data)))

        pixels = b"".join(b"\x00" + os.urandom(width * 4) for _ in range(height))
        png = (b"\x89PNG\r\n\x1a\n"
               + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
               + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))
        self.assertGreater(len(png), 131072)
        png_url = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
        status, _, response = self.harness.post_json(
            "/api/guestbook", {"author": "Artist", "drawing_data_url": png_url},
        )
        self.assertEqual(status, 201)
        self.assertEqual(response["entry"]["drawing_data_url"], png_url)
        status, _, raw = self.harness.request("GET", "/api/guestbook")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw)["entries"][0]["drawing_data_url"], png_url)

    def test_validation_rejections_and_size_limits(self) -> None:
        cases: list[tuple[str, dict[str, Any]]] = [
            ("hide country must be boolean", {"author": "Ada", "message": "hi", "hide_country": "false"}),
            ("missing author", {"message": "hi"}),
            ("author too long", {"author": "a" * 33, "message": "hi"}),
            ("message too long", {"author": "Ada", "message": "x" * 501}),
            ("empty message without drawing", {"author": "Ada", "message": "   "}),
            ("javascript website", {"author": "Ada", "message": "hi", "website": "javascript:alert(1)"}),
            ("invalid avatar", {"author": "Ada", "message": "hi", "avatar": "dragon"}),
            ("invalid mood", {"author": "Ada", "message": "hi", "mood": "unknown-mood"}),
            ("honeypot filled", {"author": "Ada", "message": "hi", "hp": "bot-filled"}),
            (
                "forged non-png bytes",
                {
                    "author": "Ada",
                    "drawing_data_url": "data:image/png;base64," + base64.b64encode(b"NOT_A_PNG_AT_ALL_12345678").decode("ascii"),
                },
            ),
            (
                "oversized png dimensions",
                {
                    "author": "Ada",
                    "drawing_data_url": _make_png_data_url(1601, 1200),
                },
            ),
        ]

        for label, payload in cases:
            status, _, body = self.harness.post_json("/api/guestbook", payload)
            self.assertEqual(status, 400, msg=f"Expected 400 for {label}, got {status}: {body}")

        # Exercise the request cap with a small configured limit.
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, max_body_bytes=196608)

        # Bad content-type
        bad_ct_status, _, _ = self.harness.request(
            "POST",
            "/api/guestbook",
            body=b'{"author":"Ada","message":"hi"}',
            headers={"Content-Type": "text/plain"},
        )
        self.assertEqual(bad_ct_status, 415)

        # Oversized payload (> max_body_bytes) -> 413 before reading
        oversized = json.dumps({"author": "Ada", "message": "x" * 200000}).encode("utf-8")
        oversized_status, _, _ = self.harness.request(
            "POST",
            "/api/guestbook",
            body=oversized,
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(oversized_status, 413)

    def _favorite_blog(self) -> tuple[str, str]:
        blog_dir = self.static_dir / "content/blog"
        blog_dir.mkdir(parents=True, exist_ok=True)
        (blog_dir / "index.json").write_text(json.dumps({"posts": [{"id": "hello"}]}))
        path = "/api/favorites?kind=blog&post_id=hello"
        status, headers, raw = self.harness.request("GET", path)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw), {"favorite_count": 0, "favorited": False})
        self.assertIn("HttpOnly", headers["set-cookie"])
        self.assertIn("SameSite=Lax", headers["set-cookie"])
        self.assertEqual(headers["cache-control"], "no-store")
        return path, headers["set-cookie"].split(";", 1)[0]

    def test_public_favorites_idempotence_concurrency_and_persistence(self) -> None:
        path, cookie = self._favorite_blog()
        payload = {"kind": "blog", "post_id": "hello", "favorited": True}
        headers = {"Cookie": cookie}
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.harness.post_json(
                "/api/favorites", payload, headers=headers,
            ), range(12)))
        self.assertTrue(all(result[0] == 200 and result[2] == {
            "favorite_count": 1, "favorited": True,
        } for result in results))
        _, other_headers, other_raw = self.harness.request("GET", path)
        self.assertEqual(json.loads(other_raw), {"favorite_count": 1, "favorited": False})
        other_cookie = other_headers["set-cookie"].split(";", 1)[0]
        _, _, data = self.harness.post_json("/api/favorites", payload, headers={"Cookie": other_cookie})
        self.assertEqual(data, {"favorite_count": 2, "favorited": True})
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir)
        status, _, raw = self.harness.request("GET", path, headers=headers)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw), {"favorite_count": 2, "favorited": True})
        payload["favorited"] = False
        for _ in range(2):
            status, _, data = self.harness.post_json("/api/favorites", payload, headers=headers)
            self.assertEqual(status, 200)
            self.assertEqual(data, {"favorite_count": 1, "favorited": False})

    def test_guestbook_sorting_before_pagination(self) -> None:
        entries = [self.harness.store.create_entry(
            author=f"Visitor {i}", website=None, avatar="duck", mood="happy",
            message="Hello", drawing_data_url=None,
        ) for i in range(12)]
        for index, visitors in [(0, ["a", "b"]), (1, ["a"]), (2, ["a"])]:
            for visitor in visitors:
                self.harness.store.set_favorite("guestbook", str(entries[index]["id"]), visitor, True)

        def ids(query: str) -> list[int]:
            status, _, raw = self.harness.request("GET", f"/api/guestbook?{query}")
            self.assertEqual(status, 200)
            return [entry["id"] for entry in json.loads(raw)["entries"]]

        self.assertEqual(ids("limit=2"), [entries[11]["id"], entries[10]["id"]])
        self.assertEqual(ids("sort=recent&limit=2"), [entries[11]["id"], entries[10]["id"]])
        self.assertEqual(ids("sort=favorites&limit=2"), [entries[0]["id"], entries[2]["id"]])
        self.assertEqual(ids("sort=favorites&limit=2&offset=2"), [entries[1]["id"], entries[11]["id"]])
        self.assertEqual(self.harness.request("GET", "/api/guestbook?sort=invalid")[0], 400)
        self.harness.store.set_favorite("guestbook", str(entries[0]["id"]), "a", False)
        self.harness.store.set_favorite("guestbook", str(entries[0]["id"]), "b", False)
        self.assertEqual(ids("sort=favorites&limit=2"), [entries[2]["id"], entries[1]["id"]])

    def test_drawing_wall_threshold_pagination_and_removals(self) -> None:
        entries = [self.harness.store.create_entry(
            author=f"Artist {i}", website=None, avatar="duck", mood="happy",
            message="My drawing", drawing_data_url=_make_png_data_url() if i < 4 else None,
        ) for i in range(5)]
        # Zero, one, two, and three likes; popular text posts never qualify.
        for index, count in [(1, 1), (2, 2), (3, 3), (4, 4)]:
            for visitor in range(count):
                self.harness.store.set_favorite("guestbook", str(entries[index]["id"]), str(visitor), True)

        def wall(query: str = "") -> dict:
            status, headers, raw = self.harness.request("GET", f"/api/drawings?{query}")
            self.assertEqual(status, 200)
            self.assertIn("no-store", headers["cache-control"])
            return json.loads(raw)

        data = wall("limit=1")
        self.assertEqual(data["total"], 2)
        self.assertEqual(data["entries"][0]["id"], entries[3]["id"])
        self.assertEqual(data["entries"][0]["favorite_count"], 3)
        self.assertEqual(wall("limit=1&offset=1")["entries"][0]["id"], entries[2]["id"])
        self.assertEqual(wall("offset=2")["entries"], [])
        self.assertEqual(self.harness.request("GET", "/api/drawings?limit=invalid")[0], 400)
        self.assertEqual(self.harness.request("HEAD", "/api/drawings")[2], b"")
        self.harness.store.set_favorite("guestbook", str(entries[2]["id"]), "0", False)
        self.assertEqual(wall()["total"], 1)
        self.harness.store.set_favorite("guestbook", str(entries[1]["id"]), "new", True)
        self.assertEqual(wall()["total"], 2)
        self.harness.store.delete_entry(entries[3]["id"])
        self.assertEqual([entry["id"] for entry in wall()["entries"]], [entries[1]["id"]])

    def test_blog_favorite_summaries(self) -> None:
        _, cookie = self._favorite_blog()
        path = "/api/favorites?kind=blog"
        status, _, raw = self.harness.request("GET", path, headers={"Cookie": cookie})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw), {"favorites": {}})
        self.harness.post_json("/api/favorites", {
            "kind": "blog", "post_id": "hello", "favorited": True,
        }, headers={"Cookie": cookie})
        _, _, raw = self.harness.request("GET", path, headers={"Cookie": cookie})
        self.assertEqual(json.loads(raw)["favorites"]["hello"], {"favorite_count": 1, "favorited": True})
        _, _, raw = self.harness.request("GET", path)
        self.assertEqual(json.loads(raw)["favorites"]["hello"], {"favorite_count": 1, "favorited": False})

    def test_guestbook_favorites_listing_and_deletion(self) -> None:
        _, _, data = self.harness.post_json("/api/guestbook", {"author": "Visitor", "message": "Hello"})
        entry_id = str(data["entry"]["id"])
        _, headers, raw = self.harness.request("GET", "/api/guestbook")
        cookie = headers["set-cookie"].split(";", 1)[0]
        self.assertEqual(json.loads(raw)["entries"][0]["favorite_count"], 0)
        payload = {"kind": "guestbook", "post_id": entry_id, "favorited": True}
        status, _, data = self.harness.post_json("/api/favorites", payload, headers={"Cookie": cookie})
        self.assertEqual(status, 200)
        self.assertEqual(data, {"favorite_count": 1, "favorited": True})
        _, _, raw = self.harness.request("GET", "/api/guestbook", headers={"Cookie": cookie})
        entry = json.loads(raw)["entries"][0]
        self.assertEqual(entry["favorite_count"], 1)
        self.assertTrue(entry["favorited"])
        self.harness.store.delete_entry(int(entry_id))
        self.assertEqual(self.harness.post_json("/api/favorites", payload, headers={"Cookie": cookie})[0], 404)
        self.assertEqual(self.harness.store._conn.execute("SELECT COUNT(*) FROM favorites").fetchone()[0], 0)

    def test_turnstile_guards_guestbook_posts_and_first_favorite(self) -> None:
        self.assertEqual(json.loads(self.harness.request("GET", "/api/config")[2]), {"turnstile_site_key": None})
        self.harness.close()
        self.harness = ServerTestHarness(self.static_dir, self.data_dir, turnstile_secret_key="test-secret")
        calls: list[tuple[str, object, str, str]] = []

        def fake_verify(secret: str, token: object, remote_ip: str, action: str) -> bool:
            calls.append((secret, token, remote_ip, action))
            return token == "good"

        self.harness.server.turnstile_verify = fake_verify
        status, headers, raw = self.harness.request("GET", "/api/config")
        self.assertEqual(json.loads(raw), {"turnstile_site_key": "test-site-key"})
        self.assertIn("https://challenges.cloudflare.com", headers["content-security-policy"])

        post = {"author": "Visitor", "message": "Hello"}
        for token in (None, "bad"):
            body = dict(post) if token is None else {**post, "turnstile_token": token}
            status, _, data = self.harness.post_json("/api/guestbook", body, headers={"CF-Connecting-IP": "203.0.113.9"})
            self.assertEqual(status, 403)
            self.assertEqual(data["code"], "turnstile_failed")
        status, _, data = self.harness.post_json("/api/guestbook", {**post, "turnstile_token": "good"})
        self.assertEqual(status, 201)
        self.assertNotIn("turnstile_token", data["entry"])
        self.assertEqual(calls[1], ("test-secret", "bad", "203.0.113.9", "guestbook"))
        # The owner (admin token prefix) does not need a Turnstile token.
        status, _, _ = self.harness.post_json("/api/guestbook", {"author": "x", "message": "test-admin-secret hi"},
                                             headers={"CF-Connecting-IP": "203.0.113.10"})
        self.assertEqual(status, 201)

        _, cookie = self._favorite_blog()
        payload = {"kind": "blog", "post_id": "hello", "favorited": True}
        status, _, data = self.harness.post_json("/api/favorites", payload, headers={"Cookie": cookie})
        self.assertEqual((status, data["code"]), (403, "turnstile_required"))
        status, _, data = self.harness.post_json(
            "/api/favorites", {**payload, "turnstile_token": "bad"}, headers={"Cookie": cookie})
        self.assertEqual((status, data["code"]), (403, "turnstile_failed"))
        status, _, data = self.harness.post_json(
            "/api/favorites", {**payload, "turnstile_token": "good"}, headers={"Cookie": cookie})
        self.assertEqual((status, data), (200, {"favorite_count": 1, "favorited": True}))
        self.assertEqual(calls[-1][3], "favorite")
        # Verified visitors toggle without a new challenge.
        n = len(calls)
        status, _, data = self.harness.post_json("/api/favorites", {**payload, "favorited": False}, headers={"Cookie": cookie})
        self.assertEqual((status, data["favorited"]), (200, False))
        self.assertEqual(len(calls), n)

    def test_favorites_validation_and_cookie_requirement(self) -> None:
        path, cookie = self._favorite_blog()
        payload = {"kind": "blog", "post_id": "hello", "favorited": True}
        status, headers, _ = self.harness.post_json("/api/favorites", payload)
        self.assertEqual(status, 409)
        self.assertIn("set-cookie", headers)
        for malformed in ([], {}, {**payload, "favorited": 1}, {**payload, "favorited": "true"}):
            self.assertEqual(self.harness.post_json("/api/favorites", malformed)[0], 400)
        for target in (
            {"kind": "unknown", "post_id": "hello"},
            {"kind": "blog", "post_id": "missing"},
            {"kind": "guestbook", "post_id": "99999999999999999999999"},
            {"kind": "guestbook", "post_id": "1"},
            {"kind": "blog", "post_id": ["hello"]},
        ):
            self.assertEqual(self.harness.post_json("/api/favorites", {**payload, **target}, headers={"Cookie": cookie})[0], 404)
        for headers in ({"Origin": "https://elsewhere.example"}, {"Origin": "https://["}, {"Sec-Fetch-Site": "cross-site"}):
            self.assertEqual(self.harness.post_json("/api/favorites", payload, headers={**headers, "Cookie": cookie})[0], 403)
        self.assertEqual(self.harness.request("POST", "/api/favorites", body=b"{}")[0], 415)
        _, headers, _ = self.harness.request("GET", path, headers={"X-Forwarded-Proto": "https", "Cookie": "starbook_visitor=bad"})
        self.assertIn("; Secure", headers["set-cookie"])

    def test_favorite_rate_limit_survives_cookie_changes_and_keeps_post_quota(self) -> None:
        _, cookie = self._favorite_blog()
        payload = {"kind": "blog", "post_id": "hello", "favorited": True}
        for i in range(30):
            status, _, _ = self.harness.post_json("/api/favorites", payload, headers={
                "Cookie": f"starbook_visitor={i:064x}", "CF-Connecting-IP": "198.51.100.1",
            })
            self.assertEqual(status, 200)
        status, headers, data = self.harness.post_json("/api/favorites", payload, headers={
            "Cookie": cookie, "CF-Connecting-IP": "198.51.100.1",
        })
        self.assertEqual(status, 429)
        self.assertGreater(int(headers["retry-after"]), 0)
        self.assertEqual(self.harness.post_json("/api/favorites", payload, headers={
            "Cookie": cookie, "CF-Connecting-IP": "198.51.100.2",
        })[0], 200)
        self.assertEqual(self.harness.post_json("/api/guestbook", {
            "author": "Visitor", "message": "Posting quota is independent",
        }, headers={"CF-Connecting-IP": "198.51.100.1"})[0], 201)

    def test_rate_limiting_respects_cf_connecting_ip(self) -> None:
        # First post from IP A succeeds
        s1, _, _ = self.harness.post_json(
            "/api/guestbook",
            {"author": "UserA", "message": "First"},
            headers={"CF-Connecting-IP": "203.0.113.10"},
        )
        self.assertEqual(s1, 201)

        # Immediate second post from IP A hits cooldown -> 429 with Retry-After
        s2, h2, b2 = self.harness.post_json(
            "/api/guestbook",
            {"author": "UserA", "message": "Second"},
            headers={"CF-Connecting-IP": "203.0.113.10"},
        )
        self.assertEqual(s2, 429)
        self.assertIn("retry-after", h2)
        self.assertGreaterEqual(int(h2["retry-after"]), 1)
        self.assertIn("error", b2)

        # Different CF-Connecting-IP is not blocked
        s3, _, _ = self.harness.post_json(
            "/api/guestbook",
            {"author": "UserB", "message": "From another IP"},
            headers={"CF-Connecting-IP": "203.0.113.11"},
        )
        self.assertEqual(s3, 201)

    def test_rate_limiter_window_and_cooldown_unit(self) -> None:
        limiter = InMemoryRateLimiter(window_seconds=600, max_posts=5, cooldown_seconds=10, salt="s")
        t = 1000.0
        for i in range(5):
            allowed, retry = limiter.check_and_record("1.2.3.4", now=t + i * 11)
            self.assertTrue(allowed)
            self.assertEqual(retry, 0)
        # 6th post within 600s window is rejected even after cooldown
        allowed_6, retry_6 = limiter.check_and_record("1.2.3.4", now=t + 60)
        self.assertFalse(allowed_6)
        self.assertGreater(retry_6, 0)
        # After window expires for oldest entry, posting is allowed again
        allowed_later, _ = limiter.check_and_record("1.2.3.4", now=t + 601)
        self.assertTrue(allowed_later)

    def test_admin_delete_auth_and_disabled_mode(self) -> None:
        _, _, created = self.harness.post_json(
            "/api/guestbook",
            {"author": "ToDelete", "message": "Bye"},
            headers={"CF-Connecting-IP": "198.51.100.99"},
        )
        entry_id = created["entry"]["id"]

        # Missing token -> 401
        s_no_auth, _, _ = self.harness.request("DELETE", f"/api/guestbook/{entry_id}")
        self.assertEqual(s_no_auth, 401)

        # Wrong token -> 401
        s_bad_auth, _, _ = self.harness.request(
            "DELETE",
            f"/api/guestbook/{entry_id}",
            headers={"Authorization": "Bearer wrong-token"},
        )
        self.assertEqual(s_bad_auth, 401)

        # Valid token -> 200
        s_ok, _, body_ok = self.harness.request(
            "DELETE",
            f"/api/guestbook/{entry_id}",
            headers={"Authorization": "Bearer test-admin-secret"},
        )
        self.assertEqual(s_ok, 200)
        self.assertEqual(json.loads(body_ok.decode("utf-8")), {"deleted": True, "id": entry_id})

        # Deleting again -> 404
        s_missing, _, _ = self.harness.request(
            "DELETE",
            f"/api/guestbook/{entry_id}",
            headers={"Authorization": "Bearer test-admin-secret"},
        )
        self.assertEqual(s_missing, 404)

        # Non-ASCII digits and oversized int64 IDs -> 404
        for invalid_id in ("%C2%B2", "9223372036854775808", "0"):
            s_invalid, _, _ = self.harness.request(
                "DELETE",
                f"/api/guestbook/{invalid_id}",
                headers={"Authorization": "Bearer test-admin-secret"},
            )
            self.assertEqual(s_invalid, 404)

        # Disabled admin deletion (empty ADMIN_TOKEN) -> 403
        no_admin_dir = self.root / "data_noadmin"
        no_admin_dir.mkdir()
        no_admin = ServerTestHarness(self.static_dir, no_admin_dir, admin_token="")
        try:
            s_forbidden, _, _ = no_admin.request(
                "DELETE",
                "/api/guestbook/1",
                headers={"Authorization": "Bearer test-admin-secret"},
            )
            self.assertEqual(s_forbidden, 403)
        finally:
            no_admin.close()

    def test_readonly_data_dir_falls_back_to_ephemeral(self) -> None:
        ro_dir = self.root / "ro_data"
        ro_dir.mkdir()
        os.chmod(ro_dir, 0o555)
        ro_harness: Optional[ServerTestHarness] = None
        try:
            # Skip only if running as root where 0o555 does not prevent writes.
            if os.geteuid() == 0:
                self.skipTest("Running as root ignores directory write permissions")
            ro_harness = ServerTestHarness(self.static_dir, ro_dir)
            s_health, _, _ = ro_harness.request("GET", "/healthz")
            self.assertEqual(s_health, 200)
            s_gb, _, raw_gb = ro_harness.request("GET", "/api/guestbook")
            self.assertEqual(s_gb, 200)
            payload = json.loads(raw_gb.decode("utf-8"))
            self.assertEqual(payload["storage_mode"], "ephemeral")
        finally:
            if ro_harness is not None:
                ro_harness.close()
            os.chmod(ro_dir, 0o755)


if __name__ == "__main__":
    unittest.main()
