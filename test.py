from playwright.sync_api import sync_playwright
from pathlib import Path
import json
import os
import struct
from tempfile import TemporaryDirectory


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


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv('CHROME'),
        args=['--no-sandbox', '--enable-unsafe-swiftshader'],
    )
    p = b.new_page(viewport={'width': 980, 'height': 620}, accept_downloads=True)
    errors = []
    p.on('pageerror', lambda e: errors.append(e))

    # Old links keep working: mode, seed and a paused time.
    p.goto(Path('index.html').resolve().as_uri() + '#mode=lavender&seed=18&wind=0.45&t=2')
    p.wait_for_timeout(600)
    assert p.input_value('footer select') == 'lavender'
    assert p.input_value('#light') == 'dusk'
    assert p.input_value('[data-key=wind]') == '45'
    p.screenshot(path='/tmp/view.png')

    # The renderer and the core stay in sync.
    sync = p.evaluate("""() => {
      const core = window.Fieldwork, r = window.meadow.flora;
      const keys = Object.keys(core.FLORA).sort();
      return {
        sameKeys: keys.join(',') === Object.keys(r).sort().join(','),
        same: keys.every((k) => JSON.stringify(r[k].root) === JSON.stringify(core.FLORA[k].root)
          && r[k].head === core.FLORA[k].head && r[k].width === core.FLORA[k].width
          && r[k].height === core.FLORA[k].height && r[k].arch === core.FLORA[k].arch)
      };
    }""")
    assert sync == {'sameKeys': True, 'same': True}, sync

    # Every preset renders and updates the controls.
    for index in range(10):
        p.click(f'[data-scene="{index}"]')
        p.wait_for_timeout(80)
        assert p.get_attribute(f'[data-scene="{index}"]', 'aria-pressed') == 'true'
    assert p.input_value('#plant') == 'grass'
    assert p.input_value('[data-key=water]') == '92'
    assert p.input_value('[data-key=fall]') == '90'

    # Shape and light controls drive the scene.
    p.select_option('#plant', 'lavender')
    p.select_option('#light', 'night')
    p.locator('[data-key=wind]').evaluate("el => { el.value = 150; el.dispatchEvent(new Event('input', {bubbles: true})) }")
    assert p.input_value('[data-key=wind]') == '150'
    assert p.inner_text('#title').startswith('Custom')
    p.click('#reset')

    # PNG exports at exact dimensions for each legacy plant.
    for m in ['grass', 'lavender', 'wheat']:
        p.select_option('footer select', m)
        p.wait_for_timeout(120)
        p.click('#export')
        p.select_option('#size', '1080x1080')
        with p.expect_download(timeout=30000) as dl:
            p.click('#png')
        assert dl.value.path().stat().st_size > 10000
        assert struct.unpack('>II', dl.value.path().read_bytes()[16:24]) == (1080, 1080)

    # WebM clip export records the animated canvas without the interface.
    p.evaluate("""() => {
      window.__clipMessages = [];
      const el = document.querySelector('#msg');
      new MutationObserver(() => window.__clipMessages.push(el.textContent))
        .observe(el, { childList: true, subtree: true, characterData: true });
    }""")
    p.click('#export')
    p.select_option('#clipLength', '2')
    try:
        with p.expect_download(timeout=60000) as dl:
            p.click('#clip')
    except Exception:
        print('WebM clip failed; status messages:', p.evaluate('window.__clipMessages'))
        raise
    clip = Path(dl.value.path()).read_bytes()
    assert clip[:4] == b'\x1a\x45\xdf\xa3', clip[:16]
    assert b'webm' in clip[:64].lower()
    assert len(clip) > 15000, len(clip)
    assert 'WebM' in p.inner_text('#msg')
    p.wait_for_function("!document.querySelector('#clip').disabled")

    # Fixed-size clips letterbox the canvas while recording, encode the chosen size
    # and restore the view, export dialog controls and playback state afterward.
    p.click('#export')
    before = p.evaluate("""() => {
      const c = document.querySelector('figure canvas');
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, rectW: Math.round(r.width), rectH: Math.round(r.height) };
    }""")
    p.select_option('#clipSize', '1080x1080')
    p.select_option('#clipLength', '2')
    # Snapshot state from inside the page as soon as recording starts: a round trip
    # from the test driver can arrive after a short clip has already finished on a
    # slow software renderer.
    p.evaluate("""() => {
      window.__clipFrames = [];
      const c = document.querySelector('figure canvas');
      const clip = document.querySelector('#clip');
      const exp = document.querySelector('#export');
      const dialog = document.querySelector('#downloads');
      const snap = () => {
        const r = c.getBoundingClientRect();
        window.__clipFrames.push({
          w: c.width, h: c.height, rectW: Math.round(r.width), rectH: Math.round(r.height),
          framed: c.style.position === 'absolute',
          clipDisabled: clip.disabled, exportDisabled: exp.disabled, dialogOpen: dialog.open
        });
      };
      new MutationObserver(snap).observe(c, { attributes: true, attributeFilter: ['style', 'width', 'height'] });
      new MutationObserver(snap).observe(clip, { attributes: true, attributeFilter: ['disabled'] });
      new MutationObserver(snap).observe(exp, { attributes: true, attributeFilter: ['disabled'] });
    }""")
    try:
        with p.expect_download(timeout=120000) as dl:
            p.click('#clip')
    except Exception:
        print('Fixed-size clip failed; status messages:', p.evaluate('window.__clipMessages'))
        raise
    fixed = Path(dl.value.path()).read_bytes()
    assert fixed[:4] == b'\x1a\x45\xdf\xa3', fixed[:16]
    assert webm_size(fixed) == (1080, 1080), webm_size(fixed)
    assert len(fixed) > 15000, len(fixed)
    frames = p.evaluate('window.__clipFrames')
    live = [frame for frame in frames if frame['w'] == 1080 and frame['h'] == 1080]
    assert live, frames
    assert any(
        frame['framed'] and abs(frame['rectW'] - frame['rectH']) <= 1
        and frame['clipDisabled'] and frame['exportDisabled'] and not frame['dialogOpen']
        for frame in live
    ), live
    p.wait_for_function(
        "!document.querySelector('#clip').disabled && !document.querySelector('#export').disabled",
        polling=100,
    )
    after = p.evaluate("""() => {
      const c = document.querySelector('figure canvas');
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, rectW: Math.round(r.width), rectH: Math.round(r.height),
        style: c.getAttribute('style') || '' };
    }""")
    assert after == {**before, 'style': ''}, (before, after)
    # The toast clears after 2.4 s, so check the recorded message log rather than
    # the current text (software-rendered CI frames can take longer than that).
    messages = p.evaluate('window.__clipMessages')
    assert any('WebM' in message for message in messages), messages
    # The export dialog closes when recording starts; restore its default size.
    p.evaluate("() => { document.querySelector('#clipSize').value = ''; }")

    # Save, reset and restore.
    for action in ['[data-scene="2"]', '#save', '#reset', '#restore']:
        p.click(action)
    assert p.input_value('footer select') == 'lavender'

    # Named saves stay in local storage.
    p.once('dialog', lambda d: d.accept('Test save'))
    p.click('#saveAs')
    p.wait_for_timeout(100)
    assert 'Test save' in p.inner_text('#saves')

    # Export and re-import a portable scene JSON.
    with TemporaryDirectory() as folder:
        p.click('#export')
        with p.expect_download() as dl:
            p.click('#sceneJson')
        scene_json = Path(folder) / 'scene.json'
        dl.value.save_as(scene_json)
        scene = json.loads(scene_json.read_text())
        assert scene['flora'] == 'lavender' and scene['version'] == 2

        p.click('#reset')
        p.set_input_files('#file', str(scene_json))
        p.wait_for_function("document.querySelector('#plant').value === 'lavender'", timeout=20000)
        assert p.input_value('footer select') == 'lavender'
        assert p.input_value('#light') == 'dusk'

    # Engine files: glTF, GLB and OBJ.
    p.click('#export')
    with p.expect_download(timeout=60000) as dl:
        p.click('#gltf')
    gltf = json.loads(Path(dl.value.path()).read_text())
    assert gltf['asset']['version'] == '2.0'
    assert gltf['meshes'][0]['primitives'][0]['attributes']['COLOR_0'] >= 0

    p.click('#export')
    with p.expect_download(timeout=60000) as dl:
        p.click('#obj')
    obj = Path(dl.value.path()).read_text(errors='ignore')
    assert obj.startswith('# Fieldwork')
    assert '\nf ' in obj

    p.click('#export')
    with p.expect_download(timeout=60000) as dl:
        p.click('#glb')
    assert Path(dl.value.path()).read_bytes()[:4] == b'glTF'

    # Water presets export their pond, stream and waterfall geometry.
    p.click('[data-scene="9"]')
    p.wait_for_timeout(200)
    p.click('#export')
    with p.expect_download(timeout=60000) as dl:
        p.click('#glb')
    data = Path(dl.value.path()).read_bytes()
    assert data[:4] == b'glTF'
    glb = json.loads(data[20:20 + struct.unpack('<I', data[12:16])[0]])
    assert len(glb['meshes'][0]['primitives']) == 5
    names = [m['name'] for m in glb['materials']]
    assert 'Fieldwork water' in names and 'Fieldwork stream' in names and 'Fieldwork waterfall' in names
    assert sum(1 for m in glb['materials'] if m.get('alphaMode') == 'BLEND') == 3

    # Immersive view and mobile layout.
    p.click('#focus')
    assert p.locator('figure canvas').bounding_box()['width'] == 980
    p.keyboard.press('Escape')
    assert p.locator('footer').is_visible()
    p.set_viewport_size({'width': 390, 'height': 760})
    p.click('#seed')
    p.screenshot(path='/tmp/mobile.png')
    assert p.evaluate('document.body.scrollWidth<=innerWidth')

    # Standalone HTML works offline, respects reduced motion and has no buttons.
    with TemporaryDirectory() as folder:
        p.click('#export')
        with p.expect_download() as dl:
            p.click('#html')
        out = Path(folder) / 'scene.html'
        dl.value.save_as(out)
        p.emulate_media(reduced_motion='reduce')
        p.goto(out.as_uri())
        assert p.evaluate("document.querySelector('canvas').toDataURL().length>10000")
        assert p.locator('button').count() == 0

    assert not errors, errors
    b.close()
    print('browser smoke test passed')
