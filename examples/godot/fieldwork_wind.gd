# Fieldwork wind reference for Godot 4 / GDScript. No addons required.
# Load an exported scene with FieldworkWind.load_scene("res://scene.json").
class_name FieldworkWind
extends RefCounted


static func _fract(x: float) -> float:
	return x - floor(x)


static func hash2(x: float, y: float) -> float:
	var ax := _fract(x * 0.1031)
	var ay := _fract(y * 0.1030)
	var az := _fract(x * 0.0973)
	var dot := ax * (ay + 33.33) + ay * (az + 33.33) + az * (ax + 33.33)
	ax += dot
	ay += dot
	az += dot
	return _fract((ax + ay) * az)


static func noise2(x: float, y: float) -> float:
	var ix := floor(x)
	var iy := floor(y)
	var fx := _fract(x)
	var fy := _fract(y)
	fx = fx * fx * (3.0 - 2.0 * fx)
	fy = fy * fy * (3.0 - 2.0 * fy)
	var a := hash2(ix, iy)
	var b := hash2(ix + 1.0, iy)
	var c := hash2(ix, iy + 1.0)
	var d := hash2(ix + 1.0, iy + 1.0)
	return lerp(lerp(a, b, fx), lerp(c, d, fx), fy)


static func smoothstep_curve(e0: float, e1: float, x: float) -> float:
	var t := clampf((x - e0) / (e1 - e0), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)


static func terrain_height(x: float, z: float, seed: int, terrain: Dictionary = {}) -> float:
	var hills := float(terrain.get("hills", 1.0))
	var rough := float(terrain.get("roughness", 1.0))
	var h := hills * (
		0.10 * sin(x * 1.15 + z * 0.5 + seed)
		+ 0.14 * sin(0.47 * x - 0.59 * z)
		+ z * (
			0.049 * sin(0.28 * x + 0.106 * z + seed)
			+ 0.032 * cos(0.19 * x - 0.24 * z + seed)
		)
	)
	h += (rough - 1.0) * 0.035 * sin(x * 2.7 + z * 3.1 + seed)
	return h


static func wind_sample(scene: Dictionary, t: float) -> Dictionary:
	var wind := float(scene.get("wind", 0.85))
	var phase := -t * (1.65 + 0.63 * wind)
	var gust := sin(phase) + 0.42 * sin(phase * 1.85 + t)
	return {"t": t, "phase": phase, "gust": gust}


static func blade_phase(scene: Dictionary, t: float, x: float, z: float, patchiness: float) -> float:
	var wind := float(scene.get("wind", 0.85))
	return x * 1.52 + z * 0.97 - t * (1.65 + 0.63 * wind) + patchiness * 2.7


static func blade_gust(scene: Dictionary, t: float, x: float, z: float, patchiness: float) -> float:
	var phase := blade_phase(scene, t, x, z, patchiness)
	return sin(phase) + 0.42 * sin(phase * 1.85 + z * 0.5 + t)


static func blade_bend(scene: Dictionary, t: float, x: float, z: float, a: float, b: float, gust: float) -> float:
	var wind := float(scene.get("wind", 0.85))
	return (b - 0.48) * 0.95 + wind * (
		0.34 + 0.24 * gust + 0.09 * sin(t * 5.0 + a * 15.0 + x * 4.0)
	)


static func load_scene(path: String) -> Dictionary:
	var text := FileAccess.get_file_as_string(path)
	var parsed = JSON.parse_string(text)
	if parsed is Dictionary and parsed.has("scene"):
		return parsed["scene"]
	return parsed if parsed is Dictionary else {}
