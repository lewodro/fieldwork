# Fieldwork World

**A quiet, shared 3D meadow at dusk.** Open a link, pick a name and step into the same lavender field as everyone else online. Wander as a glowing wisp, leave a ripple, say hello, and watch fireflies drift over the terrain from Fieldwork.

![Fieldwork World at dusk](../preview.jpg)

This is a separate app built on the Fieldwork core, not part of the wallpaper studio. It reuses the scene schema, terrain function, wind model and baked blade geometry from [`fieldwork-core.js`](../fieldwork-core.js), and adds a small multiplayer server and a Three.js world client.

## Run it locally

From the repository root (Node 18+):

```sh
node world/server.js
# open http://localhost:8787
```

Open a second tab or another browser and join with a different name: you should see each other's wisp, name and emotes within a fraction of a second.

To let other people on your network join, the server listens on `0.0.0.0` by default. Open `http://<your-lan-ip>:8787` on their device and allow port `8787` through your firewall. For the public internet, deploy it (below) or share a tunnel.

### Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | Move relative to the camera |
| Drag on the meadow | Look around |
| `Shift` | Hurry |
| `Space` | Rise, then drift back down |
| `1` `2` `3` `4` | Bloom, wave, ripple, sparkle |
| `Enter` | Focus chat; `Escape` releases it |
| Sound button | Toggle the generative ambient pad and chimes |
| Leave button | Leave the room and return to the entry screen |

On touch devices a joystick appears bottom-left; drag anywhere else to look. The emote buttons stay at the bottom.

## Put it online

The server is one dependency-free Node process with in-memory state. Any host that can run Node or a container works.

**Docker (from the repository root):**

```sh
docker build -f world/Dockerfile -t fieldwork-world .
docker run --rm -p 8787:8787 fieldwork-world
```

**Any Node host (Render, Fly.io, Railway, a VPS):**

- Build from the repository root, or copy `fieldwork-core.js` plus the `world/` folder keeping their relative layout.
- Start command: `node world/server.js`
- The host should set `PORT` (default `8787`) and may set `HOST` (default `0.0.0.0`).
- Terminate TLS at the host or a reverse proxy; browsers expect HTTPS for a public site.
- Run **one instance**. Players live in that process's memory, so restarting clears the room and a second instance would be a separate meadow.

### Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | HTTP port. |
| `HOST` | `0.0.0.0` | Bind address. |
| `WORLD_PRESET` | `lavender-dusk` | Any Fieldwork preset slug (`morning-meadow`, `golden-wheat`, `lavender-dusk`, `windswept-hills`, `reed-marsh`, `fern-hollow`, `wildflower-rise`, `moonlit-field`, `quiet-pond`, `mountain-falls`). The world does not draw pond water or the waterfall yet, so those presets show their carved terrain without the water surfaces. |
| `WORLD_NAME` | `The Luminous Meadow` | Name shown in the world header. |
| `WORLD_SEED` | preset seed | Integer seed for terrain and placement. |
| `WORLD_WIND` | `0.55` | Wind strength (0–2) for the field sway. |
| `MAX_PLAYERS` | `64` | Room capacity before new joins get a friendly "meadow is full". |

The world scene is fixed per server so everyone sees the same place. Changing the preset changes the flora, lighting and baked blade colours; the dusk sky, fireflies, mist and stars stay as the world's atmosphere.

## What is happening under the hood

- **Client** — `world/index.html`, `world/world.js`, vendored Three.js r170 (`world/vendor/three.module.min.js`, MIT).
  1. Joins the room over `POST /api/join`, receives the shared scene and a colour.
  2. Bakes up to 9,000 stems in the browser with `Fieldwork.bakeScene(scene, ...)` (lavender by default) and builds a larger terrain ground from `Fieldwork.terrainHeight`. Blade colours are gamma-adjusted for the darker dusk world.
  3. Adds a custom vertex sway to the baked blades, the dusk sky shader, stars, a moon glow, fireflies, pollen, mist, and glowing avatars with canvas name labels.
  4. Moves the local wisp with camera-relative input, keeps it above the terrain, and sends position, heading and emote about seven times a second.
  5. Interpolates other players' positions between snapshots, plays their emote rings and shows their chat.
- **Server** — `world/server.js` (zero dependencies).
  - Serves the client, the vendored Three.js and `fieldwork-core.js`.
  - Keeps players in a `Map`, prunes anyone silent for 20 seconds, and forgets messages after 30 seconds.
  - Validates tokens, clamps positions to the world, limits names to 20 characters, chat to 140 characters, requests to 4 KB and chat to roughly one message per second.
  - Uses HTTP polling rather than WebSockets: simple, proxy-friendly and enough for an ambient room of this size.

## HTTP API

| Route | Body | Response |
| --- | --- | --- |
| `GET /api/health` | — | `{ ok, name, players, capacity, uptime, world }` |
| `POST /api/join` | `{ name }` | `{ id, token, name, color, world, players, messages, capacity }` |
| `POST /api/state` | `{ id, token, x, y, z, yaw, emote }` | `{ serverTime, players, messages, count }` |
| `POST /api/chat` | `{ id, token, text }` | `{ ok, message }` |
| `POST /api/leave` | `{ id, token }` | `{ ok }` |

`emote` is one of `bloom`, `wave`, `ripple`, `sparkle`, or `null`. A player snapshot includes `id`, `name`, `color`, `x`, `y`, `z`, `yaw`, `emote`, `emoteAt` and `joinedAt`; tokens never leave the server in snapshots.

## Tests

```sh
npm run test:world                                      # 5 Node API/server tests
CHROME=/path/to/chromium .venv/bin/python -u world/test/smoke.py
```

The browser smoke test starts a temporary server, opens two isolated browser contexts, and checks presence, movement replication, chat, remote emote effects and leaving. It uses the same Python Playwright environment as the studio smoke test. `npm test` runs both the core tests and the world server tests.

The client exposes `window.FieldworkWorld.getState()` for debugging and tests (joined state, own position, remote names/positions, active emote effects and scene info).

## Limits and next steps

This is a playable prototype, not a moderated public service yet:

- No accounts, persistence, rooms, friends, reporting or moderation tools. Anyone with the link can join under any name, and chat is only stored for 30 seconds in memory.
- One process, no horizontal scaling. A production version would move presence to WebSockets and state to Redis (or similar) if it needed multiple instances.
- Chat is plain text, sanitised and rendered with `textContent`; there is no profanity filter.
- The camera is an orbit follow camera; the wisp cannot build, fight or collect anything. It is an ambient social world.
- No adaptive quality yet: lower `MAX_BLADES` in `world.js` or the pixel-ratio cap on slow devices.

Natural next steps: add rooms (garden / night / storm), gentle proximity interactions (emote reactions, shared ripples), WebSocket transport for lower latency, a profanity/report layer, and deploy it behind a real domain.

## Credits

- Three.js r170, MIT, vendored in `world/vendor/`.
- Fieldwork core, terrain, wind and flora geometry by the Fieldwork project (MIT).
