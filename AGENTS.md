# Working on Fieldwork

Read this first when opening a checkout. These instructions apply to the whole repository. The user's current brief takes precedence. This file is context, not a request to implement every future idea.

## Start here

Fieldwork helps someone make a wallpaper or a moving website background in a few clicks. A designer should be able to use it without writing code. A developer should be able to copy the renderer into another project without taking the editor along.

- Upstream is https://github.com/lewodro/fieldwork. GitHub Pages serves https://lewodro.github.io/fieldwork/ from the root of main. A push to main updates the public site. Check the actual remote and branch first.
- Run `git status --short --branch`, `git remote -v`, `git fetch origin` and `git log -5 --oneline --decorate`. Check local changes before switching branches. If local main is clean and behind, use `git pull --ff-only origin main`. Preserve the user's edits and work on a focused branch when appropriate.
- Read README.md and CONTRIBUTING.md. Open index.html for offline testing. For hosted behavior run `python3 -m http.server 8080 --bind 127.0.0.1` from the root, then open http://127.0.0.1:8080/. No npm install or build step is needed.
- Verify the current checkout before relying on the notes below. Keep this file current when the layout, data contract, deployment or tests change.

## Map and invariants

- index.html contains the responsive editor, scene state, playback, save and restore, URL parsing and exporters. Keep a large, unobstructed preview. Check pointer coordinates against the canvas rectangle after layout changes. Keep keyboard controls, touch targets and reduced motion usable.
- meadow.js defines window.meadow(canvas), which returns draw(options, seconds). It owns the WebGL 2 context. The caller owns time and dimensions. Keep it self-contained. HTML export serializes this function, so dependencies outside the function will break downloaded scenes. Preserve the MIT notice in exports.
- Seed is an integer from 1 to 99999. Modes are grass, wheat and lavender. Wind is 0–2, density 0.2–1, height 0.5–1.5, water and fall (waterfall) 0–1. UI percentages divide by 100. Pointer x and y are normalized from the top left. Use x = -10 when inactive. Water and fall default to 0 so old scenes stay pixel-identical.
- Preserve existing hash links including #mode=lavender&seed=18&t=2. A time parameter starts paused. Preserve fieldwork-v1 local storage [mode,seed,wind,density,height,time] and keep accepting six and seven element saves: new saves append water and fall as the seventh and eighth elements. Validate imported values. Do not interpolate unchecked input into exported HTML.
- When adding a setting, follow it through defaults, presets, controls, reset, persistence, URLs, shader uniforms, PNG and standalone HTML. Include a test for old scenes. Keep previous seeds stable where possible. GPU differences can affect placement.
- presets.jpg contains six vertically stacked 400 × 200 renders in preset order. Update it when presets change. preview.jpg is the README image and fallback for devices without WebGL 2. Keep local use independent of external services.

## Verify before handoff

1. In a Python virtual environment run `python -m pip install playwright`, `python -m playwright install chromium`, then `python test.py`. CHROME can point to an existing Chromium binary. The editor itself has no Python dependency.
2. Check desktop and phone widths. Try each preset, pause, brush near both edges, shuffle, change a slider, save, reset and restore. Confirm the preview and controls agree. Open a shared link in a fresh tab.
3. Check PNG dimensions and ensure no UI appears. Open the downloaded HTML in an empty directory offline. Test reduced motion. Check that an unavailable WebGL context shows a useful fallback.
4. For shader work compare the same seed, dimensions and time before and after. Check console errors and frame cost on actual hardware where available. Software rendering is not a mobile performance benchmark.
5. Review `git diff --check` and the staged files. Keep generated downloads, virtual environments, credentials and personal paths out of commits. Use descriptive commits. If publishing is requested, verify the remote commit and the Pages deployment separately. Report what changed, tests run, limits and the next useful step.

## Possible next work, in priority order

- Give people multiple named local saves and validated JSON import/export so they can move scenes between devices. Migrate the existing single save without deleting it.
- Add an adjustable sun and a small set of lighting palettes. Preserve existing lighting by default and reflect the settings in all exports.
- Investigate video export and adaptive quality on real phones. Feature-detect formats and retain PNG and HTML when recording is unavailable.

These are proposals. No backend, accounts, telemetry, paid services or package release are needed for the current editor.
