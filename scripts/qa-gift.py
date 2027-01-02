# Local Chrome only. All API requests are synthetic, including redemptions.
from pathlib import Path
import runpy, os
from datetime import timedelta
from playwright.sync_api import sync_playwright

q = runpy.run_path(str(Path(__file__).with_name('qa-design-07.py')))
out = Path(os.environ.get('ZS07_CAPTURE', '.'))
ws = q['workspace']
now = q['now']
status = q['read_data']['/api/v1/subscription/status']
trial = dict(state='plan_active', durationHours=72, remainingSeconds=0, serverNow=now.isoformat(),
             releaseGift=dict(available=True, extended=False))
status['trial'] = trial
q['read_data']['/api/v1/subscription/trial'] = trial
posts = []
def intercept(r):
    if r.request.url.endswith('/api/v1/subscription/release-gift'):
        assert r.request.method=='POST' and r.request.post_data_json=={}
        posts.append(1)
        if len(posts)==1:
            return r.fulfill(status=503,json={'error':{'message':'test'}})
        paid = trial['state']=='plan_active'
        end = (now+timedelta(days=23 if paid else 3)).isoformat()
        ws['plan'].update(active=True,activatedAt=now.isoformat(),expiresAt=end)
        if not paid:
            ws['plan']['id']='trial_3d'
            trial.update(state='active',remainingSeconds=259200,startedAt=now.isoformat(),expiresAt=end)
        trial['releaseGift']['available']=False
        return r.fulfill(json={'data':dict(workspace=ws,trial=trial,gift='paid' if paid else 'trial')})
    return q['intercept'](r)
q['setup'].__globals__['intercept']=intercept
with sync_playwright() as pw:
    b,p=q['setup'](pw)
    gift=p.locator('[data-release-gift]')
    receipt=p.locator('.gift-receipt')
    def snap(name):
        if 'ZS07_CAPTURE' in os.environ:
            p.screenshot(path=out/(name+'.png'))
    snap('desktop')
    if 'ZS07_CAPTURE' in os.environ:
        p.locator('.sidebar').first.screenshot(path=out/'sidebar.png')
    p.locator('[data-zs-collapse]').first.click()
    p.wait_for_timeout(350)
    assert gift.is_visible() and gift.bounding_box()['width'] < 72
    p.locator('[data-zs-collapse]').first.click()
    p.wait_for_timeout(350)
    assert gift.is_visible() and not posts
    gift.click()
    receipt.wait_for()
    assert 'Не удалось' in receipt.inner_text() and gift.is_visible()
    p.keyboard.press('Escape')
    p.emulate_media(reduced_motion='no-preference')
    gift.evaluate('(n)=>{n.click();n.click()}')
    receipt.wait_for()
    p.wait_for_timeout(380)
    snap('success')
    assert 'Тариф продлён' in receipt.inner_text() and not gift.is_visible() and len(posts)==2
    assert receipt.locator('i').count()>0
    receipt.locator('button').click()
    p.reload(wait_until='networkidle')
    assert not gift.is_visible()
    b.close()
    ws['plan']=dict(id='trial_3d',active=False,expiresAt=(now-timedelta(days=1)).isoformat())
    trial.update(state='used',releaseGift=dict(available=True,extended=False))
    q['profile']['plan']=ws['plan']
    b,p=q['setup'](pw)
    gift=p.locator('[data-release-gift]')
    receipt=p.locator('.gift-receipt')
    p.set_viewport_size(dict(width=390,height=844))
    p.wait_for_timeout(300)
    p.locator('[data-sidebar-open]').click()
    p.wait_for_timeout(420)
    snap('phone')
    assert gift.is_visible() and len(posts)==2 and gift.bounding_box()['y']>0
    gift.click()
    receipt.wait_for()
    p.wait_for_timeout(360)
    snap('phone-success')
    assert 'Пробный период активирован' in receipt.inner_text() and not receipt.locator('i').count()
    assert len(posts)==3 and not gift.is_visible()
    receipt.locator('button').click()
    p.wait_for_timeout(350)
    assert 'Пробный период' in p.locator('.sidebar__bottom').inner_text(),p.locator('.sidebar__bottom').inner_text()
    assert not q['faults'], q['faults']
    # A new owner and a currently active trial can also see the action.
    for state in ('available','active'):
        trial.update(state=state,releaseGift=dict(available=True,extended=False))
        if state=='available':
            trial.update(remainingSeconds=0,startedAt=None,expiresAt=None)
            ws['plan'].update(id=None,active=False,activatedAt=None,expiresAt=None)
        else:
            end=(now+timedelta(days=3)).isoformat()
            trial.update(remainingSeconds=259200,startedAt=now.isoformat(),expiresAt=end)
            ws['plan'].update(id='trial_3d',active=True,activatedAt=now.isoformat(),expiresAt=end)
        p.set_viewport_size(dict(width=320,height=568))
        p.reload(wait_until='networkidle')
        p.locator('[data-sidebar-open]').click()
        p.wait_for_timeout(360)
        assert gift.is_visible() and len(posts)==3
        assert p.locator('.sidebar-nav').first.bounding_box()['height']>90
        snap('small-'+state)
    assert not q['faults'], q['faults']
    print('Gift UI OK')
    b.close()
