# Fieldwork

**Make a moving landscape for a website or a still for your wallpaper.** Choose a field, set the wind and water, then download a file that works offline.

[**Open Fieldwork**](https://lewodro.github.io/fieldwork/) · [Download the editor](https://github.com/lewodro/fieldwork/archive/refs/heads/main.zip) · [Embedding](#put-it-on-your-site) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

![A sunlit meadow rendered by Fieldwork](preview.jpg)

## Make your first scene

[Launch in your browser](https://lewodro.github.io/fieldwork/) or [start with lavender](https://lewodro.github.io/fieldwork/#mode=lavender&seed=18&wind=0.45&density=0.94&height=1.16). For offline use, unzip the download and open **index.html** in a browser. Keep **meadow.js** in the same folder. No account, install or build step.

1. Choose a thumbnail under **Scenes**. On a phone, swipe the row to see more. Try Morning meadow, Golden wheat, Lavender dusk, Windswept hills, Quiet pond or Mountain falls.
2. Drag across the field to bend stems. Change **Wind**, **Density**, **Height**, **Water** and **Waterfall**. Water fills a pond in a carved basin; Waterfall raises a rocky ledge behind it and feeds a stream, falling sheet, spray and splash rings into the pond. Both default to zero. The **Shuffle** button (crossed arrows) changes the terrain and planting pattern while keeping your settings.
3. Use the corner icon for an immersive view. Press it again or hit Escape to return. Pause where you like the light. Choose **Export** and pick an output below.

| I want to… | Choose | What I get |
| --- | --- | --- |
| Make a wallpaper | PNG → Desktop or Phone | A 1920 × 1080 or 1080 × 1920 still |
| Post a square image | PNG → Square | A 1080 × 1080 image without controls |
| Keep the framing | PNG → Current view | The current canvas at its rendering resolution |
| Add motion to a page | Download animated HTML | One self-contained file that starts at the chosen time |
| Share an editable scene | Copy scene link on a hosted editor | A link that opens paused. Press Play to animate |

Changing the aspect ratio reframes the landscape. Try the phone export before choosing your final seed.

**Come back later.** Save scene keeps one slot in this browser. Restore saved reloads it. Clearing site data removes it. Reset leaves the saved slot intact. Local file storage depends on your browser. When opened offline, Copy scene JSON gives developers the scene and time instead of a public link.

## Put it on your site

Rename the downloaded animation to **field.html**, place it alongside your page and paste this where you want the landscape.

```html
<iframe src="./field.html" title="Rolling meadow" loading="lazy"
        style="width:100%;height:55vh;border:0"></iframe>
```

The animation respects reduced motion. It has no editor controls or external dependencies. To update it, export again and replace field.html. For interaction, use the renderer directly.

## Troubleshooting

- **Blank page or WebGL error?** Try a current browser with hardware acceleration enabled. [Download the sample meadow](preview.jpg) if your device cannot run WebGL 2.
- **Slow on a phone?** Lower Density, pause while editing and export at Current view.
- **Want links on your own server?** Serve the folder over HTTPS. For local development run `python3 -m http.server 8080` and visit http://localhost:8080. A localhost link only works on your device.

## Working with a coding agent

Start with [AGENTS.md](AGENTS.md) for repository setup, scene compatibility, testing and deployment.

## Developer API

Copy meadow.js next to your HTML.

```html
<canvas id="field" width="1280" height="720"></canvas>
<script src="./meadow.js"></script>
<script>
  const render = window.meadow(document.querySelector('#field'))
  const scene = { mode: 'grass', seed: 42, wind: 0.85, height: 1, density: 0.9, water: 0.8, fall: 0.7 }
  function frame(ms) {
    render({ ...scene, x: -10, y: 0 }, ms / 1000)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
</script>
```

Use grass, wheat or lavender. Wind ranges from 0 to 2, height from 0.5 to 1.5, density from 0.2 to 1, water and fall (waterfall height and flow) from 0 to 1, and integer seeds from 1 to 99999. Water and fall default to 0, which renders the same dry meadow as before. Pass pointer coordinates from 0 to 1 relative to the top left of the canvas; over the pond the pointer adds a ring ripple. Set x to -10 to disable interaction. Render once at a fixed time in seconds for a still. Own the canvas dimensions and stop requesting frames when hidden.

## Engineering notes

[Lovis Odin’s Cloud Lab](https://github.com/lovisdotio/cloud-lab) inspired the seeded scene and caller-controlled clock. Its volumetric pipeline samples light along rays. Fieldwork uses original shaders. The dry field takes three draw calls; water adds a scene copy, a mirrored reflection pass and the pond, waterfall and spray passes.

1. A full-screen triangle draws the sky, sun and four overlapping ridgelines. The same sky function is reused for water reflections.
2. A terrain mesh establishes depth between the hills. Roots follow the same height function as the mesh. A finer ground grid is used while water or a waterfall is active.
3. Each blade is a ten-vertex triangle strip. A hash of instance ID and seed places roots with more detail near the camera. Spatial waves move neighboring blades together. Squared tip displacement keeps roots planted. The pointer applies a local screen-space bend. Inside the pond, grass is held below the waterline.
4. When Water is above zero, the rendered scene is copied to a texture and a flat grid is drawn at the water level inside the carved basin. The water samples the scene for refraction and uses depth to absorb red first (Beer–Lambert), so shallows show the bed and caustics while deep water turns teal. A second copy of the field, mirrored about the water plane, supplies reflections of hills and grass; Fresnel mixes those with the sky, sun glitter and shoreline foam. Wind-driven wave trains and micro ripples perturb the normal, and the pointer adds a damped ring ripple.
5. When Waterfall is above zero, the terrain rises into a rocky escarpment behind the pond, strand lines and grass are replaced by rock, and a stream ribbon feeds the lip. A falling sheet of scrolling streak noise drops into the pond, where splash rings, foam and drifting spray and mist billboards mark the impact.

At 16:9 and full density the field draws 136,000 stems. Lower density or canvas resolution on slower GPUs. This is stylized motion with a fixed view. The hash uses GPU floating point so placement may vary across devices. Matching seed, time and viewport give repeatable compositions on the same device.

See also [Al-Ro’s grass instancing demo](https://al-ro.github.io/projects/grass/) for a Three.js approach.

## Smoke test

Install Python Playwright with `python -m pip install playwright`, then `python -m playwright install chromium`. Run `python test.py` from this directory. Set CHROME to use another Chromium executable. The smoke test requires WebGL 2 and checks square PNG dimensions for all three plants, preset save and restore, the water and waterfall controls with old save compatibility, a mobile viewport and standalone HTML playback with reduced motion.
