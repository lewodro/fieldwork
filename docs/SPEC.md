# Fieldwork Scene Contract

Version 2. This document is the contract between the studio, the CLI, the
WebGL renderer and any external engine or language. The JavaScript reference
lives in `fieldwork-core.js`. If the two disagree, the code and its tests win
and this document should be updated.

## Scene JSON

```json
{
  "version": 2,
  "name": "Lavender dusk",
  "flora": "lavender",
  "seed": 18,
  "wind": 0.45,
  "density": 0.94,
  "height": 1.16,
  "terrain": { "hills": 1, "roughness": 1 },
  "light": "dusk",
  "sun": 0.74,
  "water": 0,
  "fall": 0,
  "time": 0
}
```

| Field | Type | Range | Default | Notes |
| --- | --- | --- | --- | --- |
| `version` | integer | `2` | `2` | Informational. Readers accept v1-shaped input. |
| `name` | string | 1–80 chars | flora label + `field` | Display name and export filename base. |
| `flora` | string | see below | `grass` | Also accepted as `mode` or `plant`. |
| `seed` | integer | 1–99999 | `42` | Placement, terrain, wind patchiness and noise. |
| `wind` | number | 0–2 | `0.85` | Strength and speed multiplier. |
| `density` | number | 0.2–1 | `0.9` | Blade budget fraction. |
| `height` | number | 0.5–1.5 | `1` | Global stem height multiplier. |
| `terrain.hills` | number | 0–2 | `1` | Terrain amplitude. |
| `terrain.roughness` | number | 0–2 | `1` | Extra high-frequency terrain term. `1` adds nothing. |
| `light` | string | see below | flora default | Also accepted as `lighting`. |
| `sun` | number | 0.3–0.95 | preset sun Y | Screen-space sun height; `0.3` near horizon, `0.95` high. |
| `water` | number | 0–1 | `0` | Pond fill. `0` leaves the terrain untouched; higher values carve the basin deeper and raise the water. |
| `fall` | number | 0–1 | `0` | Waterfall. Raises the rocky escarpment behind the pond and feeds the stream and falls. `0` leaves the terrain untouched. |
| `time` | number | 0–1e7 s | `0` | Bake or starting playback time. Also accepted as `t`. |

Unknown fields are ignored. Out-of-range numbers are clamped. Unknown flora
falls back to `grass`; unknown light falls back to the flora default. The
normalizer returns warnings for those two cases.

### Flora

| Value | Label | Default light | Character |
| --- | --- | --- | --- |
| `grass` | Grass | `morning` | Narrow green blades. |
| `wheat` | Wheat | `golden` | Golden stalks with wider seed heads. |
| `lavender` | Lavender | `dusk` | Purple flower spikes over dark stems. |
| `reeds` | Reeds | `dawn` | Tall, stiff stalks with brown heads. |
| `fern` | Fern | `noon` | Short, broad, arching fronds. |
| `wildflowers` | Wildflowers | `morning` | Green stems with pink/cream blooms. |

### Lighting

`morning`, `noon`, `golden`, `dawn`, `dusk`, `night`, `storm`.

Each preset sets `air`, `zenith`, `hill`, `sun` (x, y), `sunColor`, `sunI`,
`ambient`, `fog` and `stars`. Full values are in `LIGHTING` in
`fieldwork-core.js` and in `meadow.js`. The renderer uses the scene solar
height (`sun`) for Y and the preset X, scaled by `min(1, aspect)`.

### Legacy input

* Old hash links: `#mode=lavender&seed=18&t=2` work. `flora` wins over `mode`
  when both are present. `t` starts playback paused.
* Old local storage: `fieldwork-v1` contains
  `[mode, seed, wind, density, height, time]`, the seven-element
  `[mode, seed, wind, density, height, time, water]`, or the eight-element
  form ending in `fall`. On first load it is
  migrated into `fieldwork-v2.current` without deleting the old slot.
* `fieldwork-v2` shape:
  `{ version: 2, current: entry|null, saves: entry[] }`, where each entry is
  `{ id, name, scene, time, savedAt }`.

### Hash parameters

`flora` (or `mode`), `seed`, `wind`, `density`, `height`, `hills`, `rough`,
`light`, `sun`, `water`, `fall`, `t`. The studio writes `flora` and reads both spellings.
`water` and `fall` are only written when above zero, so old links are unchanged.

## Coordinate system and units

* Y is up. +Z goes into the scene (away from the viewer). +X is right.
* Units are metres-like and intentionally arbitrary; the camera is fixed.
* The camera projects `screen = (x, y - 1.04) * 1.08 / z + (0, 0.63)`, and the
  viewport uses aspect `width / height`.
* Aspect defaults to `16 / 9` for headless bakes.
* `density` only changes how many blades are drawn/baked. `seed` controls
  placement. Changing density keeps the same first N blades, so lower settings
  are subsets of higher ones.

## Deterministic primitives

All hashing is floating point. CPU baking is deterministic in a given JS
engine. GPU placement may differ across GPUs and drivers.

```js
const fract = (x) => x - Math.floor(x);

function hash2(x, y) {
  const ax0 = fract(x * 0.1031);
  const ay0 = fract(y * 0.1030);
  const az0 = fract(x * 0.0973);
  const dot = ax0 * (ay0 + 33.33) + ay0 * (az0 + 33.33) + az0 * (ax0 + 33.33);
  const ax = ax0 + dot, ay = ay0 + dot, az = az0 + dot;
  return fract((ax + ay) * az);
}

function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = fract(x), fy = fract(y);
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return mix(mix(a, b, fx), mix(c, d, fx), fy);
}
```

`smoothstep(e0, e1, x)` is the usual Hermite clamp:
`t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)`.

## Terrain

```js
const POND = { x: 0.15, z: 4.05, rx: 2.5, rz: 1.75, depth: 1.35, fallLift: 1.3 };
function pondMask(x, z) {
  const qx = (x - POND.x) / POND.rx, qz = (z - POND.z) / POND.rz;
  return 1 - smoothstep(0.45, 1, Math.sqrt(qx * qx + qz * qz));
}
function cliffLine(x) {
  const dx = x - POND.x;
  return POND.z + 1.15 + 0.28 * Math.sin(dx * 1.3 + 0.5) + 0.10 * Math.sin(dx * 3.1 + 1.2);
}
function plateau(x, z) {
  const t = z - cliffLine(x);
  const width = 1 - smoothstep(2.4, 4.4, Math.abs(x - POND.x));
  return smoothstep(-0.32, 0.34, t) * width;
}
function streamMask(x, z) {
  const d = z - (cliffLine(POND.x) + 0.30);
  const band = smoothstep(0, 0.25, d) * (1 - smoothstep(3, 3.6, d));
  return band * (1 - smoothstep(0.16, 0.34, Math.abs(x - (POND.x + 0.22 * Math.sin(d * 1.6)))));
}
function terrainHeight(x, z, seed, terrain, water = 0, fall = 0) {
  const hills = terrain?.hills ?? 1;
  const rough = terrain?.roughness ?? 1;
  let h = hills * (
    0.10 * Math.sin(x * 1.15 + z * 0.5 + seed) +
    0.14 * Math.sin(0.47 * x - 0.59 * z) +
    z * (
      0.049 * Math.sin(0.28 * x + 0.106 * z + seed) +
      0.032 * Math.cos(0.19 * x - 0.24 * z + seed)
    )
  );
  h += (rough - 1) * 0.035 * Math.sin(x * 2.7 + z * 3.1 + seed);
  if (water > 0) h -= POND.depth * water * pondMask(x, z);
  if (fall > 0) h += POND.fallLift * fall * plateau(x, z);
  return h;
}
function pondLevel(x, z, seed, terrain, water) {
  if (!(water > 0)) return -Infinity;
  return terrainHeight(x ?? POND.x, z ?? POND.z, seed, terrain, 0, 0) - 0.10 * water;
}
```

The pond is a bowl centred at `(0.15, 4.05)` with radii `(2.5, 1.75)` that
carves up to `1.35 × water` below the field. The waterfall lifts a rocky
plateau behind it (`cliffLine(x)` runs across `z ≈ 5.2`) and a narrow stream
feeds the drop. The renderer draws the flat water surface at `pondLevel`, with
refraction of the scene, planar reflections, Beer-Lambert absorption, bed
caustics, shoreline and impact foam, sun glitter and wind waves. Blades rooted
below the water table are shortened to the surface and the cliff band is kept
bare. Ground near the waterline is tinted wet and receives caustics. `water`
and `fall` default to `0`, so existing seeds and links keep their exact
terrain.

## Wind model (`fieldwork-wind-v1`)

For blade index `i` (0-based) and an `aspect`:

```js
kx = (i % 317) + seed;
ky = Math.floor(i / 317) + seed * 0.163;
r = hash2(kx, ky);
s = hash2(kx + 13.5, ky + 13.5);
a = hash2(kx - 9.2, ky - 9.2);
b = hash2(kx + 4.9, ky + 4.9);

z = 1.05 * Math.exp(3.65 * s);
x = (r - 0.5) * (aspect * z / 1.08 + 1.8);
y = terrainHeight(x, z, seed, terrain);
patchiness = noise2(x * 0.51 + seed, z * 0.8 + seed);
```

At time `t` seconds:

```js
phase = x * 1.52 + z * 0.97 - t * (1.65 + 0.63 * wind) + patchiness * 2.7;
gust  = Math.sin(phase) + 0.42 * Math.sin(phase * 1.85 + z * 0.5 + t);
shade = 0.22
      + 0.63 * noise2(x * 0.21 + seed, z * 0.34 + seed)
      + 0.24 * patchiness
      + 0.10 * gust * wind;

bend  = (b - 0.48) * 0.95
      + wind * (0.34 + 0.24 * gust + 0.09 * Math.sin(t * 5 + a * 15 + x * 4));
```

`shade` is the local light factor (0..~1.2). `gust` is the travelling wind
envelope. `bend` is the resting lean plus wind push.

`wind.json` exposes the global coefficients and a sampled `gust` track:

```json
{
  "version": 2,
  "model": "fieldwork-wind-v1",
  "scene": { "...": "canonical scene" },
  "parameters": {
    "speed": 1.65, "amplitude": 0.85, "gustRatio": 0.42,
    "phaseX": 1.52, "phaseZ": 0.97, "patchiness": 2.7
  },
  "sampling": { "frames": 60, "duration": 2, "fps": 30 },
  "samples": [{ "t": 0, "phase": 0, "gust": 0 }]
}
```

The spatial terms (x, z, patchiness, per-blade a/b) are what make the field
move as a field. Use the equations above for per-blade motion.

## Blade geometry

A blade is a triangle strip with 5 levels (`v = 0, 0.25, 0.5, 0.75, 1`) and
2 sides, so 10 vertices and 8 triangles. The GPU draws a 10-vertex strip per
instance. The CPU bake emits the same 10 vertices and 24 indices.

Profile fields (full table in `fieldwork-core.js`): `root`, `tipA`, `tipB`,
`tipMode`, `flowerA`, `flowerB`, `flowerOn`, `flowerScale`, `head`,
`headStart`, `headEnd`, `flowerStart`, `flowerEnd`, `grain`, `width`, `height`,
`arch`, `spread`, `glow`, `defaultLight`.

```js
flower = b >= 0.48 ? 1 : 0;
let h = (0.22 + 0.23 * a + 0.105 * patchiness) * scene.height * profile.height;
if (profile.flowerScale > 0) h *= 0.92 + 0.32 * flower;
const ct = z - cliffLine(x);
const cliffBand = (1 - smoothstep(2.4, 4.4, Math.abs(x - POND.x)))
  * smoothstep(-0.42, -0.16, ct) * (1 - smoothstep(0.16, 0.40, ct)) * (fall > 0.02 ? 1 : 0);
h *= 1 - smoothstep(0, 0.045, pondLevel() - terrainHeight(x, z)) * pondMask(x, z) * (water > 0.0001 ? 1 : 0);
h *= 1 - cliffBand;
h *= 1 - streamMask(x, z) * smoothstep(0.02, 0.25, fall);

let width = (0.004 + 0.006 * b + 0.00065 * z) * (1 - v * v) * profile.width;
if (profile.head > 0) {
  width *= 1 + flower * profile.head
    * smoothstep(profile.headStart, profile.headStart + 0.12, v)
    * (1 - smoothstep(profile.headEnd - 0.12, profile.headEnd, v));
}

pos.x = x + side * width + h * (bend * v * v + 0.10 * v * (a - 0.5));
pos.y = y + h * v * (1 - Math.min(0.68, 0.19 * bend * bend * profile.arch) * v * v);
pos.z = z + h * (a - 0.5) * v * v * 0.6 * profile.spread;
// side is -1 for the left vertex and +1 for the right vertex of each level.
```

Interactive brush (studio/renderer only, not in exported geometry): the pointer
adds `force * sign(delta.x) * 1.45` to `bend`, where `delta` is the projected
blade midpoint minus the pointer, and `force` is `1 - smoothstep(0, 0.165, |delta|)`.

## Blade colour

```js
tip = tipMode ? mix(tipA, tipB, smoothstep(0.25, 0.91, shade)) : tipA;
color = mix(root, tip, Math.pow(v, 0.8));
if (flowerOn && flower) {
  color = mix(color, mix(flowerA, flowerB, a),
    smoothstep(flowerStart, flowerEnd, v));
}
color *= 0.71 + 0.36 * b + 0.14 * a + 0.22 * Math.max(0, gust) * v * wind;
color += profile.glow * Math.pow(v, 4) * Math.pow(a, 8) * 0.59;
color *= (0.54 + 0.74 * shade) * light.ambient;
color = mix(color, light.air, 0.64 * light.fog * smoothstep(4, 42, z));
color = clamp(color, 0, 1);
```

The renderer adds sun/moon glow and quantisation grain on the GPU. Baked
exporters store vertex colours, not glow, so engines can add their own bloom.

## Baked geometry

`fieldwork build` uses `bakeScene(scene, options)`:

| Option | Default | Meaning |
| --- | --- | --- |
| `blades` | 12000 (2000 when animated) | Number of blades. |
| `segments` | 4 | Blade levels − 1, 1–8. |
| `aspect` | 1.7777778 | Composition width / height. |
| `time` | scene time | Bake time in seconds. |
| `ground` | true | Add a terrain grid over x ±14, z 1.05–26: 49×49 normally, or 73×97 with denser rows near the camera when `water` or `fall` is above 0. |
| `frames` | 0 | Animated glTF samples. |
| `fps` / `duration` | 12 / 2 | Animation sampling. |

Ground is a separate mesh so blades can animate while terrain stays static.
Normals are area-weighted triangle normals. Ground colours are a simplified
shaded blend of the flora roots and a dark soil tone; with `fall` above 0 the
escarpment band uses the same rock palette and stream-bed tint as the renderer,
and ground inside the pond gets the wet band, underwater tint and caustics.

When `water` is above 0 the bake also returns `water`, a flat pond mesh at
`pondLevel` covering only the cells inside the carved basin (56×44 grid).
When `fall` is above 0 it returns `stream` (12×20 ribbon on the plateau) and
`waterfall` (23×32 sheet from the escarpment lip down to the pond). These three
meshes are static: animated exports morph the blades only. `meta.water`,
`meta.stream` and `meta.waterfall` report which are present, and
`meta.vertices` / `meta.triangles` include them.

## File formats

* **glTF 2.0 / GLB**: one mesh with up to five primitives: blades, ground,
  water, stream and waterfall (the last three only when enabled by the scene).
  Blades and ground use the opaque double-sided vertex-colour material
  (metallic 0, roughness 0.88); water, stream and waterfall use separate
  `alphaMode: BLEND` materials (alpha 0.86 / 0.88 / 0.90, roughness 0.08 /
  0.12 / 0.35). `POSITION`, `NORMAL`, `COLOR_0`, unsigned short/uint indices.
  Animated exports add one `POSITION` morph target per frame to the blades and
  a `STEP` weight animation named `Wind` on node 0. Because glTF requires all
  primitives in one mesh to share the same morph-target count, animated files
  put each static part in its own mesh and node (Ground, Water, Stream,
  Waterfall) without targets. `glb` is the binary container.
* **OBJ**: vertex lines carry RGB (`v x y z r g b`), normals, and
  `f v//vn` faces. No MTL needed. Blades, ground and any enabled water, stream
  and waterfall geometry are merged into one mesh; alpha is not represented.
* **PLY**: binary little-endian, float positions/normals, uchar RGB, triangle
  faces. The same merged mesh as OBJ.
* **Animated HTML**: self-contained WebGL 2 page with the MIT notice. No
  buttons, no external requests, respects `prefers-reduced-motion`, and keeps
  the baked camera/framing.
* **PNG**: rendered by the studio canvas at the requested size. UI is never
  part of it.

## Determinism and portability

* Same inputs + same JS engine = same baked positions and colours (`hashMesh`
  in tests).
* GPU placement uses floating-point hashes and can differ slightly between
  devices; the contract is "repeatable on the same device".
* `density` subsets are stable because blade `i` depends only on `i` and the
  seed.
* The studio and renderer stay dependency-free. The CLI and core stay
  dependency-free. Examples may use engines or CDNs.

## Reference implementations

* JavaScript: `fieldwork-core.js` (source of truth).
* Python: `examples/python/fieldwork.py`.
* C# / Unity: `examples/unity/FieldworkWind.cs`.
* GDScript / Godot: `examples/godot/fieldwork_wind.gd`.
* Rust: `examples/rust/fieldwork.rs`.
* Browser renderer: `meadow.js`.
