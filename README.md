# Fieldwork

A procedural field that runs in a browser. Brush through a meadow, explore golden grain and lavender, or use the standalone renderer as an animated backdrop. MIT licensed. No textures, dependencies, API keys or build step.

## Make a background in under a minute

1. [Download the ZIP](https://github.com/lewodro/fieldwork/archive/refs/heads/main.zip), unzip it and open **index.html** in Chrome, Safari or Firefox with WebGL 2 enabled.
2. Choose a plant, shuffle the hills and adjust wind, density and height. Brush the field with your mouse or finger.
3. **PNG** saves a still. **HTML** saves a portable animated landscape with the renderer built in. Open it offline or rename it to field.html and place it beside your web page.

```html
<iframe src="./field.html" title="Rolling meadow" loading="lazy"
        style="width:100%;height:55vh;border:0"></iframe>
```

The exported scene starts at your chosen time, animates without controls and respects reduced motion. Re-export after changing your scene or updating the renderer. For live interaction and programmatic updates use the renderer below.

## Share the editor

Open index.html directly in a WebGL 2 browser. For shareable links, serve the folder over HTTPS or run `python3 -m http.server 8080` and open http://localhost:8080. A local server link only works for people who can reach that server.

**Copy scene** captures the seed, plant, wind, density, height and playhead. Hosted pages copy a paused scene URL. Local files copy JSON for the draw function below. Pointer bends are transient. PNG exports the current canvas without the interface.

## Embed

Copy meadow.js next to your HTML.

```html
<canvas id="field" width="1280" height="720"></canvas>
<script src="./meadow.js"></script>
<script>
  const render = window.meadow(document.querySelector('#field'))
  const scene = { mode: 'grass', seed: 42, wind: 0.85, height: 1, density: 0.9 }
  function frame(ms) {
    render({ ...scene, x: -10, y: 0 }, ms / 1000)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
</script>
```

Use grass, wheat or lavender. Wind ranges from 0 to 2, height from 0.5 to 1.5, density from 0.2 to 1 and integer seeds from 1 to 99999. Pass pointer coordinates from 0 to 1 relative to the top left of the canvas. Set x to -10 to disable interaction. Render once at a fixed time in seconds for a still. Own the canvas dimensions and stop requesting frames when hidden.

## Engineering notes

[Lovis Odin’s Cloud Lab](https://github.com/lovisdotio/cloud-lab) inspired the seeded scene and caller-controlled clock. Its volumetric pipeline samples light along rays. Fieldwork uses original shaders and three draw calls.

1. A full-screen triangle draws the sky, sun and four overlapping ridgelines.
2. A terrain mesh establishes depth between the hills. Roots follow the same height function as the mesh.
3. Each blade is a ten-vertex triangle strip. A hash of instance ID and seed places roots with more detail near the camera. Spatial waves move neighboring blades together. Squared tip displacement keeps roots planted. The pointer applies a local screen-space bend.

At 16:9 and full density the field draws 136,000 stems. Lower density or canvas resolution on slower GPUs. This is stylized motion with a fixed view. The hash uses GPU floating point so placement may vary across devices. Matching seed, time and viewport give repeatable compositions on the same device.

See also [Al-Ro’s grass instancing demo](https://al-ro.github.io/projects/grass/) for a Three.js approach.

## Smoke test

Install Python Playwright with `python -m pip install playwright`, then `python -m playwright install chromium`. Run `python test.py` from this directory. Set CHROME to use another Chromium executable. The smoke test requires WebGL 2 and checks all three PNG exports, shuffle and a mobile viewport.
