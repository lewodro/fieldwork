# Godot 4

1. `fieldwork build quiet-pond --format all --out dist`.
2. Import `dist/quiet-pond.glb` into the project.
3. Copy `fieldwork_grass.gdshader` into the project and create a `ShaderMaterial` from it on the imported `MeshInstance3D`.
4. Copy `fieldwork_wind.gd` and `dist/scene.json` into the project.
5. Add a `FieldworkWind` node, set `Target Path` to the `MeshInstance3D`, run.

The shader is unlit and double-sided, matching the studio's flat 3D look. `FieldworkWind` writes `fieldwork_time`, `fieldwork_wind`, `fieldwork_seed` and `fieldwork_height` into the material every frame. Use the same values in your own `shader_type spatial` vertex function if you need a lit material.

For animated exports, the glTF morph targets play the baked `Wind` clip; runtime wind on top is optional and usually cheaper than dense morph frames.
