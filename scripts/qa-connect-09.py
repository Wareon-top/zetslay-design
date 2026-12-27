"""Visual and functional QA for the local FunPay wizard and proxy checkout.
Uses the isolated stage 07 fixtures. Only a synthetic quote may be requested.
"""

from pathlib import Path
import runpy, os, json, tempfile

q = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
out = Path(
    os.environ.get("ZS_CONNECT_OUTPUT") or tempfile.mkdtemp(prefix="zs-connect-")
)
out.mkdir(parents=True, exist_ok=True)
axe = os.getenv("ZS_AXE")
stats = []


def check(selector, label):
    rect = p.locator(selector).evaluate("""e=>{
       const {left,right,top,bottom}=e.getBoundingClientRect();
       const scroll=e.querySelector('.connect-modal__body')||e;
       return {left,right,top,bottom,width:innerWidth,height:innerHeight,
         overflow:Math.max(scroll.scrollWidth-scroll.clientWidth,e.scrollWidth-e.clientWidth),
         vertical:scroll.scrollHeight-scroll.clientHeight}
    }""")
    stats.append(dict(label=label, **rect))
    assert (
        rect["left"] >= -1
        and rect["right"] <= rect["width"] + 1
        and rect["overflow"] <= 1
    ), stats[-1]
    assert rect["top"] >= -1 and rect["bottom"] <= rect["height"] + 1, stats[-1]


def scan(selector):
    if not axe:
        return
    if not p.evaluate("!!window.axe"):
        p.add_script_tag(path=axe)
    issues = p.evaluate(
        """async s=>(await axe.run(document.querySelector(s),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary])])""",
        selector,
    )
    print(selector, issues, flush=True)
    stats.append(dict(axe=selector, violations=issues))


def quote(route):
    req = route.request.post_data_json
    assert route.request.method == "POST"
    route.fulfill(
        json={
            "data": {
                "balanceMinor": balance,
                "quote": {
                    "id": "qa",
                    "kind": req["kind"],
                    "country": "KZ",
                    "termDays": req["months"] * 30,
                    "totalMinor": 5000 * req["months"],
                    "expiresAt": "2027-01-03T08:30:00Z",
                    "currency": "RUB",
                },
                "publication": {"version": "qa", "hash": "qa"},
            }
        }
    )


with q["sync_playwright"]() as pw:
    b, p = q["setup"](pw)
    p.set_default_timeout(10000)

    def go(view):
        q["go"](p, view)

    def size(w, h):
        p.set_viewport_size(dict(width=w, height=h))
        p.mouse.move(1, 1)
        p.wait_for_timeout(300)

    def shot(label, w=1280, h=820):
        size(w, h)
        p.screenshot(path=out / (label + ".png"), animations="disabled")

    sizes = [(320, 568), (390, 844), (568, 320), (768, 1024), (1280, 820)]
    ps = ".ps-purchase-dialog[open]"
    cw = ".connect-modal.is-open"
    go("connection")
    shot("after-link")
    go("proxy-shop")
    shot("after-shop")

    def buy():
        p.locator("[data-zs-proxy-buy]").click()
        p.locator(ps).wait_for()

    buy()
    p.locator(ps + " .mp-error").wait_for()
    shot("after-buy")
    shot("after-buy390", 390, 844)
    p.keyboard.press("Escape")
    assert q["writes"] == {"/api/v1/proxy-shop/quote"}, q["writes"]
    q["writes"].clear()
    balance = 124000
    p.route("**/api/v1/proxy-shop/quote", quote)
    buy()
    p.locator(".ps-quote").wait_for()
    shot("after-quote")
    shot("after-quote390", 390, 844)
    scan(ps)
    for w, h in sizes:
        size(w, h)
        check(ps, "quote")
        if w == 390:
            assert stats[-1]["vertical"] == 0, stats[-1]
    p.locator(".ps-consent input").check()
    balance = 0
    p.locator(".ps-fields select[name=months]").select_option("3")
    p.locator(".ps-quote [data-ps-topup]").wait_for()
    assert p.locator(".ps-quote [type=submit]").is_disabled()
    assert not p.locator(".ps-consent input").is_checked()
    assert "150" in p.locator(".ps-quote").inner_text()
    shot("shortfall", 390, 844)
    scan(ps)
    p.keyboard.press("Escape")
    q["read_data"]["/api/v1/managed-proxy"]["current"].update(
        expired=False, expiresAt="2027-01-10", remainingDays=14
    )
    p.reload(wait_until="networkidle")
    balance = 124000
    go("proxy-shop")
    shot("active-shop", 390, 844)
    p.locator(".view.is-active .mp-card [data-proxy-open]").first.click()
    p.locator(".ps-quote").wait_for()
    assert p.locator(".ps-fields [name=resourceId]").is_visible()
    shot("renew", 390, 844)
    p.locator("[data-ps-kind=replace]").click()
    p.locator(".ps-quote").wait_for()
    assert p.locator(".ps-fields [name=nodeId]").is_visible()
    p.keyboard.press("Escape")
    q["read_data"]["/api/v1/managed-proxy"]["current"].update(
        expired=True, expiresAt="2020-01-01"
    )
    q["read_data"]["/api/v1/funpay/connection"] = {"connected": False, "store": None}
    q["read_data"]["/api/v1/onboarding"] = {
        "state": "telegram_bot_required",
        "telegram": {"linked": False},
        "activePlan": True,
    }
    go("dashboard")
    p.reload(wait_until="networkidle")
    p.locator("[data-overview-connect]").click()
    shot("after-wiz")
    shot("after-wiz390", 390, 844)
    scan(cw)
    for w, h in sizes:
        size(w, h)
        check(cw, "bot")

    q["read_data"]["/api/v1/onboarding"] = dict(
        state="proxy_required",
        activePlan=True,
        telegram=dict(linked=True, botConfigured=True),
        funPay=dict(credentialConfigured=True),
    )

    def wizard(n):
        p.evaluate(
            """n=>{state.onboarding={state:'proxy_required',activePlan:true,telegram:{linked:true,botConfigured:true},funPay:{credentialConfigured:true}}; connectionStep=n;renderConnectionWizard()}""",
            n,
        )
        p.wait_for_timeout(250)

    wizard(3)
    shot("after-step390", 390, 844)

    shot("after-step")
    scan(cw)
    for w, h in sizes:
        size(w, h)
        check(cw, "managed")
    size(390, 844)
    p.locator(cw + " [data-proxy-open]").click()
    p.locator(".ps-quote").wait_for()
    p.keyboard.press("Escape")
    p.locator(cw + " .mp-source").wait_for()
    p.locator(cw + " [data-mp-source]:not([aria-pressed=true])").click()
    shot("own", 390, 844)
    scan(cw)
    check(cw, "own")
    p.keyboard.press("Escape")
    p.locator(cw).wait_for(state="hidden")
    assert not q["faults"] and not q["missing"] and not q["writes"], (
        q["faults"],
        q["missing"],
        q["writes"],
    )
    b.close()
(out / "results.json").write_text(
    json.dumps(stats, ensure_ascii=False, indent=2), "utf8"
)
assert not any(row.get("violations") for row in stats)
print("Passed", len(stats), "checks", out)
