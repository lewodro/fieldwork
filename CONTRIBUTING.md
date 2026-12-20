# Contributing to Fieldwork

Fieldwork has no build step. Run the studio by opening `index.html` or `node bin/fieldwork.js serve`; the CLI lives in `bin/fieldwork.js`; the shared scene model, physics and exporters live in `fieldwork-core.js` (`fieldwork-core.mjs` re-exports it); the WebGL 2 renderer lives in `meadow.js`. Core, CLI, renderer and studio stay dependency-free.

The runtime integration packs live in `engines/` (Unity, Godot, Unreal, three.js, Blender); `engines/README.md` is the matrix. Keep their wind formulas in sync with `docs/SPEC.md`. The shared online meadow game lives in `world/`: `server.js` is a zero-dependency presence/chat server, `world.js` and `index.html` are the Three.js client, `vendor/` holds a pinned copy of Three.js (MIT), and `test/` has server and browser checks. The game consumes the Fieldwork core, so a core change that affects terrain, wind, flora or scene normalization should be checked against the world too. See `world/README.md` for controls, configuration, deployment and limits.

[docs/SPEC.md](docs/SPEC.md) is the contract between the studio, CLI, renderer and external engines; [docs/scene.schema.json](docs/scene.schema.json) is the JSON Schema. If you change ranges, presets, flora, lighting, wind, terrain or an export format, update the reference implementation, both docs files, the README tables and `examples/` when the wind contract changed.

## Adding or changing things

- **A plant or lighting preset:** add it to `FLORA` / `LIGHTING` in `fieldwork-core.js` and mirror the values in `meadow.js` (the browser smoke test compares `window.meadow.flora` / `.lighting` with the core tables). Add the select option in `index.html`, `docs/SPEC.md`, the schema enum and `test.py`. Keep existing seed and flora combinations compatible.
- **A scene setting:** follow it through defaults, presets, normalizer, validator, controls, reset, persistence (`fieldwork-v2`), hash links, export dialogs, `meadow.js` uniforms, relevant exporters and `docs/`. Add a core test and an assertion in `test.py` or `test/core.test.mjs`.
- **An exporter or format:** implement it in `fieldwork-core.js` (so the CLI and studio share it), add a CLI format entry and test non-empty, loadable output in `test/core.test.mjs`, then wire a button in `index.html` if it belongs in the studio.
- **An engine example or port:** reference `docs/SPEC.md`, keep it dependency-free if practical, and add it to `examples/README.md`. Engine examples are starting points, not packaged libraries.

## Compatibility rules

- Old hash links such as `#mode=lavender&seed=18&t=2` must keep working; a `t` parameter starts paused.
- Old `fieldwork-v1` local storage must migrate into `fieldwork-v2.current` without being deleted.
- Unknown flora/lighting fall back with a warning; out-of-range numbers clamp. Validate imported scene JSON.
- Global `window.meadow.flora` and `.lighting` are used by tests; keep them in sync with the core tables.
- Do not serialize unchecked user input into standalone HTML.

## Reporting bugs and visual changes

For a rendering bug, include browser, GPU if known, viewport size, scene settings and a screenshot. For visual changes, compare the same seed at the same time before and after. Check portrait and landscape layouts, reduced motion, and the exported HTML in an empty folder. If presets or look changed, regenerate `presets.jpg` and `preview.jpg` with `CHROME=/path/to/chromium .venv/bin/python -u tools/shoot-presets.py`.

## Tests before a pull request

```sh
npm test
CHROME=/path/to/chromium .venv/bin/python -u test.py
CHROME=/path/to/chromium .venv/bin/python -u world/test/smoke.py
node bin/fieldwork.js build lavender-dusk --format all --out /tmp/fw-dist
git diff --check
```

`npm test` runs the core/CLI tests and the world server tests. The browser smoke tests need Python Playwright and Chromium; see README.md and world/README.md. Open a focused pull request with the change, verification steps and any performance tradeoffs.
