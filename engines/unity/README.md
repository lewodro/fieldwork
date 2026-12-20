# Unity

1. `fieldwork build quiet-pond --format all --out dist` (or export from the studio).
2. Import `dist/quiet-pond.glb` (or `.gltf`) into the project. Use the glTF importer of your choice; vertex colours must be enabled.
3. Copy `FieldworkWind.cs` and `FieldworkGrass.shader` into `Assets/`.
4. Create a material from **Fieldwork/Grass**, assign it to the imported mesh.
5. Add **Fieldwork Wind** to a GameObject, drop `dist/scene.json` into `Scene Json`, and press Play.

The component writes four global shader values each frame:

| Global | Meaning |
| --- | --- |
| `_FieldworkTime` | Seconds multiplied by `timeScale` |
| `_FieldworkWind` | Wind strength (0–2) |
| `_FieldworkSeed` | Scene seed |
| `_FieldworkHeight` | Approximate mesh height for root-to-tip sway |

Use these in your own Shader Graph / HLSL material via **World Position Offset** if you prefer not to use the included shader. Shadow-caster passes do not sway unless you add the same offset to the shadow material; for a field this is usually invisible.

For thousands of blades, enable GPU instancing on the material and keep the mesh as one draw call. The exported mesh already contains every blade.
