# Working on Fieldwork

Read this first when opening a checkout. These instructions apply to the whole repository. The user's current brief takes precedence. This file is context, not a request to implement every future idea.

## Start here

Fieldwork helps someone make a wallpaper, a moving website background, or 3D field assets for any engine. A designer should be able to use the studio without writing code. A developer should be able to take the core, the renderer, or an exported mesh into another project without taking the editor along.

- Upstream is https://github.com/lewodro/fieldwork. GitHub Pages serves https://lewodro.github.io/fieldwork/ from the root of main. A push to main updates the public site. Check the actual remote and branch first.
- Run `git status --short --branch`, `git remote -v`, `git fetch origin` and `git log -5 --oneline --decorate`. Check local changes before switching branches. If local main is clean and behind, use `git pull --ff-only origin main`. Preserve the user's edits and work on a focused branch when appropriate.
- Read README.md, docs/SPEC.md and examples/README.md. Open index.html for offline testing, or run `node bin/fieldwork.js serve` from the root and open http://127.0.0.1:8080/. The studio, core, CLI and tests have no install or build step; core and CLI need Node 18+.
- Verify the current checkout before relying on the notes below. Keep this file current when the layout, data contract, deployment or tests change.

## Map and invariants

- `fieldwork-core.js` is the engine-agnostic source of truth: schema, `PRESETS`, `FLORA`, `LIGHTING`, terrain and wind physics, blade geometry, bake and all exporters. `fieldwork-core.mjs` re-exports it as an ES module. Keep it dependency-free so any engine, browser or Node script can use it. `docs/SPEC.md` and `docs/scene.schema.json` must stay in sync with it.
- `bin/fieldwork.js` is the dependency-free CLI: `build`, `new`, `validate`, `list`, `serve`, `info`. `build` writes `<slug>.gltf/.glb/.obj/.ply`, `scene.json`, `wind.json` and `index.html` into `--out`; `report.json` does not exist. Keep help text accurate.
- `index.html` contains the studio: responsive editor, scene state, settings controls, named saves, JSON import/export, share links, URL parsing and export dialogs. Exporters should call the core rather than duplicate format code. Keep a large, unobstructed preview. Check pointer coordinates against the canvas rectangle after layout changes. Keep keyboard controls, touch targets and reduced motion usable.
- `meadow.js` defines `window.meadow(canvas)`, which returns `draw(scene, seconds)`. It owns the WebGL 2 context; the caller owns time and dimensions. Keep it self-contained: standalone HTML export serializes this function, so dependencies outside it break downloaded scenes. Preserve the MIT notice in exports.
- `meadow.js` must stay in sync with `FLORA` and `LIGHTING` in `fieldwork-core.js`, including optional fields such as `headStart`, `headEnd`, `flowerStart`, `flowerEnd`. `window.meadow.flora` / `.lighting` expose the renderer tables so `test.py` can compare them. Update both files when editing flora or lighting values.
- Scene ranges: seed integer 1–99999; wind 0–2; density 0.2–1; height 0.5–1.5; terrain hills and roughness 0–2; sun height 0.3–0.95; time 0–1e7 seconds. UI percentages divide by 100. Pointer x and y are normalized 0–1 from the top left of the canvas; use x = -10 when inactive.
- Flora: `grass`, `wheat`, `lavender`, `reeds`, `fern`, `wildflowers`. Legacy `mode` and `plant` are accepted aliases. Lighting: `morning`, `noon`, `golden`, `dawn`, `dusk`, `night`, `storm`; legacy `lighting` is accepted. Unknown values fall back with a warning; out-of-range numbers clamp.
- Presets live only in `fieldwork-core.js` (`PRESETS`: eight entries with `slug`, `name`, `scene`). The studio thumbnail strip, CLI, defaults and tests read from that list. `.grid#scenes` buttons are in preset order with `data-scene="0..7"`; `#plant` (flora select) must remain the first `<select>` in `footer`, and `[data-scene="2"]` is Lavender dusk. Keep `test.py` selectors working when editing markup.
- Preserve old hash links including `#mode=lavender&seed=18&t=2`; `t` starts paused. Also accept v2 `flora`, `hills`, `rough`, `light`, `sun`. The studio writes `flora`. Preserve local storage migration: `fieldwork-v1` (`[mode, seed, wind, density, height, time]`) is migrated into `fieldwork-v2.current` without deleting it; `fieldwork-v2` holds `{ version: 2, current, saves }` with named saves. Validate imported JSON before applying or interpolating it into exported HTML.
- When adding a setting, follow it through: `FLORA`/`LIGHTING`/`PRESETS`/defaults in core, normalizer and validator, `docs/SPEC.md` and `docs/scene.schema.json`, `meadow.js` uniforms and tables, controls, reset, persistence, URLs, export dialog, glTF/OBJ/PLY/GLB/wind/standalone HTML as applicable, README tables and tests. Keep previous seeds stable where possible.
- `presets.jpg` contains eight vertically stacked 400 × 200 renders in preset order. Regenerate it and `preview.jpg` (1280 × 720) with `CHROME=/path/to/chromium .venv/bin/python -u tools/shoot-presets.py` when presets, flora, lighting or composition change. Keep local use independent of external services.
- `examples/` holds reference ports of the wind/terrain contract (Python, C#, GDScript, Rust) plus three.js and browser embed demos. Examples may use engines or CDNs; core, CLI, renderer and studio must stay dependency-free.

## Verify before handoff

1. Run `npm test` (10 Node tests: presets/schema, legacy input, physics, bake determinism, OBJ/PLY/glTF/GLB, animated glTF, query strings, standalone HTML, CLI build/validate). Any new core, CLI or exporter behavior needs a test in `test/core.test.mjs`.
2. In a Python virtual environment (`.venv` is git-ignored), install Playwright once: `python -m pip install playwright`, `python -m playwright install chromium`. Run `CHROME=/path/to/chromium .venv/bin/python -u test.py`. It boots a local server, requires WebGL 2, and covers presets, legacy links, core/renderer table sync, sliders, brush, pause, save/restore, named saves, JSON round-trip, mobile layout, PNG/HTML/glTF/GLB/OBJ/PLY/wind exports and standalone HTML with reduced motion. It is slow under SwiftShader; do not shorten the async file-import wait blindly.
3. Manually check desktop and phone widths. Try each preset, pause, brush near both edges, shuffle, change sliders and lighting/sun, save, reset and restore. Confirm the preview and controls agree. Open a shared link in a fresh tab.
4. Check a CLI build in a temp directory: `node bin/fieldwork.js build lavender-dusk --format all --out /tmp/fw-dist`, inspect the filenames and non-empty files, and try `--frames 8`. Validate a scene with `node bin/fieldwork.js validate`. When spec/schema change, test example JSON against `docs/scene.schema.json`.
5. For shader or flora work compare the same seed, dimensions and time before and after. Check console errors and frame cost on actual hardware where available. Software rendering is not a mobile performance benchmark.
6. Review `git diff --check` and the staged files. Keep generated downloads (`dist/`), virtual environments, credentials and personal paths out of commits. Use descriptive commits. If publishing is requested, verify the remote commit and the Pages deployment separately. Report what changed, tests run, limits and the next useful step.

## Possible next work, in priority order

- Add video/WebM export and adaptive quality on real phones. Feature-detect formats and retain PNG and HTML when recording is unavailable.
- Add an animated glTF/GLB preview or loader snippet that plays the morph clip in common engines, and reduce animated export size with sparse frame sampling or runtime wind in the three.js example.
- Add CI (GitHub Actions) running `npm test` and the browser smoke test, and consider publishing the CLI/core to npm once the API stabilizes.
- More built-in biome presets and seasonal palettes, keeping existing preset seeds and old links stable.

These are proposals. No backend, accounts, telemetry, paid services or package release are needed for the current editor.
