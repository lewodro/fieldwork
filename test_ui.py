"""Shared UI smoke test: theme slider, command palette and Gallery filters.

Serves the built static site from dist/studio and drives Chromium at desktop and
390 px phone widths across Studio, Grove and Gallery.
"""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
STUDIO = ROOT / 'dist' / 'studio'


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(STUDIO)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_port}'

LAST_SLOT = {
    'studio': 'header nav > :last-child',
    'grove': '.top-actions > :last-child',
    'gallery': '.site-tools > :last-child',
}

THEME_STATE = """() => {
  const root = document.documentElement;
  const toggle = document.querySelector('[data-fw-theme-toggle]');
  const thumb = document.querySelector('.fw-theme-thumb');
  let tx = 0;
  if (thumb) {
    const t = getComputedStyle(thumb).transform;
    tx = t === 'none' ? 0 : new DOMMatrixReadOnly(t).m41;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  return {
    theme: root.dataset.theme || null,
    checked: toggle ? toggle.getAttribute('aria-checked') : null,
    stored: localStorage.getItem('fieldwork.theme'),
    bg: getComputedStyle(document.body).backgroundColor,
    tokenBg: getComputedStyle(root).getPropertyValue('--fw-bg').trim(),
    meta: meta ? meta.getAttribute('content') : null,
    thumbX: tx
  };
}"""

TOGGLE_POSITION = """(selector) => {
  const toggle = document.querySelector('[data-fw-theme-toggle]');
  if (!toggle) return null;
  const rect = toggle.getBoundingClientRect();
  const last = document.querySelector(selector);
  const scope = toggle.closest('header, .topbar') || document.body;
  const items = [...scope.querySelectorAll('button, a, [role="switch"]')].filter((el) => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0;
  });
  return {
    left: rect.left, right: rect.right, top: rect.top, width: rect.width, height: rect.height,
    innerW: innerWidth,
    lastIsSlot: !!(last && last.matches('.fw-theme-slot')),
    maxRight: Math.max(...items.map((el) => el.getBoundingClientRect().right))
  };
}"""

OVERFLOW_CHECK = """() => {
  const root = document.documentElement;
  const offenders = [...document.querySelectorAll('body *')].filter((el) => {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none' || style.position === 'fixed') return false;
    return box.right > innerWidth + 1 || box.left < -1;
  }).slice(0, 6).map((el) => el.tagName + '#' + el.id + '.' + String(el.className).slice(0, 40));
  return {
    innerW: innerWidth, scrollW: root.scrollWidth, bodyScrollW: document.body.scrollWidth,
    offenders
  };
}"""


def watch_errors(page, bucket):
    page.on('pageerror', lambda error: bucket.append('pageerror: ' + str(error)))
    page.on('console', lambda msg: bucket.append('console: ' + msg.text) if msg.type == 'error' else None)


def assert_no_overflow(page, label):
    result = page.evaluate(OVERFLOW_CHECK)
    assert result['scrollW'] <= result['innerW'], (label, result)
    assert result['bodyScrollW'] <= result['innerW'], (label, result)
    assert not result['offenders'], (label, result)


def assert_toggle_top_right(page, name, label):
    page.wait_for_selector('[data-fw-theme-toggle]', state='visible', timeout=20000)
    metric = page.evaluate(TOGGLE_POSITION, LAST_SLOT[name])
    assert metric, (label, 'missing toggle')
    assert metric['lastIsSlot'], (label, metric)
    assert metric['left'] > 0 and metric['right'] <= metric['innerW'], (label, metric)
    assert metric['innerW'] - metric['right'] <= 80, (label, metric)
    assert metric['top'] <= 40, (label, metric)
    assert metric['maxRight'] - metric['right'] < 0.6, (label, metric)


def theme_state(page):
    return page.evaluate(THEME_STATE)


def toggle_theme(page, target, label):
    before = theme_state(page)
    assert before['theme'] == ('light' if target == 'dark' else 'dark'), (label, before)
    page.click('[data-fw-theme-toggle]')
    page.wait_for_function(
        "(theme) => document.documentElement.dataset.theme === theme",
        arg=target, timeout=15000
    )
    page.wait_for_function(
        """(theme) => {
          const toggle = document.querySelector('[data-fw-theme-toggle]');
          const thumb = document.querySelector('.fw-theme-thumb');
          if (!toggle || !thumb) return false;
          const t = getComputedStyle(thumb).transform;
          const x = t === 'none' ? 0 : new DOMMatrixReadOnly(t).m41;
          const checked = toggle.getAttribute('aria-checked') === String(theme === 'dark');
          return checked && (theme === 'dark' ? x > 10 : x < 1);
        }""",
        arg=target, timeout=15000
    )
    page.wait_for_timeout(120)
    after = theme_state(page)
    assert after['theme'] == target, (label, after)
    assert after['checked'] == ('true' if target == 'dark' else 'false'), (label, after)
    assert after['stored'] == target, (label, after)
    assert after['bg'] != before['bg'], (label, before, after)
    assert after['tokenBg'] != before['tokenBg'], (label, before, after)
    assert after['meta'] == ('#141311' if target == 'dark' else '#f6f5f0'), (label, after)
    return after


def open_palette_with_keyboard(page):
    page.keyboard.press('Control+k')
    page.wait_for_selector('.fw-cmd', state='visible', timeout=15000)
    page.wait_for_function(
        "() => document.activeElement && document.activeElement.matches('.fw-cmd-search input')",
        timeout=15000
    )


def close_palette_with_escape(page):
    page.keyboard.press('Escape')
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)


def palette_search(page, text, expected_label):
    page.keyboard.type(text)
    page.wait_for_function(
        """(label) => [...document.querySelectorAll('.fw-cmd-label')].some((el) => el.textContent === label)""",
        arg=expected_label, timeout=15000
    )


def palette_labels(page):
    return page.locator('.fw-cmd-label').all_inner_texts()


def card_background(page, selector='.card'):
    return page.evaluate(
        "(sel) => getComputedStyle(document.querySelector(sel)).backgroundColor", selector
    )


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv('CHROME'),
        args=['--no-sandbox', '--enable-unsafe-swiftshader'],
    )
    errors = []

    # ------------------------------------------------------------------ Studio
    context = browser.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True)
    context.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
    page = context.new_page()
    watch_errors(page, errors)
    page.set_default_timeout(30000)
    page.goto(BASE + '/index.html#t=2')
    page.wait_for_selector('#scenes button', timeout=20000)
    page.wait_for_timeout(500)

    assert page.locator('#scenes button').count() == 10
    assert_toggle_top_right(page, 'studio', 'studio desktop')
    page.wait_for_function(
        "() => document.querySelector('[data-fw-theme-toggle]').dataset.themeState === 'light'"
    )
    assert theme_state(page)['theme'] == 'light'

    # Studio sliders paint their track from FieldworkTheme --fill.
    fill = page.evaluate("""() => {
      const el = document.querySelector('[data-key="wind"]');
      const pct = ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
      return { fill: parseFloat(el.style.getPropertyValue('--fill')), expected: pct };
    }""")
    assert abs(fill['fill'] - fill['expected']) < 0.6, fill
    page.evaluate("""() => {
      const el = document.querySelector('[data-key="wind"]');
      el.value = '100';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }""")
    page.wait_for_timeout(150)
    fill = page.evaluate("""() => {
      const el = document.querySelector('[data-key="wind"]');
      const pct = ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
      return { fill: parseFloat(el.style.getPropertyValue('--fill')), expected: pct };
    }""")
    assert abs(fill['fill'] - fill['expected']) < 0.6, fill

    # Command palette: keyboard open, arrow navigation, filter and run a preset.
    open_palette_with_keyboard(page)
    total = page.locator('.fw-cmd-item').count()
    assert total >= 18, total
    first_label = page.locator('.fw-cmd-item').first.get_attribute('data-command')
    page.keyboard.press('ArrowDown')
    page.wait_for_timeout(120)
    active = page.evaluate("""() => {
      const el = document.querySelector('.fw-cmd-item.is-active');
      return el ? { index: el.getAttribute('data-index'), label: el.querySelector('.fw-cmd-label').textContent } : null;
    }""")
    assert active and active['index'] == '1', active
    page.keyboard.press('ArrowUp')
    page.wait_for_timeout(120)
    assert page.locator('.fw-cmd-item').first.get_attribute('data-command') == first_label
    palette_search(page, 'lavender', 'Lavender dusk')
    labels = palette_labels(page)
    assert labels[0] == 'Lavender dusk', labels
    page.keyboard.press('Enter')
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)
    page.wait_for_timeout(250)
    assert page.input_value('footer select') == 'lavender'
    assert page.input_value('#light') == 'dusk'
    assert page.locator('[data-scene="2"]').get_attribute('aria-pressed') == 'true'

    # Palette closes on Escape and reopens from the header trigger.
    open_palette_with_keyboard(page)
    close_palette_with_escape(page)
    page.click('#command')
    page.wait_for_selector('.fw-cmd', state='visible', timeout=15000)
    page.wait_for_function(
        "() => document.activeElement && document.activeElement.matches('.fw-cmd-search input')",
        timeout=15000
    )
    page.keyboard.type('no-such-command-xyz')
    page.wait_for_selector('.fw-cmd-empty', state='visible', timeout=15000)
    assert 'No commands match' in page.inner_text('.fw-cmd-empty')
    page.keyboard.press('Escape')
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)

    # Studio theme switch: colours, thumb, meta, persistence.
    dark = toggle_theme(page, 'dark', 'studio desktop')
    assert dark['bg'] == 'rgb(20, 19, 17)', dark
    page.reload()
    page.wait_for_selector('#scenes button', timeout=20000)
    page.wait_for_selector('[data-fw-theme-toggle]', timeout=20000)
    page.wait_for_function(
        "() => document.querySelector('[data-fw-theme-toggle]').dataset.themeState === 'dark'"
    )
    page.wait_for_function("""() => {
      const el = document.querySelector('.fw-theme-thumb');
      if (!el) return false;
      const t = getComputedStyle(el).transform;
      const x = t === 'none' ? 0 : new DOMMatrixReadOnly(t).m41;
      return x > 10;
    }""", timeout=15000)
    assert theme_state(page)['theme'] == 'dark'
    assert theme_state(page)['thumbX'] > 10
    toggle_theme(page, 'light', 'studio desktop restore')

    # Studio works from disk (file://) with the bundled UI.
    offline = context.new_page()
    watch_errors(offline, errors)
    offline.goto((ROOT / 'index.html').resolve().as_uri() + '#t=2')
    offline.wait_for_selector('#scenes button', timeout=20000)
    offline.wait_for_selector('[data-fw-theme-toggle]', timeout=20000)
    offline.click('[data-fw-theme-toggle]')
    offline.wait_for_function("() => document.documentElement.dataset.theme === 'dark'", timeout=15000)
    offline.keyboard.press('Control+k')
    offline.wait_for_selector('.fw-cmd', state='visible', timeout=15000)
    offline.wait_for_function(
        "() => document.activeElement && document.activeElement.matches('.fw-cmd-search input')",
        timeout=15000
    )
    palette_search(offline, 'moonlit', 'Moonlit field')
    offline.keyboard.press('Escape')
    offline.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)
    offline.close()

    # ----------------------------------------------------------------- Gallery
    page.goto(BASE + '/gallery.html')
    page.wait_for_selector('#studio-grid .card', timeout=20000)
    page.wait_for_timeout(700)
    assert page.locator('#moments-grid .card').count() == 4
    assert page.locator('#grove-grid .card').count() == 4
    assert page.locator('#studio-grid .card').count() == 10
    assert page.locator('#moments-grid .card a.btn.primary').first.get_attribute('href').startswith(
        'grove.html?seed=42&weather=fair&biome=cherry&people=12&light=golden')
    assert page.locator('#grove-grid .card a.btn.primary').first.get_attribute('href').startswith(
        'grove.html?seed=42&weather=fair')
    assert page.locator('#studio-grid .card a.btn.primary').first.get_attribute('href').startswith(
        'index.html#flora=grass')
    assert page.inner_text('.gallery-summary').startswith('All 18 worlds')
    assert page.evaluate("""() => [...document.querySelectorAll('#moments-grid img')].every((img) => img.complete && img.naturalWidth > 0)""")
    assert_toggle_top_right(page, 'gallery', 'gallery desktop')
    assert_no_overflow(page, 'gallery desktop')

    # Filters, counts, search and the empty state.
    page.click('.filter-chip[data-filter="grove"]')
    page.wait_for_function("() => !document.getElementById('studio-grid') && !document.getElementById('moments-grid')", timeout=15000)
    assert page.locator('#grove-grid .card').count() == 4
    assert page.inner_text('.gallery-summary').startswith('Showing 4 of 18 worlds')
    page.click('.filter-chip[data-filter="moments"]')
    page.wait_for_function("() => !document.getElementById('grove-grid') && document.querySelectorAll('#moments-grid .card').length === 4", timeout=15000)
    assert page.inner_text('.gallery-summary').startswith('Showing 4 of 18 worlds in moments')
    page.click('.filter-chip[data-filter="all"]')
    page.wait_for_selector('#studio-grid .card', timeout=15000)
    page.fill('.gallery-search input', 'lavender')
    page.wait_for_function("() => document.querySelectorAll('.card').length === 1", timeout=15000)
    assert page.locator('.card h3').inner_text() == 'Lavender dusk'
    assert 'Showing 1 of 18 worlds' in page.inner_text('.gallery-summary')
    page.fill('.gallery-search input', 'fern')
    page.wait_for_function(
        "() => document.querySelectorAll('.card').length === 1 && document.querySelector('.card h3').textContent === 'Fern hollow'",
        timeout=15000
    )
    page.fill('.gallery-search input', 'void-ink')
    page.wait_for_function(
        "() => document.querySelectorAll('.card').length === 1 && document.querySelector('.card h3').textContent === 'Void-Ink after dark'",
        timeout=15000
    )
    page.fill('.gallery-search input', 'zzzzzz')
    page.wait_for_selector('.gallery-empty', state='visible', timeout=15000)
    page.click('.gallery-empty .btn.primary')
    page.wait_for_function("() => document.querySelectorAll('.card').length === 18", timeout=15000)
    assert page.input_value('.gallery-search input') == ''
    assert page.locator('.filter-chip[data-filter="all"]').get_attribute('aria-pressed') == 'true'

    # Copy link uses the clipboard and reports through the toast.
    page.click('#grove-grid .card .actions .copy')
    page.wait_for_function(
        "() => document.getElementById('toast').classList.contains('show')", timeout=15000
    )
    toast = page.inner_text('#toast')
    assert 'Link copied' in toast, toast
    copied = page.evaluate('navigator.clipboard.readText()')
    assert copied.startswith(BASE + '/grove.html?seed=42&weather=fair'), copied
    assert page.locator('#grove-grid .card .actions .copy span').first.inner_text() == 'Copied'

    # Palette on Gallery: filter commands, focus search, theme command.
    open_palette_with_keyboard(page)
    palette_search(page, 'Show Moments', 'Show Moments')
    labels = palette_labels(page)
    assert 'Show Moments' in labels, labels
    page.locator('.fw-cmd-item', has_text='Show Moments').first.click()
    page.wait_for_function(
        "() => !document.getElementById('grove-grid') && !document.getElementById('studio-grid') && document.querySelectorAll('#moments-grid .card').length === 4",
        timeout=15000
    )
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)
    page.fill('.gallery-search input', 'void-ink')
    page.wait_for_function("() => document.querySelectorAll('.card').length === 1", timeout=15000)
    page.click('.summary-reset')
    page.wait_for_function("() => document.querySelectorAll('.card').length === 18", timeout=15000)
    assert page.locator('.filter-chip[data-filter="all"]').get_attribute('aria-pressed') == 'true'

    open_palette_with_keyboard(page)
    palette_search(page, 'Show Grove islands', 'Show Grove islands')
    labels = palette_labels(page)
    assert 'Show Grove islands' in labels, labels
    page.locator('.fw-cmd-item', has_text='Show Grove islands').first.click()
    page.wait_for_function("() => !document.getElementById('studio-grid') && !document.getElementById('moments-grid')", timeout=15000)
    assert page.locator('#grove-grid .card').count() == 4
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)

    open_palette_with_keyboard(page)
    palette_search(page, 'jump to the gallery search box', 'Search worlds')
    page.keyboard.press('Enter')
    page.wait_for_function(
        "() => document.activeElement === document.querySelector('.gallery-search input')", timeout=15000
    )
    open_palette_with_keyboard(page)
    palette_search(page, 'switch to dark theme', 'Switch to dark theme')
    page.keyboard.press('Enter')
    page.wait_for_function("() => document.documentElement.dataset.theme === 'dark'", timeout=15000)
    page.wait_for_function(
        "() => document.querySelector('[data-fw-theme-toggle]').dataset.themeState === 'dark'"
    )
    page.wait_for_timeout(200)
    assert theme_state(page)['stored'] == 'dark'
    card_dark = card_background(page)
    page.click('.summary-reset')
    page.wait_for_function("() => document.querySelectorAll('.card').length === 18", timeout=15000)
    toggle_theme(page, 'light', 'gallery palette restore')
    assert card_background(page) != card_dark
    assert_no_overflow(page, 'gallery desktop light')

    # ?theme=dark applies before React mounts and does not overwrite the saved choice.
    page.evaluate("localStorage.setItem('fieldwork.theme', 'light')")
    themed = context.new_page()
    watch_errors(themed, errors)
    themed.goto(BASE + '/gallery.html?theme=dark')
    themed.wait_for_selector('#studio-grid .card', timeout=20000)
    assert theme_state(themed)['theme'] == 'dark'
    assert theme_state(themed)['stored'] == 'light'
    themed.close()
    toggle_theme(page, 'dark', 'gallery desktop')
    page.reload()
    page.wait_for_selector('#studio-grid .card', timeout=20000)
    page.wait_for_selector('[data-fw-theme-toggle]', timeout=20000)
    page.wait_for_function(
        "() => document.querySelector('[data-fw-theme-toggle]').dataset.themeState === 'dark'"
    )
    assert theme_state(page)['theme'] == 'dark'
    toggle_theme(page, 'light', 'gallery desktop restore')
    context.close()

    # ------------------------------------------------------------------- Grove
    context = browser.new_context(viewport={'width': 1280, 'height': 800})
    page = context.new_page()
    watch_errors(page, errors)
    page.set_default_timeout(30000)
    page.goto(BASE + '/grove.html')
    page.wait_for_function(
        "() => /pines/.test(document.getElementById('status').textContent)", timeout=20000
    )
    page.wait_for_selector('[data-fw-theme-toggle]', timeout=20000)
    assert_toggle_top_right(page, 'grove', 'grove desktop')
    fill = page.evaluate("""() => parseFloat(document.getElementById('slope').style.getPropertyValue('--fill'))""")
    assert 30 < fill < 40, fill  # slope limit 1.2 on a 0.4..3 range

    open_palette_with_keyboard(page)
    palette_search(page, 'raise', 'Raise')
    labels = palette_labels(page)
    assert 'Raise' in labels, labels
    page.keyboard.press('Enter')
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)
    page.wait_for_timeout(350)
    assert page.get_attribute('#tools [data-tool="raise"]', 'aria-pressed') == 'true'
    assert page.is_visible('#brushPanel')
    assert page.inner_text('#toolName') == 'Raise'

    open_palette_with_keyboard(page)
    palette_search(page, 'Forecast · Rain', 'Forecast · Rain')
    page.locator('.fw-cmd-item', has_text='Forecast · Rain').first.click()
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)
    page.wait_for_function("() => document.getElementById('sky').value === 'rain'", timeout=15000)
    assert page.input_value('#sky') == 'rain'

    open_palette_with_keyboard(page)
    palette_search(page, 'Light · Night', 'Light · Night')
    page.locator('.fw-cmd-item', has_text='Light · Night').first.click()
    page.wait_for_function("() => !document.querySelector('.fw-cmd')", timeout=15000)
    page.wait_for_function("() => document.getElementById('daylight').value === 'night' && window.Grove.getState().daylight === 'night'", timeout=15000)
    assert page.input_value('#daylight') == 'night'

    open_palette_with_keyboard(page)
    palette_search(page, 'Copy view link', 'Copy view link')
    assert 'Copy view link' in palette_labels(page)
    close_palette_with_escape(page)

    open_palette_with_keyboard(page)
    palette_search(page, 'Record WebM clip', 'Record WebM clip')
    assert 'Record WebM clip' in palette_labels(page)
    close_palette_with_escape(page)

    toggle_theme(page, 'dark', 'grove desktop')
    dark_bg = theme_state(page)['bg']
    assert dark_bg == 'rgb(26, 24, 22)', dark_bg

    # Grove controls keep working in the dark theme and after reload.
    page.click('#tools [data-tool="smooth"]')
    page.wait_for_timeout(200)
    assert page.inner_text('#toolName') == 'Smooth'
    page.reload()
    page.wait_for_function(
        "() => /pines/.test(document.getElementById('status').textContent)", timeout=20000
    )
    page.wait_for_function(
        "() => document.querySelector('[data-fw-theme-toggle]').dataset.themeState === 'dark'"
    )
    assert theme_state(page)['theme'] == 'dark'
    toggle_theme(page, 'light', 'grove desktop restore')
    context.close()

    # ------------------------------------------------------------------ Mobile
    context = browser.new_context(viewport={'width': 390, 'height': 760}, has_touch=True)
    page = context.new_page()
    watch_errors(page, errors)
    page.set_default_timeout(30000)

    for name, path, ready, toggle_name in [
        ('studio', '/index.html#t=2', '#scenes button', 'studio'),
        ('grove', '/grove.html', None, 'grove'),
        ('gallery', '/gallery.html', '#studio-grid .card', 'gallery'),
    ]:
        label = name + ' mobile'
        page.goto(BASE + path)
        if name == 'grove':
            page.wait_for_function(
                "() => /pines/.test(document.getElementById('status').textContent)", timeout=20000
            )
        else:
            page.wait_for_selector(ready, timeout=20000)
            page.wait_for_timeout(600)
        assert_toggle_top_right(page, toggle_name, label)
        assert_no_overflow(page, label)

        # Palette fits a 390 px screen.
        open_palette_with_keyboard(page)
        page.wait_for_timeout(450)
        box = page.locator('.fw-cmd').bounding_box()
        assert box and box['x'] >= 0 and box['x'] + box['width'] <= 390 and box['y'] >= 0, (label, box)
        assert_no_overflow(page, label + ' palette')
        close_palette_with_escape(page)

        toggle_theme(page, 'dark', label)
        assert_no_overflow(page, label + ' dark')
        toggle_theme(page, 'light', label + ' restore')
        assert_no_overflow(page, label + ' light again')

    # Gallery mobile filter chips and search stay inside the viewport.
    page.goto(BASE + '/gallery.html')
    page.wait_for_selector('#studio-grid .card', timeout=20000)
    page.wait_for_timeout(600)
    chip_edges = page.evaluate("""() => [...document.querySelectorAll('.filter-chip')].map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right };
    })""")
    assert chip_edges and all(c['left'] >= 0 and c['right'] <= 390 for c in chip_edges), chip_edges
    search_box = page.locator('.gallery-search').bounding_box()
    assert search_box and search_box['x'] >= 0 and search_box['x'] + search_box['width'] <= 390, search_box
    page.click('.filter-chip[data-filter="studio"]')
    page.wait_for_function("() => !document.getElementById('grove-grid')", timeout=15000)
    assert page.locator('#studio-grid .card').count() == 10
    page.fill('.gallery-search input', 'fern')
    page.wait_for_function(
        "() => document.querySelectorAll('.card').length === 1 && document.querySelector('.card h3').textContent === 'Fern hollow'",
        timeout=15000
    )
    assert_no_overflow(page, 'gallery mobile filtered')
    page.click('.search-clear')
    page.wait_for_function("() => document.querySelectorAll('.card').length === 10", timeout=15000)
    assert page.input_value('.gallery-search input') == ''
    context.close()

    # ---------------------------------------------------------- Reduced motion
    context = browser.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    page = context.new_page()
    watch_errors(page, errors)
    page.goto(BASE + '/gallery.html')
    page.wait_for_selector('#studio-grid .card', timeout=20000)
    page.wait_for_selector('[data-fw-theme-toggle]', timeout=20000)
    page.click('[data-fw-theme-toggle]')
    page.wait_for_function("() => document.documentElement.dataset.theme === 'dark'", timeout=15000)
    page.wait_for_function("""() => {
      const el = document.querySelector('.fw-theme-thumb');
      const t = getComputedStyle(el).transform;
      return (t === 'none' ? 0 : new DOMMatrixReadOnly(t).m41) > 10;
    }""", timeout=15000)
    reduced = theme_state(page)
    assert reduced['theme'] == 'dark' and reduced['stored'] == 'dark' and reduced['thumbX'] > 10, reduced
    page.click('[data-fw-theme-toggle]')
    page.wait_for_function("() => document.documentElement.dataset.theme === 'light'", timeout=15000)
    context.close()

    browser.close()

    assert not errors, errors
    print('shared UI smoke test passed')


server.shutdown()
