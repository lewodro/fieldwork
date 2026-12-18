# Contributing to Fieldwork

Run the editor by opening index.html. The renderer lives in meadow.js and the editor and HTML exporter live in index.html. No build is needed.

For a new plant, add a distinct mode value in the renderer, adjust its shader branches and register the option in both the editor selector and URL allowlist. Keep existing seed and mode combinations compatible. Add the plant to test.py and update the README.

For a rendering bug, include browser, GPU if known, viewport size, scene settings and a screenshot. For visual changes, compare the same seed at the same time before and after. Check portrait and landscape layouts, reduced motion and the exported HTML in an empty folder.

Run the Python smoke test documented in README.md. Open a focused pull request with the change, verification steps and any performance tradeoffs.
