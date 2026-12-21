# FieldworkWind.gd - runtime wind for a Fieldwork glTF/GLB in Godot 4.
#
# 1. Import the exported .glb into the project.
# 2. Create a ShaderMaterial from fieldwork_grass.gdshader on the MeshInstance3D.
# 3. Copy the exported scene.json next to this script and set Scene Path.
# 4. Add a FieldworkWind node, point Target Path at the MeshInstance3D, run.
class_name FieldworkWind
extends Node3D

@export var scene_path: String = "res://scene.json"
@export var target_path: NodePath
@export var time_scale: float = 1.0
@export var field_height: float = 1.5

var scene: Dictionary = {}
var elapsed: float = 0.0

func _ready() -> void:
	load_scene()

func _process(delta: float) -> void:
	elapsed += delta * time_scale
	apply()

func load_scene() -> void:
	if not FileAccess.file_exists(scene_path):
		push_warning("Fieldwork: no scene at " + scene_path)
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(scene_path))
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("Fieldwork: scene JSON is not an object")
		return
	scene = parsed
	if scene.has("scene") and typeof(scene["scene"]) == TYPE_DICTIONARY:
		scene = scene["scene"]
	apply()

func apply() -> void:
	var target: Node = get_node_or_null(target_path)
	if target == null or not (target is GeometryInstance3D):
		return
	var instance: GeometryInstance3D = target
	var material: ShaderMaterial = instance.material_override as ShaderMaterial
	if material == null:
		return
	material.set_shader_parameter("fieldwork_time", elapsed)
	material.set_shader_parameter("fieldwork_wind", float(scene.get("wind", 0.85)))
	material.set_shader_parameter("fieldwork_seed", float(scene.get("seed", 42)))
	material.set_shader_parameter("fieldwork_height", field_height)
