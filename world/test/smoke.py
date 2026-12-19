"""Browser smoke test for Fieldwork World.

Usage (from the repository root):

    CHROME=/path/to/chromium .venv/bin/python -u world/test/smoke.py

Starts the zero-dependency world server on a free local port, opens two
browser contexts, and checks presence, movement, chat, emotes and leaving.
"""
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SERVER = os.path.join(ROOT, 'world', 'server.js')


def free_port():
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
    sock.close()
    return port


def wait_for_server(url, proc):
    for _ in range(80):
        try:
            with urllib.request.urlopen(url + '/api/health', timeout=1) as response:
                return json.load(response)
        except Exception:
            if proc.poll() is not None:
                break
            time.sleep(0.1)
    output = ''
    try:
        output = proc.stdout.read()
    except Exception:
        pass
    raise RuntimeError('world server did not start\n' + output)


def main():
    port = free_port()
    url = 'http://127.0.0.1:%d/' % port
    env = dict(os.environ, PORT=str(port), HOST='127.0.0.1')
    proc = subprocess.Popen(
        ['node', SERVER],
        cwd=ROOT,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    try:
        health = wait_for_server(url.rstrip('/'), proc)
        assert health['ok'] and health['world']['flora'] == 'lavender', health

        chrome = os.environ.get('CHROME') or None
        launch = {'headless': True}
        if chrome:
            launch['executable_path'] = chrome
        launch['args'] = [
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
        ]

        with sync_playwright() as p:
            browser = p.chromium.launch(**launch)
            errors = []
            context_a = browser.new_context(viewport={'width': 1100, 'height': 720})
            context_b = browser.new_context(viewport={'width': 900, 'height': 640})
            page_a = context_a.new_page()
            page_b = context_b.new_page()

            def watch(name, page):
                page.on('pageerror', lambda error: errors.append('%s page: %s' % (name, error)))
                page.on('console', lambda message: errors.append('%s console: %s' % (name, message.text))
                        if message.type == 'error' else None)

            watch('A', page_a)
            watch('B', page_b)

            page_a.goto(url, wait_until='networkidle')
            page_b.goto(url, wait_until='networkidle')
            page_a.fill('#name', 'Ada')
            page_a.click('#enter')
            page_a.wait_for_selector('#hud:not(.hidden)', timeout=30000)
            page_b.fill('#name', 'Bash')
            page_b.click('#enter')
            page_b.wait_for_selector('#hud:not(.hidden)', timeout=30000)

            page_a.wait_for_function('window.FieldworkWorld.getState().online === 2', timeout=20000)
            page_b.wait_for_function('window.FieldworkWorld.getState().online === 2', timeout=20000)
            state_a = page_a.evaluate('window.FieldworkWorld.getState()')
            state_b = page_b.evaluate('window.FieldworkWorld.getState()')
            assert state_a['name'] == 'Ada' and state_a['scene']['flora'] == 'lavender', state_a
            assert [r['name'] for r in state_a['remotes']] == ['Bash'], state_a
            assert [r['name'] for r in state_b['remotes']] == ['Ada'], state_b

            before = page_a.evaluate('window.FieldworkWorld.getState().pos')
            page_a.keyboard.down('KeyW')
            page_a.wait_for_timeout(1500)
            page_a.keyboard.up('KeyW')
            page_a.wait_for_function(
                'window.FieldworkWorld.getState().pos.z > %f' % (before['z'] + 0.15),
                timeout=10000,
            )

            page_a.fill('#chatInput', 'hello from the meadow')
            page_a.press('#chatInput', 'Enter')
            page_b.wait_for_function(
                "document.querySelector('#chatLog').textContent.includes('hello from the meadow')",
                timeout=10000,
            )

            page_a.click('[data-emote="sparkle"]')
            page_b.wait_for_function('window.FieldworkWorld.getState().effects > 0', timeout=10000)

            page_b.click('#leave')
            page_a.wait_for_function('window.FieldworkWorld.getState().online === 1', timeout=15000)

            assert not errors, errors
            browser.close()
        print('world smoke test passed')
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == '__main__':
    main()
