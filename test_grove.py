"""Exercise the built preview with a local HTTP server and Chromium."""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory='dist/studio'))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 950, 'height': 640}, accept_downloads=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.set_default_timeout(10000)
    page.goto(f'http://127.0.0.1:{server.server_port}/grove.html')
    page.wait_for_timeout(900)
    print(page.inner_text('#status'), errors)
    assert 'pines' in page.inner_text('#status')
    def save(button='save'):
        with page.expect_download() as download:
            page.click('#' + button)
        return download.value.path()
    initial = json.loads(save().read_text())
    for tool, key in [('Raise', 'heights'), ('Plant', 'trees')]:
        page.get_by_text(tool, exact=True).click()
        page.locator('canvas').click()
        edited = save()
        assert json.loads(edited.read_text())[key] != initial[key]
        page.click('#undo')
        assert json.loads(save().read_text()) == initial
    page.set_input_files('#file', edited)
    assert save().read_bytes() == edited.read_bytes()
    for preset in ['storm', 'snow', 'fog', 'rain']:
        page.select_option('#sky', preset)
        page.wait_for_timeout(160)
    obj = save('obj').read_text()
    assert 'NaN' not in obj and 'o Pines\nv ' in obj and 'o Water' in obj
    assert obj == save('obj').read_text()
    page.set_viewport_size({'width':390,'height':760})
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    assert not errors, errors
    browser.close()
server.shutdown()
print('Grove smoke test passed')
