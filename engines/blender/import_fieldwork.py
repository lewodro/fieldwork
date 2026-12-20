"""Import a Fieldwork glTF/GLB into Blender and keep its scene data.

Usage from Blender's Scripting tab (or `blender --python import_fieldwork.py`):

    import_fieldwork("/path/to/quiet-pond.glb", "/path/to/scene.json")

The mesh import is Blender's own glTF importer. This script also stores the
Fieldwork scene as object custom properties and writes wind.json-style notes
into a Text block, so the values survive in the .blend file.
"""
import json
import os

import bpy


def import_fieldwork(mesh_path, scene_path=None):
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(mesh_path))

    scene = {}
    if scene_path and os.path.exists(scene_path):
        with open(scene_path, encoding="utf-8") as handle:
            data = json.load(handle)
        scene = data.get("scene", data) if isinstance(data, dict) else {}

    imported = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]
    for obj in imported:
        for key, value in scene.items():
            if isinstance(value, (str, int, float)):
                obj["fieldwork_" + key] = value
            elif isinstance(value, dict):
                for sub_key, sub_value in value.items():
                    if isinstance(sub_value, (str, int, float)):
                        obj["fieldwork_%s_%s" % (key, sub_key)] = sub_value

    if scene:
        text = bpy.data.texts.get("fieldwork-scene.json") or bpy.data.texts.new("fieldwork-scene.json")
        text.clear()
        text.write(json.dumps(scene, indent=2))

    return imported
