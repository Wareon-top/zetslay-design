"""Offline dashboard checks. The stage 07 harness intercepts all requests."""

from pathlib import Path
from datetime import datetime, timedelta, timezone
import os
import runpy

qa = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
widths = [
    (320, 710),
    (360, 800),
    (375, 812),
    (390, 844),
    (430, 932),
    (720, 900),
    (721, 900),
    (768, 1024),
    (1020, 890),
    (1021, 890),
    (1200, 820),
    (1201, 820),
    (1280, 800),
    (1366, 768),
    (1440, 900),
    (1920, 1080),
]
capture = os.environ.get("ZS_HOME_CAPTURE")


def photo(page, name, full=False):
    if capture:
        target = Path(capture)
        target.mkdir(parents=True, exist_ok=True)
        page.mouse.move(1, 1)
        page.screenshot(
            path=target / (name + ".png"),
            full_page=full,
            animations="disabled",
            timeout=20000,
        )


def geometry(root):
    qa["check_art"](root, "dashboard")
    result = root.evaluate("""e=>{
        const buttons = [...e.querySelectorAll('.e7-jumps button')];
        const issues = [];
        const logo=e.querySelector('.cover__emblem').getBoundingClientRect();
        const nodes=e.querySelectorAll('.e7-jumps button,.e7-source,.e7-today,.e7-welcome strong,.overview-stat,.e7-links button,.overview-period-picker,.overview-legend,.overview-revenue');
        for (const n of nodes){
            const r=n.getBoundingClientRect();
            if (!r.width) continue;
            if (n.scrollWidth>n.clientWidth+1 || n.scrollHeight>n.clientHeight+1)
                issues.push([n.className||n.innerText,n.scrollWidth,n.clientWidth,n.scrollHeight,n.clientHeight]);
            if (n.closest('.e7-welcome') && r.right>logo.left && r.bottom>logo.top && r.top<logo.bottom)
                issues.push('emblem crossed by '+n.className);
        }
        const rects = buttons.map(b=>b.getBoundingClientRect());
        const sync=e.querySelectorAll('.e7-sync');
        return {issues, fits:document.documentElement.scrollWidth<=innerWidth+1,
            buttons:rects.length,rows:new Set(rects.map(r=>Math.round(r.top))).size,
            targets:rects.every(r=>r.height>=44 && r.width>=44),
            end:Math.ceil(rects.at(-1).bottom),sync:sync.length,
            art:[...e.querySelectorAll('.e7-links img')].filter(i=>i.naturalWidth&&i.clientWidth>=26).length};
    }""")
    width = root.page.viewport_size["width"]
    assert result["fits"] and result["targets"] and not result["issues"], (
        width,
        result,
    )
    # WebKit's viewport can reserve space for a scrollbar at the breakpoint.
    stacked = root.page.evaluate("matchMedia('(max-width:1020px)').matches")
    assert result["buttons"] == 8 and result["rows"] == (2 if stacked else 4), (
        width,
        result,
    )
    assert result["art"] == 3 and result["sync"] == 1, (width, result)
    return result["end"]


def resize(page, w, h):
    page.set_viewport_size(dict(width=w, height=h))
    page.evaluate("window.scrollTo(0,0)")
    page.wait_for_timeout(160)


def run(p):
    r = p.locator(".view.is-active[data-view=dashboard]")
    source = r.locator(".e7-source .e7-sync")
    assert source.is_visible() and "МСК" in source.inner_text()
    assert (
        r.locator(
            ".e7-links [data-zsf-route=proxy-shop] small[data-state=warning]"
        ).inner_text()
        == "Срок истёк"
    )
    assert r.locator(
        ".e7-links [data-zsf-route=telegram] small[data-state=ok]"
    ).is_visible()
    assert r.evaluate("""e=>{
        const dots=[...e.querySelectorAll('.overview-legend i')].map(i=>getComputedStyle(i).backgroundColor);
        const arcs=[...e.querySelectorAll('.overview-donut circle[stroke]')].map(i=>getComputedStyle(i).stroke);
        return new Set(dots).size===4 && dots.join()==arcs.join()
    }""")
    for w, h in widths:
        resize(p, w, h)
        end = geometry(r)
        if w in (390, 1280, 1366, 1440):
            assert end <= h, (w, h, end)
            print(f"{w} x {h}: last shortcut ends at {end}", flush=True)
        if w in (320, 390, 768, 1280, 1366, 1440):
            photo(p, "after-" + str(w), True)
    print(
        "Hero, status, shortcuts, 3D art and overflow passed at",
        len(widths),
        "widths",
        flush=True,
    )
    resize(p, 1440, 900)
    for period in ["day", "month", "all", "week"]:
        btn = r.locator("[data-overview-period=" + period + "]")
        btn.click()
        assert btn.get_attribute("aria-pressed") == "true"
        assert r.locator("[data-overview-orders]").inner_text().isdigit()
    for mode in ("orders", "days"):
        btn = r.locator("[data-overview-mode=" + mode + "]")
        btn.click()
        assert btn.get_attribute("aria-pressed") == "true"
    table = r.locator(".overview-chart-data")
    table.locator("summary").click()
    assert table.locator("tbody tr").count() > 0
    assert (
        r.locator(".e7-jumps").bounding_box()["height"]
        < r.locator(".overview-revenue").bounding_box()["height"]
    )
    table.locator("summary").click()
    p.evaluate("window.scrollTo(0,0)")
    with p.expect_request("**/api/v1/funpay/content") as request:
        r.locator("[data-overview-refresh]").click()
    assert request.value.method == "GET"
    r.locator("[data-overview-refresh][aria-busy=false]").wait_for()
    resize(p, 390, 844)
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
        btn = r.locator('.e7-jumps [data-zsf-route="' + route + '"]')
        btn.focus()
        p.keyboard.press("Enter")
        p.wait_for_url("**/#" + route.replace("automation/", "store-tools/"))
        qa["go"](p, "dashboard")
    print("Periods, modes, table, GET refresh and 8 keyboard routes passed", flush=True)
    resize(p, 390, 844)
    stale = (datetime.now(timezone.utc) - timedelta(hours=10)).isoformat()

    def sync(stamp):
        qa["content"]["observedAt"] = stamp
        qa["read_data"]["/api/v1/funpay/content/latest"]["observedAt"] = stamp
        p.evaluate(
            """at=>{state.storeContent.observedAt=at;ZetSlayDesign07.snapshot({delayed:false})}""",
            stamp,
        )
        p.wait_for_timeout(200)

    sync(stale)
    warning = r.locator(".zs-cover + .e7-sync[data-state=warning]")
    assert warning.is_visible() and "задерживается" in warning.inner_text()
    assert not source.count()
    photo(p, "delayed")
    warning.click()
    p.wait_for_url("**/#connection")
    qa["go"](p, "dashboard")
    sync(datetime.now(timezone.utc).isoformat())
    assert source.is_visible() and not warning.count()
    p.evaluate("""()=>{profileState.data.profile.displayName='';
        ZetSlayDesign07.refresh()}""")
    geometry(r)
    p.evaluate("""()=>{
        profileState.data.profile.displayName='ПокупательСДлиннымИмен';
        selectedStore().displayName='Магазин'.repeat(30);
        state.storeContent={...state.storeContent,orders:state.storeContent.orders.map((o,i)=>i===1?{...o,currency:'USD'}:o)};
        renderOverview(); ZetSlayDesign07.refresh()
    }""")
    r.locator("[data-overview-currency]").select_option("USD")
    assert "USD" in r.locator("[data-overview-sales-note]").inner_text()
    assert " на " not in r.locator(".e7-today").inner_text()
    for w in [320, 390, 768, 1201, 1440]:
        resize(p, w, 844)
        geometry(r)
    p.evaluate(
        """()=>{state.storeContent={...state.storeContent,orders:[],messages:[]};renderOverview(); ZetSlayDesign07.refresh()}"""
    )
    assert r.locator("[data-overview-orders]").inner_text() == "0"
    assert r.locator(".overview-empty").first.is_visible()
    print(
        "Stale snapshot, recovery, missing name, long names, mixed currencies and empty store passed",
        flush=True,
    )
    qa["read_data"]["/api/v1/funpay/connection"] = {"connected": False, "store": None}
    qa["read_data"]["/api/v1/onboarding"] = {
        "state": "telegram_bot_required",
        "telegram": {"linked": False},
        "activePlan": True,
    }
    p.reload(wait_until="networkidle", timeout=20000)
    r.locator(".e7-welcome[data-connected=false]").wait_for()
    assert r.locator("[data-overview-connect]").is_visible() and not source.is_visible()
    assert r.locator(".learning-checklist").is_visible()
    assert not r.locator(".ws-attention").is_visible()
    for w in [320, 390, 768, 1440]:
        resize(p, w, 844)
        qa["check_art"](r, "dashboard")
        if w == 390:
            photo(p, "new-seller")
    p.evaluate(
        """stamp=>{state.storeContent={...state.storeContent,observedAt:stamp};
        renderOverview(); ZetSlayDesign07.refresh()}""",
        stale,
    )
    assert source.is_visible() and source.get_attribute("data-state") == "warning"
    assert r.locator("[data-overview-notice]").is_visible()
    assert "снова" in r.locator(".e7-welcome strong").inner_text()
    resize(p, 390, 844)
    qa["check_art"](r, "dashboard")
    photo(p, "reconnect")
    qa["read_data"]["/api/v1/events"].update(unread=3, total=3)
    p.reload(wait_until="networkidle", timeout=20000)
    r.locator(".ws-task-grid [data-ws-task=events]").wait_for()
    assert r.locator(".ws-attention").is_visible()
    print(
        "First visit, stored snapshot after disconnection and event tasks passed",
        flush=True,
    )


if __name__ == "__main__":
    with qa["sync_playwright"]() as pw:
        browser, page = qa["setup"](pw)
        page.set_default_timeout(15000)
        try:
            run(page)
            for key in ("faults", "writes", "missing"):
                assert not qa[key], (key, qa[key])
            print("Offline, no writes, no missing resources or JS errors", flush=True)
        finally:
            browser.close()
