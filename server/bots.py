"""Best-effort filtering of self-identified bulk/training crawlers.

User agents can be spoofed. Cloudflare's edge bot controls are the stronger layer.
Search crawlers, including Googlebot, Bingbot, and AI search bots, remain allowed.
"""

import re

_BLOCKED_CRAWLERS = re.compile(
    r"(?<![a-z0-9_-])(?:GPTBot|ClaudeBot|CCBot|Bytespider|meta-externalagent)(?![a-z0-9_-])",
    re.IGNORECASE,
)


def is_blocked_crawler(user_agent: str) -> bool:
    return _BLOCKED_CRAWLERS.search(user_agent) is not None
