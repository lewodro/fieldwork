<div align="center">

# Fieldwork

### Paint living 3D worlds in your browser. Take them anywhere.

Sculpt procedural fields and islands, grow ecosystems, add weather and tiny inhabitants — then export real 3D assets for **Godot, Unity, Unreal, Blender, three.js** or the web. Free, open source, zero install, no build step.

[Live Studio](https://lewodro.github.io/fieldwork/) · [Live Grove](https://lewodro.github.io/fieldwork/grove.html) · [Gallery](https://lewodro.github.io/fieldwork/gallery.html) · [Export guide](docs/GROVE.md#engine-exports) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-1f5a43?style=flat-square)](LICENSE)
[![Runtime dependencies: 0](https://img.shields.io/badge/runtime%20dependencies-0-347a5d?style=flat-square)](#run-locally)
[![Build step: none](https://img.shields.io/badge/build%20step-none-2c6a53?style=flat-square)](#run-locally)
[![CI](https://img.shields.io/github/actions/workflow/status/lewodro/fieldwork/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/lewodro/fieldwork/actions/workflows/ci.yml)
[![Tests: 62 passing](https://img.shields.io/badge/tests-62%20passing-1f5a43?style=flat-square)](#testing)
[![GitHub stars](https://img.shields.io/github/stars/lewodro/fieldwork?style=flat-square&color=347a5d)](https://github.com/lewodro/fieldwork/stargazers)

</div>

| Fieldwork Studio | Grove |
| :---: | :---: |
| [![Fieldwork Studio](preview.jpg)](https://lewodro.github.io/fieldwork/) | [![Grove island editor](docs/grove/editor-desktop.png)](https://lewodro.github.io/fieldwork/grove.html) |
| Moving procedural fields for wallpapers, web backgrounds and engine assets | Procedural island editor: sculpt, grow forests, add islanders, change the light, walk the shore and export |

## Start here

| I want to… | Open | What you get |
| --- | --- | --- |
| Paint a moving field and export assets | [**Studio →**](https://lewodro.github.io/fieldwork/) | Ten seeded scenes, live sliders, PNG / WebM / HTML / glTF / GLB / R16 exports |
| Sculpt an island, add islanders and record a clip | [**Grove →**](https://lewodro.github.io/fieldwork/grove.html) | Ten brushes, endless land, weather, five times of day, islanders, walk mode, GLB / OBJ / R16 / CSV / PNG / WebM |
| Browse ready-made worlds | [**Gallery →**](https://lewodro.github.io/fieldwork/gallery.html) | Four curated Grove Moments, four island starts and ten Studio scenes as live shareable links |
| Bake assets from the terminal | [**CLI →**](#command-line) | glTF, GLB, OBJ, PLY, standalone HTML, JSON and wind data without a browser |
| Embed the renderer or core | [**Developer API →**](#developer-api) | `window.meadow(canvas)` and `Fieldwork` exports with zero dependencies |
| Take the wind into my engine | [**Engine packs →**](engines/README.md) | Native runtime packs for Godot 4, Unity, Unreal, three.js and Blender |

**Sections:** [What's new](#whats-new) · [Why Fieldwork](#why-fieldwork) · [Architecture](#how-it-fits-together) · [Gallery](#gallery--open-a-world-in-one-click) · [Studio](#fieldwork-studio) · [Grove](#grove--procedural-island-editor) · [Biomes](#biomes) · [World](#fieldwork-world--a-shared-online-meadow) · [Run locally](#run-locally) · [CLI](#command-line) · [Engine packs](#same-physics-in-any-engine-or-language) · [API](#developer-api) · [Testing](#testing) · [Limits](#limits-and-notes)

## What's new

- **Golden hour + Share a walk** — Grove now has five times of day (**Dawn, Day, Golden hour, Dusk, Night**): pick one under **Light**, press **T** to cycle, or pass `?light=golden`. The sky dome, sun angle and colour, ambient fill, exposure, water, shadows and a star field cross-fade over 0.8 seconds, and each biome's ambient particles glow brighter after dark. **Copy view link** (`#shareView`) saves your exact orbit framing, or your first-person walk pose, auto-stroll and cinematic state, so a shared link reopens the moment as you framed it. The **Gallery** adds four curated **Moments** (golden-hour Cherry Grove, Void-Ink after dark, Sunstone dusk, Glacier-Glass dawn) alongside the island starts and Studio scenes — 18 live worlds in total. See [Moments](#moments) and [docs/GROVE.md](docs/GROVE.md).
- **Walk the island** — Grove's first-person **Walk** preview (`E` or the walk button in the view controls) drops the camera to eye level on dry, loaded land. Move with **WASD**/arrows, hold **Shift** to run, drag to look, press **Space** (or tap **Stroll**) for hands-free auto-strolling that steers around ponds and shorelines, and press **F** to combine walking with cinematic preview for clean clips. Each biome also has its own **ambient particle field** — falling cherry petals, glowing Void-Ink motes, rising Sunstone embers, fireflies, frost flurries and more. See [Biomes](#biomes) and [docs/GROVE.md](docs/GROVE.md).
- **Nine Grove biomes** — six realistic grass palettes (Jungle, Cherry Grove, Plains, Savanna, Snowy Tundra, Swamp) and three magical materials (Void-Ink Iridescent, Sunstone Copper-Gold, Glacier-Glass Periwinkle), each with its own vegetation, density and rendering rules. Blend borders with the new **Biome** brush or apply a preset to the whole island. See [Biomes](#biomes).
- **Clean WebM clips in Studio and Grove** — record 2–12 seconds at 30 fps with no interface in frame. Pick the current view or a fixed 16:9, 9:16 or 1:1 size with a live framing preview; Studio and Grove share the zero-dependency [`fieldwork-clip.js`](fieldwork-clip.js) recorder.
- **Redesigned Studio + shared theme slider** — bright ivory by default, ink-dark on demand, persisted across Studio, Grove and Gallery, with a ⌘K command palette and command-palette export entries.
- **Verified in CI** — 62 Node tests plus Studio, Grove, shared-UI and biome browser smoke tests, including encoded WebM dimensions, biome export metadata, walk-preview movement rules, daylight presets and mixing, view-link params, ambient particle presets and the 18-card Gallery. CI also verifies the committed UI bundle is in sync.

## Why Fieldwork?

- **It feels like drawing.** Direct manipulation, gentle time-based brushes, contour-following previews, live weather and a clean cinematic view. No modal dialogs or a wall of settings.
- **Zero install, zero build step, zero runtime dependencies.** Just static files and native ES modules. Open it on GitHub Pages, drop it into any site, or run it from a folder.
- **Real engine output, not a toy screenshot.** Export GLB/glTF, OBJ, PLY, R16 heightmaps, vegetation CSV, wind data and scene JSON — with runtime packs for Godot, Unity, Unreal, three.js and Blender so the wind keeps moving in your engine.
- **Deterministic and hackable.** Seeded terrain and flora, documented physics, a dependency-free core, a CLI, and tests that compare the browser, exporters and game engines.
- **Four surfaces, one core.** [Studio](#fieldwork-studio), [Grove](#grove--procedural-island-editor), [Gallery](#gallery--open-a-world-in-one-click) and [World](#fieldwork-world--a-shared-online-meadow) all build on the same small runtime — and every editor tab is also a library.

## How it fits together

<p align="center">
  <img src="docs/architecture.svg" alt="Fieldwork architecture: Studio, Grove, Gallery and World share one zero-dependency runtime that feeds the CLI exporters and engine runtime packs" width="100%">
  <br>
  <sub>One zero-dependency runtime powers Studio, Grove, Gallery and World — and feeds the CLI and engine packs.</sub>
</p>

The browser apps are static files with no bundler at runtime. `fieldwork-core.js` owns the scene schema, physics and exporters; `meadow.js` is the WebGL 2 field renderer; `fieldwork-biomes.js` defines the nine shared biome presets and material/scatter rules; `fieldwork-clip.js` records WebM clips; `fieldwork-theme.js` and the committed `fieldwork-ui.js` bundle provide the shared theme slider and command palette. Grove's island modules live in [`grove/`](grove) — including the pure `daylight.js` presets and `walk.js` movement rules — and reuse the Three.js build vendored for World.

## Gallery — open a world in one click

[**Open the Gallery →**](https://lewodro.github.io/fieldwork/gallery.html)

Eighteen hand-tuned worlds live on one page as shareable links: four curated Grove **Moments** in changing light, four Grove island starts (fair coast, rain, storm and snow) and all ten Studio presets. Moments open directly in cinematic preview with the exact camera, weather and light restored; every other card opens its editor with seed, weather, wind, light, brush settings and optional island population already applied. **Copy link** gives you a URL to share. Make something great and send it in — the best worlds will be featured in the gallery.

<p align="center">
  <a href="https://lewodro.github.io/fieldwork/gallery.html"><img src="docs/gallery.png" alt="Fieldwork Gallery — hero of Cherry Grove at golden hour with Moments, Grove island and Studio filters" width="100%"></a>
  <br>
  <sub>Filter and search 18 live worlds — four Moments, four Grove islands and ten Studio scenes — then open one in the editor or copy a shareable link.</sub>
</p>

## Fieldwork Studio

[**Open the Studio →**](https://lewodro.github.io/fieldwork/) · [Scene spec](docs/SPEC.md)

Pick one of ten scenes, shape flora, wind, terrain, water, sun and lighting, then export a wallpaper, a self-contained animated page or game-ready geometry.

| Current Studio | See it in motion |
| :---: | :---: |
| [![Fieldwork Studio editor](docs/studio/editor.png)](https://lewodro.github.io/fieldwork/) | ![Fieldwork Studio demo — switching presets and bending stems](docs/demo-studio.gif) |
| The redesigned ivory-light editor: presets, terrain design, export and theme slider | Switch presets, bend the stems with your cursor and reshape the light |

1. Pick a scene below, or press **Shuffle** to grow a new landscape from the same settings.
2. Shape the field with live controls: **Flora**, **Wind**, **Density**, **Height**, **Hills**, **Roughness**, **Sun height**, **Water**, **Waterfall** and **Light** (morning, noon, golden hour, dawn, dusk, night, storm). Drag across the field to bend stems.
3. Use the corner icon for an immersive view. Pause where you like the light, then export.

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

### Studio highlights

- **Design terrain** — type a seed, drag the contour map upwards for taller hills and right for rougher ground.
- **Brush wakes** — sweep the preview to send waves through the stems and ripples across the pond.
- **Game assets** — clear-cut glTF/GLB/OBJ/PLY plus an R16 terrain heightmap with documented scale and axis order.
- **Clips** — record a 2–12 second WebM straight from the canvas at 30 fps, with no interface in frame. Pick the current view or a fixed 16:9 (1920 × 1080), 9:16 (1080 × 1920) or 1:1 (1080 × 1080) frame with a live framing preview.
- **Theme + palette** — light/dark toggle top-right, persisted in `localStorage` and controllable with `?theme=dark|light`; ⌘K / Ctrl+K opens the command palette.
- **Offline-friendly** — without WebGL 2 the studio keeps terrain design, the contour map and asset downloads available behind a static preview.

### What you can export

| Output | Where | What you get |
| --- | --- | --- |
| PNG | Studio | 1920 × 1080 desktop, 1080 × 1920 phone, 1080 × 1080 square, or the current view. No UI in the image. |
| WebM clip | Studio / Grove | 2, 4, 8 or 12 second recording at 30 fps via `canvas.captureStream()` + `MediaRecorder`, with no interface, microphone or screen capture. Studio records the current view, 16:9 (1920 × 1080), 9:16 (1080 × 1920) or 1:1 (1080 × 1080); Grove records the current view, 16:9 (1280 × 720), 9:16 (720 × 1280) or 1:1 (1080 × 1080) with a live framing preview. Browser must support WebM recording; otherwise PNG, postcards and animated HTML remain available. |
| Animated HTML | Studio / CLI | One self-contained WebGL 2 page. No buttons, no external requests, respects reduced motion, keeps the chosen framing. |
| glTF / GLB | Studio / CLI | Static baked mesh with vertex colours. Blades, ground and enabled pond, stream and waterfall walls are separate primitives, with transparent materials for water. |
| Animated glTF | Studio / CLI | glTF with one morph target per frame and a stepped `Wind` animation. Water primitives stay static. |
| OBJ | Studio / CLI | Same static geometry (including pond, stream and waterfall) merged with vertex colours for tools that prefer OBJ. |
| PLY | Studio / CLI | Same static mesh as a binary PLY with vertex colours. |
| Scene JSON | Studio / CLI | Canonical scene settings; load it in the studio or in your own code. |
| Wind JSON | Studio / CLI | Wind constants and a sampled gust track for engine integration. |
| Scene link | Studio | A URL that reopens the scene. A `t` parameter starts it paused. |

### Export dense grass as instances

In Studio, open **Export → Tiled grass**. Or run this from the repository root.

```sh
node bin/fieldwork.js build morning-meadow --format instances,json,wind --blades 100000 --tile-size 8
```

The GLB stores two shared blade shapes and groups their transforms by tile for spatial culling. Morning Meadow at 100k blades and four segments produces a 4.14 MB GLB versus 45.72 MB baked. This measures file size only. Smaller tiles improve culling granularity at the cost of more draw calls.

Placement is deterministic across the 28 × 24.95 m heightmap, skipping submerged pond roots. It differs from Studio's camera-weighted scatter. The shapes approximate the selected flora. Grass is static. Use the scene in `extras.fieldwork.scene` and the optional wind JSON to drive your own material. Use baked GLB for importers without `EXT_mesh_gpu_instancing` or animated glTF for baked movement.

**Godot 4.8** requires an adapter. Copy [FieldworkInstances.gd](FieldworkInstances.gd) to your project root and put a trusted Fieldwork export in the game's user data directory. In a Node3D script use

```gdscript
func _ready():
    var field = preload("res://FieldworkInstances.gd").load_field("user://morning-meadow.instances.glb")
    if field:
        add_child(field)
```

The runtime loader reads Fieldwork's packed layout only. It creates a MultiMeshInstance3D per tile and shape, preserving the landscape. JavaScript callers can use `buildInstancedGLB(scene, { blades: 100000, tileSize: 8 })` directly.

### Take a Studio landscape into a game

1. Start with **Quiet pond**. Under **Export**, choose **Light** for a prototype or **Dense** for a close-up. Import the GLB and enable vertex colours in your material. Static meshes freeze the wind; animated glTF uses morph targets and caps the field at 1,500 blades.
2. For editable native terrain or a collision surface, export **Terrain heightmap**. Read the headerless 513 × 513 grid as unsigned little-endian 16-bit values. Set the extent to 28 × 24.95 metres. Decode height in metres with `(sample − 32768) / 2048`. Columns go from x = −14 to +14 and rows from z = 1.05 to 26; flip rows if your importer starts at the far edge. The map includes the pond bed; water and vegetation are separate.
3. Keep **Scene JSON** alongside the assets. Use `buildHeightmap(scene)` from the JS API to regenerate the same bytes. See the [engine packs](engines/README.md) for engine-specific setup.

**[Deploy the static Studio + Grove build](docs/GROVE.md#deploy-the-static-build)** — GitHub Pages publishes the repo root from `main`; Cloudflare Pages uses `npm run build` and output directory `dist/studio`. Fieldwork World needs its own server.

## Grove — procedural island editor

[**Open Grove →**](https://lewodro.github.io/fieldwork/grove.html) · [Full Grove guide](docs/GROVE.md)

<p align="center">
  <img src="docs/grove/demo-grove.gif" alt="Grove demo — raise, expand land, paint forest, add islanders, change weather and enter cinematic preview" width="640">
  <br>
  <sub>Raise hills, expand the beach, paint forest, add islanders and change the weather — sculpt an island like drawing.</sub>
</p>

Grove makes building a small world feel like drawing. A compact palette floats over the world; strokes are gentle, continuous and frame-rate independent; the island underneath has real beaches, forests, rocks, flowers, weather, changing light and little people.

- **Brushes:** Orbit, Raise, Lower, Smooth, Flatten, Expand Land, Erode, Paint Forest, Clear Vegetation and People. Defaults: **2.2 m radius**, **15% strength**, **25% hardness**, **smooth falloff**.
- **Feels like drawing:** time-based strokes, continuous interpolation, stable targeting while terrain changes, immutable-snapshot smoothing, configurable slope limit, contour-following brush preview, whole-stroke Undo/Redo and a fullscreen cinematic preview (`F`).
- **Endless land:** the original 20 m island is preserved as an 81 × 81 core tile; **Expand Land** paints new beaches into the ocean with on-demand 4 m chunks. New land supports vegetation, shadows, weather, islanders and exports immediately.
- **Living ecosystems:** deterministic pines, deciduous trees, birch, bushes, boulders and sandy shorelines — placed by elevation, slope, moisture and shoreline, with growth animation and wind. Ground flora changes by biome (ferns, shrubs, tufts, petals, reeds, stalks, sedge, cattails, moss, lily pads, crystals, metallic reeds, succulents and ice reeds) instead of sharing one grass mesh.
- **Walk preview:** press **E** or the walk button for an eye-level first-person view. **WASD**/arrows walk, **Shift** runs, dragging looks around, **Space** or **Stroll** auto-strolls around ponds and shorelines, and **F** composes walking with cinematic preview and clip recording. The camera is clamped to dry, allocated land, follows terrain height with a gentle head-bob and leaves orbit state untouched when you exit with `Esc`.
- **Five times of day:** **Dawn**, **Day**, **Golden hour**, **Dusk** and **Night** in the **Light** select, cycled with **T** or set with `?light=`. Each preset changes the sky dome, sun angle and colour, ambient fill, exposure, water, fog, shadow softness and a star field, cross-fading over 0.8 seconds. Biome particles glow brighter after dark (petals, motes, embers, fireflies, flurries, sparkles). See [Light and view links](#light-and-view-links).
- **Share a link or a view:** **Copy share link** copies the seed, weather, light, brush settings and islander count. **Copy view link** (`#shareView`) also saves the exact orbit camera, or the first-person walk position, look direction, auto-stroll and cinematic state — so a shared walk reopens mid-stroll.
- **Nine biomes with ambient life:** six realistic grass palettes and three magical shader materials, selectable in the inspector, paintable with the **Biome** brush (`B`) and blended across borders. Every biome adds its own ambient particles (petals, motes, embers, fireflies, flurries, sparkles) that follow the biome under the camera. See [Biomes](#biomes).
- **Little people:** click to place an islander or drag to populate. They wander, rest, socialise, follow slopes, avoid water, trees and each other, and relocate when terrain disappears. Population and appearance are saved with the project.
- **Weather:** AllWeatherJS drives Breeze, Rain, Mist, Storm and Snow, wind bearing, vegetation sway, water, fog and light.
- **Postcard PNG and WebM clips:** download the current view as a clean 1800 × 1200 PNG, or record a 2–12 second 30 fps WebM at the current view, 16:9, 9:16 or 1:1 with a live framing preview — no interface in frame, using the live camera, light and weather.
- **Engine-ready:** save `grove-1` JSON (old projects load unchanged), export the 20 m core R16 tile, pine CSV, static OBJ or a complete static **GLB** with terrain, water, all vegetation and optional islanders. `scenes[0].extras` separates static geometry from runtime effects.

### Moments

Four curated Grove scenes, each a real link that opens in cinematic preview with its camera, biome, weather and light already set — click any image to open the moment live. Press **Esc** to leave the preview and keep sculpting.

| Golden hour · Cherry Grove | Night · Void-Ink |
| :---: | :---: |
| [![Cherry Grove at golden hour — pink blossom trees over a quiet pond in low amber light](docs/grove/moment-cherry-golden.jpg)](https://lewodro.github.io/fieldwork/grove.html?seed=42&weather=fair&biome=cherry&people=12&light=golden&pitch=0.27&dist=27&yaw=0.6&cinematic=1) | [![Void-Ink after dark — an ink-black island with glowing cyan grass, drifting motes and a starry sky](docs/grove/moment-void-night.jpg)](https://lewodro.github.io/fieldwork/grove.html?seed=42&weather=fair&biome=void&people=10&light=night&pitch=0.3&dist=28&yaw=0.9&cinematic=1) |
| Low amber sun warms the grove and petals drift through the air | A moonlit island where only the cyan grass and motes glow |

| Dusk · Sunstone | Dawn · Glacier-Glass |
| :---: | :---: |
| [![Sunstone dusk — copper hills under a rose-violet sky with rising embers](docs/grove/moment-sunstone-dusk.jpg)](https://lewodro.github.io/fieldwork/grove.html?seed=42&weather=fair&biome=sunstone&people=10&light=dusk&pitch=0.28&dist=27&yaw=0.5&cinematic=1) | [![Glacier-Glass dawn — pale periwinkle pines under a rose-gold horizon](docs/grove/moment-glacier-dawn.jpg)](https://lewodro.github.io/fieldwork/grove.html?seed=42&weather=fair&biome=glacier&people=8&light=dawn&pitch=0.3&dist=29&yaw=0.7&cinematic=1) |
| Copper hills catch the last embers while the sea turns deep teal | First cool light reaches the snow under a soft rose-gold horizon |

| Clip recorder | Islanders and rain |
| :---: | :---: |
| ![Grove clip recorder — 9:16 live framing preview while recording a WebM clip](docs/grove/editor-clip.png) | ![Grove island with 24 islanders in the rain](docs/grove/editor-people.png) |
| Pick 2–12 s, current view or 16:9 / 9:16 / 1:1, then record with no interface in frame | Click or drag to place tiny islanders; weather and wind react across the whole island |

### Light and view links

Pick a time of day under **Light** in the Weather panel, from the ⌘K palette (`Light · Night`), with **T** to cycle `Day → Golden hour → Dusk → Night → Dawn`, or with `?light=` in the URL. The daylight profiles live in the pure, zero-dependency [`grove/daylight.js`](grove/daylight.js) module; sky dome, sun colour/angle/shadow, ambient fill, exposure, water tint, fog and stars cross-fade over 0.8 s (instantly when reduced motion is on). Weather still blends on top, so golden hour in the rain works.

| Light | Mood | Stars & glow |
| --- | --- | --- |
| **Day** | Soft blue sky, neutral warm sun, clear daylight (default) | — |
| **Golden hour** | Low amber sun, long shadows, peach horizon | — |
| **Dusk** | Violet sky, rose horizon, deep teal water, rising embers | Faint |
| **Night** | Ink-blue sky, cool blue moonlight, full stars and glowing motes | Full |
| **Dawn** | Cool blue morning, rose-gold horizon, pale first light | Trace |

**Share link vs view link.** **Copy share link** always includes the seed, weather, light (`light=day` included), brush settings and islander count — never the camera. **Copy view link** adds the view without changing the base share link:

| View | Parameters added by **Copy view link** |
| --- | --- |
| Orbit camera | `yaw`, `pitch`, `dist`, `tx`, `ty`, `tz` |
| First-person walk | `walk=1`, `wx`, `wz`, `wyaw`, `wpitch`, plus `stroll=1` while auto-strolling |
| Cinematic | `cinematic=1` whenever cinematic preview is on |

Numbers are trimmed of trailing zeros (`dist=26`, `yaw=0.9`). Loading a link clamps orbit values to the normal ranges, respawns the walk at the saved dry-land pose, resumes auto-stroll and re-enters cinematic view. Unknown `light` values fall back to Day. `window.Grove.getViewUrl()` returns the current view URL, and `window.Grove.getState()` exposes `daylight`, `daylightName` and `light: {sunIntensity, sunColor, hemiIntensity, exposure, fogDensity, starsOpacity, starsVisible}`. Daylight is runtime and link state: it round-trips in share/view URLs and gallery Moments, and is not written into `grove-1` project JSON.

### Biomes

<p align="center">
  <a href="docs/grove/biomes.png"><img src="docs/grove/biomes.png" alt="Nine Grove biomes: Jungle, Cherry Grove, Plains, Savanna, Snowy Tundra, Swamp, Void-Ink Iridescent, Sunstone Copper-Gold and Glacier-Glass Periwinkle" width="100%"></a>
  <br>
  <sub>Six realistic grass palettes plus three magical materials — select a preset in the inspector, apply it to the island, or paint mixed regions with the Biome brush.</sub>
</p>

| Biome | Grass | Kind | Cover | Flora & rendering rules |
| --- | --- | --- | --- | --- |
| **Jungle** | `#59C93C` | Realistic | 92% | Tall broad-leaf ferns, dense tropical shrubs and thick low-lying vines; lush biome-coloured broadleaf canopy. |
| **Cherry Grove** | `#B6DB61` | Realistic | 72% | Short soft grass tufts, scattered pink petal decals and small flowering weeds; pink blossom trees. |
| **Plains** | `#91BD59` | Realistic | 65% | Medium mixed grass blades, wildflowers/dandelions and occasional tall reed clusters. Default biome. |
| **Savanna** | `#BFB755` | Realistic | 35% | Tall thin dry wheat stalks over sparse cover with exposed dry dirt patches; olive-gold trees. |
| **Snowy Tundra** | `#80B497` | Realistic | 58% | Short stubby frost-crusted sedge tufts and low evergreen shrubs; top-down snow/frost mask on upward-facing normals. |
| **Swamp** | `#6A7039` | Realistic | 80% | Clumped cattails, dark mossy mounds and lily pad/reed transitions along shallow water edges; murky olive trees. |
| **Void-Ink Iridescent** | `#0D0D12` | Magical | 62% | Tall sharp crystalline blades with Fresnel iridescence shifting cyan `#00F5D4` → violet `#9B5DE5` → magenta `#F15BB5`; a local emissive ripple/trail follows the brush cursor and walking islanders. |
| **Sunstone Copper-Gold** | `#D48C46` | Magical | 45% | Rigid metallic-sheen reeds and faceted succulents; `metalness 0.82`, `roughness 0.25` rose-gold material with warm specular highlights. |
| **Glacier-Glass Periwinkle** | `#A8C0FF` | Magical | 58% | Thin translucent needle-like ice reeds that sway slowly; subsurface rim glow, `0.2` emissive glow in storm/fog (night/storm) states and faint coloured caustics on nearby terrain. |

**How biomes work**

- **Generator presets and brush:** choose a preset in the inspector for new land and the Biome brush, press **Apply … to island** to fill the whole island, or drag with the **Biome** brush (`B`) to paint regions. New land made with **Expand Land** inherits the active generator biome.
- **Blending:** each terrain cell stores a biome id; a 5×5 splat kernel produces smooth biome weights at borders. Terrain vertex colours, grass/ground-cover instance tints and tree/rock tints are blended from those weights, so painted edges interpolate instead of snapping.
- **Instance variation and wind:** every ground plant gets deterministic ±5% hue/value jitter, and the shared sway shader scales displacement by actual instance blade height (`instanceMatrix` vertical scale) so tall reeds and crystals move more than short tufts.
- **Per-biome geometry and pools:** ground cover uses species-specific geometry caches and biome-keyed pools (`ground-fern-jungle`, `ground-crystal-void`, `ground-icereed-glacier`, …) rather than one global grass mesh. Trees and bushes are rebuilt with biome palettes, while rocks and flowers receive blended biome tint colours.
- **Share links and saves:** `?biome=jungle` generates a whole-island preset. Share links include the active `biome`; saved `grove-1` projects store an optional `biomes` core map, per-chunk `b` maps and `settings.biome`. Old files without biome fields load as **Plains** unchanged.
- **Exports:** GLB/OBJ include the biome-specific ground nodes (OBJ keeps its compact major-vegetation scope and skips ground cover); GLB metadata records the active biome, material profile and blend shares under `scenes[0].extras.biome`.
- **Ambient particles:** every biome defines an `ambient` particle profile (kind, colours, count, size, speed, rise, sway, swirl, blink, additive glow) in `fieldwork-biomes.js`. Grove renders up to 160 tinted sprites around the camera focus — falling **cherry petals**, drifting **Void-Ink motes**, rising **Sunstone embers**, **Glacier-Glass sparkles**, tundra flurries, savanna dust, plains pollen and jungle/swamp fireflies — and swaps the field as the biome under the camera changes when you walk or apply a biome. Ambient particles are runtime preview effects and stay out of geometry exports.

| Biome | Ambient field |
| --- | --- |
| Jungle | Golden-green fireflies and glowing pollen drifting upward |
| Cherry Grove | 120 falling pink and white blossom petals |
| Plains | Soft drifting pollen and dandelion fluff |
| Savanna | Warm dust motes carried on the wind |
| Snowy Tundra | Slow frost flurries |
| Swamp | Dim green-yellow fireflies hovering over the water |
| Void-Ink Iridescent | Cyan, violet and magenta glowing motes (additive) |
| Sunstone Copper-Gold | Rising gold and orange embers (additive) |
| Glacier-Glass Periwinkle | Twinkling periwinkle-white ice sparkles (additive) |

The biome table and helpers live in the zero-dependency [`fieldwork-biomes.js`](fieldwork-biomes.js) module shared by Grove and the Studio renderer.

| Cinematic walk | Walk mode |
| :---: | :---: |
| ![Grove walk preview — eye-level view of Cherry Grove with islanders, blossom trees and falling petals](docs/grove/walk-preview.png) | ![Grove walk mode with the walk bar showing Stroll and Exit walk](docs/grove/walk-mode.png) |
| Press **E** and **Space** to stroll at eye level, then **F** to hide the interface for a clean cinematic walk | The walk bar shows movement hints, auto-stroll and exit; **WASD** moves, Shift runs, dragging looks around |

| Cinematic preview | Phone layout |
| :---: | :---: |
| ![Grove cinematic preview](docs/grove/cinematic.png) | ![Grove on a phone](docs/grove/mobile.png) |
| Hide the interface with **F** for a full-screen view | Touch-first controls on a 390 × 760 phone |

Measured on **Apple M1, Chrome 159 (ANGLE Metal)**: 60 FPS at 1280 × 800 with 32 islanders and storm weather (~44k triangles, 58 draw calls); 60 FPS on a 390 × 760 viewport. See [docs/GROVE.md](docs/GROVE.md) for controls, format migration, export details, tests and limits.

## Fieldwork World — a shared online meadow

Fieldwork also powers a small multiplayer game in [`world/`](world/README.md): a quiet third-person lavender meadow at dusk where everyone online wanders as glowing wisps. It reuses the Fieldwork core for terrain, flora geometry, colours and wind sway, and adds a zero-dependency presence server.

```sh
node world/server.js
# open http://localhost:8787 in two browser tabs
```

Move with **WASD**, drag to look, press **Space** to rise, **1–4** to emote and **Enter** to chat. Other players appear as named wisps with interpolated motion; emotes ripple in the shared world. The room is in-memory (up to 64 players by default), with no account or persistence, and is deployable with the included [`world/Dockerfile`](world/Dockerfile). See [`world/README.md`](world/README.md) for controls, configuration, deployment and limits.

## Run locally

The Studio, Grove, core, CLI, tests and World server have no install step; core, CLI and World need Node 18+.

```sh
git clone https://github.com/lewodro/fieldwork.git
cd fieldwork
node bin/fieldwork.js serve --port 8080
# Studio  http://localhost:8080/
# Grove   http://localhost:8080/grove.html
# Gallery http://localhost:8080/gallery.html
```

For the static production build:

```sh
npm run build
python3 -m http.server 8080 --directory dist/studio
```

[Download the editor as a ZIP](https://github.com/lewodro/fieldwork/archive/refs/heads/main.zip) if you prefer an offline copy. The Studio works from disk; Grove needs HTTP and WebGL 2.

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

`npm link` puts `fieldwork` on your PATH if you prefer.

| Command | Purpose |
| --- | --- |
| `build <preset\|scene.json>` | Bake a scene to `--out` (default `dist`). Formats: `gltf,glb,obj,ply,json,wind,html` or `all`. |
| `new [preset]` | Write a scene JSON with optional overrides (`--flora`, `--seed`, `--wind`, `--density`, `--height`, `--hills`, `--roughness`, `--light`, `--sun`, `--water`, `--fall`, `--out`). |
| `validate <scene.json>` | Normalize and check a scene file, printing warnings; exits non-zero if the file is missing or not valid JSON. |
| `list [--json]` | Print the ten presets, or the full schema tables as JSON. |
| `engines` | List the runtime integration packs (Unity, Godot, Unreal, three.js, Blender). |
| `pack <engine> [--preset <name>] [--out <dir>]` | Copy a runtime pack plus `scene.json` and `wind.json` into a folder. |
| `serve` | Serve the Studio, Grove and checkout over local HTTP (`--port`, `--host`). |
| `info` | Print version, formats, flora and lighting options. |

Build options: `--blades` (default 12000, or 2000 with `--frames`), `--segments` 1–8 (default 4), `--aspect` (default 16:9), `--time` seconds, `--frames` / `--fps` / `--duration` for animated glTF, `--no-ground`, and the scene overrides above. Run `node bin/fieldwork.js help` for the full list.

A `build lavender-dusk --format all --out dist` produces `dist/lavender-dusk.gltf`, `.glb`, `.obj`, `.ply`, `dist/scene.json`, `dist/wind.json` and a standalone animated page at `dist/index.html`.

## Same physics in any engine or language

Fieldwork's fields are deterministic from a seed and a small wind model. The JSON scene, terrain height function, per-blade wind equations, blade geometry and colour rules are specified in [`docs/SPEC.md`](docs/SPEC.md) and validated by [`docs/scene.schema.json`](docs/scene.schema.json).

**Runtime engine packs.** [`engines/`](engines/README.md) has ready-to-copy integrations for Unity, Godot 4, Unreal Engine 5, three.js and Blender, with the wind model implemented in each engine's language:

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

Axes: **Y up, +Z into the scene, +X right**. The camera is fixed at the Studio's 16:9 framing unless another aspect is passed to the CLI. CPU bakes are deterministic for the same inputs in the same JS engine; GPU placement in the Studio uses floating-point hashes and can differ slightly across devices.

## Developer API

### Core library (Node or browser)

`fieldwork-core.js` (CommonJS / browser global `Fieldwork`) and `fieldwork-core.mjs` (ES module) expose the schema, presets, physics and exporters. Zero dependencies.

```js
const { buildGLB, bakeScene, normalizeScene, presetScene } = require('./fieldwork-core.js');

const scene = normalizeScene(presetScene('lavender-dusk'));
const glb = buildGLB(bakeScene(scene, { blades: 20000, segments: 4 }));
require('node:fs').writeFileSync('lavender.glb', glb);
```

Useful calls: `presetScene(slug)`, `normalizeScene(input)`, `validateScene(input)`, `terrainHeight(x, z, seed, terrain, water)`, `buildHeightmap(scene)`, `pondMask`, `pondLevel`, `windSample(scene, t)`, `prepareBlades(scene)`, `bakeScene(scene, options)`, `buildOBJ`, `buildPLY`, `buildGLTF`, `buildGLB`, `buildSceneJSON`, `buildWindJSON`, `buildStandaloneHTML`, `sceneToQuery`.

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

`flora`: `grass`, `wheat`, `lavender`, `reeds`, `fern`, `wildflowers`. `light`: `morning`, `noon`, `golden`, `dawn`, `dusk`, `night`, `storm`. Ranges: seed 1–99999, wind 0–2, density 0.2–1, height 0.5–1.5, hills/roughness 0–2, sun height 0.3–0.95, water and waterfall 0–1. Render once at a fixed time for a still. Stop requesting frames when hidden. Optional `biome` (`jungle`, `cherry`, `plains`, `savanna`, `tundra`, `swamp`, `void`, `sunstone`, `glacier`) applies the shared biome palette and magical accents to grass blades when `fieldwork-biomes.js` is loaded — see [`examples/web/embed.html`](examples/web/embed.html) for an embeddable example.

### Backwards compatibility

Old links such as `#mode=lavender&seed=18&t=2` and old `fieldwork-v1` local storage still load and are migrated on first open. The v2 Studio stores named saves under `fieldwork-v2`. Unknown scene fields are ignored; out-of-range numbers are clamped. Grove's `grove-1` projects load old core grids unchanged; see [docs/GROVE.md](docs/GROVE.md#project-format-and-migration).

## Testing

```sh
npm test                          # 62 Node tests: core/CLI/exporters, engine packs, Grove, biomes, walk preview, daylight, clip recorder, World server
npm run test:core                 # core/CLI/exporter tests only
npm run test:grove                # Grove terrain, ecosystem, people and export tests only
npm run test:biomes               # biome presets, blending, scatter rules, ambient particles and metadata tests only
npm run test:walk                 # walk preview movement, water/loaded-land clamping, wall sliding and auto-stroll tests
npm run test:daylight             # daylight presets, normalizing, cycling, hex/daylight mixing and dark-state helpers only
npm run test:world                # world presence/chat tests only
npm run build                     # stage dist/studio (Studio + Grove + Gallery)
python3 -m pip install playwright && python3 -m playwright install chromium
CHROME=/path/to/chrome .venv/bin/python -u test.py             # Studio browser smoke test
CHROME=/path/to/chrome .venv/bin/python -u test_grove.py       # Grove browser smoke test
CHROME=/path/to/chrome .venv/bin/python -u test_ui.py          # shared theme / palette / Gallery smoke test
CHROME=/path/to/chrome .venv/bin/python -u test_biomes.py      # nine Grove biomes / ambient / walk preview / GLB / Studio renderer test
CHROME=/path/to/chrome .venv/bin/python -u world/test/smoke.py # World browser smoke test
GODOT=godot .venv/bin/python -u test_grove.py                  # optional Godot collision check
python3 tools/shoot-presets.py                                  # regenerate presets.jpg and preview.jpg
```

Set `CHROME=/path/to/chromium` to use an existing browser binary. The Studio browser test requires WebGL 2 and covers all presets, legacy import, sliders, brush, save/restore, named saves, JSON round-trip, mobile layout, exports (PNG, current-view and fixed-size WebM clips, HTML, glTF, GLB, OBJ, PLY, wind JSON) and standalone HTML playback with reduced motion. The Grove test covers defaults, every brush, shoreline stress, save/open/save identity, weather, daylight presets, share and view links (orbit framing, walking pose/stroll/cinematic), `T` cycling, the 18-card gallery, people, exports (including postcard PNG and a fixed-size WebM clip), cinematic mode, touch and mobile layout. The shared UI test drives Studio, Grove and Gallery at desktop and 390 px widths: theme slider top-right and persistence, command palette keyboard flow and entries (including `Light · Night`, `Copy view link` and `Show Moments`), Gallery filters/search/copy link across all 18 worlds, and mobile overflow. The biome browser test applies all nine biomes through the Grove inspector, checks their vegetation and materials, paints a blended region with the Biome brush, verifies undo, reads biome metadata and ground nodes out of an exported GLB, loads a `?biome=glacier` URL, renders all nine biome presets through Studio's `meadow()` WebGL renderer, and drives Grove's walk preview (WASD movement, drag look, auto-stroll, cinematic composition, Esc exit, ambient particle swaps from cherry petals to void motes). The World test opens two isolated browser contexts and checks presence, movement replication, chat, remote emotes and leaving. CI runs the Node suites, the static build, the UI bundle sync check and all four browser smoke tests on Chromium. The editors and World have no Python or Node package dependency (World uses a vendored copy of Three.js).

## Engineering notes

[Lovis Odin's Cloud Lab](https://github.com/lovisdotio/cloud-lab) inspired the seeded scene and caller-controlled clock. Fieldwork uses original shaders and three draw calls for the Studio meadow:

1. A full-screen triangle draws the sky, sun/moon, stars and four overlapping ridgelines.
2. A terrain mesh establishes depth between the hills. Roots follow the same `terrainHeight` function used by the CPU bake.
3. Each blade is a ten-vertex triangle strip. A hash of instance ID and seed places roots with more detail near the camera. Spatial waves move neighboring blades together. Squared tip displacement keeps roots planted, and profile tables add seed heads, flower spikes and broad fronds on top.

At 16:9 and full density the field draws up to 136,000 stems. Lower density or canvas resolution on slower GPUs. The CPU exporter emits the same 10-vertex, 8-triangle blade layout with per-vertex colours, so exported geometry matches the Studio's composition.

Grove lives in [`grove/`](grove): a pure chunked heightfield and brushes (`world.js`), deterministic placement (`ecosystem.js`), islander simulation (`people.js`), low-poly geometry (`meshes.js`), pure exporters (`export.js`), pure first-person walk rules (`walk.js`: dry loaded-land checks, wall sliding and auto-stroll steering) and pure daylight presets/mixing (`daylight.js`), with `grove.js`/`grove.html` as the browser editor. The Three.js module is reused from `world/vendor`; no new runtime dependency was added. Studio and Grove share the zero-dependency `fieldwork-clip.js` recorder, which drives manual 30 fps frame capture, fixed-size framing and cleanup for WebM clips.

## Roadmap and contributing

- See [`ROADMAP.md`](ROADMAP.md) for all Living Worlds targets (weather, forests, painting, biomes, exploration, editor/SDK) and Grove's current status — the nine-biome **2.6 · Biomes** milestone is now implemented.
- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for contribution flow, compatibility rules and verification steps.
- Ideas that would help most: more biome palettes and flora packs, Godot/Unity/Blender import fixtures, streamed chunks for Grove, more engine adapters, docs and example scenes.

If Fieldwork saves you time or sparks an idea, **a star helps more people find it** — and issues, showcase links and pull requests are welcome.

## Limits and notes

- Studio's camera is fixed; there is no free-fly camera yet. WebM clips in Studio and Grove record at 30 fps for 2–12 seconds, at the current view or fixed 16:9, 9:16 and 1:1 sizes, where `MediaRecorder` WebM recording is supported; Studio's PNG and animated HTML and Grove's postcard PNG remain available otherwise. Use animated glTF or animated HTML for longer motion or offline playback. Clips are silent — no microphone or system audio is captured.
- PNG, WebM clips, Grove postcards and fixed-size clip previews are rendered by the browser canvas; very large sizes depend on the device's canvas limits and codec support, and clip length can stretch on slow software renderers that drop frames.
- GPU placement is repeatable on the same device but not guaranteed bit-identical across GPUs. CPU bakes are deterministic for the same inputs in the same JS engine.
- Animated glTF uses morph targets sampled at 12 fps by default; raise `--fps` / `--frames` for smoother playback, or drive the wind equations directly in your engine.
- When opened offline, **Copy scene link** copies a scene payload instead of a public URL. Saves live in this browser's local storage; clearing site data removes them.
- Grove ships nine biomes (six realistic grass palettes and three magical materials). Biome borders blend through a 5×5 splat kernel over stored per-cell biome ids; the default Plains island and old `grove-1` files without biome fields remain compatible. Void-Ink ripple uniforms follow the Biome/brush cursor and walking islanders; Glacier-Glass glow rises from `0.04` to `0.2` in storm/fog states and projects faint caustics on its terrain.
- Grove's **Walk** preview is a first-person camera over already-loaded, dry, allocated land: there is no swimming, jumping or new chunk streaming, and the camera slides along shore and wall edges instead of entering water. It still composes with cinematic preview, postcard PNG and WebM clip recording.
- Grove's **ambient particles** are runtime preview effects only (up to 160 tinted sprites around the camera focus); they follow the dominant biome under the camera and are not written into JSON, GLB, OBJ or Godot exports.
- Grove's five **daylight presets** are runtime and link state: they round-trip through `?light=` and view links (and gallery Moments) but are not written into `grove-1` JSON or baked into GLB/OBJ/R16 exports. Cloud cover and fog still dim the sun and stars. A **view link** carries camera or walk pose, never terrain edits, so loading one starts from the linked seed and brush settings until you open a saved project JSON.
- Grove is a heightfield (no caves, overhangs or above-sea-level water bodies); expansion chunks are not unloaded yet; islanders are capped at 220; R16 and the Godot helper cover the 20 m core tile; OBJ omits grass/wildflowers. See [docs/GROVE.md](docs/GROVE.md#tests-performance-and-limits).
- **Fieldwork World** is a single-process prototype: no accounts, persistence, rooms or moderation yet. The World smoke test uses two isolated browser contexts and exercises the full presence loop; [`world/README.md`](world/README.md) covers deployment with the included Dockerfile.
- Blank page or WebGL error? Use a current browser with hardware acceleration. The CLI and exported files still work, and [preview.jpg](preview.jpg) is a static fallback.

## Credits and license

MIT licensed — see [LICENSE](LICENSE).

Weather in Grove is powered by a local build of [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) by Max Liebscher (MIT). 3D rendering uses [three.js](https://threejs.org) r170 (MIT). [Al-Ro's grass instancing demo](https://al-ro.github.io/projects/grass/) inspired the Three.js grass approach. Everything else — procedural core, shaders, exporters, CLI, Studio, Grove, World and tests — was written for Fieldwork.
