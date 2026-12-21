# Unreal Engine 5

The exported glTF (or GLB) imports through **Interchange** (or the glTF importer plugin). Vertex colours come in as a `COLOR_0` attribute.

## Static mesh

1. `fieldwork build quiet-pond --format all --out dist`.
2. Import `dist/quiet-pond.gltf` into the Content Browser.
3. Create a Material:
   - `Vertex Color` node → **Emissive Color** (or multiply into Base Color).
   - **Two Sided** enabled, **Unlit** shading model for the studio look.
4. Assign the material and drop the mesh into a level.

## Runtime wind

1. Open `FieldworkWind.usf` and copy `FieldworkWindOffset` into a **Custom** node (Output Type: `Float3`).
2. Wire:
   - `Position` ← **Local Position** (Object Position)
   - `WorldPosition` ← **World Position**
   - `Time` ← **Time**
   - `Wind`, `Seed`, `Height` ← scalar parameters (defaults `0.85`, `42`, `1.5`)
3. Add the Custom output to **World Position Offset**.
4. Expose `FieldworkWind` as a material parameter collection or scalar parameter so you can drive it from Blueprint/C++ using the values in `scene.json`.

For thousands of blades use **Nanite** on the imported mesh or enable **Instanced Static Meshes**; the exported mesh already contains every blade. Shadow passes need the same WPO offset if the swaying shadow matters.
