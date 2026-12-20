# Fieldwork examples

For ready-to-copy runtime integrations (Unity, Godot, Unreal, three.js, Blender), see [`engines/`](../engines/README.md). The examples below are dependency-free reference ports of the scene and wind contract.

Fieldwork has two layers:

1. **Exported geometry** — `gltf`, `glb`, `obj`, `ply` and animated `gltf` load in any 3D engine or DCC tool with no Fieldwork code. Colours are baked into vertex colours.
2. **Scene + wind contract** — `scene.json` and `wind.json` let an engine rebuild placement, terrain height and per-blade wind motion procedurally. [`docs/SPEC.md`](../docs/SPEC.md) is the contract; [`fieldwork-core.js`](../fieldwork-core.js) is the source of truth.

Most engines only need layer 1. Use layer 2 when you want interactive wind, different lighting at runtime, or blades you can spawn or cull yourself.

## The 30-second path into any engine

```sh
# 1. Create or pick a scene
node bin/fieldwork.js build lavender-dusk --out dist --format all --blades 20000

# 2. Import the mesh (dist/lavender-dusk.glb, .gltf, .obj or .ply) into your engine,
#    and/or load dist/scene.json and dist/wind.json in your own game code.
```

Using the studio instead? **Export → 3D files** downloads `<slug>.glb`, `<slug>.gltf`, `<slug>.obj` or `<slug>.ply`; **Scene JSON** downloads `<slug>.json`; **Wind data JSON** downloads `wind.json`. The animated HTML export downloads `<slug>.html` (the CLI writes the same page as `dist/index.html`). Rename files as needed for the examples below. Every format uses the same seeded scene, so an engine's procedural wind matches the studio's motion at the same time `t`.

## Examples

| Language / engine | File | What it shows |
| --- | --- | --- |
| Python (stdlib only) | [`python/fieldwork.py`](python/fieldwork.py) | `terrain_height`, `wind_sample`, `blade_phase`, `blade_gust`, `blade_bend`. Run `python3 examples/python/fieldwork.py wind.json` or pass any scene JSON (the CLI's `dist/scene.json` works even when loaded through `wind.json`, which wraps it under `scene`). |
| Unity / C# | [`unity/FieldworkWind.cs`](unity/FieldworkWind.cs) | Serializable `FieldworkScene` / `FieldworkTerrain` classes for `JsonUtility.FromJson`, plus the same wind and terrain functions. |
| Godot 4 / GDScript | [`godot/fieldwork_wind.gd`](godot/fieldwork_wind.gd) | `class_name FieldworkWind`, `load_scene(path)`, terrain and wind helpers. |
| Rust (stdlib only) | [`rust/fieldwork.rs`](rust/fieldwork.rs) | `Terrain`, `wind_sample`, `blade_phase`, `blade_gust`, `blade_bend` for CPU animation or shader uniforms. |
| three.js | [`three/index.html`](three/index.html) | Loads a `scene.glb` export with `GLTFLoader`, enables vertex colours and plays the `Wind` morph animation when present. Copy or rename an exported `<slug>.glb` to `scene.glb` next to the page. Uses a CDN import map. |
| Browser (no framework) | [`web/embed.html`](web/embed.html) | Two embedding options: an `<iframe>` around a standalone HTML export (copy or rename it to `field.html`), or driving `window.meadow(canvas)` directly with your own canvas, resize and pointer handling. Copy `meadow.js` next to the page for the direct option. |

The engine examples implement the reference wind model from `docs/SPEC.md`; they are starting points to copy into your project, not packaged libraries. The three.js and web examples are standalone pages: put the named assets next to the page and open it over a local HTTP server (for example `node bin/fieldwork.js serve`).

## Reading the exported files

- `scene.json` — canonical scene settings (flora, seed, wind, density, height, terrain, light, sun, time). Feed it to the functions in these examples.
- `<slug>.gltf` / `<slug>.glb` — static baked mesh at `scene.time` (or `--time`). Blades, ground, water, stream and waterfall are separate primitives or materials; water primitives use transparent materials and are only present when the scene has water or a waterfall. With `--frames N`, the blades get one morph target per frame and a stepped animation named `Wind` on node 0; ground and water parts become their own static mesh nodes.
- `<slug>.obj` / `<slug>.ply` — same static mesh with vertex colours, for tools that prefer those formats.
- `wind.json` — wind constants and a sampled gust track for quick previews; per-blade motion still comes from the equations in `docs/SPEC.md`.
- `index.html` (CLI) or `<slug>.html` (studio) — self-contained animated page; no JavaScript API needed. The studio filenames are listener/download names; the CLI names are literal files in `--out`.

## Notes for engine integration

- **Axes:** Y is up, +Z goes into the scene (away from the camera), +X is right. The baked camera framing is the studio's fixed 16:9 view unless you pass `--aspect`.
- **Geometry:** each blade is a 10-vertex, 8-triangle strip. Ground, water, stream and waterfall are separate primitives in static glTF/GLB (separate mesh nodes in animated files), so you can animate blades while the terrain and water stay static. OBJ and PLY merge the same geometry into one mesh.
- **Determinism:** CPU bakes are deterministic for the same inputs in the same JS engine. The GPU studio uses floating-point hashes and can differ slightly across devices; matching seed, time and viewport is repeatable on one device.
- **Water:** `scene.water` (0–1) carves the pond basin and `scene.fall` (0–1) lifts the waterfall escarpment in `terrainHeight`; they also shorten submerged blades and keep the cliff band bare. When enabled, the core bake adds pond, stream and waterfall meshes with transparent PBR materials, so exported models show the water instead of an empty basin. The Python/C#/GDScript/Rust ports here cover wind and terrain only, so pass `water`/`fall` yourself if you port the pond. `0` leaves the terrain untouched.
- **Animated exports:** morph frames are sampled at `--fps` for `--duration` seconds. GLB/glTF morph targets are a portable baseline; in an engine you control, driving `blade_bend` directly per frame gives smoother motion for fewer vertices.
- **Density:** lower `density` keeps the first N blades, so scenes stay stable when you change it.

If your engine needs a small loader snippet in another language, port the five functions listed in the Python example and add it here.
