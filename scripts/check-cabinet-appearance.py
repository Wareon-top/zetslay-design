# Offline Chrome smoke test. Requires Python Playwright and Google Chrome.
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
from pathlib import Path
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
    from datetime import datetime, timezone
    p.clock.set_fixed_time(datetime(2026,12,20,12,tzinfo=timezone.utc))
    p.emulate_media(reduced_motion='no-preference')
    p.goto('https://zetslay.pro/app/#profile',wait_until='domcontentloaded',timeout=45000)
    p.wait_for_timeout(1200)

    p.set_default_timeout(9500)
    if p.get_by_role('button',name='Понятно',exact=True).count():p.get_by_role('button',name='Понятно',exact=True).first.click()
    btn=p.locator('.zs-profile-aside [data-appearance-open]')
    btn.click()
    d=p.locator('.za-editor')
    switch=d.get_by_role('switch',name='Новогодняя тема')
    flakes=p.locator('.za-snow i')
    assert switch.is_checked() and flakes.count()==60
    assert flakes.first.evaluate("n=>getComputedStyle(n).pointerEvents==='none'")
    before=flakes.first.evaluate('n=>getComputedStyle(n).transform')
    p.wait_for_timeout(180)
    assert before!=flakes.first.evaluate('n=>getComputedStyle(n).transform')
    switch.uncheck()
    assert flakes.count()==0
    d.locator('[data-save]').click()
    d.wait_for(state='detached')
    p.reload(wait_until='domcontentloaded',timeout=45000)
    btn.click()
    assert not switch.is_checked() and flakes.count()==0
    switch.check()
    assert flakes.count()==60
    p.keyboard.press('Escape')
    assert flakes.count()==0
    btn.click()
    d.locator('[data-theme-key=sunset]').click()
    d.locator('[data-save]').click()
    d.wait_for(state='detached')
    p.reload(wait_until='domcontentloaded',timeout=45000)
    p.wait_for_timeout(1200)
    p.locator('.za-wall[data-wall=sunset]').wait_for()
    p.wait_for_timeout(600)
    assert 'gradient' in p.locator('.za-wall').evaluate('n=>getComputedStyle(n).backgroundImage')
    p.locator('.zs-account-trigger').click()
    p.locator('.zs-account-menu [data-appearance-open]').click()
    d.locator('[type=file]').set_input_files(dict(name='fake.svg',mimeType='image/svg+xml',buffer=b'<svg/>'))
    assert 'JPG' in d.locator('[role=alert]').inner_text()
    d.locator('[type=file]').set_input_files(ROOT / 'app/cabinet-v3/assets/sidebar-pixels.png')
    d.locator('.za-preview img').wait_for()
    d.locator('[name=zoom]').press('ArrowRight')
    d.locator('[name=blur]').press('ArrowRight')
    d.locator('[data-save]').click()
    d.wait_for(state='detached')
    p.set_viewport_size(dict(width=390,height=844))
    p.reload(wait_until='domcontentloaded',timeout=45000)
    p.locator('.za-wall img').wait_for()
    assert flakes.count()==0
    assert p.locator('.za-wall').evaluate("n=>n.style.getPropertyValue('--za-blur')")=='1px'
    assert p.locator('.za-wall img').evaluate("i=>i.style.transform")=='scale(1.01)'
    p.evaluate("()=>{authState.user.id='u2';window.ZetSlayAppearance.sync()}")
    p.wait_for_timeout(200)
    assert not p.locator('.za-wall').is_visible()
    assert not p.locator('.za-wall img').count()
    assert flakes.count()==24
    p.emulate_media(reduced_motion='reduce')
    p.locator('.za-snow').wait_for(state='detached')
    p.emulate_media(reduced_motion='no-preference')
    p.locator('.za-snow').wait_for()
    p.evaluate("()=>{authState.user.id='u1';window.ZetSlayAppearance.sync()}")
    p.locator('.za-wall img').wait_for()
    btn.click()
    d.locator('[data-reset]').click()
    p.keyboard.press('Escape')
    p.locator('.za-wall img').wait_for()
    btn.click()
    d.locator('[data-reset]').click()
    d.locator('[data-save]').click()
    d.wait_for(state='detached')
    assert not p.locator('.za-wall').is_visible()
    p.set_viewport_size(dict(width=320,height=600))
    btn.click()
    assert d.evaluate("n=>n.scrollWidth<=n.clientWidth && n.querySelector('footer').getBoundingClientRect().bottom<=innerHeight")
    assert switch.is_checked() and flakes.count()==24
    p.keyboard.press('Escape')
    for day,enabled in [(15,True),(16,False)]:
        p.clock.set_fixed_time(datetime(2027,1,day,12,tzinfo=timezone.utc))
        btn.click()
        assert switch.is_checked()==enabled
        assert (flakes.count()>0)==enabled
        p.keyboard.press('Escape')
    assert not errors,errors
    print('Appearance OK')
    b.close()
