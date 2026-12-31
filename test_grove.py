"""Exercise the built Grove preview with a local HTTP server and Chromium."""
import csv
import json
import os
import struct
import subprocess
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright


def ebml_vint(data, pos, keep_marker):
    first = data[pos]
    length, mask = 1, 0x80
    while length <= 8 and not first & mask:
        length += 1
        mask >>= 1
    if length > 8:
        raise ValueError('bad EBML vint')
    value = first if keep_marker else first & (mask - 1)
    for i in range(1, length):
        value = (value << 8) | data[pos + i]
    return value, pos + length


def webm_size(data):
    """Read PixelWidth / PixelHeight from a WebM header (EBML walk)."""
    masters = {0x18538067, 0x1654AE6B, 0xAE, 0xE0}
    found = {}

    def walk(start, end):
        pos = start
        while pos < end:
            eid, pos = ebml_vint(data, pos, True)
            length, pos = ebml_vint(data, pos, False)
            body_end = end if length is None else min(end, pos + length)
            if eid in masters:
                walk(pos, body_end)
            elif eid in (0xB0, 0xBA) and body_end - pos <= 8:
                found['width' if eid == 0xB0 else 'height'] = int.from_bytes(data[pos:body_end], 'big')
            if length is None:
                break
            pos = body_end

    walk(0, len(data))
    return found.get('width'), found.get('height')


server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='dist/studio'))
threading.Thread(target=server.serve_forever, daemon=True).start()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 950, 'height': 640}, accept_downloads=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.set_default_timeout(12000)
    url = f'http://127.0.0.1:{server.server_port}/grove.html'
    page.goto(url)
    page.wait_for_timeout(1600)
    print(page.inner_text('#status'), errors)
    assert 'pines' in page.inner_text('#status')
    assert page.evaluate('window.Grove && window.Grove.getState().fps > 0')

    def download_path(button):
        with page.expect_download(timeout=20000) as download:
            page.click('#' + button)
        return download.value.path()

    def download_bytes(button):
        return Path(download_path(button)).read_bytes()

    def save_json():
        return json.loads(download_bytes('save'))

    def state():
        return page.evaluate('window.Grove.getState()')

    def tool(name):
        page.click(f'#tools [data-tool="{name}"]')
        page.wait_for_timeout(120)
        return page.get_attribute(f'#tools [data-tool="{name}"]', 'aria-pressed')

    def drag(x0, y0, x1, y1, steps=18, pause=26):
        page.mouse.move(x0, y0)
        page.mouse.down()
        for i in range(1, steps + 1):
            page.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps)
            page.wait_for_timeout(pause)
        page.mouse.up()
        page.wait_for_timeout(350)

    def set_range(selector, value):
        page.locator(selector).evaluate(
            '(el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }', str(value)
        )
        page.wait_for_timeout(80)

    # Defaults are gentle and have separate radius / strength / hardness controls.
    assert page.input_value('#radius') == '2.2'
    assert page.input_value('#strength') == '15'
    assert page.input_value('#hardness') == '25'
    assert page.input_value('#falloff') == 'smooth'
    assert page.inner_text('#radiusText') == '2.2 m'
    assert page.inner_text('#strengthText') == '15%'
    assert page.inner_text('#hardnessText') == '25%'

    initial_bytes = download_bytes('save')
    initial = json.loads(initial_bytes)
    assert initial['format'] == 'grove-1' and initial['revision'] == 2
    assert len(initial['heights']) == 81 * 81 and len(initial['trees']) == 81 * 81
    assert initial['chunks'] == [] and initial['people'] == []
    assert initial['settings']['radius'] == 2.2
    assert initial['settings']['strength'] == 0.15
    assert initial['settings']['hardness'] == 0.25
    assert initial['settings']['slopeLimit'] == 1.2

    # R16 core tile agrees with the saved grid.
    raw = download_bytes('r16')
    assert len(raw) == 513 * 513 * 2
    for x, z in [(0, 0), (80, 80), (40, 40), (15, 55)]:
        offset = 2 * (z * 512 // 80 * 513 + x * 512 // 80)
        height = (struct.unpack_from('<H', raw, offset)[0] - 32768) / 1024
        assert abs(height - initial['heights'][z * 81 + x]) <= 1 / 2048

    # Pine roots are on exact terrain grid vertices; optional Godot collision check.
    pines = list(csv.DictReader(download_bytes('csv').decode().splitlines()))
    assert len(pines) == int(page.inner_text('#status').split()[0]) > 0
    for root in pines:
        x, y, z = (float(root[axis + '_m']) for axis in 'xyz')
        assert y == initial['heights'][int(z * 4 + 40) * 81 + int(x * 4 + 40)]
    if os.getenv('GODOT'):
        subprocess.run([os.environ['GODOT'], '--headless', '--script', 'test_grove_collision.gd',
                        '--', str(Path(download_path('save'))), str(Path(download_path('csv')))], check=True, timeout=30)

    # Static OBJ and GLB exports are deterministic and structurally valid.
    obj1 = download_bytes('obj').decode()
    obj2 = download_bytes('obj').decode()
    assert obj1 == obj2
    assert 'NaN' not in obj1 and 'o Ground\nv ' in obj1 and 'o Pines\nv ' in obj1 and 'o Water' in obj1
    glb1 = download_bytes('glb')
    glb2 = download_bytes('glb')
    assert glb1 == glb2
    assert struct.unpack_from('<I', glb1, 0)[0] == 0x46546C67
    assert struct.unpack_from('<I', glb1, 4)[0] == 2
    assert struct.unpack_from('<I', glb1, 8)[0] == len(glb1)
    json_len = struct.unpack_from('<I', glb1, 12)[0]
    assert struct.unpack_from('<I', glb1, 16)[0] == 0x4E4F534A
    gltf = json.loads(glb1[20:20 + json_len])
    names = [n['name'] for n in gltf['nodes']]
    assert {'Terrain', 'Water', 'Pines', 'Grass', 'Wildflowers'} <= set(names), names
    assert gltf['asset']['generator'] == 'Fieldwork Grove'
    extras = gltf['scenes'][0]['extras']
    assert extras['seed'] == 42 and extras['format'] == 'grove-1'
    assert 'animation' in extras and 'runtimeSimulation' in extras
    assert extras['staticGeometry'][0] == 'terrain'
    bin_start = 20 + json_len
    bin_len = struct.unpack_from('<I', glb1, bin_start)[0]
    assert bin_len == len(glb1) - bin_start - 8
    for accessor in gltf['accessors']:
        view = gltf['bufferViews'][accessor['bufferView']]
        assert view['byteOffset'] + view['byteLength'] <= bin_len

    # Postcard PNG captures the scene at 1800 × 1200 and restores the editor.
    view_box = page.locator('#view').bounding_box()
    with page.expect_download(timeout=20000) as download:
        page.click('#postcard')
    postcard = Path(download.value.path()).read_bytes()
    assert postcard[:8] == b'\x89PNG\r\n\x1a\n'
    assert struct.unpack('>II', postcard[16:24]) == (1800, 1200)
    assert len(postcard) > 20000
    assert page.locator('#view').bounding_box() == view_box
    assert 'Postcard' in page.inner_text('#toast')

    # WebM clip export records the living island cleanly at a fixed 16:9 size,
    # temporarily playing a paused preview and restoring the framed view afterward.
    page.click('#pause')
    assert page.inner_text('#pause') == 'Play' and state()['paused'] is True
    page.select_option('#clipLength', '2')
    page.select_option('#clipSize', '1280x720')
    # Snapshot state from inside the page as soon as recording starts so a slow
    # driver round trip cannot miss a short clip.
    page.evaluate("""() => {
      window.__clipFrames = [];
      const c = document.getElementById('view');
      const clip = document.getElementById('clip');
      const postcard = document.getElementById('postcard');
      const snap = () => {
        const r = c.getBoundingClientRect();
        window.__clipFrames.push({
          w: c.width, h: c.height, rectW: Math.round(r.width), rectH: Math.round(r.height),
          framed: c.classList.contains('is-framed'),
          clipDisabled: clip.disabled, clipText: clip.textContent,
          postcardDisabled: postcard.disabled,
          pauseText: document.getElementById('pause').textContent,
          paused: window.Grove.getState().paused
        });
      };
      new MutationObserver(snap).observe(c, { attributes: true, attributeFilter: ['style', 'class', 'width', 'height'] });
      new MutationObserver(snap).observe(clip, { attributes: true, attributeFilter: ['disabled'] });
      new MutationObserver(snap).observe(postcard, { attributes: true, attributeFilter: ['disabled'] });
    }""")
    try:
        with page.expect_download(timeout=180000) as download:
            page.click('#clip')
    except Exception:
        print('Grove WebM clip failed; toast:', page.inner_text('#toast'))
        raise
    clip = Path(download.value.path()).read_bytes()
    assert clip[:4] == b'\x1a\x45\xdf\xa3', clip[:16]
    assert b'webm' in clip[:64].lower()
    assert webm_size(clip) == (1280, 720), webm_size(clip)
    assert len(clip) > 15000, len(clip)
    frames = page.evaluate('window.__clipFrames')
    live = [frame for frame in frames if frame['w'] == 1280 and frame['h'] == 720]
    assert live, frames
    assert any(
        frame['framed'] and frame['clipDisabled'] and frame['postcardDisabled']
        and abs(frame['rectW'] / frame['rectH'] - 1280 / 720) < 0.02
        and frame['clipText'] == 'Recording…' and frame['pauseText'] == 'Pause'
        and frame['paused'] is False
        for frame in live
    ), live
    assert 'WebM' in page.inner_text('#toast')
    page.wait_for_function("!document.querySelector('#clip').disabled", timeout=30000, polling=100)
    restored = page.evaluate("""() => {
      const c = document.getElementById('view');
      return {
        w: c.width, h: c.height, framed: c.classList.contains('is-framed'),
        clipText: document.getElementById('clip').textContent,
        postcardDisabled: document.getElementById('postcard').disabled,
        pauseText: document.getElementById('pause').textContent,
        paused: window.Grove.getState().paused
      };
    }""")
    assert not restored['framed'] and restored['clipText'] == 'Record WebM clip', restored
    assert not restored['postcardDisabled'] and restored['pauseText'] == 'Play', restored
    assert restored['paused'] is True, restored
    assert page.locator('#view').bounding_box() == view_box
    assert restored['w'] == round(view_box['width']) and restored['h'] == round(view_box['height'])
    # Resume playback and return the dialog controls to their defaults.
    page.click('#pause')
    page.select_option('#clipSize', '')
    page.select_option('#clipLength', '4')
    assert state()['paused'] is False

    # Cinematic preview hides chrome and exits cleanly.
    page.click('#cinematic')
    page.wait_for_timeout(450)
    assert page.evaluate('document.body.classList.contains("cinematic")')
    assert page.evaluate('getComputedStyle(document.querySelector(".topbar")).visibility === "hidden"')
    assert page.evaluate('getComputedStyle(document.getElementById("inspector")).visibility === "hidden"')
    page.screenshot(path='/tmp/grove-cinematic.png')
    page.click('#cinematicExit')
    page.wait_for_timeout(450)
    assert not page.evaluate('document.body.classList.contains("cinematic")')
    assert page.evaluate('getComputedStyle(document.querySelector(".topbar")).visibility === "visible"')

    # Raise, then verify undo/redo restore complete strokes exactly.
    assert tool('raise') == 'true'
    assert page.inner_text('#toolName') == 'Raise'
    assert page.is_visible('#brushPanel')
    page.mouse.move(345, 350)
    page.wait_for_timeout(200)
    assert state()['preview'] is True
    page.mouse.move(100, 150)
    page.wait_for_timeout(120)
    drag(345, 350, 420, 350, steps=22, pause=26)
    raised = save_json()
    assert raised['heights'] != initial['heights']
    assert all(isinstance(v, (int, float)) and -30 <= v <= 7 for v in raised['heights'])
    max_delta = max(abs(a - b) for a, b in zip(raised['heights'], initial['heights']))
    assert 0.01 < max_delta < 2.5, max_delta
    page.click('#undo')
    page.wait_for_timeout(300)
    assert json.loads(download_bytes('save')) == initial
    assert page.is_enabled('#redo')
    page.click('#redo')
    page.wait_for_timeout(300)
    assert json.loads(download_bytes('save')) == raised

    # Lower, smooth, flatten and erode each act through the UI and undo cleanly.
    tool_baseline = raised
    for name, action in [
        ('lower', lambda: drag(345, 350, 420, 350, steps=18, pause=24)),
        ('smooth', lambda: drag(345, 350, 420, 350, steps=18, pause=24)),
        ('flatten', lambda: drag(360, 360, 400, 360, steps=12, pause=24)),
        ('erode', lambda: drag(345, 350, 420, 350, steps=18, pause=24)),
    ]:
        assert tool(name) == 'true'
        action()
        edited = save_json()
        assert edited['heights'] != tool_baseline['heights'], name + ' should change terrain'
        assert all(isinstance(v, (int, float)) and -30 <= v <= 7 for v in edited['heights'])
        page.click('#undo')
        page.wait_for_timeout(280)
        assert json.loads(download_bytes('save')) == tool_baseline, name + ' undo'
    # Repeated raise -> lower -> smooth near the shoreline must stay tame.
    for name, x0, x1 in [('raise', 330, 380), ('lower', 330, 380), ('smooth', 330, 380), ('raise', 280, 320)]:
        assert tool(name) == 'true'
        drag(x0, 370, x1, 370, steps=20, pause=25)
    shore = save_json()
    assert all(isinstance(v, (int, float)) and -30 <= v <= 7 for v in shore['heights'])
    assert max(abs(a - b) for a, b in zip(shore['heights'], raised['heights'])) < 3.2
    # Rewind the shoreline experiment back to the raised state.
    for _ in range(8):
        if json.loads(download_bytes('save')) == raised or not page.is_enabled('#undo'):
            break
        page.click('#undo')
        page.wait_for_timeout(220)
    assert json.loads(download_bytes('save')) == raised

    # Expand Land paints new dry land into the ocean and stores expansion chunks.
    assert tool('expand') == 'true'
    drag(140, 430, 195, 430, steps=22, pause=28)
    page.wait_for_timeout(500)
    expanded = save_json()
    assert len(expanded['chunks']) > 0
    assert max(max(c['h']) for c in expanded['chunks']) > 0.05
    expanded_state = state()
    assert expanded_state['counts']['trees'] > 0 and expanded_state['counts']['grass'] > 0
    page.click('#undo')
    page.wait_for_timeout(350)
    assert json.loads(download_bytes('save')) == raised
    page.click('#redo')
    page.wait_for_timeout(350)
    assert json.loads(download_bytes('save')) == expanded

    # Paint Forest and Clear Vegetation update the mask, model and status.
    trees_before = state()['counts']['trees']
    assert tool('plant') == 'true'
    drag(340, 320, 410, 330, steps=16, pause=26)
    page.wait_for_timeout(700)
    planted = save_json()
    assert planted['trees'] != expanded['trees']
    trees_planted = state()['counts']['trees']
    assert trees_planted > trees_before, (trees_planted, trees_before)
    assert tool('clear') == 'true'
    drag(340, 320, 410, 330, steps=16, pause=26)
    page.wait_for_timeout(600)
    cleared = save_json()
    assert any(cleared['cleared'])
    assert state()['counts']['trees'] < trees_planted
    page.click('#undo')
    page.wait_for_timeout(350)
    assert json.loads(download_bytes('save')) == planted

    # Weather presets, wind bearing and sliders are saved and restored.
    for preset in ['storm', 'snow', 'fog', 'rain']:
        page.select_option('#sky', preset)
        page.wait_for_timeout(180)
    set_range('#bearing', 120)
    set_range('#slope', 1.0)
    set_range('#radius', 2.8)
    set_range('#strength', 20)
    set_range('#hardness', 40)
    saved_path = download_path('save')
    saved_bytes = Path(saved_path).read_bytes()
    saved = json.loads(saved_bytes)
    assert saved['weather'] == 'rain' and saved['bearing'] == 120
    assert saved['settings']['slopeLimit'] == 1.0 and saved['settings']['radius'] == 2.8
    assert saved['settings']['strength'] == 0.2 and saved['settings']['hardness'] == 0.4
    page.set_input_files('#file', saved_path)
    page.wait_for_timeout(900)
    assert download_bytes('save') == saved_bytes, 'save -> open -> save must be byte identical'
    assert page.input_value('#sky') == 'rain'
    assert page.input_value('#bearing') == '120'
    assert page.input_value('#slope') == '1'
    assert page.input_value('#radius') == '2.8'
    assert page.input_value('#strength') == '20'
    assert page.input_value('#hardness') == '40'
    assert not page.is_enabled('#undo')

    # People: click spawns one, drag populates, remove mode and clear work, undo restores.
    assert tool('people') == 'true'
    assert page.is_visible('#peopleSettings')
    page.mouse.click(370, 350)
    page.wait_for_timeout(400)
    assert state()['people'] >= 1
    drag(330, 345, 420, 350, steps=20, pause=30)
    page.wait_for_timeout(700)
    populated = state()['people']
    assert populated >= 5, populated
    assert 'islanders' in page.inner_text('#status')
    with_people = save_json()
    assert len(with_people['people']) > 0 and len(with_people['people'][0]['look']) == 4
    page.screenshot(path='/tmp/grove-people.png')
    page.click('#peopleRemove')
    page.wait_for_timeout(100)
    drag(320, 340, 430, 355, steps=18, pause=30)
    assert state()['people'] < populated
    page.click('#clearPeople')
    page.wait_for_timeout(350)
    assert state()['people'] == 0 and '0 islanders' in page.inner_text('#status')
    page.click('#undo')
    page.wait_for_timeout(350)
    assert state()['people'] > 0, 'undo restores cleared islanders'

    # Inspector collapses and reopens; export works with people included.
    page.click('#closeInspector')
    page.wait_for_timeout(300)
    assert page.evaluate('document.getElementById("inspector").classList.contains("is-collapsed")')
    page.click('#inspectorToggle')
    page.wait_for_timeout(300)
    assert not page.evaluate('document.getElementById("inspector").classList.contains("is-collapsed")')
    glb_people = download_bytes('glb')
    json_len = struct.unpack_from('<I', glb_people, 12)[0]
    gltf_people = json.loads(glb_people[20:20 + json_len])
    assert 'People' in [n['name'] for n in gltf_people['nodes']]
    assert 'people' in gltf_people['scenes'][0]['extras']['staticGeometry']

    # Desktop screenshot for review.
    page.screenshot(path='/tmp/grove-desktop.png')
    assert not errors, errors

    # Share links: URL parameters restore seed, weather, light, brush and population; share URL mirrors them.
    page.goto(url + '?seed=7&weather=rain&bearing=120&radius=2.8&strength=20&hardness=40&slope=1&falloff=linear&people=6&light=golden')
    page.wait_for_timeout(1500)
    shared = state()
    assert shared['seed'] == 7 and shared['weather'] == 'rain' and shared['bearing'] == 120
    assert shared['people'] == 6, shared['people']
    assert shared['settings']['radius'] == 2.8 and shared['settings']['falloff'] == 'linear'
    assert abs(shared['settings']['strength'] - 0.2) < 1e-9 and shared['settings']['slopeLimit'] == 1.0
    assert shared['daylight'] == 'golden' and shared['daylightName'] == 'Golden hour', shared
    assert shared['light']['sunColor'] == '#ffb25c', shared['light']
    assert abs(shared['light']['hemiIntensity'] - 1.25) < 1e-9
    assert abs(shared['light']['exposure'] - 1.08) < 1e-9 and shared['light']['starsOpacity'] == 0
    assert page.input_value('#daylight') == 'golden' and 'Golden hour' in page.inner_text('#status')
    share_url = page.evaluate('window.Grove.getShareUrl()')
    assert 'seed=7' in share_url and 'weather=rain' in share_url and 'people=6' in share_url
    assert 'strength=20' in share_url and 'falloff=linear' in share_url
    assert 'light=golden' in share_url, share_url
    # The base share link never includes camera state.
    assert 'yaw=' not in share_url and 'walk=1' not in share_url and 'cinematic=1' not in share_url, share_url
    page.click('#share')
    page.wait_for_timeout(250)
    assert 'Share' in page.inner_text('#toast')

    # View links restore the orbit camera and night lighting.
    page.goto(url + '?seed=42&weather=fair&light=night&yaw=0.9&pitch=0.3&dist=26&tx=1.5&ty=0.5&tz=-1.25')
    page.wait_for_function("() => window.Grove && /pines/.test(document.getElementById('status').textContent)", timeout=30000)
    view_state = state()
    assert view_state['daylight'] == 'night' and view_state['daylightName'] == 'Night', view_state
    camera_view = view_state['camera']
    assert abs(camera_view['yaw'] - 0.9) < 1e-9 and abs(camera_view['pitch'] - 0.3) < 1e-9 and abs(camera_view['dist'] - 26) < 1e-9, camera_view
    assert page.input_value('#daylight') == 'night' and 'Night' in page.inner_text('#status')
    assert view_state['light']['sunColor'] == '#a8c4ff' and view_state['light']['starsOpacity'] > 0.5, view_state['light']
    assert view_state['light']['starsVisible'] is True
    view_url = page.evaluate('window.Grove.getViewUrl()')
    view_query = parse_qs(urlparse(view_url).query)
    for key, want in [('light', 'night'), ('yaw', '0.9'), ('pitch', '0.3'), ('dist', '26'), ('tx', '1.5'), ('ty', '0.5'), ('tz', '-1.25')]:
        assert view_query.get(key) == [want], (key, view_query)
    assert 'walk' not in view_query and 'cinematic' not in view_query, view_query
    page.click('#shareView')
    page.wait_for_function("() => document.getElementById('toast').textContent.includes('View link')", timeout=5000)
    assert 'View link' in page.inner_text('#toast')

    # A walking view link restores pose, stroll and cinematic state; invalid light falls back to Day; T cycles light.
    walk_view = url + '?seed=42&weather=fair&biome=cherry&people=6&light=bogus&walk=1&wx=-6&wz=-3&wyaw=5.7&wpitch=-0.05&stroll=1&cinematic=1'
    page.goto(walk_view)
    page.wait_for_function("() => window.Grove && window.Grove.getState().walk.active", timeout=30000)
    page.wait_for_timeout(400)
    wv = state()
    assert wv['daylight'] == 'day' and page.input_value('#daylight') == 'day', wv
    assert wv['walk']['active'] and wv['walk']['auto'] and abs(wv['walk']['fov'] - 60) < 1e-9, wv['walk']
    assert abs(wv['walk']['x'] + 6) < 2.5 and abs(wv['walk']['z'] + 3) < 2.5, wv['walk']
    # Auto-stroll steers toward a walkable heading, so yaw drifts slightly from the saved pose.
    assert abs(wv['walk']['yaw'] - 5.7) < 0.25 and abs(wv['walk']['pitch'] + 0.05) < 0.001, wv['walk']
    assert wv['cinematic'] is True and wv['biome'] == 'cherry', wv
    assert page.evaluate("document.body.classList.contains('walking') && document.body.classList.contains('cinematic')")
    # Read the URL and live pose in one task so the strolling walker cannot move in between.
    walk_info = page.evaluate("() => { const url = window.Grove.getViewUrl(); return { url, walk: window.Grove.getState().walk }; }")
    walk_query = parse_qs(urlparse(walk_info['url']).query)
    live_walk = walk_info['walk']
    assert walk_query.get('walk') == ['1'] and walk_query.get('stroll') == ['1'] and walk_query.get('cinematic') == ['1'], walk_query
    assert walk_query.get('light') == ['day'] and walk_query.get('biome') == ['cherry'], walk_query
    for key, value in [('wx', live_walk['x']), ('wz', live_walk['z']), ('wyaw', live_walk['yaw']), ('wpitch', live_walk['pitch'])]:
        assert key in walk_query and abs(float(walk_query[key][0]) - value) < 0.01, (key, walk_query, value)
    assert 'yaw' not in walk_query and 'dist' not in walk_query, walk_query
    page.keyboard.press('t')
    page.wait_for_function("() => window.Grove.getState().daylight === 'golden' && document.getElementById('daylight').value === 'golden'", timeout=5000)
    page.wait_for_function("() => window.Grove.getState().light.sunColor === '#ffb25c'", timeout=5000)
    assert 'Golden hour' in page.text_content('#status')  # cinematic hides the status bar visually
    page.keyboard.press('Escape')
    page.wait_for_function('() => !window.Grove.getState().walk.active && !window.Grove.getState().cinematic', timeout=5000)
    assert state()['walk']['fov'] == 40

    # Gallery: four Moments, four Grove templates and ten Studio presets with working share links.
    page.goto(url.replace('grove.html', 'gallery.html'))
    page.wait_for_selector('#studio-grid .card', timeout=20000)
    page.wait_for_timeout(700)
    assert page.locator('#moments-grid .card').count() == 4
    assert page.locator('#grove-grid .card').count() == 4
    assert page.locator('#studio-grid .card').count() == 10
    moment_href = page.locator('#moments-grid .card a.btn.primary').first.get_attribute('href')
    assert moment_href.startswith('grove.html?seed=42&weather=fair&biome=cherry&people=12&light=golden'), moment_href
    assert 'cinematic=1' in moment_href and 'yaw=' in moment_href, moment_href
    assert page.locator('#moments-grid .card a.btn.primary').first.inner_text() == 'Open moment'
    assert page.evaluate("""() => [...document.querySelectorAll('#moments-grid img')].every((img) => img.complete && img.naturalWidth > 0)""")
    grove_href = page.locator('#grove-grid .card a.btn.primary').first.get_attribute('href')
    assert grove_href.startswith('grove.html?seed=42&weather=fair')
    studio_href = page.locator('#studio-grid .card a.btn.primary').first.get_attribute('href')
    assert studio_href.startswith('index.html#flora=grass')
    assert page.inner_text('.gallery-summary').startswith('All 18 worlds')
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    assert not errors, errors

    # Mobile: fresh load at phone width has collapsed inspector and no x-overflow.
    page.set_viewport_size({'width': 390, 'height': 760})
    page.goto(url)
    page.wait_for_timeout(1400)
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    assert page.evaluate('document.getElementById("inspector").classList.contains("is-collapsed")')
    assert page.inner_text('#status').find('pines') >= 0
    page.click('#inspectorToggle')
    page.wait_for_timeout(350)
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    page.screenshot(path='/tmp/grove-mobile-inspector.png')
    page.click('#closeInspector')
    page.click('#tools [data-tool="raise"]')
    page.wait_for_timeout(300)
    assert page.is_visible('#brushPanel')
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    box = page.locator('canvas').bounding_box()
    page.mouse.move(box['x'] + box['width'] * .45, box['y'] + box['height'] * .45)
    page.wait_for_timeout(250)
    page.screenshot(path='/tmp/grove-mobile.png')
    # All ten tools fit across the phone palette.
    last_box = page.locator('#tools .tool-btn').last.bounding_box()
    assert last_box['x'] + last_box['width'] <= 390
    assert not errors, errors

    # Touch input: tapping raises terrain and tapping with People spawns one islander.
    touch = browser.new_context(viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True)
    tp = touch.new_page()
    touch_errors = []
    tp.on('pageerror', lambda e: touch_errors.append(str(e)))
    tp.on('console', lambda m: touch_errors.append(m.text) if m.type == 'error' else None)
    tp.goto(url)
    tp.wait_for_timeout(1500)
    before_touch = tp.evaluate('window.Grove.getProject().heights')
    tp.tap('#tools [data-tool="raise"]')
    tp.wait_for_timeout(150)
    tp.touchscreen.tap(195, 300)
    tp.wait_for_timeout(550)
    after_touch = tp.evaluate('window.Grove.getProject().heights')
    assert any(abs(a - b) > 1e-4 for a, b in zip(before_touch, after_touch)), 'touch stroke should sculpt'
    tp.tap('#tools [data-tool="people"]')
    tp.wait_for_timeout(150)
    tp.touchscreen.tap(195, 320)
    tp.wait_for_timeout(450)
    assert tp.evaluate('window.Grove.getState().people') >= 1, 'touch tap should place an islander'
    assert not touch_errors, touch_errors
    touch.close()
    browser.close()
server.shutdown()
print('Grove smoke test passed')
