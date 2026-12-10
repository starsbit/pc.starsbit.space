# pc.starsbit.space

Windows XP desktop personal portfolio by **starsbit**.

## Overview

Interactive Windows XP desktop shell (`site/`) backed by a Python standard-library server (`server/`):

- **Notepad (`about.txt`)** — About bio and quick links
- **Internet Explorer 6** — Guestbook supporting text messages and MS Paint doodles (SQLite-backed API)
- **Outlook Express** — Markdown blog reader with folders, categories, and tags
- **My Pictures & Picture and Fax Viewer** — Filmstrip/thumbnail photo gallery with zoom and slideshow
- **Windows Media Player 9** — Audio player with playlist, visualizer, and local audio file playback
- **MS Paint** — Pixel/canvas drawing app with export and direct Guestbook doodle submission
- **Display Properties** — A curated wallpaper selection (Higurashi by default, XP classics, Little Busters, Code Geass, Umineko, Subahibi, and Saber) and Blue (Luna), Olive Green, and Silver themes
- **Desktop Shortcuts** — Links to `starsbit.moe`, `zukan.starsbit.moe`, and `higurashi.moe` (upcoming When They Cry reading/watching order guide)

## Local Development & Tests

Run the local server (serves static files and the Guestbook API on `http://localhost:8080/`):

```sh
python3 -m server
```

Run the unit test suite:

```sh
python3 -m unittest discover -s tests -p "test_*.py" -v
```

Run the visualizer metering tests (Node.js 22+; no npm dependencies):

```sh
node --test tests/test_music_analysis.mjs
```

## Customizing Content

- **About bio:** Edit `site/content/about.txt`
- **Gallery images:** Drop `.jpg`, `.jpeg`, `.png`, `.webp`, or `.gif` files in `site/content/gallery/` and register them in `site/content/gallery.json`
- **Music tracks:** Drop `.mp3`, `.ogg`, or `.wav` files in `site/content/music/` and register them in `site/content/music.json`
- **Blog posts:** Add a `.md` file in `site/content/blog/` and register it in `site/content/blog/index.json`

## Hosting

Runs on the homelab k3s cluster "shipyard" (`Dockerfile` running unprivileged `python3 -m server` on `:8080`, health check at `/healthz`) and is published through a Cloudflare Tunnel. A push to `master` is deployed automatically within a few minutes once the `docker-image` check has passed. New files must be copied in `Dockerfile`.

```sh
docker build -t pc-starsbit-space . && docker run -p 8080:8080 pc-starsbit-space
```

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Bind address |
| `PORT` | `8080` | Listening port |
| `STATIC_DIR` | `./site` (`/app/site` in Docker) | Static frontend directory |
| `DATA_DIR` | `./data` (`/data` in Docker) | Persistent data directory |
| `DB_PATH` | `<DATA_DIR>/guestbook.db` | SQLite database path for Guestbook entries |
| `ADMIN_TOKEN` | `""` | Optional bearer/header token for Guestbook moderation |
| `RATE_LIMIT_SALT` | Random per startup | Salt for hashing rate-limit client identifiers |
| `REQUEST_LIMIT_PER_MINUTE` | `600` | Per-client origin request limit (all GET/HEAD/POST/DELETE requests except reads of robots.txt and healthz); `0` disables |

## Desktop Easter Eggs

Open **Start → Run…** and try `clippy`, `bsod`, `credits`, `starfield`, or `logon.scr`.
`help` lists all supported commands, including `winver`, `mspaint`, `notepad`, and `iexplore`.
The blue screen is a dismissible joke; Escape returns to the desktop without resetting apps.
Double-click the Windows logo in System Properties, or enter the Konami code outside a text field,
to meet the Office Assistant. Paint also has a rainbow brush hidden behind a double-click on its active color.

Open Clippy through the Clippy Help desktop icon or Start menu. He stays closed on page load.
Click or tap Clippy to cycle through practical tips, with a 25% chance of a playful animation.
Dragging moves him without changing the tip. Click animations respect reduced-motion preferences.

The Office Assistant uses locally hosted **ClippyJS 0.1.0** with the complete original
Clippy animation set, a draggable desktop character, and the library's text balloons.
Text-to-speech and character audio are disabled. His balloon contains only the tip text.
Enter/Space advance tips when Clippy is focused; Escape hides the balloon.
Clippy has no separate window or taskbar entry.
See `site/vendor/clippyjs/README.txt` and `site/assets/clippy/NOTICE.txt` for provenance
and ownership; Microsoft character assets are separate from the upstream code's MIT license.

The visitor counter in about.txt counts page loads once per page, including visits on
mobile before opening Notepad. Reopening about.txt does not increment it again.
The shared total persists in the same SQLite database as the guestbook; it counts
visits, not unique people. `GET /api/visits` reads the total and `POST /api/visits`
with an empty JSON object records a visit. If unavailable, about.txt displays “unavailable”.

## Crawlers, SEO, and Cloudflare Tunnel

`/robots.txt` allows normal search indexing and rendering assets, excludes APIs and
health checks, and disallows named training/bulk crawlers. `/sitemap.xml` lists the
canonical homepage at `https://pc.starsbit.space/`. Desktop windows are not separate
URLs, so the sitemap does not invent app or blog permalinks. The page includes a
canonical link, social metadata, and a readable fallback without JavaScript.
Update the canonical URL, sitemap, and robots.txt together if the hostname changes.
Submit `https://pc.starsbit.space/sitemap.xml` in Google Search Console.

The origin rejects self-identified GPTBot, ClaudeBot, CCBot, Bytespider, and
meta-externalagent requests with 403, while allowing them to fetch robots.txt.
Search crawlers (Googlebot/Bingbot/OAI-SearchBot/Claude-SearchBot) remain allowed.
These are user-agent filters, not identity verification: a scraper can impersonate
a browser. The independent request limiter returns 429 with Retry-After when a
client exceeds REQUEST_LIMIT_PER_MINUTE. It uses CF-Connecting-IP behind the
Tunnel, falling back to X-Forwarded-For and the connecting IP. Limits are per
server process and reset on restart. Guestbook posting retains its stricter limit.
Keep the origin private behind cloudflared so clients cannot bypass the edge or
supply forged forwarding headers directly. The limit includes asset requests;
raise it if many legitimate visitors share a public IP.

Cloudflare account settings must be enabled separately; repository changes cannot
configure your zone. In the Cloudflare dashboard, enable the managed **Block AI
bots** policy for unwanted collection and review **Bot Fight Mode** (Free) or
**Super Bot Fight Mode** on eligible plans. Preserve legitimate search crawlers.
For **Super Bot Fight Mode with Cloudflare Tunnel**, Cloudflare specifically says
to keep **Definitely automated** set to **Allow**. Use other targeted protections
rather than changing that category to Block. If you enable Cloudflare-managed
robots.txt, inspect the final public response to ensure it preserves your search
policy and sitemap. Do not blanket-challenge robots.txt, sitemap.xml, or verified
search bots. Optional edge rate-limiting availability depends on your plan.

References:
- https://developers.cloudflare.com/bots/additional-configurations/custom-rules/
- https://developers.cloudflare.com/bots/get-started/bot-fight-mode/
- https://developers.cloudflare.com/use-cases/solutions/stop-malicious-bots/
- https://developers.cloudflare.com/waf/rate-limiting-rules/
- https://developers.google.com/search/docs/crawling-indexing/robots/intro

## Guestbook names and owner identity

Public submissions reserve `stars` and `starsbit` for the owner. Staff/system names
such as admin, administrator, root, moderator, mod, owner, staff, support, system,
webmaster, sysadmin, superuser, superadmin, and official are blocked. Checks fold
case, Unicode compatibility forms, accents, punctuation, spaces, invisible
formatting, common lookalike characters/leetspeak, and trailing ASCII digits.
The normalized whole name is checked, so ordinary names such as RootBeer are not
blocked for merely containing a reserved word. This catches common disguises,
not every possible Unicode impersonation. Existing entries are not rewritten.

The API rejects these names before storing a post or consuming the guestbook
posting quota. Name rejections return HTTP 400 with `field: "author"` and a
machine-readable `author_reserved` or `author_forbidden` code. The frontend shows
the server warning by the name field, focuses it, and preserves the message and
Paint attachment so the visitor can correct the name and retry.

Owner authentication has not been added: even a request using the moderation
ADMIN_TOKEN cannot post under a reserved name through the public endpoint.
Options for authenticated owner posting:

1. Recommended for the existing Tunnel: a private owner page/API behind Cloudflare
   Access restricted to your identity. Validate the Access JWT signature,
   issuer, audience, expiry, and allowed identity before using a server-chosen
   reserved author name. Never trust an email header or `is_owner` body flag alone.
2. A small private CLI/script with a separate owner-only bearer token held in a
   server environment variable. Simpler than a browser login; do not embed the
   token in the frontend or URL, and do not reuse the moderation token.
3. A dedicated owner login with a passkey and server-side session. More work,
   but convenient if an admin interface grows beyond posting to the guestbook.

Cloudflare Access JWT validation:
https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

## Audio playback

Media Player uses native HTML audio output. Where captureStream is available,
the visualizer analyses a captured copy; it never redirects sound through an
AudioContext. A 2048-sample spectrum feeds 32 logarithmic frequency bands with
fast attack, smooth release, and peak indicators. Scope uses the actual waveform;
starfield movement follows loudness and bass onsets. Pause, seeking, and silence
settle the visuals instead of generating artificial music activity. Browsers
without capture support show neutral visuals and a short availability message;
Web Audio failures do not prevent music playback.
Playback rejection, loading, and decode errors appear inside the player with an
“Open track directly” link. For VS Code embedded previews that block playback,
open the page or audio track in a regular browser and press Play.
