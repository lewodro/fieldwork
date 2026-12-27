# Grove — the procedural island editor

[**Open Grove**](https://lewodro.github.io/fieldwork/grove.html) · [Gallery](https://lewodro.github.io/fieldwork/gallery.html) · [Fieldwork README](../README.md) · [Roadmap](../ROADMAP.md) · [Weather source](https://github.com/maxliebscher/AllWeatherJS/tree/8e715ffa6f6e8761f96f9fff88a0ad16f54db00a)

![Grove demo — sculpt, expand, plant, add islanders, rain and cinematic preview](grove/demo-grove.gif)

![Grove island editor](grove/editor-desktop.png)

Grove is Fieldwork's experimental Living Worlds workspace: an island editor built around the feeling of drawing. A compact floating palette sits over the world, strokes are gentle and continuous, and the landscape underneath is alive — beaches, forests, wind, weather and tiny islanders that react to the terrain you sculpt.

## Controls

| Tool | What it does | Shortcut |
| --- | --- | --- |
| **Orbit** | Drag to orbit, scroll/pinch to zoom, middle-drag or shift-drag to pan | `V` |
| **Raise** | Build hills with gentle, time-based strokes | `1` |
| **Lower** | Carve valleys without spikes or cliffs | `2` |
| **Smooth** | Soften bumps toward an immutable stroke snapshot | `3` |
| **Flatten** | Lock the stroke to the height where it begins | `4` |
| **Expand Land** | Paint new beach and low land out into the ocean | `5` |
| **Erode** | Wear down ridges and gather material downhill | `6` |
| **Paint Forest** | Paint a seed mask for pines, birch and broadleaf trees | `7` |
| **Clear Vegetation** | Clear trees, grass, flowers and shrubs in the brush | `8` |
| **People** | Click to place one islander, drag to populate an area | `9` |

Other controls: **Space** + drag orbits from any tool; right-drag orbits; middle-drag pans; left/right/zoom/recenter buttons sit in the view controls; `[` / `]` adjust radius; `F` toggles cinematic preview (`Esc` exits); `H` toggles the inspector; `P` pauses weather and simulation; `Ctrl/⌘ Z` and `Shift+Ctrl/⌘ Z` undo and redo; mouse, stylus pressure and touch/pinch are supported.

The contextual brush panel starts at **Radius 2.2 m**, **Strength 15%**, **Hardness 25%**, **Falloff Smooth**. Hardness controls the flat inner plateau; Falloff switches between smooth and linear; **Slope limit** in the inspector defaults to **1.2** and caps how steep edits can become without making existing terrain steeper.

## Share links

The inspector's **Copy share link** button copies a URL carrying the seed, weather, wind bearing, brush settings and current islander count. Grove also reads those parameters on load, so templates and shared seeds open ready to play:

| Parameter | Example | Meaning |
| --- | --- | --- |
| `seed` | `seed=42` | Procedural island seed, 1–99999 |
| `weather` | `weather=rain` | `fair`, `rain`, `fog`, `storm` or `snow` |
| `bearing` | `bearing=120` | Wind direction in degrees, 0–359 |
| `radius` | `radius=2.8` | Brush radius in metres, 0.5–8 |
| `strength` | `strength=20` | Brush strength percentage, 1–100 |
| `hardness` | `hardness=40` | Brush hardness percentage, 0–100 |
| `slope` | `slope=1.2` | Slope limit, 0.4–3 |
| `falloff` | `falloff=linear` | `smooth` or `linear` |
| `density` | `density=60` | People brush density percentage, 10–100 |
| `initial` | `initial=1` | Start new islands with a small group of islanders |
| `people` | `people=8` | Start with up to 40 islanders placed deterministically |

Example: `grove.html?seed=7&weather=rain&bearing=120&radius=2.2&strength=15&hardness=25&slope=1.2&falloff=smooth&people=8`.

Share links reproduce the seed, weather, brush settings and starting population count. Custom sculpted terrain, masks and exact islander positions live in the saved Grove JSON export.

## How strokes work

- Pointer events only update the cursor. The frame loop applies brush work using real elapsed time (clamped), interpolating between stroke samples, so slow devices and high-frequency pointers produce the same landform.
- The brush raycasts against a heightfield snapshot taken when the stroke begins. Terrain can rise or fall under the cursor without dragging the target away.
- **Smooth** always blends toward that immutable snapshot; **Flatten** keeps its starting elevation; **Raise/Lower** are additive rates; **Erode** is downhill-biased.
- New elevation differences are capped by `slopeLimit × 0.25 m`; existing cliffs are never made worse. A single stroke is one Undo/Redo entry, including newly allocated chunks.
- Terrain renders in 4 m chunks at 0.25 m cells. Edits rebuild only dirty chunks; a skirt closes chunk boundaries. The original 20 m island is an 81 × 81 core tile; **Expand Land** allocates chunks on demand as you paint outward.
- New shorelines use a smooth beach profile and a wide sand transition. New land immediately supports grass, wildflowers, shrubs, rocks, forests, shadows, weather, people navigation and exports.

## Living ecosystems

Placement is deterministic from seed, masks, elevation, slope, moisture and shoreline distance. The island grows three pine forms, deciduous trees, birch, bushes, small rocks and boulders, tall grass, wildflowers and sandy beaches. Trees root on exact grid vertices and stay out of water; nothing floats. Painted trees and plants grow in with a short animation, and all vegetation reacts to wind.

**People** are original low-poly islanders with varied outfits, skin and hair. Click places one; dragging populates by **Density** (10–100%). **Place/Remove**, **Add a small group** and **Clear islanders** are in the contextual panel; **Start new islands with islanders** is optional and off by default. Islanders walk, idle, rest and socialise, follow terrain at slope-aware speed, avoid water, trees and boulders, separate from each other and drift in small groups. Terrain edits reset navigation and relocate anyone left in the water. Population is saved with the project (cap: 220).

Weather is driven by the local MIT-licensed AllWeatherJS build: **Breeze**, **Rain**, **Mist**, **Storm** and **Snow**, with wind bearing. It moves vegetation, sky, fog, light, precipitation and rain rings on the water.

![Islanders and rain](grove/editor-people.png)

## Project format and migration

Grove projects stay `format: "grove-1"` and keep the original 81 × 81 `heights` and `trees` arrays at 0.25 m spacing, so older builds and importers can still read the core island. New saves add optional fields:

- `revision: 2`
- `cleared` — ground-cover clear mask
- `chunks` — only modified 4 m expansion chunks outside the core
- `people` — islander state
- `settings` — brush defaults, slope limit, initial population

Old `grove-1` files without those fields load unchanged and their core heights and trees are restored exactly. Saving a loaded old project writes the new fields with defaults. Save → Open → Save is byte-identical.

## Engine exports

| Export | Coverage | Notes |
| --- | --- | --- |
| **Grove JSON** | Full project | Core arrays plus optional chunks, masks, people and settings. Byte-stable. |
| **Scene GLB** | Complete static scene | Terrain, water, all vegetation and optional islanders in current pose. Vertex colours, metres, +Y up. `scenes[0].extras` separates static geometry from runtime effects. |
| **Static OBJ** | Compact scene | Ground, water, major vegetation and optional people. Tiny ground cover is omitted; use GLB for the complete scene. |
| **Terrain R16** | 20 m core tile | 513 × 513 unsigned little-endian samples, x = −10…10 and z = −10…10, water y = 0. Decode height as `(value − 32768) / 1024` metres. Expanded land is in JSON `chunks`, GLB and OBJ. |
| **Pines CSV** | All pine roots | `x_m,y_m,z_m,yaw_rad,scale`; roots are on exact 0.25 m grid vertices. Broadleaf trees, birch, shrubs, rocks, grass and flowers are in GLB and JSON. |
| **Postcard PNG** | Current view | Clean 1800 × 1200 (3:2) PNG rendered from the live camera, weather and islanders with no interface in frame. |
| **WebM clip** | Current view or fixed size | Clean 2, 4, 8 or 12 second recording at 30 fps with no interface in frame. The inspector offers the current view, 16:9 (1280 × 720), 9:16 (720 × 1280) or 1:1 (1080 × 1080); fixed sizes show a live framing preview while recording. Recording temporarily plays paused weather and islanders, then restores them; no microphone or screen capture. |

Wind, weather, water ripples and islander walking are preview/runtime effects and are not baked into static geometry. `scenes[0].extras` in GLB records the seed, weather, counts, axis conventions and static/runtime split. Postcard PNG and WebM clips are preview exports rendered from the live canvas: clips need browser `MediaRecorder` WebM support, and the recorded length can stretch on slow software renderers that drop frames.

**Godot 4 helper:**

```sh
godot --headless --script test_grove_collision.gd -- /path/island.json /path/pines.csv
```

It checks pine roots against the 20 m core heightmap built from `heights`. For expanded worlds use the GLB or read `chunks` in the JSON. Run `npm run build` and `GODOT=godot python -u test_grove.py` to exercise the browser-to-physics path with Playwright.

## Run locally

Grove requires WebGL 2 and HTTP for the editor:

```sh
npm run build
python3 -m http.server 8080 --directory dist/studio
# open http://localhost:8080/grove.html
```

Or serve the checkout directly with `node bin/fieldwork.js serve` and open http://127.0.0.1:8080/grove.html. It uses only the Three.js module already bundled with World, the shared `fieldwork-clip.js` recorder and the local `grove-weather.js`; no CDN, account or server-side simulation is required.

## Deploy the static build

GitHub Pages publishes the repository root from `main`, so a push updates the Studio, Grove and their static modules directly. For Cloudflare Pages, connect this repository with production branch `main`, no framework preset, build command `npm run build` and output directory `dist/studio`. The build stages only the static Studio and Grove editors; Fieldwork World needs its own server.

## Tests, performance and limits

```sh
npm test                                      # 45 Node tests, including 16 Grove and 8 clip-recorder tests
npm run build                                 # stage dist/studio
CHROME=/path/to/chrome .venv/bin/python -u test_grove.py
```

Grove tests cover frame-rate and pointer-sampling independence, hardness/falloff/slope limit, repeated raise → lower → smooth stability, flatten/erode, Expand Land chunk persistence, chunk/core boundaries, clear masks, undo/redo, legacy project loading, byte-stable save/reopen, vegetation after deformation, deterministic islander navigation and relocation, and R16/CSV/OBJ/GLB consistency. The shared clip-recorder tests cover MIME preference, size parsing, letterbox framing and restore, manual ~30 fps frame driving, minimum-frame and empty-recording guards, unsupported browsers and timed-capture fallback. The browser smoke test covers defaults, every brush, shoreline stress, save/open/save identity, weather and slider restore, people spawn/remove/clear/undo, GLB with people, postcard PNG dimensions and editor restore, a fixed 16:9 WebM clip with live framing, restored view and paused state, inspector, command palette, cinematic mode, share links, the gallery, 390 px mobile layout and touch input. CI runs it on Chromium together with the Studio browser test.

Measured on **Apple M1, Chrome 159, ANGLE Metal**: 60 FPS at 1280 × 800 with 32 islanders and storm weather (~44k triangles, 58 draw calls), and 60 FPS at a 390 × 760 viewport on the same machine (a layout/perf check, not a phone benchmark).

Limits: Grove is a heightfield (no caves, overhangs or above-sea-level water bodies); Expand Land allocates chunk memory as you paint and chunks are not unloaded yet; islanders are capped at 220 and exported as static poses; R16 and the Godot helper cover the 20 m core tile; OBJ omits grass and wildflowers; WebM clips depend on browser `MediaRecorder` WebM support, record for up to 12 seconds and are silent; Grove currently ships one temperate green biome, with selectable biome palettes (autumn, sakura, alpine, tropical and more) planned as the next roadmap milestone in [ROADMAP.md](../ROADMAP.md#next-targets).

![Cinematic preview](grove/cinematic.png)
