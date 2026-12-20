# Fieldwork for any engine

Fieldwork exports standard 3D files, so every engine can import the look. The packs here add the second half: the **runtime wind model** from [`docs/SPEC.md`](../docs/SPEC.md), so the field moves in your game the same way it moves in the studio.

```sh
fieldwork build quiet-pond --format all --out dist      # mesh + scene.json + wind.json
fieldwork pack unity --out packs/unity                   # copy a runtime pack + scene data
```

## What to use where

| Engine | Import | Runtime wind | Pack |
| --- | --- | --- | --- |
| Unity | glTF/GLB via your importer | C# component + unlit HLSL shader | [`unity/`](unity/) |
| Godot 4 | glTF/GLB built in | GDScript node + spatial shader | [`godot/`](godot/) |
| Unreal Engine 5 | glTF via Interchange | Material Custom node (HLSL) | [`unreal/`](unreal/) |
| three.js | GLTFLoader | ES module material patcher | [`three/`](three/) |
| Blender | glTF importer | staging/render only | [`blender/`](blender/) |
| Any engine | glTF, GLB, OBJ, PLY | Port the five functions in [`examples/`](../examples/README.md) | [`examples/`](../examples/README.md) |

## The three ways to take a scene somewhere

1. **Static geometry (works everywhere).** `gltf`, `glb`, `obj` and `ply` contain the full field with baked vertex colours. Import and render; no Fieldwork code needed.
2. **Baked animation.** `--frames N` adds morph targets and a stepped `Wind` clip to the glTF/GLB. Every engine that supports morph targets can play it; it is heavier than runtime wind.
3. **Runtime wind (packs below).** Load the static mesh plus `scene.json`, then animate vertices in a shader. Cheapest, smoothest, and it responds to your game's time of day, weather or player.

## The contract in one paragraph

`wind` is 0–2. For a blade at world position `(x, z)`, with seed and per-blade `a` and `b` from the Fieldwork hash:

```text
patch  = noise2(x * 0.51 + seed, z * 0.8 + seed)
phase  = x * 1.52 + z * 0.97 - t * (1.65 + 0.63 * wind) + patch * 2.7
gust   = sin(phase) + 0.42 * sin(phase * 1.85 + z * 0.5 + t)
bend   = (b - 0.48) * 0.95 + wind * (0.34 + 0.24 * gust + 0.09 * sin(t * 5 + a * 15 + x * 4))
```

The packs approximate `patch` with a cheap sine and weight the displacement from root to tip, because a baked mesh does not carry the per-blade `a`/`b` values. If you need exact per-blade motion, generate blades at runtime with the core's `prepareBlades` (Node/browser) or your own port.

## Tips for all engines

- Enable vertex colours and two-sided rendering; Fieldwork's blades are single-quad strips.
- The exported mesh already contains every blade, so it is one big mesh. Use instancing only if you split it yourself.
- Keep `scene.json` next to the asset; it is the source for wind, seed, terrain, water and lighting values.
- Water, stream and waterfall geometry are separate primitives with transparent materials. They do not need wind; animate them with their own shader if you want ripples.
- Shadows: vertex sway happens in the main pass. If moving shadows matter, apply the same offset in the shadow/depth pass.
- Units: Y is up, +Z goes into the scene. The camera framing is the studio's 16:9 composition unless you built with another `--aspect`.
