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
