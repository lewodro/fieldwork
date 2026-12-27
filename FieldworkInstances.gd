extends RefCounted
## Runtime loader for trusted Fieldwork .instances.glb exports (Godot 4).
## Keep files outside Godot's automatic GLB import pipeline, e.g. user://.

class Instancing extends GLTFDocumentExtension:
	func _get_supported_extensions() -> PackedStringArray:
		return PackedStringArray(["EXT_mesh_gpu_instancing"])

# Fieldwork writes tightly packed float accessors in one binary buffer.
static func _offset(state: GLTFState, index: int) -> int:
	var accessor = state.json.accessors[index]
	return int(state.json.bufferViews[int(accessor.bufferView)].byteOffset)

static func load_field(path: String) -> Node3D:
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var extension := Instancing.new()
	GLTFDocument.register_gltf_document_extension(extension)
	var error := doc.append_from_file(path, state)
	var root := doc.generate_scene(state) if error == OK else null
	GLTFDocument.unregister_gltf_document_extension(extension)
	if not root:
		return null
	var data: PackedByteArray = state.get_buffers()[0]
	for i in state.json.nodes.size():
		var node = state.json.nodes[i]
		if not node.get("extensions", {}).has("EXT_mesh_gpu_instancing"):
			continue
		var attrs = node.extensions.EXT_mesh_gpu_instancing.attributes
		var source := root.get_node(NodePath(node.name)) as MeshInstance3D
		var batch := MultiMesh.new()
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.mesh = source.mesh
		batch.instance_count = int(state.json.accessors[int(attrs.TRANSLATION)].count)
		var p := _offset(state, attrs.TRANSLATION)
		var r := _offset(state, attrs.ROTATION)
		var s := _offset(state, attrs.SCALE)
		for j in batch.instance_count:
			var pos := Vector3(data.decode_float(p), data.decode_float(p+4), data.decode_float(p+8))
			var rot := Quaternion(0, data.decode_float(r+4), 0, data.decode_float(r+12))
			var scale := Vector3(data.decode_float(s), data.decode_float(s+4), data.decode_float(s+8))
			batch.set_instance_transform(j, Transform3D(Basis(rot.normalized()) * Basis.from_scale(scale), pos))
			p += 12
			r += 16
			s += 12
		var group := MultiMeshInstance3D.new()
		group.multimesh = batch
		group.transform = source.transform
		source.replace_by(group)
		group.name = node.name
		source.free()
	return root
