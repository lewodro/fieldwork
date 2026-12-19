#!/usr/bin/env python3
"""Regenerate presets.jpg and preview.jpg from the real renderer.

Usage:
  python3 tools/shoot-presets.py

Set CHROME to a Chromium binary if Playwright's bundled browser is unavailable.
Requires Playwright: python -m pip install playwright
"""
import json
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PRESETS = json.loads(subprocess.check_output(
    ["node", "-e", "console.log(JSON.stringify(require('./fieldwork-core.js').PRESETS))"],
    cwd=ROOT,
    text=True,
))
SCENE = PRESETS[0]["scene"]


def page_html(body, script):
    return f"""<!doctype html>
<meta charset="utf-8">
<style>
html,body{{margin:0;background:#000}}
canvas{{display:block}}
#stack{{width:400px}}
#stack canvas{{width:400px;height:200px}}
</style>
{body}
<script src="meadow.js"></script>
<script>
const presets = {json.dumps(PRESETS)};
const scene = {json.dumps(SCENE)};
{script}
</script>"""


def render(page, html, selector, path):
    fd, name = tempfile.mkstemp(dir=ROOT, suffix=".html")
    os.close(fd)
    temp = Path(name)
    try:
        temp.write_text(html)
        page.goto(temp.resolve().as_uri())
        page.wait_for_function("window.done === true", timeout=30000)
        page.wait_for_timeout(600)
        page.locator(selector).screenshot(path=str(path), type="jpeg", quality=92)
    finally:
        temp.unlink(missing_ok=True)


def main():
    chrome = os.getenv("CHROME")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=chrome,
            args=["--no-sandbox", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)

        stack = page_html(
            '<div id="stack"></div>',
            """
const stack = document.getElementById('stack');
for (const preset of presets) {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 200;
  stack.append(canvas);
}
const renderers = [...stack.querySelectorAll('canvas')].map((canvas) => window.meadow(canvas));
renderers.forEach((render, index) => {
  render({ ...presets[index].scene, time: 0, x: -10, y: 0 }, 0.9);
});
window.done = true;
""",
        )
        render(page, stack, "#stack", ROOT / "presets.jpg")
        print("wrote presets.jpg")

        preview = page_html(
            '<canvas id="preview" width="1280" height="720"></canvas>',
            """
const render = window.meadow(document.getElementById('preview'));
render({ ...scene, time: 0, x: -10, y: 0 }, 1.0);
window.done = true;
""",
        )
        render(page, preview, "#preview", ROOT / "preview.jpg")
        print("wrote preview.jpg")

        browser.close()


if __name__ == "__main__":
    main()
