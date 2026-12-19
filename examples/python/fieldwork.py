"""Fieldwork wind and terrain reference — Python standard library only.

The same functions exist in fieldwork-core.js and docs/SPEC.md. Use them to
drive shaders, particles or CPU animation in any Python pipeline.

    python3 fieldwork.py scene.json
"""
import json
import math
import sys


def fract(x):
    return x - math.floor(x)


def clamp(x, lo, hi):
    return lo if x < lo else hi if x > hi else x


def mix(a, b, t):
    return a + (b - a) * t


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def hash2(x, y):
    ax = fract(x * 0.1031)
    ay = fract(y * 0.1030)
    az = fract(x * 0.0973)
    dot = ax * (ay + 33.33) + ay * (az + 33.33) + az * (ax + 33.33)
    ax += dot
    ay += dot
    az += dot
    return fract((ax + ay) * az)


def noise2(x, y):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = fract(x), fract(y)
    fx = fx * fx * (3.0 - 2.0 * fx)
    fy = fy * fy * (3.0 - 2.0 * fy)
    a = hash2(ix, iy)
    b = hash2(ix + 1, iy)
    c = hash2(ix, iy + 1)
    d = hash2(ix + 1, iy + 1)
    return mix(mix(a, b, fx), mix(c, d, fx), fy)


def terrain_height(x, z, seed, terrain=None):
    terrain = terrain or {}
    hills = terrain.get("hills", 1.0)
    rough = terrain.get("roughness", 1.0)
    h = hills * (
        0.10 * math.sin(x * 1.15 + z * 0.5 + seed)
        + 0.14 * math.sin(0.47 * x - 0.59 * z)
        + z * (
            0.049 * math.sin(0.28 * x + 0.106 * z + seed)
            + 0.032 * math.cos(0.19 * x - 0.24 * z + seed)
        )
    )
    h += (rough - 1.0) * 0.035 * math.sin(x * 2.7 + z * 3.1 + seed)
    return h


def wind_sample(scene, t):
    """Global travelling wave, useful for audio/particle wind and wind.json."""
    wind = float(scene.get("wind", 0.85))
    phase = -t * (1.65 + 0.63 * wind)
    gust = math.sin(phase) + 0.42 * math.sin(phase * 1.85 + t)
    return {"t": t, "phase": phase, "gust": gust}


def blade_phase(scene, t, x, z, patchiness):
    wind = float(scene.get("wind", 0.85))
    return x * 1.52 + z * 0.97 - t * (1.65 + 0.63 * wind) + patchiness * 2.7


def blade_gust(scene, t, x, z, patchiness):
    phase = blade_phase(scene, t, x, z, patchiness)
    return math.sin(phase) + 0.42 * math.sin(phase * 1.85 + z * 0.5 + t)


def blade_bend(scene, t, x, z, a, b, gust):
    wind = float(scene.get("wind", 0.85))
    return (b - 0.48) * 0.95 + wind * (
        0.34 + 0.24 * gust + 0.09 * math.sin(t * 5.0 + a * 15.0 + x * 4.0)
    )


def load_scene(path=None):
    if path:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
        return data.get("scene", data)
    return {
        "name": "Lavender dusk", "flora": "lavender", "seed": 18, "wind": 0.45,
        "terrain": {"hills": 1, "roughness": 1},
    }


if __name__ == "__main__":
    scene = load_scene(sys.argv[1] if len(sys.argv) > 1 else None)
    print("Fieldwork wind sample for", scene.get("name", "scene"))
    print("  seed", scene.get("seed", 42), "wind", scene.get("wind", 0.85))
    for step in range(5):
        t = step * 0.5
        global_sample = wind_sample(scene, t)
        local = blade_gust(scene, t, 0.0, 4.0, 0.5)
        print("  t={:.1f}  global gust={:+.3f}  blade gust={:+.3f}".format(
            t, global_sample["gust"], local))
