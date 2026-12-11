# starsbit.moe

Windows XP desktop personal portfolio by **starsbit**.

## Overview

Interactive Windows XP desktop shell (`site/`) backed by a Python standard-library server (`server/`):

- **Notepad (`about.txt`)** — About bio and quick links
- **Internet Explorer 6** — Guestbook supporting text messages and MS Paint doodles (SQLite-backed API)
- **Outlook Express** — Markdown blog reader with folders, categories, and tags
- **Drawing Wall** - images from the guestbook with at least two favorites
- **My Pictures & Picture and Fax Viewer** — Filmstrip/thumbnail photo gallery with zoom and slideshow
- **Windows Media Player 9** — Audio player with playlist, visualizer, and local audio file playback
- **MS Paint** — Pixel/canvas drawing app with export and direct Guestbook doodle submission. Posted drawings preserve the original PNG and canvas resolution (up to 1600 × 1200), without automatic downscaling. The server accepts PNGs up to 8 MiB and request bodies up to 12 MiB.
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
docker build -t starsbit-moe . && docker run -p 8080:8080 starsbit-moe
```

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Bind address |
| `PORT` | `8080` | Listening port |
| `STATIC_DIR` | `./site` (`/app/site` in Docker) | Static frontend directory |
| `DATA_DIR` | `./data` (`/data` in Docker) | Persistent data directory |
| `DB_PATH` | `<DATA_DIR>/guestbook.db` | SQLite database path for Guestbook entries |
| `ADMIN_TOKEN` | `""` | Optional token for Guestbook moderation and owner posting |
| `RATE_LIMIT_SALT` | Random per startup | Salt for hashing rate-limit client identifiers |
| `TURNSTILE_SITE_KEY` | `""` | Cloudflare Turnstile site key, served to the frontend via `GET /api/config` |
| `TURNSTILE_SECRET_KEY` | `""` | Turnstile secret for server-side Siteverify. With both keys set, guestbook posts (except owner posts) need a Turnstile token and each anonymous visitor passes Turnstile once a day before favoriting |
| `REQUEST_LIMIT_PER_MINUTE` | `600` | Per-client origin request limit (all GET/HEAD/POST/DELETE requests except reads of robots.txt and healthz); `0` disables |

## Desktop Easter Eggs

The Higurashi effect is **manual-only**, through Start → Run → `oyashiro`
(or `oyash`). There is no automatic trigger, including in June. Over 60 seconds,
the wallpaper fades to Rena and a red wash creeps over the screen. Once fully
transformed, repeated “嘘だ!” floods window content and desktop labels and stays
in place. CRT, icon, and 1983 clock disturbances loop during this fully haunted
phase, with 7–16-second quiet gaps between 4.2–6.4-second waves.

Exactly 30 seconds after the transformation finishes, the cicadas cut out and
the screen goes black. After 2.4 seconds, an XP System Restore scene reports a
successful restoration to **June 19, 1983**: “No further incidents are expected.”
It returns to the intact desktop after six seconds or the Return to desktop
button. One last 1.8-second clock slip and quiet cicada hint follow, then the
effect is completely over: no more timers, corruption, or surprise retriggers.
A new run requires another manual command. The recovery is entirely in-page;
it never reloads the site, reboots anything, or changes actual application data.

Escape cancels **every stage**, including recovery and the final hint, restoring
the real clock, selected wallpaper, original content, and normal decorations.
Drafts, controls, saved content, and windows opened during the effect remain
intact. Reduced motion skips the initial transition and moving CRT effects,
while retaining the 30-second haunted phase and finite recovery sequence.

Cicadas play quietly for the length of `site/assets/sounds/higurashi.mp3`, then
fall silent for a random 60–150 seconds before repeating while the effect lasts.
Audio respects the tray mute setting and pauses in hidden tabs; a click or
keypress retries blocked autoplay. The concluding cicada is quieter and stops
with the final hint.

Windows Update checks after a random two to five minutes, with at most one
notification per browser per day. Choose “Important updates are available” for a
pretend installation and the latest twelve git commit subjects. `wuapp` in Run
opens it directly. Completing the animation remembers the deployment locally;
no restart occurs. New deployments become eligible again after the reminder
cooldown. Git history is read at local server startup. Docker builds generate a
manifest in an intermediate stage; git and repository history stay out of the
runtime image. Build from a git checkout, with at least twelve commits available
for a full changelog (`fetch-depth: 12` in CI).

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
canonical homepage at `https://starsbit.moe/`. Desktop windows are not separate
URLs, so the sitemap does not invent app or blog permalinks. The page includes a
canonical link, social metadata, and a readable fallback without JavaScript.
Update the canonical URL, sitemap, and robots.txt together if the hostname changes.
Submit `https://starsbit.moe/sitemap.xml` in Google Search Console.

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

## Friends’ Drawing Wall

The **Drawing Wall** desktop icon and Start menu item open a small XP application
window within the desktop, with dragging, resizing, minimizing, and a taskbar entry.
It uses the shared Explorer chrome (menu bar, toolbar, `\\STARSBIT\Guestbook\Drawings`
address bar, status bar). Its corkboard, a tiled pixel bitmap in a beveled wood frame
(`site/assets/drawing-wall/`), scatters guestbook drawings as tilted Polaroids with
pixel pushpins and hard shadows. Each Polaroid follows the drawing’s proportions and
shows the visitor’s flag, name and date in Comic Sans. The heading reads “Made by visitors”.
Hidden or unknown countries use the same generic flag as the guestbook. Click a drawing
to select it and double-click (tap on touch, or Enter) to open it in the Windows Picture
and Fax Viewer. There, ←/→ step through the drawings and Escape, Backspace or **Back**
return to the wall. **Arrange** gives the board a new layout and F5 refreshes.
Placement adapts to mobile and stays stable between automatic refreshes.

Only drawings with at least two favorites (likes) appear. The app refreshes
every 30 seconds while visible and when returning to the tab, with a manual
Refresh button. Entries leave the board if they drop below two likes or are
deleted. My Pictures keeps its original photo gallery and wallpapers.

`GET /api/drawings?limit=50&offset=0` uses the guestbook response format, filtering
before pagination and counting only qualifying drawings. The board reads further
pages as needed; there is no manual copying or curation.

## Guestbook country flags

New entries store a country code from Cloudflare's `CF-IPCountry` request header
and show a locally hosted 16×12 flag beside the author, with a country tooltip.
The form's **Hide country flag** checkbox sends `hide_country: true`; the server
then stores no country and shows a generic gray flag instead. The choice stays
selected for further posts in the same open guestbook window.
Enable **Network → IP Geolocation** for the Cloudflare zone:
https://developers.cloudflare.com/network/ip-geolocation/
Keep the origin private behind the Tunnel, as with `CF-Connecting-IP`; direct
clients could otherwise forge the header. The country reflects the posting IP's
location (including VPN exit locations), not nationality. Only the country code
is saved for this feature, not the IP address. Country fields in post JSON are
ignored. Missing/unknown/Tor codes show the generic flag and do not prevent posting.

Existing SQLite databases migrate automatically on startup. A one-time privacy
migration clears country codes on all existing entries so they show the generic
flag. Later restarts preserve country choices on new entries. The public API adds
`country_code` (uppercase code or `null`) to each entry.

Flag assets live in `site/assets/flags/`. Source, usage terms, and refresh
instructions are in that directory's README.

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

Owner posting is handled only on the server, with no visitor-facing controls or
frontend authentication logic. Start the message with the configured `ADMIN_TOKEN`,
followed by whitespace and the message. The server strips the prefix before
validation and storage and chooses the canonical author `starsbit`, regardless of
the submitted name. For a drawing-only post, the token alone is sufficient.
The name field must still be filled in. Use the reserved name `starsbit` so a
mistyped token is rejected rather than posted as an ordinary visitor message.

The stripped message retains the 500-character limit (the existing browser field
allows 500 characters including the prefix). Normal validation and posting rate
limits still apply. Misplaced or repeated occurrences of the configured token in
stored fields are rejected with a generic error. Request bodies are not logged;
credentials are not returned in API responses or saved in browser storage.
An empty `ADMIN_TOKEN` disables owner posting. HTTP authorization headers and
client-supplied identity flags do not grant owner posting.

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

Choose **3D Pipes** from Media Player's visualization menu for colorful, growing
tubes that react to music energy and bass beats. Pause or silence holds the scene
still. The same animation runs continuously as a screen saver: open **Display
Properties → Screen Saver → 3D Pipes**, then Preview or Apply. Each scene clears
and starts over periodically.


## Public favorites

Guestbook entries and blog posts have a star button and a shared public count.
Visitors can add or remove a favorite without creating an account. Counts and
per-browser choices persist in SQLite across restarts. Blog targets must be listed
in `site/content/blog/index.json`; keep IDs stable when editing posts.

Both apps offer **Sort by: Most recent / Most favorites**, defaulting to recent.
Favorites sort by public count, with newer entries first when counts tie. Blog
sorting works with search and categories; guestbook sorting applies before
pagination and changing the order returns to page 1.

`GET /api/guestbook?sort=recent` (default) or `sort=favorites` selects the guestbook
order. `GET /api/favorites?kind=blog` returns a `favorites` map keyed by post ID
for sorting blog posts; absent IDs have zero favorites.

`GET /api/favorites?kind=blog&post_id=<id>` (or `kind=guestbook`) returns
`favorite_count` and `favorited`. Guestbook listings include those fields per entry.
Reads set an anonymous `starbook_visitor` cookie (HttpOnly, SameSite=Lax, one year;
Secure behind an HTTPS proxy sending `X-Forwarded-Proto: https`). SQLite stores
only a SHA-256 digest of the random identifier. No fingerprinting is used.
`POST /api/favorites` accepts `{ "kind": "blog", "post_id": "first-release",
"favorited": true }` and requires the cookie from a prior read. Writes set the
requested state, so retries cannot add duplicate favorites. Removing a guestbook
entry also removes its favorites.

A database uniqueness constraint allows one favorite per browser per post. A
separate per-IP limit permits 30 favorite writes per minute, returning 429 and
`Retry-After`; it does not consume the guestbook posting quota. Like the existing
request limiter, this limit is per process and resets on restart. The origin must
remain private behind the Tunnel so forwarding headers cannot be spoofed.

Anonymous favorites are a lightweight appreciation signal: clearing cookies,
using other browsers, or rotating IPs can bypass these limits. For stronger spam
resistance, add Cloudflare Turnstile with server-side Siteverify validation before
accepting writes (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
The existing guestbook honeypot, cooldown, and posting quota remain in place.
