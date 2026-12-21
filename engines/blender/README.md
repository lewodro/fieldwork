# Blender

Blender imports the exported glTF/GLB directly: **File → Import → glTF 2.0**. Vertex colours arrive as a colour attribute.

`import_fieldwork.py` is optional. It imports the mesh and copies the Fieldwork scene values onto the mesh objects as custom properties (`fieldwork_wind`, `fieldwork_seed`, ...), plus a `fieldwork-scene.json` Text block, so the settings travel with the `.blend`.

```python
import_fieldwork("/path/to/quiet-pond.glb", "/path/to/scene.json")
```

For motion, keyframe the mesh or use a Geometry Nodes setup that reads the `fieldwork_*` properties. Blender is best used here as a staging/render tool; the runtime wind packs in the other engine folders are for playback.
