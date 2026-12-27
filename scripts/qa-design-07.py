"""Browser regression checks for the stage 07 cabinet. No network passthrough.
Run with Python, Playwright and local Chrome. Optionally set ZS07_CAPTURE to save screenshots.
"""

from pathlib import Path
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright
import json
import mimetypes
import os
import sys
import urllib.parse as u

base = Path(__file__).resolve().parents[1]
mimetypes.add_type("text/javascript", ".js")
capture = os.environ.get("ZS07_CAPTURE")
if capture:
    Path(capture).mkdir(parents=True, exist_ok=True)

# Synthetic fixtures. Dates track the same Moscow reporting window as the cabinet.
now = datetime.now(timezone.utc)
until = (now + timedelta(days=20)).isoformat()
workspace = {
    "id": "qa-workspace",
    "name": "QA магазин",
    "plan": {
        "id": "maximum",
        "active": True,
        "activatedAt": now.isoformat(),
        "expiresAt": until,
    },
    "pluginLicenses": [],
}
user = {
    "id": "qa-user",
    "email": "qa@example.invalid",
    "role": "user",
    "createdAt": "2026-10-01T00:00:00Z",
}
session = {
    "token": "isolated-qa-token",
    "user": user,
    "workspace": workspace,
    "expiresAt": until,
}
profile = {
    "profile": {
        "displayName": "Алексей",
        "bio": "Тест интерфейса",
        "avatar": "",
        "publicVisible": False,
        "authorId": "author_12345678-1234-1234-1234-123456789abc",
        "version": 1,
    },
    "identity": {**user, "telegramUserId": "123456", "telegramUsername": "qa_seller"},
    "plan": workspace["plan"],
}
entries = []
read_data = {
    "/api/v1/auth/resume": session,
    "/api/v1/profile": profile,
    "/api/v1/reviews": {
        "target": "any",
        "summary": {"count": 2, "average": 4.5},
        "nextOffset": None,
        "reviews": [
            {
                "id": "rv_qa1",
                "target": "any",
                "rating": 5,
                "text": "Длинный отзыв " + "очень " * 40 + "полезно.",
                "createdAt": "2026-11-14T10:00:00Z",
                "updatedAt": "2026-11-14T10:00:00Z",
                "author": {
                    "displayName": "QA покупатель",
                    "initials": "QП",
                    "avatarUrl": None,
                },
            },
            {
                "id": "rv_qa2",
                "target": "any",
                "rating": 4,
                "text": "Коротко: хорошо.",
                "createdAt": "2026-11-13T10:00:00Z",
                "updatedAt": "2026-11-13T10:00:00Z",
                "author": {"displayName": "QA", "initials": "N", "avatarUrl": None},
            },
        ],
    },
    "/api/v1/reviews/mine": {
        "target": "any",
        "canReview": True,
        "reason": None,
        "review": None,
    },
    "/api/v1/plugin-catalog": {"entries": entries, "canManage": False},
    "/api/v1/plugin-audit": {"entries": []},
    "/api/v1/subscription/status": {"workspace": workspace, "trial": {"state": "used"}},
    "/api/v1/funpay/connection": {"connected": False, "store": None},
    "/api/v1/onboard": {
        "state": "telegram_bot_required",
        "activePlan": True,
        "telegram": {"linked": False, "botConfigured": False},
        "funPay": {"proxyConfigured": False},
    },
    "/api/v1/account/security": {
        "mfa": {"enabled": False},
        "sessions": [],
        "passkeys": [],
    },
    "/api/v1/account/sync-health": {"status": "ok", "checks": []},
    "/api/v1/legal/requests": {"requests": [], "admin": False},
    "/api/v1/events": {"events": [], "total": 0, "unread": 0, "counts": {}},
    "/api/v1/finance": {
        "stores": [],
        "withdrawalIntents": [],
        "liveWithdrawalEnabled": False,
    },
    "/api/v1/funpay/content": {
        "orders": [],
        "messages": [],
        "lots": [],
        "observedAt": now.isoformat(),
    },
    "/api/v1/funpay/inventory": {"lots": [], "categories": []},
}
pub = json.loads((base / "subscription-plans.json").read_text(encoding="utf-8"))
entries[:] = [
    dict(
        id=p["id"],
        name=p["name"],
        priceRub=0 if p["id"] == "zetslay.auto-gift" else 990,
        description=p["description"],
        published=True,
        permissions=[],
        events=[],
        installation=None,
    )
    for g in pub["pluginGroups"]
    for p in g["plugins"]
]
date = now.isoformat()
store = dict(
    externalStoreId="store-qa",
    displayName="Pixel Shop",
    status="active",
    connected=True,
    proxyConfigured=True,
    lastSeenAt=date,
    workerId="demo",
)
orders = [
    dict(
        id="TEST" + str(90100 - i),
        buyer="Покупатель " + str(i + 1),
        product=[
            "Звёзды Telegram · 100",
            "Подарок в Telegram",
            "Игровая валюта · доставка по ID",
        ][i % 3],
        currency="RUB",
        totalMinor=100 * (44 + 19 * (i % 7)),
        createdAt=(now - timedelta(hours=i * 5)).isoformat(),
        status=[
            "paid",
            "completed",
            "completed",
            "processing",
            "completed",
            "refunded",
            "completed",
        ][i % 7],
    )
    for i in range(32)
]
msgs = [
    dict(
        id="msg" + str(i),
        chatId="chat" + str(i),
        author="Покупатель " + str(i + 1),
        buyer="Покупатель " + str(i + 1),
        text=m,
        content=m,
        direction="incoming",
        createdAt=date,
    )
    for i, m in enumerate(
        [
            "Уточните, когда будет доставка?",
            "Спасибо за заказ!",
            "А цена за весь набор?",
        ]
    )
]
lots = [
    dict(
        id=str(2222 + i),
        title="Подарок № " + str(i + 1),
        name="Подарок № " + str(i + 1),
        category="Подарки",
        nodeId="21",
        priceMinor=15900,
        status="active",
        currency="RUB",
        stock=3,
    )
    for i in range(4)
]


def add(k, v):
    read_data["/api/v1/" + k] = v


add("funpay/connection", store)
add(
    "funpay/content",
    dict(
        orders=orders,
        lots=lots,
        messages=msgs,
        observedAt=date,
        storeId="store-qa",
        balance="1 400 ₽",
    ),
)
add(
    "funpay/inventory",
    dict(lots=lots, categories=[dict(nodeId="21")], nodeId="21", observedAt=date),
)
add(
    "onboarding",
    dict(
        state="ready",
        activePlan=True,
        telegram=dict(linked=True, botConfigured=True),
        funPay=dict(proxyConfigured=True),
    ),
)
add("plugins/audit", dict(entries=[]))
add("warehouse", dict(pools=[], items=[], rules=[], operations=[]))
add("store-tools", dict(templates=[], commands=[], rules=[], notifications=[]))
add("bot-access", dict(users=[], members=[]))
add("support/tickets", dict(tickets=[]))
add("proxy-shop", dict(enabled=True, balanceMinor=0, operations=[]))
add(
    "proxy-shop/catalog",
    dict(locations=[dict(nodeId=5, country="KZ", monthlyPriceMinor=5000)]),
)
add(
    "managed-proxy",
    dict(
        activePlan=True,
        current=dict(
            id="r1",
            label="KZ",
            supplier="steelproxy",
            expired=True,
            expiresAt="2020-01-01",
        ),
        configured=True,
        candidates=[],
        requests=[],
    ),
)
missing = set()
faults = []
endpoints = set()
writes = set()


def intercept(r):
    url = u.urlparse(r.request.url)
    if url.path.startswith("/api/"):
        k = url.path
        endpoints.add(k)
        if r.request.method != "GET" and k != "/api/v1/auth/resume":
            writes.add(k)
            return r.fulfill(
                status=403,
                json={
                    "error": {
                        "code": "PREVIEW",
                        "message": "В просмотре сохранение отключено",
                    }
                },
            )
        if k not in read_data:
            missing.add(k)
            return r.fulfill(
                status=404,
                json={"error": {"code": "NOT_FOUND", "message": "Нет тестовых данных"}},
            )
        return r.fulfill(json={"data": read_data[k]})
    if url.hostname != "127.0.0.1" or r.request.method != "GET":
        return r.abort()
    file = (base / u.unquote(url.path).strip("/")).resolve()
    if file.is_dir():
        file = file / "index.html"
    if file.is_relative_to(base) and file.is_file():
        return r.fulfill(path=file)
    missing.add(url.path)
    return r.fulfill(status=404, body="")


def setup(pw, preview=False):
    engine = "chrome" if preview else os.getenv("ZS_QA_BROWSER", "chrome")
    if engine in ("firefox", "webkit"):
        b = getattr(pw, engine).launch(headless=True)
    else:
        b = pw.chromium.launch(channel=engine, headless=not preview)
    print(b.version, flush=True)
    ctx = b.new_context(
        no_viewport=preview,
        viewport=None if preview else dict(width=1440, height=900),
        reduced_motion="reduce",
        locale="ru-RU",
        service_workers="block",
        timezone_id="Europe/Moscow",
    )
    ctx.route("**/*", intercept)
    p = ctx.new_page()
    p.on("pageerror", lambda e: faults.append(str(e)))
    p.set_default_timeout(5000)
    # Allow for cold startup with concurrent engines. Interaction checks still use 5 s.
    p.goto("http://127.0.0.1:8127/app/#dashboard", wait_until="networkidle", timeout=20000)
    agree = p.get_by_role("button", name="Понятно", exact=True)
    if agree.count() and agree.first.is_visible():
        agree.first.click()
    p.wait_for_timeout(380)
    return b, p


def go(p, view):
    p.evaluate("(x)=>location.hash=x", view)
    p.wait_for_timeout(260)


store.update(status="connected_read_only")
add(
    "events",
    dict(events=[], total=0, unread=0, attention=0, readThrough="1", nextOffset=None),
)
add("payments", dict(balanceMinor=0, payments=[], operations=[]))
add("subscription/trial", dict(state="used"))
add("funpay/lot-raise", dict(groups=[], categories=[]))
add("legal/acceptance", dict(accepted=True))
add("learning", dict(lessons=[]))
add("finance/report", dict(orders=[], operations=[], stores=[]))

for m in msgs:
    m.update(threadId=m["chatId"], sender="buyer")
content = read_data["/api/v1/funpay/content"]
content.update(workspaceId=workspace["id"], profile=dict(displayName="Pixel Shop"))
for item in [
    "store-tools",
    "warehouse",
    "funpay/inventory",
    "funpay/lot-raise",
    "finance/report",
]:
    read_data["/api/v1/" + item].update(storeId="store-qa")
read_data["/api/v1/finance/report"].update(schema=1, orders=orders, generatedAt=date)
read_data["/api/v1/funpay/lot-raise"].update(enabled=False)
read_data["/api/v1/store-tools"].update(preferences={})
read_data["/api/v1/bot-access"].update(configured=False)
read_data["/api/v1/warehouse"].update(mappings=[], units=[], orders=[])
add("funpay/lot-operations", dict(storeId="store-qa", operations=[]))
add(
    "funpay/content/latest",
    dict(
        schema=1,
        workspaceId=workspace["id"],
        storeId="store-qa",
        observedAt=date,
        content=content,
    ),
)
add(
    "funpay/message-operations",
    dict(storeId="store-qa", sendEnabled=False, operations=[]),
)
read_data["/api/v1/payments"].update(
    ledger=[],
    balanceMinor=124000,
    enabled=True,
    methods=[2],
    publication=json.loads(
        (base / "legal/publication.json").read_text(encoding="utf-8")
    ),
)


def photo(page, name, full=False):
    if capture:
        page.screenshot(
            path=str(Path(capture) / (name + ".png")),
            full_page=full,
            animations="disabled",
        )


def check_art(current, view):
    # The plugin hero and author profile are standalone covers.
    if view.startswith("plugins/"):
        assert current.locator(".pp-stage").evaluate("""e => {
            const gal=e.querySelector('.pp-gal'), art=gal.querySelector('img');
            return getComputedStyle(e,'::before').backgroundImage.includes('cover-sunset.webp')
                && getComputedStyle(gal).backgroundImage.includes('cover-sunset.webp')
                && gal.clientWidth>180 && art.clientWidth>100 && art.naturalWidth>0
                && [...e.querySelectorAll('.zsf-pp-facts > div')].every(x=>x.scrollWidth<=x.clientWidth+1);
        }"""), view
    elif view.startswith("authors/"):
        assert current.locator(".profile-author-card").evaluate(
            "e=>getComputedStyle(e).backgroundImage.includes('cover-sunset.webp')"
        )
    else:
        assert current.locator(".zs-cover").first.evaluate("""e => {
            const sky=e.querySelector('.cover__sky'), icon=e.querySelector('.cover__emblem img');
            const r=e.getBoundingClientRect(), a=icon.parentElement.getBoundingClientRect();
            const items=e.querySelectorAll('h1, .cover__lead, .cover-chip, button:not([hidden]), .e7-welcome strong');
            return sky.naturalWidth>0 && icon.naturalWidth>0 && sky.clientWidth>=r.width-2
                && a.width>0 && a.right<=r.right+1 && a.top>=r.top-1 && a.bottom<=r.bottom+1
                && (e.closest('.overview') || Math.abs(a.y+a.height/2-r.y-r.height/2)<1)
                && [...items].every(item=>{
                    const t=item.getBoundingClientRect();
                    return !t.width || (t.left>=r.left-1 && t.right<=r.right+1 &&
                        (t.right<=a.x+1 || t.left>=a.right-1 || t.y>=a.bottom-1 || t.bottom<=a.y+1));
                });
        }"""), (view, current.page.viewport_size)
    if view == "plugins":
        assert current.locator(".cgroup__head img").first.is_visible()
        assert current.evaluate("""e => {
            const tiles=[...e.querySelectorAll('.pcard')];
            const bg=t=>getComputedStyle(t.querySelector('.pcard__bg')).backgroundImage;
            return tiles.length>1 && bg(e.querySelector('.plugin-card--auto-gift'))!==bg(e.querySelector('.pcard:not(.plugin-card--auto-gift)'))
                && tiles.every(t=>{
                    const b=t.querySelector('.pcard__bg'), badge=t.querySelector('.plugin-card__status');
                    return b.clientHeight>0 && getComputedStyle(b,'::after').backgroundImage.includes('cover-sunset.webp')
                        && badge.scrollWidth<=badge.clientWidth+1 && badge.scrollHeight<=badge.clientHeight+1;
                });
        }""")


def check_page(page, view):
    go(page, view)
    current = page.locator(".view.is-active").first
    assert current.get_attribute("data-view") == {
        "automation": "store-tools",
        "authors": "author",
        "plugins": "plugin" if "/" in view else "plugins",
    }.get(view.split("/")[0], view.split("/")[0]), view
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), view
    check_art(current, view)
    assert page.locator(".e7-wallet").count() == 1
    assert not faults, faults[:2]


def run():
    with sync_playwright() as pw:
        b, p = setup(pw)
        try:
            assert p.locator("body.zs2").count() == 1
            assert not p.locator("[data-zs-admin-group]").first.is_visible()
            assert "240" in p.locator(".e7-wallet").inner_text()
            assert p.locator(".e7-jumps button").count() == 8
            assert (
                p.locator("[data-overview-period=week]").get_attribute("aria-pressed")
                == "true"
            )
            assert p.locator("[data-overview-orders]").inner_text() == "32"
            p.locator("[data-overview-period=day]").click()
            assert 0 < int(p.locator("[data-overview-orders]").inner_text()) < 32
            p.locator("[data-overview-period=week]").click()
            # Exercise the existing permission-controlled group without changing the user or fetching admin data.
            p.evaluate("showAdminNavigation(true)")
            assert p.locator("[data-zs-admin-group] [data-admin-nav]").is_visible()
            p.evaluate("showAdminNavigation(false)")
            assert not p.locator("[data-zs-admin-group]").is_visible()
            p.locator(".zs-nav-collapse").click()
            assert p.locator(".sidebar").bounding_box()["width"] < 90
            p.locator(".zs-nav-collapse").click()
            p.locator(".nav__expand[data-zsf-expand=profile]").click()
            assert p.locator("#zs-sub-profile").is_visible()
            p.locator(".nav__expand[data-zsf-expand=profile]").click()
            p.locator(".e7-wallet").click()
            p.wait_for_url("**/#billing/balance")
            go(p, "dashboard")
            p.locator("[data-e7-topup]").click()
            p.wait_for_selector("dialog[open] [data-payment-form]")
            p.keyboard.press("Escape")
            p.wait_for_selector("dialog[open]", state="hidden")
            for route in [
                "orders",
                "messages",
                "lots",
                "automation/warehouse",
                "automation/scenarios",
                "plugins",
                "analytics",
                "events",
            ]:
                go(p, "dashboard")
                p.locator('.e7-jumps [data-zsf-route="' + route + '"]').click()
                p.wait_for_url("**/#" + route.replace("automation/", "store-tools/"))
            print("Shell, balance and shortcuts passed", flush=True)
            author = profile["profile"]["authorId"]
            add(
                "authors/" + author,
                dict(displayName="Автор", bio="Описание", memberSince=date),
            )
            pages = [
                "dashboard",
                "orders",
                "messages",
                "plugins",
                "plugins/zetslay.auto-gift",
                "events",
                "lots",
                "analytics",
                "finance",
                "billing/balance",
                "billing/plans",
                "proxy-shop",
                "profile",
                "support",
                "guide",
                "automation/warehouse",
                "automation/scenarios",
                "connection",
                "telegram",
                "security",
                "documents",
                "billing/licenses",
                "plugins/zetslay.stars-relay",
                "authors/" + author,
            ]
            p.mouse.move(0, 0)  # Keep hover effects out of the comparison gallery.
            for width in [1440, 390, 320, 700, 721, 768, 1024, 1200]:
                p.set_viewport_size(
                    dict(width=width, height=900 if width > 800 else 844)
                )
                for route in pages:
                    check_page(p, route)
                    if width in (1440, 390):
                        photo(
                            p,
                            (
                                "author"
                                if route.startswith("authors/")
                                else route.replace("/", "-")
                            )
                            + "-"
                            + str(width),
                            route == "dashboard",
                        )
                    if route == "dashboard":
                        assert p.locator(".e7-jumps").count() == 1
                        assert p.evaluate("""()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();
      let logo=rect('.overview .cover__emblem'),panel=rect('.overview .zs-cover');
      return logo.x>rect('.e7-welcome strong').right && logo.top>=panel.top && logo.bottom<=panel.bottom}""")
                    if route == "orders" and width == 1440:
                        assert p.locator(".orders-page-table-wrap").evaluate(
                            "e=>e.scrollWidth<=e.clientWidth+1"
                        )
                    if route == "lots":
                        p.wait_for_selector("[data-lot-open]", state="attached")
                        assert p.locator("[data-lot-open]").count() >= 4
                        if width <= 700:
                            assert p.locator(".inventory-table-wrap").first.evaluate(
                                "e=>e.scrollWidth<=e.clientWidth+1"
                            ), width
                    if route == "plugins":
                        assert p.evaluate("""()=>[...document.querySelectorAll('.pcard [data-plugin-page-link]')].every(a=>{
       const b=a.getBoundingClientRect(), i=a.querySelector('svg').getBoundingClientRect();
       return Math.abs(b.x+b.width/2-i.x-i.width/2)<1 && Math.abs(b.y+b.height/2-i.y-i.height/2)<1;
      })""")
                print(width, "passed", flush=True)
            p.set_viewport_size(dict(width=390, height=844))
            go(p, "orders")
            p.locator(".e7-filters").click()
            assert p.locator("[data-orders-sort]").is_visible()
            p.locator("[data-orders-search]").fill("TEST90100")
            assert p.locator("tbody#orders-table-body > tr").count() == 1
            p.locator(".orders-page-order").first.click()
            p.wait_for_selector("dialog.orders-page-dialog[open]")
            photo(p, "order-390")
            p.keyboard.press("Escape")
            p.locator(".orders-page-reset").click()
            assert p.locator("tbody#orders-table-body > tr").count() > 1
            go(p, "lots")
            p.locator("[data-lots-search]").fill("№ 2")
            assert p.locator(".inventory-table tbody tr").count() == 1
            go(p, "messages")
            assert not p.locator(".messages-page-chat").is_visible()
            p.locator("[data-messages-thread]").first.click()
            assert p.locator("[data-messages-back]").is_visible()
            assert not p.locator(".messages-page-sidebar").is_visible()
            photo(p, "chat-390")
            p.locator("[data-messages-back]").click()
            assert p.locator(".messages-page-sidebar").is_visible()
            go(p, "plugins")
            p.locator(".e7-tabs [data-scope=installed]").click()
            assert p.locator(".pcard").count() == 0
            p.locator(".e7-tabs [data-scope=free]").click()
            p.wait_for_selector(".pcard")
            assert p.locator(".pcard").count() == 1
            p.locator(".pcard [data-plugin-page-link]").first.click()
            p.wait_for_url("**/#plugins/zetslay.auto-gift")
            go(p, "plugins")
            p.locator(".e7-tabs [data-scope=all]").click()
            p.locator(".plugin-card--auto-gift .plugin-card__cover > a").click(
                position={"x": 8, "y": 45}
            )
            p.wait_for_url("**/#plugins/zetslay.auto-gift")
            go(p, "dashboard")
            p.locator(".mobile-menu").click()
            assert p.locator(".sidebar.is-open").count() == 1
            photo(p, "sidebar-390")
            p.keyboard.press("Escape")
            assert p.locator(".sidebar.is-open").count() == 0
            # Keep the mock poll and the displayed snapshot in sync even during slow runs.
            stale = (datetime.now(timezone.utc) - timedelta(hours=10)).isoformat()
            content["observedAt"] = stale
            read_data["/api/v1/funpay/content/latest"]["observedAt"] = stale
            p.evaluate(
                """date=>{state.storeContent.observedAt=date;window.ZetSlayDesign07.refresh()}""",
                stale,
            )
            assert p.locator(".overview .e7-sync[data-state=warning]").count() == 1
            photo(p, "delayed-390")
            go(p, "orders")
            p.locator(
                ".view.is-active .cover__actions .e7-sync[data-state=warning]"
            ).wait_for(state="visible")
            check_art(p.locator(".view.is-active").first, "orders")
            p.locator(".view.is-active .e7-sync").click()
            p.wait_for_url("**/#connection")
            p.goto(
                "http://127.0.0.1:8127/app/?design=classic#dashboard",
                wait_until="networkidle",
            )
            p.wait_for_selector(".view.is-active.overview")
            assert not p.locator("body.zs2,.e7-welcome,.e7-wallet").count()
            assert (
                p.locator("[data-overview-period=day]").get_attribute("aria-pressed")
                == "true"
            )
            print("Orders, chat, filters, drawer, stale data and classic passed")
            assert not missing and not faults and not writes, (
                missing,
                faults[:2],
                writes,
            )
            read_data["/api/v1/funpay/connection"] = {"connected": False, "store": None}
            read_data["/api/v1/onboarding"] = {
                "state": "telegram_bot_required",
                "telegram": {"linked": False},
                "activePlan": True,
            }
            p.goto("http://127.0.0.1:8127/app/#dashboard", wait_until="networkidle")
            p.wait_for_selector(".e7-welcome[data-connected=false]")
            assert p.locator("[data-overview-connect]").is_visible()
            assert not p.locator(".e7-actions [data-zsf-route=orders]").is_visible()
            photo(p, "connect-390")
            assert not missing and not faults and not writes, (
                missing,
                faults[:2],
                writes,
            )
            print("Disconnected seller passed")
        finally:
            print(
                "Observed non-GET paths excluding session restore",
                sorted(writes),
                flush=True,
            )
            b.close()


def preview():
    # Routed browser context only. No local server, no user browser profile, no requests sent.
    with sync_playwright() as pw:
        b, p = setup(pw, preview=True)
        try:
            p.evaluate("document.title='ZetSlay · Локальная проверка · Учебные данные'")
            p.wait_for_event("close", timeout=0)
        finally:
            if b.is_connected():
                b.close()


if __name__ == "__main__":
    if "--preview" in sys.argv:
        preview()
    else:
        run()
