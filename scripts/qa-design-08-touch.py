"""Breakpoint and touch checks for the local cabinet, using Chrome touch emulation."""

import json
import os
from pathlib import Path
import runpy

qa = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
widths = [360, 414, 701, 720, 820, 1199, 1280, 1920]
routes = [
    "dashboard",
    "orders",
    "messages",
    "plugins",
    "plugins/zetslay.auto-gift",
    "profile",
    "lots",
    "billing/plans",
    "finance",
    "automation/warehouse",
]
results = {}
out = Path(os.environ["ZS08_OUTPUT"]) if os.environ.get("ZS08_OUTPUT") else None
with qa["sync_playwright"]() as pw:
    with pw.chromium.launch(channel="chrome", headless=True) as b:
        ctx = b.new_context(
            viewport=dict(width=360, height=780),
            has_touch=True,
            locale="ru-RU",
            service_workers="block",
            timezone_id="Europe/Moscow",
            reduced_motion="reduce",
        )
        ctx.route("**/*", qa["intercept"])
        p = ctx.new_page()
        p.on("pageerror", lambda e: qa["faults"].append(str(e)))
        p.set_default_timeout(5000)
        p.goto("http://127.0.0.1:8127/app/#dashboard", wait_until="networkidle")
        agree = p.get_by_role("button", name="Понятно", exact=True)
        if agree.count() and agree.first.is_visible():
            agree.first.tap()
        assert p.evaluate("navigator.maxTouchPoints>0")
        p.locator(".mobile-menu").tap()
        p.locator(".sidebar.is-open .sidebar__close").tap()
        assert not p.locator(".sidebar.is-open").count()
        p.locator(".e7-jumps [data-zsf-route=orders]").tap()
        p.wait_for_url("**/#orders")
        p.locator(".e7-filters").tap()
        assert p.locator("[data-orders-sort]").is_visible()
        p.locator(".orders-page-order").first.tap()
        p.wait_for_selector("dialog.orders-page-dialog[open]")
        p.keyboard.press("Escape")
        qa["go"](p, "plugins")
        p.locator(".e7-tabs [data-scope=free]").tap()
        p.locator(".pcard [data-plugin-page-link]").first.tap()
        p.wait_for_url("**/#plugins/zetslay.auto-gift")
        qa["go"](p, "plugins")
        p.locator(".e7-tabs [data-scope=all]").tap()
        print("Touch drawer, orders and product link passed", flush=True)
        qa["go"](p, "profile")
        p.locator("[data-zs-editor]:visible").first.tap()
        draft = p.locator("[data-profile-form] input[name=displayName]:visible")
        draft.fill("Черновик без сохранения")
        p.evaluate("()=>{renderProfile();window.ZetSlayDesign07.refresh()}")
        p.wait_for_timeout(250)
        assert draft.input_value() == "Черновик без сохранения"
        p.keyboard.press("Escape")
        discard = p.locator("[data-zsf-discard]")
        assert discard.is_visible() and draft.input_value() == "Черновик без сохранения"
        discard.tap()
        assert not draft.is_visible()
        print(
            "Draft after refresh, close guard and explicit discard passed", flush=True
        )
        for width in widths:
            p.set_viewport_size(dict(width=width, height=780 if width < 1000 else 960))
            for route in routes:
                qa["check_page"](p, route)
                assert p.locator(".mobile-menu").is_visible() == (width < 1200), (
                    width,
                    route,
                )
                if (
                    width in (360, 1199, 1920)
                    and route in ("dashboard", "plugins")
                    and out
                ):
                    p.evaluate("window.scrollTo(0,0)")
                    p.screenshot(
                        path=out / "screens" / f"{route}-{width}.png",
                        animations="disabled",
                    )
            results[width] = routes
            print(width, "passed", flush=True)
        assert not qa["faults"] and not qa["writes"] and not qa["missing"], (
            qa["faults"][:2],
            qa["writes"],
            qa["missing"],
        )
        if out:
            (out / "boundaries.json").write_text(
                json.dumps(results, indent=2), encoding="utf8"
            )
