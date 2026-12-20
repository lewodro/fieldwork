# three.js

`fieldwork-wind.js` is a dependency-free ES module with the Fieldwork wind math plus a small material patcher.

```js
import { patchMaterial, updateWind } from './fieldwork-wind.js';

const wind = patchMaterial(mesh.material, scene, { baseY: box.min.y, height: box.max.y - box.min.y });
// each frame:
updateWind(wind, seconds);
```

`patchMaterial` keeps any existing `onBeforeCompile`, injects `fwTime`, `fwWind`, `fwSeed`, `fwBase` and `fwHeight` uniforms, and adds a vertex sway after three.js's `begin_vertex` chunk. It works with `MeshStandardMaterial`, `MeshBasicMaterial` and other built-in materials.

The module exports the pure functions too (`hash2`, `noise2`, `terrainHeight`, `windPhase`, `windGust`, `bladeBend`), so you can drive particles or custom shaders without a material.

`index.html` is a demo: export `quiet-pond.glb` and `scene.json` into this folder, serve it over HTTP, open it. The demo uses the CDN import map; in a bundled project install three normally.

Note: the sway happens in the main pass. If you cast shadows, patch the depth material the same way or accept static shadows.
