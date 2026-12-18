from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').getenv('CHROME'),args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':980,'height':620})
 errors=[]; p.on('pageerror',lambda e:errors.append(e))
 p.goto(Path('index.html').resolve().as_uri()+'#t=2')
 p.wait_for_timeout(500)
 p.screenshot(path='/tmp/view.png')
 for m in ['grass','lavender','wheat']:
  p.select_option('select',m)
  p.wait_for_timeout(150)
  with p.expect_download(timeout=30000) as dl:p.click('#png')
  assert dl.value.path().stat().st_size>10000
 p.set_viewport_size({'width':390,'height':760})
 p.click('#seed')
 p.screenshot(path='/tmp/mobile.png')
 assert p.evaluate('document.body.scrollWidth<=innerWidth')
 from tempfile import TemporaryDirectory
 with TemporaryDirectory() as folder:
  with p.expect_download() as dl:p.click('#html')
  out=Path(folder)/'scene.html'
  dl.value.save_as(out)
  p.emulate_media(reduced_motion='reduce')
  p.goto(out.as_uri())
  assert p.evaluate("document.querySelector('canvas').toDataURL().length>10000")
  assert p.locator('button').count()==0
 assert not errors,errors
 b.close()
