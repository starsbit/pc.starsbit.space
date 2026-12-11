"""Input validation and PNG doodle sanitization for guestbook submissions."""

from __future__ import annotations

import base64
import binascii
import struct
import unicodedata
import urllib.parse
from typing import Any, Optional

ALLOWED_AVATARS = (
    "duck",
    "dog",
    "butterfly",
    "astronaut",
    "chess",
    "soccer",
    "guitar",
    "cat",
)

ALLOWED_MOODS = (
    "happy",
    "calm",
    "excited",
    "sad",
    "anxious",
    "angry",
    "shy",
    # Keep accepting legacy values from older cached clients.
    "chill",
    "coding",
    "gaming",
    "listening",
    "sleepy",
    "hyped",
)

_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
_DATA_URL_PREFIX = "data:image/png;base64,"
_MAX_DWG_WIDTH = 480
_MAX_DWG_HEIGHT = 320


class ValidationError(ValueError):
    """Raised when a guestbook payload fails schema or security validation."""


OWNER_RESERVED_NAMES = frozenset({"stars", "starsbit"})
FORBIDDEN_AUTHOR_NAMES = frozenset({
    "admin", "administrator", "root", "moderator", "mod", "owner", "staff",
    "support", "system", "webmaster", "sysadmin", "superuser", "superadmin", "official",
})
# Common visual substitutions; this is deliberately not a ban on all non-Latin names.
_NAME_LOOKALIKES = str.maketrans({
    "а": "a", "е": "e", "і": "i", "о": "o", "р": "p", "с": "c", "ѕ": "s", "х": "x", "у": "y",
    "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t",
})


class AuthorNameError(ValidationError):
    """A name-policy error that clients can attach to the author field."""

    def __init__(self, message: str, code: str) -> None:
        super().__init__(message)
        self.code = code


def validate_author_name(author: str) -> None:
    normalized = unicodedata.normalize("NFKD", unicodedata.normalize("NFKC", author).casefold())
    # Ignore decoration, combining accents, separators, and invisible formatting.
    compact = "".join(ch for ch in normalized if ch.isalnum()).rstrip("0123456789")
    key = compact.translate(_NAME_LOOKALIKES)
    if key in OWNER_RESERVED_NAMES:
        raise AuthorNameError(
            "This name is reserved for the site owner. Please choose another name.",
            "author_reserved",
        )
    if key in FORBIDDEN_AUTHOR_NAMES:
        raise AuthorNameError(
            "Names that suggest an administrator, moderator, or system account are not allowed. Please choose another name.",
            "author_forbidden",
        )


def _has_control_chars(value: str, *, allow_newline: bool = False) -> bool:
    for ch in value:
        if allow_newline and ch == "\n":
            continue
        if unicodedata.category(ch) == "Cc" or ord(ch) < 32 or ord(ch) == 127:
            return True
    return False


def _strip_control_chars(value: str, *, allow_newline: bool = False) -> str:
    kept: list[str] = []
    for ch in value:
        if allow_newline and ch == "\n":
            kept.append(ch)
        elif unicodedata.category(ch) == "Cc" or ord(ch) < 32 or ord(ch) == 127:
            continue
        else:
            kept.append(ch)
    return "".join(kept)


def validate_png_data_url(url: str, max_png_bytes: int = 131072) -> str:
    """Validate a base64 PNG data URL and return a canonical re-encoded data URL."""
    if not isinstance(url, str) or not url.startswith(_DATA_URL_PREFIX):
        raise ValidationError("Drawing must be a base64 PNG data URL.")

    b64_part = url[len(_DATA_URL_PREFIX) :]
    if not b64_part:
        raise ValidationError("Drawing PNG data is empty.")

    # Reject whitespace or overly large base64 strings before decoding.
    if any(ch.isspace() for ch in b64_part):
        raise ValidationError("Drawing PNG base64 contains whitespace.")

    max_b64_len = ((max_png_bytes + 2) // 3) * 4 + 4
    if len(b64_part) > max_b64_len:
        raise ValidationError("Drawing PNG exceeds maximum allowed size.")

    try:
        raw = base64.b64decode(b64_part.encode("ascii"), validate=True)
    except (UnicodeEncodeError, binascii.Error, ValueError) as exc:
        raise ValidationError("Drawing PNG base64 encoding is invalid.") from exc

    if len(raw) < 24 or len(raw) > max_png_bytes:
        raise ValidationError("Drawing PNG byte size is out of allowed bounds.")

    if raw[:8] != _PNG_SIGNATURE or raw[12:16] != b"IHDR":
        raise ValidationError("Drawing is not a valid PNG image.")

    width, height = struct.unpack(">II", raw[16:24])
    if not (1 <= width <= _MAX_DWG_WIDTH and 1 <= height <= _MAX_DWG_HEIGHT):
        raise ValidationError("Drawing dimensions exceed 480x320 limit.")

    canonical_b64 = base64.b64encode(raw).decode("ascii")
    return _DATA_URL_PREFIX + canonical_b64


def _validate_website(raw_website: Any) -> Optional[str]:
    if raw_website is None:
        return None
    if not isinstance(raw_website, str):
        raise ValidationError("Website must be a string.")
    website = raw_website.strip()
    if not website:
        return None
    if len(website) > 160:
        raise ValidationError("Website URL must be 160 characters or fewer.")
    if any(ch.isspace() for ch in website) or _has_control_chars(website):
        raise ValidationError("Website URL contains invalid characters.")

    parsed = urllib.parse.urlsplit(website)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc or not parsed.hostname:
        raise ValidationError("Website URL must use http:// or https:// with a valid host.")
    return website


def validate_guestbook_payload(
    data: object, max_png_bytes: int = 131072, *, owner_authenticated: bool = False,
) -> dict[str, Any]:
    """Validate and normalize an incoming guestbook JSON payload."""
    if not isinstance(data, dict):
        raise ValidationError("Payload must be a JSON object.")

    hp = data.get("hp")
    if hp is not None:
        if not isinstance(hp, str) or hp != "":
            raise ValidationError("Invalid submission.")

    hide_country = data.get("hide_country", False)
    if not isinstance(hide_country, bool):
        raise ValidationError("Hide country must be a boolean.")

    raw_author = data.get("author")
    if not isinstance(raw_author, str):
        raise ValidationError("Author is required.")
    author = _strip_control_chars(raw_author).strip()
    if not (1 <= len(author) <= 32):
        raise ValidationError("Author must be between 1 and 32 characters.")
    if owner_authenticated:
        author = "starsbit"
    else:
        validate_author_name(author)

    website = _validate_website(data.get("website"))

    raw_avatar = data.get("avatar")
    if raw_avatar is None or (isinstance(raw_avatar, str) and not raw_avatar.strip()):
        avatar = "duck"
    elif isinstance(raw_avatar, str):
        avatar = raw_avatar.strip()
    else:
        raise ValidationError("Avatar must be a string.")
    if avatar not in ALLOWED_AVATARS:
        raise ValidationError("Invalid avatar selection.")

    raw_mood = data.get("mood")
    if raw_mood is None or (isinstance(raw_mood, str) and not raw_mood.strip()):
        mood = "happy"
    elif isinstance(raw_mood, str):
        mood = raw_mood.strip()
    else:
        raise ValidationError("Mood must be a string.")
    if mood not in ALLOWED_MOODS:
        raise ValidationError("Invalid mood selection.")

    raw_drawing = data.get("drawing_data_url")
    drawing_data_url: Optional[str]
    if raw_drawing is None or (isinstance(raw_drawing, str) and raw_drawing == ""):
        drawing_data_url = None
    elif isinstance(raw_drawing, str):
        drawing_data_url = validate_png_data_url(raw_drawing, max_png_bytes=max_png_bytes)
    else:
        raise ValidationError("Drawing must be a string.")

    raw_message = data.get("message")
    if raw_message is None:
        message = ""
    elif isinstance(raw_message, str):
        normalized = raw_message.replace("\r\n", "\n").replace("\r", "\n")
        message = _strip_control_chars(normalized, allow_newline=True).strip()
    else:
        raise ValidationError("Message must be a string.")

    if len(message) > 500:
        raise ValidationError("Message must be 500 characters or fewer.")
    if not message and drawing_data_url is None:
        raise ValidationError("Provide a message or a drawing.")

    return {
        "author": author,
        "website": website,
        "avatar": avatar,
        "mood": mood,
        "message": message,
        "drawing_data_url": drawing_data_url,
        "hide_country": hide_country,
    }
