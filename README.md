# Fieldwork

**Make a moving 3D field in your browser — then take it anywhere.** Pick a scene, shape the terrain and light, download a wallpaper, a self-contained animated page, or real 3D geometry for Godot, Unity, Unreal, Blender, three.js or your own engine. No account, install or build step.

[**Open Fieldwork**](https://lewodro.github.io/fieldwork/) · [Download the editor](https://github.com/lewodro/fieldwork/archive/refs/heads/main.zip) · [Fieldwork World game](world/README.md) · [Scene contract](docs/SPEC.md) · [Engine packs](engines/README.md) · [Engine examples](examples/README.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

![A sunlit meadow rendered by Fieldwork](preview.jpg)

## [Try Grove](https://lewodro.github.io/fieldwork/grove.html) · procedural island editor

[Living Worlds roadmap](ROADMAP.md) · [Weather source](https://github.com/maxliebscher/AllWeatherJS/tree/8e715ffa6f6e8761f96f9fff88a0ad16f54db00a)

![Grove island editor](docs/grove/editor-desktop.png)

Grove makes building a small world feel like drawing: a compact floating palette, a world that fills the screen, gentle time-based strokes and a living island underneath.

1. **Orbit** with a drag (or one finger); scroll or pinch to zoom; middle-drag or shift-drag to pan. Pick a brush from the palette: **Raise**, **Lower**, **Smooth**, **Flatten**, **Expand Land**, **Erode**, **Paint Forest**, **Clear Vegetation** or **People**. The brush panel shows Radius, Strength, Hardness and Falloff for the selected tool. Starting defaults are **2.2 m**, **15%**, **25%** and **Smooth**.
2. **Strokes are continuous and time-based**, not per pointer event. Pointer input updates the cursor; the frame loop interpolates along the stroke at a fixed heightfield snapshot so the target stays stable while the terrain changes beneath it. **Smooth** blends toward an immutable stroke snapshot, **Flatten** locks to its starting elevation, and **Slope limit** in the inspector caps new steepness. A single stroke is one Undo/Redo step. Hold **Space**, right-drag or middle-drag to orbit or pan at any time; left/right buttons and a recenter button are in the view controls.
3. **Expand Land** paints dry beach and low land out into the ocean. The original 20 m island is an 81 × 81 core tile; extra 4 m chunks are allocated on demand as you paint outward. New land supports grass, flowers, shrubs, rocks, forests, shadows, collision data and exports immediately.
4. **Living ecosystems** are deterministic from the seed, masks and terrain: three pine forms, deciduous trees, birch, bushes, small rocks and boulders, tall grass, wildflowers and sandy shorelines. Trees, shrubs and rocks respect elevation, slope and water; painted trees grow in with a short animation and all vegetation reacts to wind.
5. **People**: select **People** and click to place one islander or drag to populate an area. Adjust density, switch **Place / Remove**, **Add a small group** or **Clear islanders**; **Start new islands with islanders** is optional and off by default. Islanders are tiny original low-poly figures with procedural walking, idling, resting, socialising, water and obstacle avoidance, separation and terrain-following movement. Editing terrain recalculates paths and moves anyone left in the water. Population is saved in the project.
6. Weather is still driven by AllWeatherJS — **Breeze**, **Rain**, **Mist**, **Storm** and **Snow**, with wind bearing. Use **F** for a clean cinematic preview (Esc exits), **H** to toggle the inspector, **P** to pause, **V** for Orbit and **1–9** for Raise through People. **Save** writes a Grove JSON project; **Open** restores it; changing the seed or **Reset landscape** grows a fresh island and is undoable.

![Islanders and rain in Grove](docs/grove/editor-people.png)

### Rebuild an island in a game engine

- **Terrain R16** stays the 20 × 20 m core tile: 513 × 513 unsigned little-endian samples over columns x = −10…10 and rows z = −10…10. Decode with `(value − 32768) / 1024` metres; water is y = 0 and the submerged bed is included. Expanded land is in the JSON chunks, GLB and OBJ.
- **Pines CSV** gives one row per pine root in metres: `x_m,y_m,z_m,yaw_rad,scale`. Roots sit on exact 0.25 m grid vertices; use the JSON `heights` (core) and `chunks` (expanded land) for exact heights. Broadleaf trees, birch, shrubs, rocks, grass and flowers are exported in GLB and via the JSON masks/seed.
- **Scene GLB** is the complete static scene: terrain, water, pines, deciduous trees, birch, bushes, rocks, grass, wildflowers and optional islanders in their current pose. Colours are `COLOR_0` vertex colours; units are metres, +Y up. `scenes[0].extras` records seed, weather, counts and explicitly separates static geometry from preview/runtime effects (wind, weather, water ripples and walking are not baked).
- **Static OBJ** carries ground, water and the major vegetation plus optional islanders in metres. Tiny ground cover is omitted to keep the file compact; use GLB for the complete scene.
- **Godot 4** helper: `godot --headless --script test_grove_collision.gd -- /path/island.json /path/pines.csv`. It checks pine roots against the 20 m core heightmap built from `heights`; for expanded worlds use the GLB or read `chunks` in the JSON. Run `npm run build` and `GODOT=godot python -u test_grove.py` to exercise the full browser-to-physics workflow with Playwright.

### Project format and migration

Grove projects remain `format: "grove-1"` and keep the original 81 × 81 `heights` and `trees` arrays at 0.25 m spacing, so older builds and importers can still read the core island. New saves add optional fields: `revision: 2`, `cleared` (ground-cover clear mask), `chunks` (only modified 4 m expansion chunks outside the core), `people` and `settings` (brush defaults, slope limit, initial population). Old `grove-1` files without those fields load unchanged and their core heights/trees are restored exactly. Saving a loaded old project writes the new fields with defaults.

### Tests, limits and performance

- `npm test` runs 16 Grove Node tests alongside the existing core, engine-pack and world suites: frame-rate and pointer-sampling independence, repeated raise/lower/smooth stability, slope limits, flatten and erode, Expand Land and chunk persistence, chunk/core boundaries, clear masks, undo/redo, legacy project loading, byte-stable save/reopen, deterministic vegetation, islander navigation and relocation, and R16/CSV/OBJ/GLB agreement.
- `npm run build` stages `dist/studio` (including `grove/` modules); `CHROME=/path/to/chrome .venv/bin/python -u test_grove.py` drives the built editor in a real browser, including exports, round trips, cinematic mode, people and the 390 px mobile layout.
- Grove requires WebGL 2 and HTTP for the editor. Run `node bin/fieldwork.js serve` and visit http://127.0.0.1:8080/grove.html. The preview uses only the Three.js module already bundled with World and a local MIT-licensed AllWeatherJS build; no CDN, account or server-side simulation is required.
- Limits: the world is a heightfield (no caves, overhangs or water bodies above sea level); Expand Land allocates chunk memory as you paint; islanders are capped at 220 per project and stay on dry, walkable ground; R16 and the Godot helper cover the 20 m core tile; OBJ omits grass/flowers. Measured on Apple M1 (Chrome 159, ANGLE Metal, 1280 × 800): **60 FPS** with 32 islanders and storm weather, about 44k triangles and 58 draw calls. A 390 × 760 viewport measured 60 FPS on the same machine, which is a layout/performance smoke check rather than a phone benchmark.

## New in 2.1.0

Click **Design terrain**, type a seed, then drag across the contour map. Moving up raises the hills and moving right adds roughness. Brush the preview to send a wave through the stems or leave ripples in the pond. The brush is temporary. Save the scene JSON to keep the underlying settings. Without WebGL 2 the studio shows a static sample render and keeps the map and asset downloads available.

### Take a landscape into a game

1. Start with **Quiet pond**. Under **Export**, choose **Light** for a prototype or **Dense** for a close-up. Import the GLB and enable vertex colors in your material. Static meshes freeze the wind. Animated glTF uses morph targets and caps the field at 1,500 blades.
2. For editable native terrain or a collision surface, export **Terrain heightmap**. Read the headerless 513 × 513 grid as unsigned little-endian 16-bit values. Set the extent to 28 × 24.95 metres. Decode height in metres with `(sample - 32768) / 2048`. Columns run from x = −14 to +14 and rows from z = 1.05 to 26. Flip rows if your importer starts at the far edge. The map includes the pond bed. Water surfaces and vegetation are separate from the height data.
3. Keep **Scene JSON** alongside the assets. Use `buildHeightmap(scene)` from the JS API to regenerate the same bytes. See [engine packs](engines/README.md) for engine-specific setup. Importers vary in their support for vertex colors and animation.

### Deploy the studio to Cloudflare Pages

Connect this repo with production branch `main`, no framework preset, build command `npm run build` and output directory `dist/studio`. The build replaces that directory. To preview locally, run `npm run build` and `python3 -m http.server 8080 --directory dist/studio`. Open http://localhost:8080. Only the static editor and its assets are published. [Fieldwork World](world/README.md) needs its own server.

## In the browser studio

[Launch in your browser](https://lewodro.github.io/fieldwork/) or [start with lavender](https://lewodro.github.io/fieldwork/#mode=lavender&seed=18&wind=0.45&density=0.94&height=1.16). For offline use, unzip the download and open **index.html** in a browser. Keep **meadow.js** and **fieldwork-core.js** in the same folder. No server is required for the studio; `node bin/fieldwork.js serve` also serves it on `http://127.0.0.1:8080`.

1. Pick one of the ten scene thumbnails under **Scenes**, or press **Shuffle** on the seed to grow a new landscape with the same settings.
2. Shape the field with live controls: **Flora** (grass, wheat, lavender, reeds, fern, wildflowers), **Wind**, **Density**, **Height**, **Hills**, **Roughness**, **Sun height**, **Water**, **Waterfall** and **Light** (morning, noon, golden hour, dawn, dusk, night, storm). Drag across the field to bend stems.
3. Use the corner icon for an immersive view. Press it again or hit Escape to return. Pause where you like the light.
4. Save scenes by name in this browser, export/import scene JSON to move them between devices, or copy a share link that reopens the scene paused.
5. Choose **Export** and pick an output below.

| Preset | Flora | Light | Character |
| --- | --- | --- | --- |
| Morning meadow | grass | morning | Bright green blades under a high sun |
| Golden wheat | wheat | golden | Dense golden stalks with seed heads |
| Lavender dusk | lavender | dusk | Purple flower spikes in warm low light |
| Windswept hills | grass | golden | Strong wind over high, rough terrain |
| Reed marsh | reeds | dawn | Tall stiff stalks over low hills |
| Fern hollow | fern | noon | Short arching fronds in bright shade |
| Wildflower rise | wildflowers | morning | Green stems with pink and cream blooms |
| Moonlit field | grass | night | Cool moonlight, stars and deep shadow |
| Quiet pond | grass | morning | A still pond in a soft green hollow |
| Mountain falls | grass | morning | A waterfall pouring off a rocky escarpment |

### What you can export

| Output | Where | What you get |
| --- | --- | --- |
| PNG | Studio | 1920 × 1080 desktop, 1080 × 1920 phone, 1080 × 1080 square, or the current view. No UI in the image. |
| Animated HTML | Studio / CLI | One self-contained WebGL 2 page. No buttons, no external requests, respects reduced motion, keeps the chosen framing. |
| glTF / GLB | Studio / CLI | Static baked mesh with vertex colours. Blades, ground and enabled pond, stream and waterfall walls are separate primitives, with transparent materials for water. |
| Animated glTF | Studio / CLI | glTF with one morph target per frame and a stepped `Wind` animation. Water primitives stay static. |
| OBJ | Studio / CLI | Same static geometry (including pond, stream and waterfall) merged with vertex colours for tools that prefer OBJ. |
| PLY | Studio / CLI | Same static mesh as a binary PLY with vertex colours. |
| Scene JSON | Studio / CLI | Canonical scene settings; load it in the studio or in your own code. |
| Wind JSON | Studio / CLI | Wind constants and a sampled gust track for engine integration. |
| Scene link | Studio | A URL that reopens the scene. A `t` parameter starts it paused. |

## Fieldwork World — a shared online meadow

Fieldwork also powers a small multiplayer game in [`world/`](world/README.md): a quiet third-person lavender meadow at dusk where everyone online wanders as glowing wisps. It reuses the Fieldwork core for terrain, flora geometry, colours and wind sway, and adds a zero-dependency presence server.

```sh
node world/server.js
# open http://localhost:8787 in two browser tabs
```

Move with **WASD**, drag to look, press **Space** to rise, **1–4** to emote and **Enter** to chat. Other players appear as named wisps with interpolated motion; emotes ripple in the shared world. The room is in-memory (up to 64 players by default), with no account or persistence, and is deployable with the included [`world/Dockerfile`](world/Dockerfile). See [`world/README.md`](world/README.md) for controls, configuration, deployment and limits.

## Command line

The CLI is dependency-free and needs Node 18 or newer. From a checkout:

```sh
node bin/fieldwork.js list
node bin/fieldwork.js build lavender-dusk --out dist
node bin/fieldwork.js build morning-meadow --format gltf,glb,obj --blades 20000 --out quake
node bin/fieldwork.js build scene.json --format all --out dist
node bin/fieldwork.js build moonlit-field --frames 24 --duration 2 --out moonlit
node bin/fieldwork.js new wildflower-rise --wind 0.9 --seed 808 --out meadow.json
node bin/fieldwork.js validate meadow.json
node bin/fieldwork.js serve --port 8080
```

`npm link` puts `fieldwork` on your PATH if you prefer. Commands:

| Command | Purpose |
| --- | --- |
| `build <preset\|scene.json>` | Bake a scene to `--out` (default `dist`). Formats: `gltf,glb,obj,ply,json,wind,html` or `all`. |
| `new [preset]` | Write a scene JSON with optional overrides (`--flora`, `--seed`, `--wind`, `--density`, `--height`, `--hills`, `--roughness`, `--light`, `--sun`, `--water`, `--fall`, `--out`). |
| `validate <scene.json>` | Normalize and check a scene file, printing warnings; exits non-zero if the file is missing or not valid JSON. |
| `list [--json]` | Print the ten presets, or the full schema tables as JSON. |
| `engines` | List the runtime integration packs (Unity, Godot, Unreal, three.js, Blender). |
| `pack <engine> [--preset <name>] [--out <dir>]` | Copy a runtime pack plus `scene.json` and `wind.json` into a folder. |
| `serve` | Serve the studio and checkout over local HTTP (`--port`, `--host`). |
| `info` | Print version, formats, flora and lighting options. |

Build options: `--blades` (default 12000, or 2000 with `--frames`), `--segments` 1–8 (default 4), `--aspect` (default 16:9), `--time` seconds, `--frames` / `--fps` / `--duration` for animated glTF, `--no-ground`, and the scene overrides above. Run `node bin/fieldwork.js help` for the full list.

A `build lavender-dusk --format all --out dist` produces `dist/lavender-dusk.gltf`, `.glb`, `.obj`, `.ply`, `dist/scene.json`, `dist/wind.json` and a standalone animated page at `dist/index.html`. The studio downloads use the scene's slug as the base name (for example `lavender-dusk.glb`, `lavender-dusk-animated.gltf`, `lavender-dusk.html`, `lavender-dusk-18.png`) plus `wind.json` and `<slug>.json` for scene JSON.

## Same physics in any engine or language

Fieldwork's fields are deterministic from a seed and a small wind model. The JSON scene, terrain height function, per-blade wind equations, blade geometry and colour rules are specified in [`docs/SPEC.md`](docs/SPEC.md) and validated by [`docs/scene.schema.json`](docs/scene.schema.json).

**Runtime engine packs.** [`engines/`](engines/README.md) has ready-to-copy integrations for Unity, Godot 4, Unreal Engine 5, three.js and Blender, with the wind model implemented in each engine's language. Pack one next to your build:

```sh
node bin/fieldwork.js pack unity --preset quiet-pond --out packs/unity
node bin/fieldwork.js engines
```

Each pack includes `scene.json` and `wind.json`, so the values match the exported mesh. [`examples/`](examples/README.md) has dependency-free reference ports of the same contract:

| Language / engine | File |
| --- | --- |
| Python (stdlib) | [`examples/python/fieldwork.py`](examples/python/fieldwork.py) |
| Unity / C# | [`examples/unity/FieldworkWind.cs`](examples/unity/FieldworkWind.cs) |
| Godot 4 / GDScript | [`examples/godot/fieldwork_wind.gd`](examples/godot/fieldwork_wind.gd) |
| Rust (stdlib) | [`examples/rust/fieldwork.rs`](examples/rust/fieldwork.rs) |
| three.js loader | [`examples/three/index.html`](examples/three/index.html) |
| Web embed / direct API | [`examples/web/embed.html`](examples/web/embed.html) |

Axes: **Y up, +Z into the scene, +X right**. The camera is fixed at the studio's 16:9 framing unless another aspect is passed to the CLI. CPU bakes are deterministic for the same inputs in the same JS engine; GPU placement in the studio uses floating-point hashes and can differ slightly across devices.

## Developer API

### Core library (Node or browser)

`fieldwork-core.js` (CommonJS / browser global `Fieldwork`) and `fieldwork-core.mjs` (ES module) expose the schema, presets, physics and exporters. Zero dependencies.

```js
const { buildGLB, bakeScene, normalizeScene, presetScene } = require('./fieldwork-core.js');

const scene = normalizeScene(presetScene('lavender-dusk'));
const glb = buildGLB(bakeScene(scene, { blades: 20000, segments: 4 }));
require('node:fs').writeFileSync('lavender.glb', glb);
```

Useful calls: `presetScene(slug)`, `normalizeScene(input)`, `validateScene(input)`, `terrainHeight(x, z, seed, terrain, water)`, `pondMask`, `pondLevel`, `windSample(scene, t)`, `prepareBlades(scene)`, `bakeScene(scene, options)`, `buildOBJ`, `buildPLY`, `buildGLTF`, `buildGLB`, `buildSceneJSON`, `buildWindJSON`, `buildStandaloneHTML`, `sceneToQuery`.

### WebGL 2 renderer

Copy `meadow.js` next to your page. `window.meadow(canvas)` returns `render(scene, seconds)`; you own canvas size, the frame loop and pointer input.

```html
<canvas id="field" width="1280" height="720"></canvas>
<script src="./meadow.js"></script>
<script>
  const render = window.meadow(document.querySelector('#field'));
  const scene = {
    flora: 'wildflowers', seed: 64, wind: 0.7, density: 0.9, height: 0.9,
    terrain: { hills: 0.8, roughness: 1 }, light: 'morning', sun: 0.768,
    x: -10, y: 0            // pointer 0..1 from top-left; x < 0 disables the brush
  };
  let time = 0, previous = 0;
  function frame(ms) {
    if (previous) time += Math.min(0.1, (ms - previous) / 1000);
    previous = ms;
    render(scene, time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
</script>
```

`flora`: `grass`, `wheat`, `lavender`, `reeds`, `fern`, `wildflowers`. `light`: `morning`, `noon`, `golden`, `dawn`, `dusk`, `night`, `storm`. Ranges: seed 1–99999, wind 0–2, density 0.2–1, height 0.5–1.5, hills/roughness 0–2, sun height 0.3–0.95, water and waterfall 0–1. Render once at a fixed time for a still. Stop requesting frames when hidden. See [`examples/web/embed.html`](examples/web/embed.html) for an embeddable example.

### Backwards compatibility

Old links such as `#mode=lavender&seed=18&t=2` and old `fieldwork-v1` local storage still load and are migrated on first open. The v2 studio stores named saves under `fieldwork-v2`. Unknown scene fields are ignored; out-of-range numbers are clamped.

## Engineering notes

[Lovis Odin's Cloud Lab](https://github.com/lovisdotio/cloud-lab) inspired the seeded scene and caller-controlled clock. Fieldwork uses original shaders and three draw calls:

1. A full-screen triangle draws the sky, sun/moon, stars and four overlapping ridgelines.
2. A terrain mesh establishes depth between the hills. Roots follow the same `terrainHeight` function used by the CPU bake.
3. Each blade is a ten-vertex triangle strip. A hash of instance ID and seed places roots with more detail near the camera. Spatial waves move neighboring blades together. Squared tip displacement keeps roots planted, and profile tables add seed heads, flower spikes and broad fronds on top. The pointer applies a local screen-space bend.

At 16:9 and full density the field draws up to 136,000 stems. Lower density or canvas resolution on slower GPUs. The CPU exporter emits the same 10-vertex, 8-triangle blade layout with per-vertex colours, so exported geometry matches the studio's composition.

See also [Al-Ro's grass instancing demo](https://al-ro.github.io/projects/grass/) for a Three.js approach.

## Testing

```sh
npm test                          # 20 Node tests: 12 core/exporter/CLI + 3 engine packs + 5 world server
npm run test:core                 # core tests only
npm run test:world                # world presence/chat tests only
python3 -m pip install playwright && python3 -m playwright install chromium
python3 test.py                   # studio browser smoke test
CHROME=/path/to/chromium .venv/bin/python -u world/test/smoke.py   # world browser smoke test
python3 tools/shoot-presets.py    # regenerate presets.jpg and preview.jpg
```

Set `CHROME=/path/to/chromium` to use an existing browser binary with `test.py`, `world/test/smoke.py` or `tools/shoot-presets.py`. The studio browser smoke test requires WebGL 2 and covers all presets, legacy import, sliders, brush, save/restore, named saves, JSON round-trip, mobile layout, exports (PNG, HTML, glTF, GLB, OBJ, PLY, wind JSON) and standalone HTML playback with reduced motion. The world smoke test opens two isolated browser contexts and checks presence, movement replication, chat, remote emotes and leaving. The editor and world themselves have no Python or Node package dependency (the world UI uses a vendored copy of Three.js).

## Limits and notes

- The camera is fixed; there is no free-fly camera or video export yet. Use animated glTF or the animated HTML for motion.
- PNG is rendered by the browser canvas; very large sizes depend on the device's canvas limits.
- GPU placement is repeatable on the same device but not guaranteed bit-identical across GPUs. CPU bakes are deterministic for the same JS engine and inputs.
- Animated glTF uses morph targets sampled at 12 fps by default; raise `--fps` / `--frames` for smoother playback, or drive the wind equations directly in your engine.
- When opened offline, **Copy scene link** copies a scene payload instead of a public URL. Saves live in this browser's local storage; clearing site data removes them.
- **Fieldwork World** is a single-process prototype: no accounts, persistence, rooms or moderation yet. The world smoke test uses two isolated browser contexts and exercises the full presence loop; `world/README.md` covers deployment with the included Dockerfile.
- Blank page or WebGL error? Use a current browser with hardware acceleration. The CLI and exported files still work, and [preview.jpg](preview.jpg) is a static fallback.
