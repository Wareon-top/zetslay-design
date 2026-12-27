"""Additional Stage 08 checks. All requests use synthetic local responses."""

import json
import os
from pathlib import Path
import runpy

qa = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
engine = os.environ.get("ZS_QA_BROWSER", "chrome")
out = Path(os.environ["ZS08_OUTPUT"]) if os.environ.get("ZS08_OUTPUT") else None
axe = os.environ.get("ZS_AXE")
results = {"browser": engine, "products": {}, "checks": [], "a11y": {}}


def save():
    if out:
        out.mkdir(exist_ok=True, parents=True)
        (out / f"{engine}-extra.json").write_text(
            json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
        )


def passed(name):
    results["checks"].append(name)
    print(name, flush=True)
    save()


def audit(p, name):
    if not axe:
        return
    if not p.evaluate("!!window.axe"):
        p.add_script_tag(path=axe)
    result = p.evaluate("""async () => {
        const scan=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        const nodes=v=>v.nodes.map(n=>[n.target,n.failureSummary]);
        return {version:axe.version,passed:scan.passes.length,manual:scan.incomplete.map(v=>v.id),
                violations:scan.violations.map(v=>[v.id,v.impact,nodes(v)])};
    }""")
    results["a11y"][name] = result
    if result["violations"]:
        print(name, [(v[0], len(v[2])) for v in result["violations"]], flush=True)
    save()


def shot(p, name):
    if out and engine == "chrome":
        p.screenshot(path=out / "screens" / (name + ".png"), animations="disabled")


def keyboard_modal(p, view, text, modal, name):
    qa["go"](p, view)
    if name == "purchase":
        disclosure = p.locator(".view.is-active .pp-terms:not([open]) > summary")
        if disclosure.count():
            disclosure.focus()
            p.keyboard.press("Enter")
    button = p.locator(".view.is-active button:visible").filter(has_text=text).first
    button.focus()
    p.keyboard.press("Enter")
    dialog = p.locator("dialog[open]" + modal)
    dialog.wait_for(state="visible")
    p.wait_for_timeout(240)
    assert dialog.evaluate("""d=>d.contains(document.activeElement)
        && d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().right<=innerWidth+1"""), (
        name
    )
    if modal == ".payments-dialog":
        assert not dialog.locator("[name=confirmed]").is_checked()
        assert dialog.locator("[name=confirmed]").evaluate("e=>e.required")
    if name == "purchase":
        assert "990" in dialog.locator("[data-payment-total]").inner_text()
    if name == "proxy":
        assert "Продление недоступно" in dialog.inner_text()
    shot(p, name + "-375")
    audit(p, name + "-375")
    p.keyboard.press("Escape")
    dialog.wait_for(state="hidden")
    p.wait_for_timeout(200)
    assert p.evaluate(
        "document.activeElement!==document.body && document.activeElement.getClientRects().length>0"
    ), name
    passed(name + " keyboard, dialog, Escape and focus")


def check_products(p):
    for w in [320, 390, 768, 1440]:
        p.set_viewport_size(dict(width=w, height=844 if w < 800 else 900))
        checked = []
        for item in qa["entries"]:
            view = "plugins/" + item["id"]
            qa["check_page"](p, view)
            root = p.locator(".view.is-active")
            assert root.locator("h1").first.inner_text().strip(), view
            assert root.locator("[data-zsf-product-tab=about]").count() == 1, view
            assert root.locator("[data-zsf-product-tab=reviews]").count() == 1, view
            assert root.locator("[role=tab][aria-selected=true]").count() == 1, view
            assert (
                root.locator(
                    ".pp-card[data-overview] .plugin-page-status:visible"
                ).count()
                == 1
            ), view
            assert root.locator(".pp-gal img").evaluate("""img=>{
                const a=img.getBoundingClientRect(), g=img.parentElement.getBoundingClientRect();
                return a.left>=g.left-1 && a.right<=g.right+1 && a.top>=g.top-1 && a.bottom<=g.bottom+1;
            }"""), (view, w)
            checked.append(item["id"])
        results["products"][w] = checked
        passed(f"{len(checked)} products at {w}px")


def run():
    installed = dict(enabled=True, config=dict(rubMinor=102500))
    next(i for i in qa["entries"] if i["id"] == "zetslay.priority-orders")[
        "installation"
    ] = installed
    qa["add"](
        "plugins/priority-orders/status",
        dict(
            installation=installed,
            history=[
                dict(
                    orderId="TEST1234",
                    currency="RUB",
                    totalMinor=123400,
                    status="sent",
                    pinStatus="failed",
                    detectedAt=qa["date"],
                )
            ],
        ),
    )
    qa["read_data"]["/api/v1/proxy-shop"]["balanceMinor"] = 124000
    with qa["sync_playwright"]() as pw:
        browser, p = qa["setup"](pw)
        results["version"] = browser.version
        try:
            # Simulate the two quote requests locally. The default route denies all mutations.
            quotes = []

            def quote(r):
                assert r.request.method == "POST"
                quotes.append(r.request.url.split("/api/v1/")[-1])
                if "plugin-quote" in r.request.url:
                    return r.fulfill(
                        json={"data": {"totalMinor": 99000, "owned": False}}
                    )
                return r.fulfill(
                    status=503,
                    json={
                        "error": {
                            "code": "UNAVAILABLE",
                            "message": "Расчёт временно недоступен",
                        }
                    },
                )

            p.route("**/api/v1/payments/plugin-quote", quote)
            p.route("**/api/v1/proxy-shop/quote", quote)
            p.set_viewport_size(dict(width=375, height=740))
            trigger = p.locator(".mobile-menu")
            trigger.focus()
            p.keyboard.press("Enter")
            p.wait_for_selector(".sidebar.is-open")
            assert p.evaluate(
                "document.querySelector('.sidebar').contains(document.activeElement)"
            )
            p.keyboard.press("Escape")
            assert trigger.evaluate("b=>document.activeElement===b")
            passed("Mobile drawer, focus and Escape")
            keyboard_modal(p, "profile", "Оформление", ".za-editor", "appearance")
            keyboard_modal(
                p, "billing/balance", "Пополнить баланс", ".payments-dialog", "topup"
            )
            keyboard_modal(
                p,
                "proxy-shop",
                "Выбрать и купить прокси",
                ".ps-purchase-dialog",
                "proxy",
            )
            keyboard_modal(
                p,
                "plugins/zetslay.stars-relay",
                "Купить навсегда с баланса",
                ".payments-dialog",
                "purchase",
            )
            assert set(quotes) == {"payments/plugin-quote", "proxy-shop/quote"}
            results["simulated_quotes"] = quotes
            qa["go"](p, "plugins")
            p.locator(".e7-tabs [data-scope=installed]").click()
            assert p.locator(".pcard").count() == 1
            p.locator(".pcard [data-plugin-page-link]").click()
            p.wait_for_url("**/#plugins/zetslay.priority-orders")
            p.wait_for_selector("[data-zsf-product-tab=about]")
            p.locator("[data-zsf-product-tab=about]").focus()
            for key, tab in [
                ("ArrowRight", "needs"),
                ("End", "reviews"),
                ("ArrowLeft", "settings"),
            ]:
                p.keyboard.press(key)
                assert p.locator("[data-zsf-product-tab=" + tab + "]").evaluate(
                    "e=>e===document.activeElement&&e.getAttribute('aria-selected')==='true'"
                ), tab
            field = p.locator("[data-priority-settings] input[name=rubMinor]")
            assert field.input_value() == "1025.00"
            field.fill("1789,50")
            assert "789,50 RUB" in p.locator(".priority-preview-amount").inner_text()
            assert (
                "Не удалось закрепить"
                in p.locator("[data-priority-panel]").inner_text()
            )
            assert "/api/v1/plugins/priority-orders/status" in qa["endpoints"]
            p.locator("[data-priority-panel]").evaluate(
                "e=>e.scrollIntoView({block:'start'})"
            )
            shot(p, "priority-375")
            audit(p, "priority-375")
            passed(
                "Installed plugin, tab keyboard, thresholds, local preview and journal"
            )
            check_products(p)
            if axe:
                for w in [1440, 390]:
                    p.set_viewport_size(dict(width=w, height=844 if w < 800 else 900))
                    for route in [
                        "dashboard",
                        "orders",
                        "messages",
                        "plugins",
                        "plugins/zetslay.auto-gift",
                        "billing/plans",
                        "billing/balance",
                        "profile",
                        "lots",
                        "events",
                        "proxy-shop",
                        "guide",
                        "support",
                        "analytics",
                        "automation/warehouse",
                        "automation/scenarios",
                        "finance",
                        "connection",
                        "telegram",
                        "security",
                        "documents",
                        "billing/licenses",
                        "plugins/zetslay.stars-relay",
                    ]:
                        qa["go"](p, route)
                        if route == "plugins":
                            p.locator(".e7-tabs [data-scope=all]").click()
                            p.wait_for_timeout(200)
                        audit(p, f"{route}-{w}")
                    print("axe scan", w, flush=True)
            p.route(
                "**/api/v1/payments",
                lambda r: r.fulfill(
                    status=503,
                    json={
                        "error": {
                            "code": "UNAVAILABLE",
                            "message": "Временно недоступно",
                        }
                    },
                ),
            )
            qa["profile"]["profile"]["displayName"] = (
                "Екатерина Александровна Длинная Фамилия"
            )
            p.set_viewport_size(dict(width=320, height=700))
            p.goto(
                "http://127.0.0.1:8127/app/?qa=offline-wallet#dashboard",
                wait_until="networkidle",
            )
            p.wait_for_selector(".e7-wallet strong")
            assert p.locator(".e7-wallet strong").inner_text() == "—"
            qa["check_page"](p, "dashboard")
            shot(p, "wallet-error-320")
            passed("Unavailable balance, long display name, 320px")
            assert not qa["writes"] and not qa["faults"] and not qa["missing"], (
                qa["writes"],
                qa["faults"][:3],
                qa["missing"],
            )
            passed("No unexpected paths, write requests or JS errors")
            assert all(not x["violations"] for x in results["a11y"].values()), (
                "See accessibility output"
            )
        finally:
            save()
            browser.close()


if __name__ == "__main__":
    run()
