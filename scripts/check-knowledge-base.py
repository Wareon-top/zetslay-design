# Offline Chrome smoke test. Requires Python Playwright and Google Chrome.
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
from pathlib import Path
import sys
ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        url=urlparse(r.request.url)
        if url.hostname=='zetslay.pro' and not url.path.startswith('/api/') and r.request.method=='GET':
            f=Path(url.path.lstrip('/')) if url.path!='/app/' else Path('app/index.html')
            f=(ROOT/f).resolve()
            if ROOT in f.parents and f.is_file():return r.fulfill(path=f)
            return r.abort()
        if url.hostname not in ['api.zetslay.pro','zetslay.pro']:return r.abort()
        data={}
        if '/auth/' in url.path:data=dict(user=dict(id='u1',email='demo@example.com'),token='fake',expiresAt='2099-01-01T00:00:00Z',workspace=dict(id='test'))
        if url.path=='/api/v1/profile':data=dict(profile=dict(displayName='Demo',avatar=None))
        r.fulfill(json={'data':data},headers={'Access-Control-Allow-Origin':'https://zetslay.pro','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'})
    p.route('**/*',route)

    p.goto('https://zetslay.pro/app/#guide',wait_until='domcontentloaded')
    p.wait_for_timeout(800)
    if p.get_by_role('button',name='Понятно',exact=True).count():p.get_by_role('button',name='Понятно',exact=True).first.click()
    p.set_default_timeout(3900)
    root=p.locator('[data-knowledge-base]')
    assert root.locator('[data-kb-results] [data-kb-open]').count()>=43
    def screenshot(view):
        if '--screenshots' in sys.argv:
            p.screenshot(path=f'../kb-{view}.png')
    with p.expect_download() as download:
        root.locator('[data-kb-download]').click()
    exported=download.value.path().read_text(encoding='utf-8-sig')
    assert 'demo@example.com' not in exported and 'Gemini Links' in exported
    assert exported.count('https://zetslay.pro/app/?kb=')>=43
    if '--screenshots' in sys.argv:
        download.value.save_as('../ZetSlay-knowledge.txt')
        p.wait_for_timeout(4600)
    nav=root.locator('[data-kb-categories]')
    assert nav.bounding_box()['y']<530,nav.bounding_box()
    screenshot('home')
    root.locator('.kd-start [data-kb-part="1"]').click()
    assert p.evaluate("document.activeElement.textContent")=='Завершите привязку'
    root.locator('#kb-section-1 summary').click()
    root.locator('#kb-section-1 img').evaluate('image=>image.decode()')
    root.locator('[data-kb-back]').click()
    assert p.evaluate("document.activeElement.dataset.kbPart")=='1'
    root.locator('.kd-start [data-kb-open="golden-key"]').click()
    root.locator('.kd-devices [data-kb-open="golden-key-iphone"]').click()
    assert root.locator('.kd-devices [aria-current=page]').inner_text()=='iPhone'
    root.locator('[data-kb-back]').click()
    field=root.locator('[data-kb-search]')
    field.fill('массовая витрина')
    root.locator('[data-kb-results] [data-kb-open=kosell-rent]').click()
    p.wait_for_timeout(360)
    screenshot('reader')
    root.locator('[data-kb-back]').click()
    assert field.input_value()=='массовая витрина'
    field.fill('')
    root.locator('[data-kb-category=dev]').click()
    with p.expect_download() as info:
        root.locator('[data-kb-download]').click()
    assert 'telegram.notify' in info.value.path().read_text(encoding='utf8')
    p.set_viewport_size(dict(width=390,height=844))
    root.locator('[data-kb-picker]').select_option('all')
    assert root.locator('[data-kb-count]').inner_text()=='44'
    p.evaluate('window.scrollTo(0,0)')
    p.wait_for_timeout(400)
    screenshot('mobile')
    for w in [390,320,768,1024,1440]:
        p.set_viewport_size(dict(width=w,height=820))
        p.wait_for_timeout(140)
        assert root.evaluate('n=>n.scrollWidth<=n.clientWidth && document.documentElement.scrollWidth<=innerWidth'),w
    root.locator('[data-kb-category=plugins]').click()
    icons=root.locator('[data-kb-results] .kd-icon img')
    assert icons.count()==18,icons.count()
    icons.evaluate_all('imgs=>Promise.all(imgs.map(img=>{img.loading="eager";return img.decode()}))')
    root.locator('[data-kb-category=all]').click()
    field.fill('gemini')
    root.locator('[data-kb-open=gemini-links]').click()
    root.locator('.kd-cta').click()
    p.wait_for_timeout(300)
    print('route',p.url)
    assert p.url.endswith('/app/#plugins/zetslay.gemini-links')
    p.goto('https://zetslay.pro/app/?kb=golden-key#guide',wait_until='domcontentloaded')
    root.locator('[data-kb-article-title]').wait_for()
    assert 'Golden Key' in root.locator('[data-kb-article-title]').inner_text()
    root.locator('[data-kb-back]').click()
    field.fill('PROXY_TIMEOUT')
    root.locator('[data-kb-results] [data-kb-open=connection-errors]').click()
    p.go_back()
    root.locator('[data-kb-library]').wait_for()
    assert field.input_value()=='PROXY_TIMEOUT'
    assert not errors,errors
    print('OK: desktop, mobile, export, 18 icons, navigation, direct link, back')
    b.close()
