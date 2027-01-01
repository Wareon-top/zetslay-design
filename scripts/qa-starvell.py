"""Isolated browser smoke test for the authenticated Starvell pilot. No upstream network."""
import os, json, time, sys, re, subprocess
server = None
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(os.environ.get("ZETSLAY_QA_OUTPUT",root.parent/"starvell-qa"))
out.mkdir(exist_ok=True,parents=True)
base = "/api/v1/marketplaces/starvell"
cid = "01234567-aaaa-bbbb-cccc-012345678901"
context = dict(connectionId=cid, generation=4, market="starvell")
seller = dict(**context, state="ready", displayName="Pixel Shop", lastSuccess="2026-12-25T10:52:00Z",
              chatStatus={"lastSuccess":"2026-12-25T10:51:00Z"})
user = {"id":"qa-user","email":"qa@example.invalid","role":"user","createdAt":"2026-10-01T00:00:00Z"}
workspace = {"id":"qa-workspace","name":"QA","plan":{"id":"maximum","active":True,"expiresAt":"2099-01-01T00:00:00Z"},"pluginLicenses":[]}
api = {
 "/api/v1/auth/resume":dict(token="qa-only",user=user,workspace=workspace,expiresAt="2099-01-01T00:00:00Z"),
 "/api/v1/profile":dict(profile=dict(displayName="Даниил",version=1),identity=user,plan=workspace["plan"]),
 "/api/v1/plugin-catalog":dict(entries=[],canManage=False),
 "/api/v1/subscription/status":dict(workspace=workspace,trial=dict(state="used")),
 "/api/v1/funpay/connection":dict(connected=False,store=None),
 "/api/v1/plugins/audit":dict(entries=[]),
 "/api/v1/finance":dict(stores=[],withdrawalIntents=[],liveWithdrawalEnabled=False),
 "/api/v1/onboarding":dict(state="telegram_bot_required",activePlan=True,telegram=dict(linked=False,botConfigured=False),funPay=dict(proxyConfigured=False)),
 "/api/v1/funpay/content":dict(orders=[],messages=[],lots=[]),
 "/api/v1/funpay/inventory":dict(lots=[],categories=[]),
 "/api/v1/events":dict(events=[],total=0,unread=0,counts={}),
}
chat = dict(id="c1",peer="Max",unread=1,lastMessage=dict(content="Подскажите, когда будет доставка?",createdAt=seller["lastSuccess"]))
status = dict(state="not_connected")
pilot = True
market_requests = []
seen = False
errors = []
writes = []
def respond(route):
    global status,seen
    req = route.request
    url = urlparse(req.url)
    path, q = url.path, parse_qs(url.query)
    if not path.startswith("/api/v1/"):
        if url.hostname != "127.0.0.1":return route.abort()
        file = (root/path.strip('/')).resolve()
        if file.is_dir():file=file/'index.html'
        if file.is_relative_to(root) and file.is_file():return route.fulfill(path=file)
        return route.fulfill(status=404,body="")
    if path.startswith('/api/v1/marketplaces'): market_requests.append(path)
    if path == '/api/v1/auth/resume' and pilot:
        return route.fulfill(json={'data':dict(api[path], user=dict(user,starvellPilot=True))})
    if server and (path.startswith("/api/v1/marketplaces") or q.get("market")==["starvell"]):
        response=route.fetch(url=origin+path+("?"+url.query if url.query else ""),max_redirects=0)
        return route.fulfill(response=response)
    data = api.get(path)
    if path == base+"/connection" and pilot:data=status
    if path == "/api/v1/marketplaces" and pilot:
        data=[dict(market="funpay",displayName="FunShop"),{**status,"market":"starvell","capabilities":
            ["orders.read","chats.read","messages.read","offers.read","events.read"] if status["state"]=="ready" else []}]
    if path.startswith(base+"/"+cid+"/") or "market" in q:
        assert q["generation"]==["4"]
        data=dict(context)
        if path.endswith("/orders"):data.update(items=[dict(id="SV-1024",status="CREATED")])
        elif path.endswith("/chats"):data.update(items=[chat])
        elif path.endswith("/messages"):
            assert q["chatId"]==["c1"]
            data.update(chatId="c1",items=[dict(**chat["lastMessage"],direction="incoming"),
                        dict(content="<b>Сразу после оплаты</b>",createdAt=seller["lastSuccess"],direction="outgoing")])
        elif path.endswith("/offers"):
            assert q["categoryId"]==["182"]
            data.update(items=[dict(id="42",title="Звёзды Telegram",availability="120",active=True,priceRaw="7499")])
        else:
            assert q["market"]==["starvell"] and q["connectionId"]==[cid]
            if path.endswith("/read"):
                assert req.post_data_json=={"ids":["a"*64]}
                seen=True
                data.update(ok=True)
            else:
                data.update(unread=int(not seen),readThrough="8",events=[dict(id="a"*64,storeId=cid,market="starvell",
                    title="Новое сообщение",detail="Покупатель написал в чат",entity="c1",kind="messages",read=seen,occurredAt=seller["lastSuccess"])])
    if req.method=="POST" and path.startswith(base):
        writes.append(path)
        if path.endswith("/preview"):
            assert req.post_data_json==dict(session="fake-only")
            data=dict(challenge="abc",displayName=seller["displayName"],expiresAt=int(time.time()*1000)+120000)
        elif path.endswith("/confirm"):
            assert req.post_data_json==dict(session="fake-only",challenge="abc")
            status=data=seller
        elif path.endswith("/disconnect"):
            assert req.post_data_json==dict(connectionId=cid,generation=4,confirm=True)
            data=dict(state="disconnected")
            status=dict(state="not_connected")
        else:raise AssertionError(path)
    route.fulfill(status=200 if data is not None else 404,json={"data":data} if data is not None else {"error":{"code":"NOT_FOUND"}})

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    p=browser.new_page(viewport=dict(width=1440,height=950),reduced_motion="reduce")
    p.set_default_timeout(3700)
    p.route("**/*",respond)
    p.on("pageerror",lambda e: errors.append(str(e)))
    def snap(name):
        p.wait_for_timeout(240)
        p.screenshot(path=out/(name+".png"))
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"),name
    def start():
        p.goto("http://127.0.0.1:8127/app/#dashboard",wait_until="networkidle")
        notice=p.get_by_role("button",name="Понятно",exact=True)
        if notice.count() and notice.first.is_visible():notice.first.click()
    try:
        if len(sys.argv)>1:
            server=subprocess.Popen(["node",str(Path(sys.argv[1]).resolve()),str(Path(sys.argv[2]).resolve()),"--serve"],
                                    stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
            origin=server.stdout.readline().strip()
            assert re.fullmatch(r"http://127\.0\.0\.1:[0-9]+",origin)
        start()
        p.click(".mm-trigger")
        snap("menu")
        p.keyboard.press("ArrowDown")
        p.keyboard.press("Enter")
        p.wait_for_selector("#sv-session")
        snap("connect")
        assert not p.is_visible(".workspace-switcher")
        assert not p.is_visible('[data-view-target="orders"]')
        p.fill("#sv-session","fake-only")
        p.click(".sv-primary")
        snap("confirm")
        p.click('[data-sv="confirm"]')
        p.wait_for_selector(".sv-filters" if server else ".sv-event")
        snap("events")
        if server:
            def nav(section):
                p.click(f'[data-sv-nav="{section}"]')
            def confirm():
                p.click('.sv-confirm [data-sv="apply"]')
                p.wait_for_selector(".sv-feedback.sv-good")
            nav("orders")
            p.locator("#sv-panel").get_by_text("SV-1",exact=False).wait_for()
            nav("messages")
            p.click(".sv-chat")
            p.fill(".sv-compose textarea","Заказ готов, спасибо!")
            snap("write-chat")
            p.click(".sv-compose button")
            p.click('[data-sv="dismiss"]')
            assert p.input_value(".sv-compose textarea")=="Заказ готов, спасибо!"
            p.click(".sv-compose button")
            confirm()
            assert p.locator(".sv-me").count()==1
            nav("lots")
            p.click('[data-sv="stars"]')
            p.click(".sv-edit summary")
            p.fill('[name="availability"]',"7")
            p.fill('[name="price"]',"850")
            snap("write-offer")
            p.click(".sv-edit button")
            snap("write-confirm")
            confirm()
            assert "Остаток 7" in p.inner_text(".sv-offer")
            p.fill(".sv-bump input","8")
            p.click(".sv-bump button")
            confirm()
            p.click(".sv-edit summary")
            p.uncheck('[name="active"]')
            p.click(".sv-edit button")
            confirm()
            p.click('[data-sv="delivery"]')
            p.fill('[name="goods"]',"TEST-01\nTEST-01")
            p.check('[name="replace"]')
            p.click('.sv-delivery .sv-primary')
            assert "одинаковые" in p.inner_text('.sv-feedback')
            p.fill('[name="goods"]',"TEST-01\nTEST-02")
            p.fill('[name="instruction"]',"Введите код в разделе активации.")
            p.fill('[name="message"]',"Спасибо за покупку!")
            p.set_viewport_size({"width":390,"height":844})
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not p.locator('.sv-warning').count()
            snap("write-delivery")
            p.set_viewport_size({"width":320,"height":700})
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
            p.click('.sv-delivery .sv-primary')
            assert "TEST-01" not in p.inner_text(".sv-confirm")
            confirm()
            assert "Остаток 2" in p.inner_text(".sv-offer")
            assert "Снят с продажи" in p.inner_text(".sv-offer")
            p.set_viewport_size({"width":1440,"height":900})
            nav("automation")
            p.click('[data-sv="add-rule"]')
            p.fill('[name="keyword"]',"доставка")
            p.fill('[name="answer"]',"Здравствуйте, {name}! Заказ отправим сразу после оплаты.")
            p.check('[name="schedule"]')
            p.fill('[name="gameId"]',"8")
            p.fill('[name="categoryId"]',"182")
            snap("write-automation")
            p.click('[data-task="automation"] .sv-primary')
            confirm()
            p.reload(wait_until="networkidle")
            p.wait_for_selector('[name="keyword"]')
            assert p.input_value('[name="keyword"]')=="доставка"
            assert p.is_checked('[name="schedule"]')
            p.set_viewport_size(dict(width=390,height=844))
            snap("write-mobile")
            p.uncheck('[name="schedule"]')
            p.click('[data-sv="delete-rule"]')
            p.click('[data-task="automation"] .sv-primary')
            confirm()
            assert not p.locator('[name="keyword"]').count()
            assert not p.is_checked('[name="schedule"]')
            p.click(".mobile-menu")
            nav("messages")
            p.click(".sv-chat")
            snap("write-phone")
            assert not errors,errors
            print("PASS Chrome -> control plane -> SQL -> synthetic Starvell")
            raise SystemExit(0)
        p.click(".mm-trigger")
        snap("selected")
        p.keyboard.press("Escape")
        p.click('[data-zs-collapse]')
        p.wait_for_selector("body.zs-nav-collapsed")
        p.click(".mm-trigger")
        snap("collapsed")
        p.keyboard.press("Escape")
        p.click('[data-zs-collapse]')
        assert not p.locator('[data-sv-nav="automation"]').count()
        p.click('[data-sv="thread"]')
        p.wait_for_selector(".sv-me")
        p.click('[data-sv="back"]')
        p.wait_for_selector(".sv-event")
        p.click('[data-sv="read"]')
        p.wait_for_selector(".sv-event")
        assert seen
        for key,text in [("orders","SV-1024"),("messages","Max"),("lots","ID категории")]:
            p.click(f'[data-sv-nav="{key}"]')
            p.locator("#sv-panel").get_by_text(text,exact=False).first.wait_for()
            if key=="messages":
                p.click(".sv-chat")
                p.wait_for_selector(".sv-bubble")
                assert "<b>" in p.inner_text(".sv-me")
                assert not p.locator(".sv-compose").count()
                snap("thread")
            if key=="lots":
                p.click('[data-sv="stars"]')
                p.wait_for_selector(".sv-row")
                assert "7499" not in p.inner_text("#sv-panel")
                assert not p.locator(".sv-edit,.sv-bump").count()
                snap("offers")
        p.reload(wait_until="networkidle")
        p.wait_for_selector('#sv-panel form[data-task="lots"]')
        assert not p.is_visible('[data-view="dashboard"]')
        p.click('[data-view-target="profile"]')
        p.wait_for_selector('[data-view="profile"].is-active')
        assert not p.is_visible("#sv-panel")
        p.click('[data-sv-nav="connection"]')
        assert not p.is_visible('[data-view="profile"]')
        p.click('[data-sv="disconnect"]')
        p.click('[data-sv="cancel"]')
        assert len(writes)==2
        for width in [768,390,320]:
            p.set_viewport_size(dict(width=width,height=820))
            snap("connection-"+str(width))
            p.click(".mm-trigger")
            snap("menu-"+str(width))
            p.keyboard.press("Escape")
        p.click(".mobile-menu")
        p.wait_for_selector('[data-sv-nav="events"]')
        snap("sidebar-320")
        p.click('[data-sv-nav="events"]')
        p.wait_for_selector(".sv-event")
        snap("events-320")
        p.select_option(".sv-filters select", "messages")
        p.wait_for_selector(".sv-event")
        assert p.input_value(".sv-filters select")=="messages"
        p.click(".mobile-menu")
        p.click('[data-sv-nav="connection"]')
        p.click('[data-sv="disconnect"]')
        p.click('[data-sv="remove"]')
        p.wait_for_selector("#sv-session")
        snap("connect-phone")
        p.fill("#sv-session","fake-only")
        p.click(".sv-primary")
        p.click('[data-sv="cancel"]')
        assert writes[-1].endswith("/preview")
        open_menu=p.locator(".mm-trigger")
        assert "FunPay" in open_menu.inner_text()
        assert len(writes)==4
        assert "fake-only" not in p.evaluate("JSON.stringify([localStorage,sessionStorage,document.body.innerHTML,location.href])")
        p.click(".mm-trigger")
        p.click('[data-market="manage"]')
        p.wait_for_selector(".sv-account")
        p.click(".mm-trigger")
        p.click('[data-market="funpay"]')
        p.wait_for_selector('[data-view="dashboard"].is-active')
        assert not p.is_visible("#sv-panel")
        # A late response from a previous platform cannot render in FunPay.
        status=seller
        p.set_viewport_size(dict(width=1280,height=840))
        p.goto("http://127.0.0.1:8127/app/?again#starvell/orders",wait_until="networkidle")
        p.wait_for_selector('[data-sv-page="orders"] .sv-row')
        p.evaluate("""() => {
            const original=apiRequest;
            apiRequest=(path,options)=>path.includes("/chats?") ? new Promise(resolve=>window.finishChat=()=>resolve({
                connectionId:'01234567-aaaa-bbbb-cccc-012345678901',generation:4,market:'starvell',
                items:[{id:'delay',peer:'late-response'}]})) : original(path,options);
        }""")
        p.click('[data-sv-nav="messages"]')
        p.click(".mm-trigger")
        p.click('[data-market="funpay"]')
        p.evaluate("window.finishChat()")
        assert "late-response" not in p.content().split('<body')[-1]
        assert not p.is_visible("#sv-panel")
        # A mismatched generation cannot populate the current list.
        p.evaluate("""() => {
            const original=apiRequest;
            apiRequest=(path,options)=>path.includes("/orders?generation=") ?
                Promise.resolve({market:'starvell',connectionId:'01234567-aaaa-bbbb-cccc-012345678901',generation:3,
                    items:[{id:'wrong-generation',status:'CREATED'}]}) : original(path,options);
        }""")
        p.click(".mm-trigger")
        p.click('[data-market="starvell"]')
        p.click('[data-sv-nav="orders"]')
        p.wait_for_selector('#sv-panel [role="alert"]')
        assert "wrong-generation" not in p.inner_text("#sv-panel")
        status={**seller,"state":"reauth","displayName":"Длинное имя магазина "*6}
        p.reload(wait_until="networkidle")
        p.wait_for_selector('[data-sv="reconnect"]')
        assert not p.locator('[data-sv-nav="orders"]').count()
        assert "Сессия истекла" in p.inner_text("#sv-panel")
        snap("reauth")
        p.click('[data-sv="reconnect"]')
        p.fill('#sv-session','fake-only')
        p.click(".sv-primary")
        p.wait_for_selector('[data-sv="confirm"]')
        p.evaluate("clearSession()")
        assert not p.locator(".mm-trigger").count()
        assert not p.locator("#sv-panel").count()
        pilot=False
        market_requests.clear()
        p.reload(wait_until="networkidle")
        assert not market_requests,market_requests
        assert not p.locator(".mm-trigger").count()
        assert p.is_visible(".workspace-switcher")
        assert not errors,errors
        print("PASS: seller preview, confirm, events, orders, chats, offers, mobile, disconnect, FunPay, pilot off")
    except Exception:
        p.screenshot(path=out/"failure.png")
        print(errors,p.url,ascii(p.locator("body").inner_text()[:460]))
        raise
    finally:
        if server:
            server.stdin.close()
            server.wait(timeout=10)
        browser.close()
