"""Biome regression test: nine Grove biomes, biome brush blending, GLB export and Studio renderer."""
import json
import math
import os
import struct
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
DIST = ROOT / 'dist' / 'studio'


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(DIST)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_port}'

BIOMES = [
    ('jungle', 'Jungle', '#59C93C', 'Realistic', ['fern', 'shrub', 'vine']),
    ('cherry', 'Cherry Grove', '#B6DB61', 'Realistic', ['tuft', 'petal']),
    ('plains', 'Plains', '#91BD59', 'Realistic', ['grass']),
    ('savanna', 'Savanna', '#BFB755', 'Realistic', ['dryStalk']),
    ('tundra', 'Snowy Tundra', '#80B497', 'Realistic', ['sedge', 'evergreen']),
    ('swamp', 'Swamp', '#6A7039', 'Realistic', ['moss', 'cattail']),
    ('void', 'Void-Ink Iridescent', '#0D0D12', 'Magical', ['crystal']),
    ('sunstone', 'Sunstone Copper-Gold', '#D48C46', 'Magical', ['sunreed', 'succulent']),
    ('glacier', 'Glacier-Glass Periwinkle', '#A8C0FF', 'Magical', ['icereed']),
]


def glb_json(data):
    magic, version, length = struct.unpack('<4sII', data[:12])
    assert magic == b'glTF' and version == 2 and length == len(data)
    chunk_len, chunk_type = struct.unpack('<I4s', data[12:20])
    assert chunk_type == b'JSON'
    return json.loads(data[20:20 + chunk_len].decode('utf-8'))


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv('CHROME'),
        args=['--no-sandbox', '--enable-unsafe-swiftshader'],
    )
    context = browser.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.set_default_timeout(30000)
    page.goto(BASE + '/grove.html?seed=42&weather=fair&people=8')
    page.wait_for_function(
        "() => window.Grove && /pines/.test(document.getElementById('status').textContent)", timeout=40000
    )
    page.wait_for_timeout(700)

    # Nine presets, grouped Realistic and Magical, with Plains selected by default.
    values = page.evaluate("[...document.querySelectorAll('#biome option')].map(o => o.value)")
    assert values == [b[0] for b in BIOMES], values
    groups = page.evaluate("[...document.querySelectorAll('#biome optgroup')].map(g => g.label)")
    assert groups == ['Realistic', 'Magical'], groups
    assert page.input_value('#biome') == 'plains'
    assert '#91BD59' in page.inner_text('#biomeMeta')
    assert page.inner_text('#biomeApply') == 'Apply Plains to island'

    # Apply every biome from the inspector and verify species, colour, meta and status.
    for biome_id, name, hex_color, kind, species in BIOMES:
        page.select_option('#biome', biome_id)
        assert hex_color in page.inner_text('#biomeMeta'), biome_id
        assert kind in page.inner_text('#biomeMeta'), biome_id
        page.click('#biomeApply')
        page.wait_for_function(
            """(id) => {
              const s = window.Grove.getState();
              return s.biome === id && s.biomes.length === 1 && s.biomes[0].id === id && s.biomes[0].share > 0.999;
            }""",
            arg=biome_id, timeout=20000,
        )
        page.wait_for_timeout(680)
        state = page.evaluate('window.Grove.getState()')
        assert state['settings']['biome'] == biome_id
        assert name in page.inner_text('#status'), page.inner_text('#status')
        for sp in species:
            assert state['flora'].get(sp, 0) > 0, (biome_id, sp, state['flora'])
        if biome_id == 'cherry':
            assert state['flora'].get('petal', 0) > 0
        if biome_id == 'savanna':
            assert state['counts']['ground'] < 400, state['counts']['ground']
        if biome_id == 'tundra':
            assert state['flora'].get('evergreen', 0) > 0
        if biome_id == 'swamp':
            assert state['flora'].get('lilypad', 0) > 0, state['flora']
        if biome_id == 'glacier':
            page.select_option('#sky', 'storm')
            page.wait_for_timeout(500)
            page.select_option('#sky', 'fair')
            page.wait_for_timeout(200)

    # Biome brush: paint a second biome into the island, verify blended mix, share URL and undo.
    page.select_option('#biome', 'plains')
    page.click('#biomeApply')
    page.wait_for_function("() => window.Grove.getState().biomes.length === 1 && window.Grove.getState().biomes[0].id === 'plains'")
    page.wait_for_timeout(400)
    page.select_option('#biome', 'jungle')  # active preset only; not applied yet
    page.click('#tools [data-tool="biome"]')
    page.wait_for_timeout(250)
    assert page.get_attribute('#tools [data-tool="biome"]', 'aria-pressed') == 'true'
    assert page.inner_text('#toolName') == 'Biome'
    page.mouse.move(550, 470)
    page.mouse.down()
    for x, y in [(575, 458), (600, 450), (628, 458), (642, 472), (618, 486), (586, 490), (560, 482)]:
        page.mouse.move(x, y, steps=8)
        page.wait_for_timeout(28)
    page.mouse.up()
    page.wait_for_function("() => window.Grove.getState().biomes.length >= 2", timeout=20000)
    page.wait_for_timeout(700)
    painted = page.evaluate('window.Grove.getState()')
    ids = {b['id'] for b in painted['biomes']}
    assert {'jungle', 'plains'} <= ids, painted['biomes']
    for sp in ['grass', 'fern', 'shrub', 'vine']:
        assert painted['flora'].get(sp, 0) > 0, (sp, painted['flora'])
    share_url = page.evaluate('window.Grove.getShareUrl()')
    assert 'biome=jungle' in share_url, share_url
    page.screenshot(path='/tmp/grove-biome-mix.png')
    page.click('#undo')
    page.wait_for_function("() => window.Grove.getState().biomes.length === 1 && window.Grove.getState().biomes[0].id === 'plains'")
    page.wait_for_timeout(400)

    # GLB export carries biome-specific ground vegetation and biome metadata.
    page.select_option('#biome', 'cherry')
    page.click('#biomeApply')
    page.wait_for_function("() => window.Grove.getState().biomes[0] && window.Grove.getState().biomes[0].id === 'cherry'")
    page.wait_for_timeout(500)
    with page.expect_download(timeout=30000) as dl:
        page.click('#glb')
    gltf = glb_json(Path(dl.value.path()).read_bytes())
    names = [node.get('name') for node in gltf['nodes']]
    assert 'Soft grass tufts' in names and 'Petal decals' in names and 'Wildflowers' in names, names
    biome_meta = gltf['scenes'][0]['extras']['biome']
    assert biome_meta['active'] == 'cherry' and biome_meta['grass'] == '#B6DB61', biome_meta
    assert biome_meta['material']['roughness'] == 0.84

    # URL biome parameter generates a whole island in that biome and exposes the preset in the UI.
    url_page = context.new_page()
    url_errors = []
    url_page.on('pageerror', lambda e: url_errors.append(str(e)))
    url_page.on('console', lambda m: url_errors.append(m.text) if m.type == 'error' else None)
    url_page.goto(BASE + '/grove.html?seed=42&weather=storm&biome=glacier&people=6')
    url_page.wait_for_function(
        "() => window.Grove && /pines/.test(document.getElementById('status').textContent)", timeout=40000
    )
    url_page.wait_for_timeout(700)
    url_state = url_page.evaluate('window.Grove.getState()')
    assert url_state['biome'] == 'glacier'
    assert url_state['biomes'] == [{'id': 'glacier', 'name': 'Glacier-Glass Periwinkle', 'count': 9216, 'share': 1}], url_state['biomes']
    assert url_state['flora'].get('icereed', 0) > 0
    assert url_page.input_value('#biome') == 'glacier'
    assert '#A8C0FF' in url_page.inner_text('#biomeMeta')
    assert 'Magical' in url_page.inner_text('#biomeMeta')
    assert not url_errors, url_errors
    url_page.close()

    # Studio graphics engine: meadow() accepts every biome through the shared module.
    studio = context.new_page()
    studio_errors = []
    studio.on('pageerror', lambda e: studio_errors.append(str(e)))
    studio.goto(BASE + '/index.html#t=2')
    studio.wait_for_selector('#scenes button', timeout=30000)
    studio.wait_for_function("() => window.meadow && window.FieldworkBiomes", timeout=20000)
    biome_ids = studio.evaluate('window.FieldworkBiomes.BIOME_IDS')
    assert len(biome_ids) == 9
    result = studio.evaluate("""() => {
      const c = document.createElement('canvas');
      c.width = 160; c.height = 90;
      const render = window.meadow(c);
      const out = {};
      for (const id of window.FieldworkBiomes.BIOME_IDS) {
        render({
          flora: 'grass', biome: id, seed: 42, wind: 0.8, density: 0.5, height: 1,
          terrain: { hills: 1, roughness: 1 }, light: id === 'glacier' ? 'storm' : 'morning',
          weather: id === 'glacier' ? 'storm' : 'fair', x: -10, y: 0
        }, 0.5);
        out[id] = c.toDataURL('image/png').length;
      }
      return out;
    }""")
    for biome_id in biome_ids:
        assert result[biome_id] > 500, (biome_id, result[biome_id])
    assert not studio_errors, studio_errors
    studio.close()

    # Walk preview and per-biome ambient particles.
    walk_page = context.new_page()
    walk_errors = []
    walk_page.on('pageerror', lambda e: walk_errors.append(str(e)))
    walk_page.on('console', lambda m: walk_errors.append(m.text) if m.type == 'error' else None)
    walk_page.set_default_timeout(30000)
    walk_page.goto(BASE + '/grove.html?seed=42&weather=fair&biome=cherry&people=6')
    walk_page.wait_for_function(
        "() => window.Grove && /pines/.test(document.getElementById('status').textContent)", timeout=40000
    )
    walk_page.wait_for_function("() => window.Grove.getState().ambient.kind === 'petal'", timeout=15000)
    ambient = walk_page.evaluate('window.Grove.getState().ambient')
    assert ambient == {'biome': 'cherry', 'kind': 'petal', 'count': 120}, ambient
    assert walk_page.evaluate("document.getElementById('walk').getAttribute('aria-pressed')") == 'false'

    # Enter walk mode from the view controls: eye-height camera, HUD visible, wider fov.
    walk_page.click('#walk')
    walk_page.wait_for_function('() => window.Grove.getState().walk.active', timeout=10000)
    walk_page.wait_for_timeout(300)
    start = walk_page.evaluate('window.Grove.getState().walk')
    assert start['active'] and start['fov'] == 60, start
    assert start['eyeY'] >= 1.62 + 0.14 - 0.02, start
    assert walk_page.evaluate("document.body.classList.contains('walking')") is True
    assert walk_page.evaluate("document.getElementById('walk').getAttribute('aria-pressed')") == 'true'
    assert walk_page.evaluate("""(() => {
      const h = document.getElementById('walkHud'); const r = h.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(h).visibility === 'visible';
    })()""")

    # WASD movement follows the terrain and keeps the camera above water.
    walk_page.keyboard.down('w')
    walk_page.wait_for_timeout(1100)
    walk_page.keyboard.up('w')
    moved = walk_page.evaluate('window.Grove.getState().walk')
    assert math.hypot(moved['x'] - start['x'], moved['z'] - start['z']) > 0.2, (start, moved)
    assert moved['eyeY'] > 1.62, moved

    # Drag looks around; Space toggles auto-stroll and the HUD button mirrors it.
    yaw0 = moved['yaw']
    walk_page.mouse.move(500, 400)
    walk_page.mouse.down()
    walk_page.mouse.move(600, 400, steps=5)
    walk_page.mouse.up()
    looked = walk_page.evaluate('window.Grove.getState().walk')
    assert abs(looked['yaw'] - yaw0) > 0.05, (yaw0, looked['yaw'])
    walk_page.keyboard.press('Space')
    walk_page.wait_for_function('() => window.Grove.getState().walk.auto', timeout=5000)
    assert walk_page.evaluate("document.getElementById('walkAuto').getAttribute('aria-pressed')") == 'true'
    walk_page.wait_for_timeout(1600)
    strolled = walk_page.evaluate('window.Grove.getState().walk')
    assert strolled['auto'] and math.hypot(strolled['x'] - looked['x'], strolled['z'] - looked['z']) > 0.15, strolled
    assert strolled['eyeY'] > 1.62, strolled

    # Cinematic preview composes with walking; Esc exits both and restores the orbit camera.
    walk_page.keyboard.press('f')
    walk_page.wait_for_function('() => window.Grove.getState().cinematic', timeout=5000)
    assert walk_page.evaluate("getComputedStyle(document.getElementById('walkHud')).visibility") == 'hidden'
    walk_page.keyboard.press('Escape')
    walk_page.wait_for_function(
        '() => !window.Grove.getState().walk.active && !window.Grove.getState().cinematic', timeout=5000
    )
    restored = walk_page.evaluate('window.Grove.getState()')
    assert restored['walk']['fov'] == 40 and not restored['walk']['auto'], restored['walk']
    assert walk_page.evaluate("document.body.classList.contains('walking')") is False

    # Applying another biome swaps the ambient field (void motes).
    walk_page.evaluate("""() => {
      const s = document.getElementById('biome'); s.value = 'void';
      s.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('biomeApply').click();
    }""")
    walk_page.wait_for_function("() => window.Grove.getState().ambient.kind === 'mote'", timeout=15000)
    ambient = walk_page.evaluate('window.Grove.getState().ambient')
    assert ambient == {'biome': 'void', 'kind': 'mote', 'count': 84}, ambient

    # 'E' toggles walk from the keyboard.
    walk_page.keyboard.press('e')
    walk_page.wait_for_function('() => window.Grove.getState().walk.active', timeout=5000)
    walk_page.keyboard.press('e')
    walk_page.wait_for_function('() => !window.Grove.getState().walk.active', timeout=5000)
    assert not walk_errors, walk_errors
    walk_page.close()

    assert not errors, errors
    browser.close()
server.shutdown()
print('Biome browser test passed')
