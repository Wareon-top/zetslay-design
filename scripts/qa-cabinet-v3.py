"""Isolated production-page browser checks. API fixtures exist only in this test.
No request can reach the real API. Uses local installed Chrome via Playwright.
"""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from urllib.parse import urlparse
from datetime import datetime, timedelta, timezone
import json, os
from playwright.sync_api import sync_playwright

ROOT=Path(os.environ.get('ZETSLAY_QA_ROOT',Path(__file__).resolve().parents[1]))
OUT=Path(os.environ.get('ZETSLAY_QA_OUTPUT',ROOT/'artifacts/cabinet-v3-qa'))
OUT.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
now=datetime.now(timezone.utc)
until=(now+timedelta(days=20)).isoformat()
workspace={'id':'qa-workspace','name':'QA магазин','plan':{'id':'maximum','active':True,'activatedAt':now.isoformat(),'expiresAt':until},'pluginLicenses':[]}
user={'id':'qa-user','email':'qa@example.invalid','role':'user','createdAt':'2026-10-01T00:00:00Z'}
session={'token':'isolated-qa-token','user':user,'workspace':workspace,'expiresAt':until}
profile={'profile':{'displayName':'QA продавец','bio':'Тест интерфейса','avatar':'','publicVisible':False,'authorId':'author_12345678-1234-1234-1234-123456789abc','version':1},'identity':{**user,'telegramUserId':'123456','telegramUsername':'qa_seller'},'plan':workspace['plan']}
entries=[{'id':'zetslay.stars-relay','name':'Stars Relay','category':'sales','priceRub':990,'description':'Автоматизация заказов на Telegram Stars.','published':True,'permissions':['orders:read'],'events':['order.paid'],'installation':None}, {'id':'zetslay.kosell-rent','name':'Kosell Rent','category':'sales','priceRub':1200,'description':'Аренда игр через Kosell.','published':True,'permissions':['orders:read'],'events':['order.paid'],'installation':{'enabled':False,'config':{}}}]
read_data={
 '/api/v1/auth/resume':session,
 '/api/v1/profile':profile,
 '/api/v1/reviews':{'target':'any','summary':{'count':2,'average':4.5},'nextOffset':None,'reviews':[
  {'id':'rv_qa1','target':'any','rating':5,'text':'Длинный отзыв '+'очень '*40+'полезно.','createdAt':'2026-11-14T10:00:00Z','updatedAt':'2026-11-14T10:00:00Z','author':{'displayName':'QA покупатель','initials':'QП','avatarUrl':None}},
  {'id':'rv_qa2','target':'any','rating':4,'text':'Коротко: хорошо.','createdAt':'2026-11-13T10:00:00Z','updatedAt':'2026-11-13T10:00:00Z','author':{'displayName':'nightowl77','initials':'N','avatarUrl':None}}]},
 '/api/v1/reviews/mine':{'target':'any','canReview':True,'reason':None,'review':None},
 '/api/v1/plugin-catalog':{'entries':entries,'canManage':False},
 '/api/v1/plugin-audit':{'entries':[]},
 '/api/v1/subscription/status':{'workspace':workspace,'trial':{'state':'used'}},
 '/api/v1/funpay/connection':{'connected':False,'store':None},
 '/api/v1/onboard':{'state':'telegram_bot_required','activePlan':True,'telegram':{'linked':False,'botConfigured':False},'funPay':{'proxyConfigured':False}},
 '/api/v1/account/security':{'mfa':{'enabled':False},'sessions':[],'passkeys':[]},
 '/api/v1/account/sync-health':{'status':'ok','checks':[]},
 '/api/v1/legal/requests':{'requests':[],'admin':False},
 '/api/v1/events':{'events':[],'total':0,'unread':0,'counts':{}},
 '/api/v1/finance':{'stores':[],'withdrawalIntents':[],'liveWithdrawalEnabled':False},
 '/api/v1/funpay/content':{'orders':[],'messages':[],'lots':[],'observedAt':now.isoformat()},
 '/api/v1/funpay/inventory':{'lots':[],'categories':[]},
}
errors=[];requests=[];checks=[];failed_assets=[]
profile_save_failure=[True]
def check(name,condition):
    checks.append({'name':name,'passed':bool(condition)})
    if not condition: print('FAIL',name)
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    context=browser.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce')
    def route_api(route):
        request=route.request;path=urlparse(request.url).path
        requests.append({'path':path,'method':request.method})
        if path=='/api/v1/profile' and request.method=='POST':
            if profile_save_failure[0]:
                route.fulfill(status=503,content_type='application/json',body=json.dumps({'error':{'code':'TEMPORARY','message':'Проверка отказа сохранения'}}))
            else:
                body=request.post_data_json
                profile['profile'].update({k:body[k] for k in ['displayName','bio','publicVisible','avatar']})
                profile['profile']['version']+=1
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'data':profile}))
            return
        if path in read_data:
            route.fulfill(status=200,content_type='application/json',body=json.dumps({'data':read_data[path]},ensure_ascii=False))
        else:
            route.fulfill(status=404,content_type='application/json',body=json.dumps({'error':{'code':'NOT_FOUND','message':'Этот источник недоступен в изолированном тесте'}}))
    context.route('**/api/v1/**',route_api)
    context.route('https://**/*',lambda route:route.abort() if '/api/v1/' not in route.request.url else route_api(route))
    page=context.new_page()
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response',lambda response:failed_assets.append(response.url) if response.status>=400 and '/api/v1/' not in response.url else None)
    page.goto(f'http://127.0.0.1:{server.server_port}/app/?role=admin#profile',wait_until='networkidle')
    page.wait_for_timeout(700)
    consent=page.get_by_role('button',name='Понятно',exact=True)
    if consent.count() and consent.is_visible():consent.click()
    # Wait for the async host profile renderer instead of relying on a fixed delay.
    try:page.locator('[data-zs-profile]').wait_for(state='attached',timeout=5000)
    except Exception:pass # retain diagnostics below if initialization actually failed
    check('production bridge loaded',page.evaluate('Boolean(window.ZetSlayCabinet)'))
    check('authenticated real shell visible',page.locator('.app-shell').is_visible())
    check('new profile rendered',page.locator('[data-zs-profile]').count()==1)
    if not page.locator('[data-zs-profile]').count():
        print('PROFILE DIAGNOSTICS',json.dumps({'errors':errors,'missingAssets':failed_assets,'state':page.evaluate('({bridge:window.ZetSlayCabinet,view:state.view,authenticated:Boolean(authState.user),model:Boolean(window.ZSCabinetModel)})')},ensure_ascii=True))
        raise SystemExit(1)
    account_art=page.locator('.zs-account-row img[src$="quality-v2/account.webp"]').first
    account_art.evaluate('(img)=>img.decode()')
    check('profile uses full resolution transparent art',account_art.evaluate('(img)=>img.naturalWidth===1254&&img.naturalHeight===1254'))
    check('profile refresh remains reachable',page.locator('[data-view="profile"] .zs-cover [data-profile-reload]').is_visible())
    check('no demo controls',page.locator('[data-review-bar],[data-review]').count()==0)
    check('new grouped menu',page.locator('.zs-nav-group').count()>=4)
    check('server role hides admin',not page.locator('[data-admin-nav]').is_visible())
    page.screenshot(path=str(OUT/'profile-desktop.png'),full_page=True)
    for view in ['dashboard','events','orders','messages','lots','store-tools','plugins','proxy-shop','analytics','finance','billing','profile','connection','telegram','security','support','guide','documents']:
        page.evaluate('(view)=>setView(view)',view);page.wait_for_timeout(120)
        visible=page.locator(f'[data-view="{view}"]').is_visible()
        if not visible: print('ROUTE DIAG',view,page.evaluate('(view)=>{const el=document.querySelector(`[data-view="${view}"]`);return el?{hidden:el.hidden,cls:el.className,display:getComputedStyle(el).display}:null}',view))
        check('route '+view,visible)
        check('active menu '+view,page.locator(f'.sidebar-nav [data-view-target="{view}"]').get_attribute('aria-current')=='page')
        if view in ['dashboard','orders','messages','lots','plugins','billing','security','documents','finance','store-tools']:
            page.screenshot(path=str(OUT/(view+'-desktop.png')),full_page=True)
    check('real catalogue cards',page.locator('.zs-plugin-tile').count()==2)
    page.evaluate("setView('billing')")
    check('topup action remains reachable',page.locator('[data-view="billing"] [data-billing-open="topup"]').is_visible())
    check('promo action remains reachable',page.locator('[data-view="billing"] [data-billing-open="promo"]').is_visible())
    check('orange catalogue tile',page.locator('.zs-plugin-tile .pcard__bg').first.evaluate('(el)=>getComputedStyle(el).backgroundImage.includes("linear-gradient")'))
    page.evaluate("setView('security');renderAccountSecurity()")
    check('security can render after relocation',page.locator('[data-view="security"] [data-account-security-panel]').count()==1)
    check('one security panel',page.locator('[data-account-security-panel]').count()==1)
    page.evaluate("setView('documents');renderLegalRequests()")
    check('one documents panel',page.locator('[data-legal-cabinet]').count()==1)
    page.evaluate("setView('plugins/zetslay.kosell-rent')");page.wait_for_timeout(250)
    check('plugin product hero',page.locator('[data-zs-product]').count()==1)
    product_art=page.locator('.zs-product-art img').first
    product_art.evaluate('(img)=>img.decode()')
    check('plugin product uses restored master',product_art.evaluate('(img)=>img.currentSrc.includes("quality-v2/")&&img.naturalWidth>=1200'))
    check('kosell settings retained',page.locator('[data-plugin-page]').inner_text().find('Kosell')>=0)
    # Reviews (15.11): a tab of its own on every plugin page; cards carry avatar, nickname, 5 stars, date, text.
    page.evaluate("window.ZSCabinetFidelity.refresh()")
    check('plugin reviews tab exists',page.locator('[data-zsf-product-tab="reviews"]').count()==1)
    page.locator('[data-zsf-product-tab="reviews"]').click();page.locator('[data-zsf-role="reviews"] .zsr-card').first.wait_for(timeout=3000)
    reviews=page.locator('[data-zsf-role="reviews"]')
    check('plugin reviews panel is the only visible panel',reviews.is_visible() and page.locator('.plugin-page-main > section:not([hidden])').count()==1)
    check('review card parts',reviews.locator('.zsr-card').first.evaluate("(c)=>!!c.querySelector('.zsr-avatar')&&!!c.querySelector('strong').textContent&&c.querySelectorAll('.zsr-stars i').length===5&&c.querySelectorAll('.zsr-stars i.is-on').length===5&&!!c.querySelector('time').textContent&&!!c.querySelector('p').textContent"))
    check('review form with five-star picker',reviews.locator('[data-zsr-form] [data-zsr-star]').count()==5 and reviews.locator('[data-zsr-text]').get_attribute('maxlength')=='1000')
    check('review summary shown',reviews.locator('.zsr-summary').inner_text().startswith('4,5'))
    page.screenshot(path=str(OUT/'kosell-desktop.png'),full_page=True)
    page.locator('[data-zsf-product-tab="about"]').click()
    for width in [320,390,768,1024]:
        page.set_viewport_size({'width':width,'height':844})
        for view in ['profile','plugins','billing','messages','security']:
            page.evaluate('(view)=>setView(view)',view);page.wait_for_timeout(60)
            overflow=page.evaluate('document.documentElement.scrollWidth>innerWidth+1')
            check(f'no overflow {view} {width}',not overflow)
        page.evaluate("setView('profile')");page.wait_for_timeout(80)
        page.screenshot(path=str(OUT/f'profile-{width}.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.locator('[data-sidebar-open]').click();page.wait_for_timeout(60)
    check('mobile drawer opens',page.locator('.sidebar').evaluate('(el)=>el.classList.contains("is-open")'))
    check('drawer makes background inert',page.locator('.workspace').evaluate('(el)=>el.inert'))
    page.keyboard.press('Escape')
    check('Escape closes drawer',not page.locator('.sidebar').evaluate('(el)=>el.classList.contains("is-open")'))
    check('background restored',not page.locator('.workspace').evaluate('(el)=>el.inert'))
    check('no accidental marketplace writes',not any(r['method']!='GET' and r['path']!='/api/v1/auth/resume' for r in requests))
    page.evaluate("setView('profile')")
    page.locator('[data-zs-editor]').click()
    form=page.locator('[data-profile-form]')
    form.locator('[name="displayName"]').fill('QA изменённое имя')
    page.locator('[data-zsf-save]').click();page.wait_for_timeout(200)
    check('save failure keeps draft',form.locator('[name="displayName"]').input_value()=='QA изменённое имя')
    check('save failure releases button',page.locator('[data-zsf-save]').is_enabled())
    check('save failure is visible',bool(form.locator('[data-profile-form-status]').inner_text()))
    profile_save_failure[0]=False
    page.locator('[data-zsf-save]').click();page.wait_for_timeout(200)
    check('profile save uses real controller',page.locator('[data-view="profile"] .zs-cover h1').inner_text()=='QA изменённое имя')
    check('server confirms saved state',page.evaluate('profileState.data.profile.version')==2)
    page.locator('.zsf-detail .sheet__close').click()
    # A connected account must still have an enabled management action.
    read_data['/api/v1/funpay/connection']={'externalStoreId':'12345','displayName':'QA connected store','status':'connected_read_only','proxyConfigured':True,'lastSeenAt':now.isoformat()}
    page.evaluate('loadStoreFleet()')
    page.evaluate("setView('connection');renderStoreFleet()")
    connect=page.locator('[data-view="connection"] [data-profile-connect]')
    check('connected account can be managed',connect.is_enabled())
    connect.click();page.wait_for_timeout(200)
    check('real FunPay wizard opens',page.locator('.connect-modal').is_visible())
    page.evaluate('setModal(false)');page.wait_for_timeout(250)
    page.evaluate("setView('telegram')")
    page.locator('[data-view="telegram"] [data-bot-settings-open]').click();page.wait_for_timeout(100)
    check('real bot settings open',page.locator('.bot-settings-dialog').is_visible())
    page.evaluate('botSettingsClose()')
    # Release review P1: the profile path must reach a usable FunPay wizard. The detail <dialog> lives in the
    # browser top layer, so visibility alone is not enough — the wizard must receive the pointer and input.
    def wizard_via_profile(label):
        page.evaluate("setView('profile')");page.wait_for_timeout(300)
        page.locator('[data-zsf-open="connection"]').first.click();page.wait_for_timeout(300)
        page.locator('.zsf-detail [data-profile-connect]').first.click();page.wait_for_timeout(350)
        state=page.evaluate("(()=>{const w=document.querySelector('.connect-modal'),b=w?.querySelector('[data-close-connect]'),r=b?.getBoundingClientRect();return {detail:!!document.querySelector('dialog.zsf-detail[open]'),wizard:!!w&&!w.hidden,top:r?w.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)):false}})()")
        check(f'profile → detail → real FunPay wizard is on top ({label})',state=={'detail':False,'wizard':True,'top':True})
        field=page.locator('.connect-modal input:visible, .connect-modal textarea:visible').first
        typed=True
        if field.count():field.fill('qa');typed=field.input_value()=='qa'
        page.locator('.connect-modal [data-close-connect]').first.click();page.wait_for_timeout(300)
        check(f'wizard from profile takes input and closes ({label})',typed and page.locator('.connect-modal').is_hidden() and not page.evaluate("!!document.querySelector('dialog.zsf-detail[open]')"))
    wizard_via_profile('connected, 1440')
    page.set_viewport_size({'width':390,'height':844});wizard_via_profile('connected, 390');page.set_viewport_size({'width':1440,'height':1000})
    read_data['/api/v1/funpay/connection']={'connected':False,'store':None}
    page.evaluate('loadStoreFleet()');page.wait_for_timeout(300);page.evaluate('renderStoreFleet()')
    wizard_via_profile('not connected, 1440')
    page.set_viewport_size({'width':390,'height':844});wizard_via_profile('not connected, 390');page.set_viewport_size({'width':1440,'height':1000})
    # A complete public catalog must not fall back to generic artwork for known plugins.
    public_catalog=json.loads((Path(__file__).resolve().parents[1]/'subscription-plans.json').read_text(encoding='utf-8'))
    public_plugins=[plugin for group in public_catalog['pluginGroups'] for plugin in group['plugins']]
    count=len(public_plugins)
    read_data['/api/v1/plugin-catalog']['entries']=[{'id':p['id'],'name':p['name'],'priceRub':0 if p['id']=='zetslay.auto-gift' else 990,'description':'Изолированная проверка оформления','published':True,'permissions':[],'events':[],'installation':None} for p in public_plugins]
    page.set_viewport_size({'width':1440,'height':1000})
    page.evaluate("setView('plugins');loadPluginCatalog()")
    page.wait_for_timeout(250)
    artwork=page.locator('.zs-plugin-tile > .pcard__icon')
    artwork.evaluate_all('(images)=>Promise.all(images.map(i=>{i.loading="eager";return i.decode()}))')
    check('all published plugins rendered',page.locator('.zs-plugin-tile').count()==count)
    check('all plugins have full resolution 3D art',artwork.evaluate_all('(images,n)=>images.length===n&&images.every(i=>(i.currentSrc.includes("quality-v2/plg-")||i.currentSrc.endsWith("/plg-autosmm.webp"))&&i.naturalWidth>=1200)',count))
    check('each plugin has distinct artwork',artwork.evaluate_all('(images,n)=>new Set(images.map(i=>i.currentSrc)).size===n',count))
    gift=page.locator('.zs-plugin-tile[data-zs-plugin="zetslay.auto-gift"]')
    check('Auto GIFT has a blue card and shows both conditions',gift.evaluate('''card=>
        getComputedStyle(card.querySelector('.pcard__bg')).backgroundImage.includes('rgb(48, 93, 181)') &&
        card.querySelector('.pcard__price').textContent.trim()==='Бесплатно' &&
        card.querySelector('.plugin-card__access-note').textContent.trim()==='С тарифа «Старт»'
    '''))
    def centered_catalogue_arrows():
        return page.locator('.zs-plugin-tile .plugin-card__navigation a').evaluate_all('''(links,n)=>links.length===n&&links.every(a=>{const b=a.getBoundingClientRect(),s=a.querySelector('svg')?.getBoundingClientRect();return s&&b.width>0&&Math.abs(b.width-b.height)<.5&&Math.abs((s.left+s.width/2)-(b.left+b.width/2))<.5&&Math.abs((s.top+s.height/2)-(b.top+b.height/2))<.5})''',count)
    check('catalogue arrows are centered inside circular controls on desktop',centered_catalogue_arrows())
    page.screenshot(path=str(OUT/'all-plugins-desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    check('complete catalog fits phone',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
    check('catalogue arrows stay centered inside circular controls on phone',centered_catalogue_arrows())
    page.screenshot(path=str(OUT/'all-plugins-phone.png'),full_page=True)
    for plugin in ['roblox-lzt-market','tiktok-lzt-market','ticket-pilot','confirm-reminder','auto-review-bonus']:
        page.evaluate('(id)=>setView("plugins/zetslay."+id)',plugin);page.wait_for_timeout(80)
        image=page.locator('.zs-product-art img');image.evaluate('(i)=>i.decode()')
        check('new product art '+plugin,image.evaluate('(i)=>i.currentSrc.includes("quality-v2/plg-")&&i.naturalWidth===1254'))
    # Plugin routes: card click, history back/forward, direct hash, breadcrumb without raw route.
    page.set_viewport_size({'width':1440,'height':1000})
    page.evaluate("location.hash='#plugins'");page.wait_for_timeout(500)
    page.locator('.zs-plugin-tile .plugin-card__navigation a').first.click();page.wait_for_timeout(500)
    check('card opens plugin page',page.locator('[data-view="plugin"]').is_visible() and page.locator('[data-zs-product]').count()==1)
    check('plugin breadcrumb is readable',page.locator('#current-view-label').inner_text().startswith('Автоматизация / Плагины'))
    page.go_back();page.wait_for_timeout(500)
    check('history back returns to catalogue',page.locator('[data-view="plugins"]').is_visible())
    page.go_forward();page.wait_for_timeout(500)
    check('history forward reopens plugin',page.locator('[data-view="plugin"]').is_visible() and page.locator('[data-zs-product]').count()==1)
    page.evaluate("location.hash='#plugins'");page.wait_for_timeout(400)
    check('catalogue cards use four columns at 1440',page.evaluate("getComputedStyle(document.querySelector('.zs-catalog-tiles')).gridTemplateColumns.split(' ').length")==4)
    # Direct load of a separate account screen must not stay empty after the session resume clears it.
    direct=context.new_page();direct.on('pageerror',lambda error:errors.append(str(error)))
    direct.goto(f'http://127.0.0.1:{server.server_port}/app/#connection',wait_until='networkidle');direct.wait_for_timeout(900)
    check('direct #connection renders content',direct.locator('[data-view="connection"] [data-zs-account-content] > *').count()>0)
    direct.goto(f'http://127.0.0.1:{server.server_port}/app/#billing',wait_until='networkidle');direct.wait_for_timeout(900)
    check('tariffs use the landing design',direct.locator('.pstage .pc2').count()==4 and direct.locator('.pc2--featured').count()==1)
    check('featured tariff is the only orange CTA',direct.evaluate("[...document.querySelectorAll('.pc2__cta')].filter(b=>getComputedStyle(b).backgroundColor==='rgb(255, 139, 69)').length")==1)
    check('tariff terms button stays a host control',direct.locator('.pc2 [data-billing-plan]').count()==4)
    direct.locator('[data-pricing-period="year"]').first.click();direct.wait_for_timeout(200)
    check('year period recalculates host price',direct.locator('[data-pricing-plan="start"] [data-pricing-price]').inner_text().replace(' ',' ')=='119,20 ₽')
    # Plugin page: purchase options sit across the card under the art, the host CTA stays in the right column.
    direct.goto(f'http://127.0.0.1:{server.server_port}/app/#plugins',wait_until='networkidle');direct.wait_for_timeout(700)
    direct.locator('.zs-plugin-tile .plugin-card__navigation a').first.click();direct.wait_for_timeout(700)
    layout=direct.evaluate("(()=>{const o=document.querySelector('.pp-stage .plugin-purchase-options'),m=document.querySelector('.pp-stage .pp-media'),b=document.querySelector('.pp-stage .plugin-page-action > .button');if(!o||!m)return null;const R=o.getBoundingClientRect(),M=m.getBoundingClientRect(),B=b?b.getBoundingClientRect():null;return {below:R.top>=M.bottom-1,wide:R.width>M.width,cta:!B||B.left>M.right}})()")
    check('plugin purchase options span the card under the art',layout is not None and (layout['below'] and layout['wide'] and layout['cta']))
    # Plugin page tabs: the active tab names the panel, so the panel has no second heading.
    check('plugin tab panel has no duplicate heading',direct.evaluate("[...document.querySelectorAll('.plugin-page-main > [role=tabpanel]:not([hidden]) > .plugin-page-section-heading')].every(h=>getComputedStyle(h).display==='none')"))
    # Handoff plugin tabs over host blocks: «Умеет»/«Нужно» first, arrows move focus, «Нужно» shows the host access block.
    labels=direct.evaluate("[...document.querySelectorAll('[data-zsf-product-tab]')].map(b=>b.textContent)")
    check('plugin page uses handoff tab names',labels[:2]==['Умеет','Нужно'] and set(labels)<= {'Умеет','Нужно','Настройки','Очередь','История','Отзывы'} and labels[-1]=='Отзывы')
    direct.locator('[data-zsf-product-tab="about"]').focus();direct.keyboard.press('ArrowRight');direct.wait_for_timeout(200)
    check('plugin tabs follow arrow keys',direct.evaluate("document.activeElement?.dataset.zsfProductTab")=='needs' and direct.evaluate("document.querySelector('[data-zsf-product-tab=needs]').getAttribute('aria-selected')")=='true')
    check('«Нужно» shows the host access block',direct.evaluate("(()=>{const s=document.querySelector('[data-zsf-role=needs]');return !!s&&!s.hidden&&!!s.querySelector('.plugin-page-permissions')})()"))
    direct.locator('[data-zsf-product-tab="about"]').click();direct.wait_for_timeout(200)
    # Plugin facts come from catalogue data only (rarity, installed, price) and fit their cells.
    facts=direct.evaluate("[...document.querySelectorAll('.zsf-pp-facts > div > span')].map(s=>s.textContent)")
    check('plugin facts use real catalogue fields',facts==['редкость','в кабинете','в каталоге'])
    # Knowledge base: the cover launches the local player and the empty banner stays hidden.
    direct.goto(f'http://127.0.0.1:{server.server_port}/app/#guide',wait_until='networkidle');direct.wait_for_timeout(900)
    moved=direct.locator('.zs-cover .video-guide-banner__action')
    check('guide video button sits in the cover',moved.count()==1 and moved.get_attribute('data-kb-film') is not None)
    check('guide banner without its link is hidden',direct.evaluate("[...document.querySelectorAll('[data-view=guide] > .video-guide-banner')].every(b=>getComputedStyle(b).display==='none')"))
    moved.click()
    full=direct.locator('#kb-player-full video')
    check('guide opens the complete local film',full.is_visible() and (full.get_attribute('src') or '').startswith('assets/guide/fp-full.mp4'))
    direct.close()
    # Drawer menu below 1200px (981-1199 used to slide in invisible, without a close button, and the closed scrim covered the page).
    for width in (1024,390):
        drawer=context.new_page();drawer.set_viewport_size({'width':width,'height':800});drawer.on('pageerror',lambda error:errors.append(str(error)))
        drawer.goto(f'http://127.0.0.1:{server.server_port}/app/#dashboard',wait_until='networkidle');drawer.wait_for_timeout(700)
        drawer.locator('[data-sidebar-open]').focus();drawer.keyboard.press('Enter');drawer.wait_for_timeout(450)
        opened=drawer.evaluate("({vis:getComputedStyle(document.querySelector('.sidebar')).visibility,focus:!!document.activeElement?.matches('.sidebar__close')})")
        check(f'drawer menu opens visibly at {width}',opened['vis']=='visible' and opened['focus'])
        drawer.keyboard.press('Escape');drawer.wait_for_timeout(450)
        closed=drawer.evaluate("({vis:getComputedStyle(document.querySelector('.sidebar')).visibility,scrim:getComputedStyle(document.querySelector('.sidebar-backdrop')).visibility,back:!!document.activeElement?.matches('[data-sidebar-open]')})")
        check(f'drawer closes and the scrim stops covering the page at {width}',closed['vis']=='hidden' and closed['scrim']=='hidden' and closed['back'])
        drawer.close()
    # Demo mode (16.11): no trial and no paid plan. What stopped, what is kept, how to switch on; sample shop below.
    saved_fixtures={k:read_data.get(k) for k in ['/api/v1/auth/resume','/api/v1/profile','/api/v1/subscription/status','/api/v1/onboard','/api/v1/onboarding','/api/v1/subscription/trial']}
    def no_plan(trial_state,plan_id=None):
        plan={'id':plan_id,'active':False,'activatedAt':None,'expiresAt':(now-timedelta(days=2)).isoformat() if plan_id else None}
        ws={**workspace,'plan':plan};trial={'state':trial_state,'durationHours':72,'serverNow':now.isoformat(),'remainingSeconds':259200 if trial_state=='available' else 0}
        read_data.update({'/api/v1/auth/resume':{**session,'workspace':ws},'/api/v1/profile':{**profile,'plan':plan},'/api/v1/subscription/status':{'workspace':ws,'discounts':[],'trial':trial},'/api/v1/subscription/trial':trial,
            '/api/v1/onboard':{'state':'plan_required','activePlan':False,'telegram':{'linked':True,'botConfigured':True},'funPay':{'proxyConfigured':True}}})
        read_data['/api/v1/onboarding']=read_data['/api/v1/onboard']
    def demo_page(width):
        d=context.new_page();d.set_viewport_size({'width':width,'height':900});d.on('pageerror',lambda error:errors.append(str(error)))
        d.goto(f'http://127.0.0.1:{server.server_port}/app/#dashboard',wait_until='networkidle');d.wait_for_timeout(900)
        d.evaluate('window.ZSCabinetFidelity.refresh()');d.wait_for_timeout(200);return d
    no_plan('available');writes_before=sum(r['method']!='GET' and r['path']!='/api/v1/auth/resume' for r in requests)
    demo=demo_page(1440);gate=demo.locator('[data-view="dashboard"] > [data-access-gate]')
    check('demo mode: dashboard shows the access screen',gate.locator('.zs-access').is_visible() and gate.locator('.zs-access-cover').is_visible())
    check('demo mode: section title is the only labelled heading',demo.locator('#access-dashboard-title').count()==1 and demo.locator('[data-view="dashboard"]').get_attribute('aria-labelledby')=='access-dashboard-title')
    check('demo mode: trial offer uses the host trial action',gate.locator('.zs-access [data-access-trial]').inner_text().strip()=='Активировать пробный период')
    check('demo mode: explains what stopped, what is kept and how to switch on',gate.locator('.zs-access-card').count()==3 and gate.locator('.zs-access-saved__row').count()==4)
    check('demo mode: kept bindings come from the server snapshot',gate.locator('.zs-access-saved__row.is-ok').count()>=2)
    check('demo mode: sample shop retained without its old offer blocks',gate.locator('.demo-experience').count()==1 and gate.locator('section.demo-start,.demo-intro,.demo-footer').count()==0)
    # The learning tour step «Подключение FunPay» falls back to `.demo-start`: the FunPay row carries it (16.11, phones had no target).
    check('demo mode: tour connection step has a visible anchor',gate.locator('.zs-access-saved__row.demo-start').count()==1 and gate.locator('.zs-access-saved__row.demo-start').is_visible())
    period=gate.locator('[data-demo-period="month"]');period.click();demo.wait_for_timeout(150)
    check('demo mode: sample shop stays interactive',gate.locator('[data-demo-period="month"]').get_attribute('aria-pressed')=='true')
    demo.evaluate("setView('plugins')");demo.wait_for_timeout(250)
    check('demo mode: open sections carry the paused-operations strip',demo.locator('[data-view="plugins"] > [data-zs-access-strip]').is_visible())
    demo.screenshot(path=str(OUT/'demo-mode-plugins-desktop.png'),full_page=False)
    demo.evaluate("setView('dashboard')");demo.wait_for_timeout(200);demo.screenshot(path=str(OUT/'demo-mode-dashboard-desktop.png'),full_page=True);demo.close()
    demo=demo_page(390)
    check('demo mode: no horizontal scroll at 390px',demo.evaluate('document.documentElement.scrollWidth')<=390)
    demo.screenshot(path=str(OUT/'demo-mode-dashboard-390.png'),full_page=True);demo.close()
    no_plan('used');demo=demo_page(1440)
    check('demo mode: used trial asks for a plan only',demo.locator('#zs-access-dashboard-offer').inner_text()=='Пробный период уже использован' and demo.locator('[data-view="dashboard"] .zs-access [data-access-trial]').count()==0)
    demo.close();no_plan('used','growth');demo=demo_page(1440)
    check('demo mode: lapsed plan is named',demo.locator('#zs-access-dashboard-offer').inner_text()=='Тариф «Рост» закончился')
    demo.close()
    check('demo mode: nothing is written to the API',sum(r['method']!='GET' and r['path']!='/api/v1/auth/resume' for r in requests)==writes_before)
    for k,v in saved_fixtures.items():
        if v is None:read_data.pop(k,None)
        else:read_data[k]=v
    # Real inboxes have dozens of threads in a fixed-height list: rows must not shrink into each other (15.11 report).
    shrink=page.evaluate("(()=>{const probe=(cls,parent)=>{const box=document.createElement('div');box.className=parent;box.style.cssText='display:flex;flex-direction:column;height:40px;overflow:auto';const row=document.createElement(cls[0]);row.className=cls[1];box.append(row);document.body.append(box);const v=getComputedStyle(row).flexShrink;box.remove();return v};return [probe(['button','messages-page-thread'],'messages-page-list'),probe(['button','ec-row'],'ec-list')]})()")
    check('message and event rows never shrink in long lists',shrink==['0','0'])
    check('no JS runtime errors',not errors)
    check('all local assets exist',not failed_assets)
    # Failure is not converted into an apparent success or a fixture.
    read_data.pop('/api/v1/plugin-catalog')
    page.evaluate('loadPluginCatalog().catch(()=>{})');page.wait_for_timeout(200)
    check('catalogue failure recorded',page.evaluate('Boolean(pluginPageState.error)'))
    check('catalogue failure explained',page.locator('.zs-catalog-error').count()==1)
    check('stale purchase cards hidden',page.locator('.zs-plugin-tile').count()==0)
    page.evaluate('clearSession()')
    check('logout hides private shell',not page.locator('.app-shell').is_visible())
    check('logout clears separate private screens',page.locator('[data-zs-account-content] [data-account-security-panel],[data-zs-account-content] [data-legal-cabinet]').count()==0)
    context.close();browser.close()
server.shutdown()
report={'checks':checks,'passed':sum(c['passed'] for c in checks),'total':len(checks),'runtimeErrors':errors,'missingAssets':failed_assets,'apiRequests':requests,'note':'Isolated contract fixtures only. No production account or transaction used.'}
(OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:report[k] for k in ['passed','total','runtimeErrors','missingAssets']},ensure_ascii=True))
raise SystemExit(0 if all(c['passed'] for c in checks) else 1)
