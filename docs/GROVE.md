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
| **Biome** | Paint the selected biome preset into the terrain with blended borders | `B` |

Other controls: **Space** + drag orbits from any tool; right-drag orbits; middle-drag pans; left/right/zoom/recenter buttons sit in the view controls; `[` / `]` adjust radius; `E` or the walk button toggles the first-person Walk preview (`Esc` exits; see [Walk preview](#walk-preview)); in walk, **WASD**/arrows walk, **Shift** runs, dragging looks around, **Space** toggles auto-stroll, and left/right rotate the view; `T` cycles the light (`Day → Golden hour → Dusk → Night → Dawn`; see [Daylight](#daylight)); `F` toggles cinematic preview (`Esc` exits); `H` toggles the inspector; `P` pauses weather and simulation; `Ctrl/⌘ Z` and `Shift+Ctrl/⌘ Z` undo and redo; mouse, stylus pressure and touch/pinch are supported. In the inspector's **Biome** section, pick one of the nine presets and press **Apply … to island** to fill the whole island, or select the Biome tool (`B`) and paint mixed regions. New land created with **Expand Land** inherits the active preset biome.

The contextual brush panel starts at **Radius 2.2 m**, **Strength 15%**, **Hardness 25%**, **Falloff Smooth**. Hardness controls the flat inner plateau; Falloff switches between smooth and linear; **Slope limit** in the inspector defaults to **1.2** and caps how steep edits can become without making existing terrain steeper.

## Share links and view links

The inspector's **Copy share link** button copies a URL carrying the seed, weather, light, wind bearing, brush settings and current islander count. Grove also reads those parameters on load, so templates and shared seeds open ready to play:

| Parameter | Example | Meaning |
| --- | --- | --- |
| `seed` | `seed=42` | Procedural island seed, 1–99999 |
| `weather` | `weather=rain` | `fair`, `rain`, `fog`, `storm` or `snow` |
| `light` | `light=golden` | `dawn`, `day`, `golden`, `dusk` or `night` (default `day`; unknown values fall back to Day) |
| `bearing` | `bearing=120` | Wind direction in degrees, 0–359 |
| `radius` | `radius=2.8` | Brush radius in metres, 0.5–8 |
| `strength` | `strength=20` | Brush strength percentage, 1–100 |
| `hardness` | `hardness=40` | Brush hardness percentage, 0–100 |
| `slope` | `slope=1.2` | Slope limit, 0.4–3 |
| `falloff` | `falloff=linear` | `smooth` or `linear` |
| `density` | `density=60` | People brush density percentage, 10–100 |
| `initial` | `initial=1` | Start new islands with a small group of islanders |
| `people` | `people=8` | Start with up to 40 islanders placed deterministically |
| `biome` | `biome=jungle` | Active/generator biome: `jungle`, `cherry`, `plains`, `savanna`, `tundra`, `swamp`, `void`, `sunstone`, `glacier` |

Example: `grove.html?seed=7&weather=rain&light=golden&bearing=120&radius=2.2&strength=15&hardness=25&slope=1.2&falloff=smooth&people=8`.

**Copy view link** (also reachable from the ⌘K palette or `window.Grove.getViewUrl()`) adds the camera and presentation state on top of the same parameters, and copies the result. A base share link never contains camera state.

| View parameter | Example | Meaning |
| --- | --- | --- |
| `yaw`, `pitch`, `dist` | `yaw=0.9&pitch=0.3&dist=26` | Orbit camera angles (radians) and distance (metres), clamped on load |
| `tx`, `ty`, `tz` | `tx=1.5&ty=0.5&tz=-1.25` | Orbit look-at target in world metres |
| `walk` | `walk=1` | Open directly in first-person walk mode |
| `wx`, `wz` | `wx=-6.5&wz=-2.1` | Saved walk position; respawns on the nearest dry loaded land |
| `wyaw`, `wpitch` | `wyaw=5.705&wpitch=-0.05` | Saved walk look direction (radians); pitch is clamped |
| `stroll` | `stroll=1` | Resume auto-stroll after spawning in walk mode |
| `cinematic` | `cinematic=1` | Enter cinematic preview on load (hides the interface) |

Walk views send `walk=1` and the `w*` pose instead of the orbit parameters; cinematic state is appended to either. Numbers are trimmed of trailing zeros (`yaw=0.9`, `dist=26`). The gallery's four **Moments** are ordinary links built from these parameters — for example `grove.html?seed=42&weather=fair&biome=void&people=10&light=night&pitch=0.3&dist=28&yaw=0.9&cinematic=1`.

Share and view links reproduce seed, weather, light, brush settings, starting population and (for view links) camera framing. Custom sculpted terrain, masks and exact islander positions live in the saved Grove JSON export; day lighting is not stored in `grove-1` JSON. `window.Grove.getState()` exposes the active `daylight`, `daylightName` and `light` (`sunIntensity`, `sunColor`, `hemiIntensity`, `exposure`, `fogDensity`, `starsOpacity`, `starsVisible`).

## Daylight

The **Weather** panel's **Light** select — or **T** — switches between five time-of-day presets defined in the zero-dependency [`grove/daylight.js`](../grove/daylight.js) module:

| Preset | Mood | Sky | Stars & ambient |
| --- | --- | --- | --- |
| **Day** | Clear daylight, soft blue sky, neutral warm sun (default) | `#8ec0d4 → #cfe2df` | No stars, neutral particles |
| **Golden hour** | Low amber sun, long shadows, peach horizon | `#456fa6 → #ffb56b` | No stars, slightly brighter particles |
| **Dusk** | Deep violet sky, rose horizon, embers | `#2c356a → #e57e7b` | Faint stars, glowing particles boosted |
| **Night** | Moonlit island under stars | `#050b1c → #162545` | Full stars, particles boosted to 1.45× |
| **Dawn** | Cool blue morning, soft rose-gold horizon | `#5d7cae → #f6c3a1` | Trace stars, gentle particle boost |

Each preset sets a sky gradient, cloud colour, fog base, sun direction/colour/intensity and cloud dimming, hemisphere sky/ground fill, exposure, water tint, ambient-particle boost and star strength. Grove applies the values to a sky-dome shader (horizon→zenith gradient that follows the camera focus), directional sun (and shadow map refresh), `THREE.FogExp2`, hemisphere/ambient lights, tone-mapping exposure, water colour and a deterministic 260-point star dome. Transitions cross-fade every value over `0.8 s` with a smoothstep curve; reduced-motion users switch immediately. Weather stays independent and layers on top — clouds and fog dim the sun and stars, precipitation still falls, and golden hour in the rain is valid. Biome ambient particles use the preset's `ambientBoost` (most visible at dusk/night).

The module exports immutable `DAYLIGHTS` and `DAYLIGHT_IDS`, `normalizeDaylight`, `isDaylight`, `getDaylight`, `nextDaylight`, `mixHex`, `mixDaylight` and `daylightIsDark` (true when stars ≥ 0.5, used for dark-state tests). Load `?light=night`, call `window.Grove.setDaylight('golden')` or use the palette's `Light · …` commands. Glacier-Glass's `0.2` emissive storm glow and caustics still key off the storm/fog weather state; lighting itself is runtime and share-link state, never written into project JSON or geometry exports.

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

## Biomes

Grove's island builder and Three.js renderer share nine biome presets from the zero-dependency [`fieldwork-biomes.js`](../fieldwork-biomes.js) module (also usable by Studio's `meadow()` renderer). **Plains** is the default and preserves the classic green island.

| Biome | Grass | Kind | Density | Ground flora & rules |
| --- | --- | --- | --- | --- |
| **Jungle** | `#59C93C` | Realistic `roughness 0.80` | 0.92 | Broad-leaf ferns, dense tropical shrubs and low vines; lush broadleaf canopy. |
| **Cherry Grove** | `#B6DB61` | Realistic `roughness 0.84` | 0.72 | Soft grass tufts, pink petal decals and flowering weeds; pink blossom trees. |
| **Plains** | `#91BD59` | Realistic `roughness 0.88` | 0.65 | Mixed grass blades, wildflowers and occasional reed clusters. |
| **Savanna** | `#BFB755` | Realistic `roughness 0.94` | 0.35 | Tall thin dry stalks; sparse cover with exposed dry dirt patches. |
| **Snowy Tundra** | `#80B497` | Realistic `roughness 0.62` | 0.58 | Frost-crusted sedge tufts and low evergreen shrubs; top-down frost mask on upward-facing normals. |
| **Swamp** | `#6A7039` | Realistic `roughness 0.90` | 0.80 | Cattails, dark mossy mounds and lily pads/reed transitions at shallow shorelines. |
| **Void-Ink Iridescent** | `#0D0D12` | Magical | 0.62 | Sharp crystalline blades with Fresnel iridescence (`#00F5D4`, `#9B5DE5`, `#F15BB5`) and a local emissive ripple/trail around the brush cursor and walking islanders. |
| **Sunstone Copper-Gold** | `#D48C46` | Magical `metalness 0.82`, `roughness 0.25` | 0.45 | Rigid metallic-sheen reeds and faceted succulents with warm specular highlights. |
| **Glacier-Glass Periwinkle** | `#A8C0FF` | Magical `opacity 0.62`, `subsurface 0.65` | 0.58 | Slow-swaying translucent needle ice reeds; `0.2` emissive glow in storm/fog states and coloured caustics projected on nearby terrain. |

**Blending and variation.** Each 0.25 m terrain cell stores a biome id. A 5×5 binomial splat kernel (`GroveWorld.getBiomeMixCell`) turns those ids into smooth weights at borders; terrain vertex colours, ground-cover instance tints and tree/rock tints all blend from those weights, so painted edges interpolate between grass albedos and foliage palettes. Every scattered plant receives deterministic ±5% hue/value jitter (`jitterColor`). The shared sway shader scales displacement by actual instance blade height (`instanceMatrix` vertical scale), so tall reeds and crystals sway more than short tufts, and per-biome sway scales slow Glacier-Glass needles.

**Separate vegetation.** Ground cover uses species-specific geometry caches (`fern`, `shrub`, `vine`, `tuft`, `petal`, `grass`, `reed`, `dryStalk`, `sedge`, `evergreen`, `cattail`, `moss`, `lilypad`, `crystal`, `sunreed`, `succulent`, `icereed`) and biome-keyed instanced pools (`ground-fern-jungle`, `ground-crystal-void`, …) instead of one shared grass mesh. Trees and bushes are rebuilt with biome leaf palettes; rocks and flowers receive blended biome tint colours. Tundra terracing is frosted in vertex colours via `frostWeight(tundraWeight, normal.y)`; swamp lily pads only spawn along shallow water edges; savanna cover density drops to 0.35 with dirt patches showing through.

**Saving and exports.** `settings.biome` stores the active preset. Projects with any non-Plains cell add an optional `biomes` array (81 × 81 biome indices) and per-chunk `b` arrays; old `grove-1` files without them load as Plains. Share links include `biome=`. GLB ground nodes carry biome-specific species geometry and `scenes[0].extras.biome` records the active preset, material profile and blend shares; OBJ keeps its compact major-vegetation scope and skips ground cover.

**Ambient particles.** Each biome defines an `ambient` particle profile in `fieldwork-biomes.js` (`kind`, `colors`, `count`, `size`, `opacity`, `speed`, `rise`, `sway`, `wind`, `swirl`, `blink`, `additive`, `ceiling`). Grove draws up to 160 procedural-sprite particles around the camera focus, rebuilds the field with a short fade when the dominant biome under the camera changes (walking across a border or applying a biome), and wraps particles around the focus with wind, sway, swirl and blink. The profiles are:

| Biome | Ambient kind | Look |
| --- | --- | --- |
| **Jungle** | `firefly` | Golden-green fireflies and glowing pollen drifting upward |
| **Cherry Grove** | `petal` (120) | Falling pink and white blossom petals |
| **Plains** | `pollen` | Soft drifting pollen and dandelion fluff |
| **Savanna** | `dust` | Warm dust motes carried on the wind |
| **Snowy Tundra** | `flurry` | Slow frost flurries |
| **Swamp** | `firefly` | Dim green-yellow fireflies hovering over the water |
| **Void-Ink Iridescent** | `mote` (84, additive) | Cyan, violet and magenta glowing motes |
| **Sunstone Copper-Gold** | `ember` (68, additive) | Rising gold and orange embers |
| **Glacier-Glass Periwinkle** | `spark` (84, additive) | Twinkling periwinkle-white ice sparkles |

Ambient particles are runtime preview effects: they are not part of GLB/OBJ/Godot exports or Grove JSON saves.

## Walk preview

Press **E** or the walk button in the view controls to drop from the orbit camera to eye level (`1.62 m`) on dry, loaded land near the current camera focus. The walk camera widens the field of view to `60°` (orbit uses `40°`) and follows terrain height with a gentle head-bob.

| Input | Action |
| --- | --- |
| **W A S D** / arrow keys | Walk forward, strafe and step back |
| **Shift** | Run |
| Drag | Look around (pitch clamped to ±1.15 rad) |
| **Space** or **Stroll** button | Toggle auto-stroll, which steers around ponds and shorelines |
| Left/right rotate buttons | Turn the view |
| Near/far zoom buttons | Narrow or widen the walk field of view |
| **E** / **Exit walk** | Leave walk and restore the orbit camera and field of view |
| **Esc** | Leave cinematic preview first, then walk |

The pure movement rules live in [`grove/walk.js`](../grove/walk.js) so they can be tested in Node: `findWalkSpawn` picks the nearest dry, allocated cell around the requested point; `walkStep` moves with water, shore-margin (`0.14 m`) and shoulder-margin (`0.3 m`) checks, slides along blocked edges and clamps to loaded chunks; `strollHeading` steers auto-stroll toward open land, preferring the current heading. Walk composes with cinematic preview (`F` hides the interface and shows an **Exit walk · Esc** pill), the Void-Ink ripple follows the walker's feet while moving, shadows refresh around the walker and the sun, weather and ambient particles focus on the walker. Exiting walk restores the untouched orbit camera state. The orbit **Recenter** button respawns at the nearest dry loaded land while walking. `window.Grove.getState()` exposes `walk: {active, x, z, eyeY, yaw, pitch, auto, moving, fov}` and `ambient: {biome, kind, count}`; `window.Grove.setWalk(on)` toggles walk for tests.

## Project format and migration

Grove projects stay `format: "grove-1"` and keep the original 81 × 81 `heights` and `trees` arrays at 0.25 m spacing, so older builds and importers can still read the core island. New saves add optional fields:

- `revision: 2`
- `cleared` — ground-cover clear mask
- `chunks` — only modified 4 m expansion chunks outside the core (terrain, tree/clear masks and, when present, `b` biome arrays)
- `people` — islander state
- `settings` — brush defaults, slope limit, initial population and active `biome` preset
- `biomes` — optional 81 × 81 core biome crop, written only when at least one core cell differs from the default Plains biome

Old `grove-1` files without those fields load unchanged and their core heights and trees are restored exactly (biome cells default to Plains). Saving a loaded old project writes the new fields with defaults. Save → Open → Save is byte-identical. Daylight is runtime and share-link state only: it is not part of the JSON format, and loading a project leaves the current light preset alone.

## Engine exports

| Export | Coverage | Notes |
| --- | --- | --- |
| **Grove JSON** | Full project | Core arrays plus optional chunks, masks, people and settings. Byte-stable. |
| **Scene GLB** | Complete static scene | Terrain, water, all vegetation (biome-specific ground cover grouped by species, e.g. “Soft grass tufts”, “Petal decals”) and optional islanders in current pose. Vertex colours, metres, +Y up. `scenes[0].extras` separates static geometry from runtime effects and records `biome` (active preset, material profile and blend shares). |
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
npm test                                      # 62 Node tests: core 14, engines 3, Grove 16, biomes 6, walk 5, daylight 5, clip 8, World 5
npm run test:biomes                           # biome presets, blending, scatter, ambient and metadata tests
npm run test:walk                             # walk-preview movement, clamping, sliding and auto-stroll tests
npm run test:daylight                         # daylight presets, normalizing, cycling, mixing and dark-state tests
npm run build                                 # stage dist/studio
CHROME=/path/to/chrome .venv/bin/python -u test_grove.py
CHROME=/path/to/chrome .venv/bin/python -u test_biomes.py
```

Grove tests cover frame-rate and pointer-sampling independence, hardness/falloff/slope limit, repeated raise → lower → smooth stability, flatten/erode, Expand Land chunk persistence, chunk/core boundaries, clear masks, undo/redo, legacy project loading, byte-stable save/reopen, vegetation after deformation, deterministic islander navigation and relocation, and R16/CSV/OBJ/GLB consistency. The biome tests cover all nine grass hex and material profiles (Fresnel iridescence, metalness/roughness, subsurface/emissive rules), species/density scatter rules, per-instance ±5% jitter, splat blending across borders, biome painting with undo/redo, generator-biome expansion, save/load and validation, ecosystem determinism per biome, ambient particle profiles and export metadata. The walk-preview tests cover dry loaded-land spawning, water/shore and shoulder margins, loaded-chunk clamping, wall sliding, and auto-stroll heading around ponds. The daylight tests cover the five preset ids, normalizing unknown values to Day, cycle order, hex/daylight mixing with exact endpoints and dark-state detection. The shared clip-recorder tests cover MIME preference, size parsing, letterbox framing and restore, manual ~30 fps frame driving, minimum-frame and empty-recording guards, unsupported browsers and timed-capture fallback. The browser smoke test covers defaults, every brush, shoreline stress, save/open/save identity, weather and slider restore, daylight presets plus `T` cycling, base share links (no camera state) and view links for orbit and walking/stroll/cinematic views, people spawn/remove/clear/undo, GLB with people, postcard PNG dimensions and editor restore, a fixed 16:9 WebM clip with live framing, restored view and paused state, inspector, command palette, cinematic mode, the 18-card gallery (four Moments, four Grove islands, ten Studio scenes), 390 px mobile layout and touch input. The biome browser test applies all nine presets through the inspector, checks flora, paints a blended region with the Biome brush, verifies undo, inspects GLB nodes/metadata, loads a `?biome=glacier` URL, renders every biome through Studio's `meadow()` renderer, and drives the walk preview (eye height, WASD movement, drag look, auto-stroll, cinematic composition, Esc restore, ambient swap from cherry petals to void motes). CI runs all four browser tests on Chromium.

Measured on **Apple M1, Chrome 159, ANGLE Metal**: 60 FPS at 1280 × 800 with 32 islanders and storm weather (~44k triangles, 58 draw calls), and 60 FPS at a 390 × 760 viewport on the same machine (a layout/perf check, not a phone benchmark).

Limits: Grove is a heightfield (no caves, overhangs or above-sea-level water bodies); Expand Land allocates chunk memory as you paint and chunks are not unloaded yet; islanders are capped at 220 and exported as static poses; R16 and the Godot helper cover the 20 m core tile; OBJ omits ground cover (grass, wildflowers and biome ground flora); WebM clips depend on browser `MediaRecorder` WebM support, record for up to 12 seconds and are silent. Biomes are stored as per-cell ids blended with a 5×5 splat kernel; Void-Ink's ripple follows the brush cursor, the nearest walking islander and the walk-preview camera's feet rather than every entity individually. Daylight presets (Dawn, Day, Golden hour, Dusk, Night) are runtime and link state: they cross-fade sky, sun, ambient, exposure, water and stars on top of independent weather, and are not stored in `grove-1` JSON or geometry exports. Glacier-Glass's `0.2` emissive glow and caustic strength still key off the storm/fog weather state, and heavy cloud cover still dims the sun and stars. Walk preview moves over already-loaded dry, allocated land only — there is no swimming, jumping or chunk streaming — and clamps to loaded chunks while sliding along shore and wall edges. View links restore camera, walk pose, auto-stroll and cinematic state, not terrain edits. Ambient particles are runtime preview effects drawn from up to 160 tinted sprites around the camera focus, follow the dominant biome under the camera, and are never written into JSON, GLB, OBJ or Godot exports.

![Cinematic preview](grove/cinematic.png)
