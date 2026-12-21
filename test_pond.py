"""Quiet pond regression for #1. Run python test_pond.py with Playwright installed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
source = (root / "meadow.js").read_text()
# Visualize the actual distance used for the ripple, independent of water colour,
# reflections and wind. The vertex shader and the pointer projection stay intact.
marker = "float rd=length(md),hover"
assert source.count(marker) == 1, "Update the probe for the new ripple shader"
probe = source.replace(marker, """
    frag=vec4(1.,0.,min(1.,length(md)*res.y/8.),1.);
    return;
    """ + marker)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"),
                                 args=["--enable-unsafe-swiftshader"])
    for width, height in [(1280, 720), (720, 1280)]:
        page = browser.new_page(viewport=dict(width=width, height=height),
                                has_touch=width < height)
        page.set_content(f'<canvas width="{width}" height="{height}"></canvas>')
        page.add_script_tag(path=str(root / "fieldwork-core.js"))
        page.add_script_tag(content=probe)
        results = page.evaluate("""() => {
          const canvas = document.querySelector('canvas')
          const draw = window.meadow(canvas)
          const gl = canvas.getContext('webgl2')
          const pond = window.Fieldwork.PRESETS.find(p => p.slug === 'quiet-pond').scene
          return [[.54,.585],[.47,.61]].map(([x,y]) => {
            const i = Math.floor(x * canvas.width), j = Math.floor(y * canvas.height)
            draw({...pond, x:(i+.5)/canvas.width, y:(j+.5)/canvas.height}, 2)
            const pixel = new Uint8Array(4)
            gl.readPixels(i, canvas.height-1-j, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
            return Array.from(pixel)
          })
        }""")
        print(width, height, results)
        for red, green, blue, alpha in results:
            assert red > 245 and green < 10 and blue < 32, "Ripple offset or sample obscured"
        page.close()
    browser.close()
