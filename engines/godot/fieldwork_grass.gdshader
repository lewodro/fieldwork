# Fieldwork grass with runtime wind.
#
# Attach FieldworkWind (fieldwork_wind.gd) to a Node3D, set Target Path to the
# MeshInstance3D using this shader, and load the exported scene.json.
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_opaque;

uniform float fieldwork_time = 0.0;
uniform float fieldwork_wind = 0.85;
uniform float fieldwork_seed = 42.0;
uniform float fieldwork_height = 1.5;
uniform vec2 fieldwork_pond_center = vec2(0.15, 4.05);

varying vec3 tint;

void vertex() {
	vec3 world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float weight = clamp(VERTEX.y / max(fieldwork_height, 0.001), 0.0, 1.0);
	weight *= weight;
	float patch = sin(world.x * 0.51 + fieldwork_seed) * 0.5 + 0.5;
	float phase = world.x * 1.52 + world.z * 0.97
		- fieldwork_time * (1.65 + 0.63 * fieldwork_wind) + patch * 2.7;
	float gust = sin(phase) + 0.42 * sin(phase * 1.85 + world.z * 0.5 + fieldwork_time);
	VERTEX.xz += vec2(0.24 * sin(phase) + 0.10 * gust, 0.10 * cos(phase * 0.8))
		* weight * fieldwork_wind;
	tint = COLOR.rgb;
}

void fragment() {
	ALBEDO = tint;
}
