"""Offline checks for plugin details. No network passthrough or payment confirmation."""

import json
import os
from pathlib import Path
import re
import runpy
import sys

qa = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
engine = os.environ.get("ZS_QA_BROWSER", "chrome")
capture = os.environ.get("ZS09_OUTPUT")
descriptions = os.environ.get("ZS09_DESCRIPTIONS")
guides = json.loads(Path(descriptions).read_text("utf8")) if descriptions else {}
for item in qa["entries"]:
    pid = item["id"]
    if pid in guides:
        item["description"] = guides[pid]
    if pid == "zetslay.priority-orders":
        item["installation"] = dict(enabled=True, config=dict(rubMinor=102500))
        qa["add"](
            "plugins/priority-orders/status",
            dict(installation=item["installation"], history=[]),
        )
    if pid == "zetslay.stars-relay" and pid not in guides:
        item["description"] += (
            "\n\n## Как работает\nВвод получателя и проверка заказа.\n\n## Первый запуск\n1. Проверьте кошелёк.\n2. Задайте лимиты."
        )


def visit(p, short):
    qa["go"](p, "plugins/zetslay." + short)
    p.wait_for_selector(".pp-card[data-overview] .pp-access")
    p.evaluate("window.scrollTo(0,0)")


def shot(p, name):
    if capture:
        out = Path(capture) / engine
        out.mkdir(parents=True, exist_ok=True)
        p.mouse.move(1, 1)
        p.wait_for_timeout(120)
        p.screenshot(path=out / (name + ".png"), animations="disabled")


def access(p, plan, owned=False):
    p.evaluate(
        """([id,owned])=>{
        Object.assign(authState.workspace.plan,{active:!!id,id});
        authState.workspace.pluginLicenses=owned?['zetslay.stars-relay']:[];
        subscriptionApply();
    }""",
        [plan, owned],
    )
    p.wait_for_timeout(180)


def check_native_settings(p):
    # Emulate only the two installation operations. The context blocks all real writes.
    calls = []
    plugins = {
        "confirm-reminder": "[data-reminder-panel]",
        "review-reminder": "[data-review-panel]",
        "gemini-links": "[data-gemini-panel]",
    }

    def install(route):
        plugin_id, operation = route.request.url.split("/")[-2:]
        assert route.request.method == "POST"
        item = next(i for i in qa["entries"] if i["id"] == plugin_id)
        item["installation"] = dict(enabled=operation == "enable", config={})
        calls.append((plugin_id, operation))
        route.fulfill(json={"data": {"installation": item["installation"]}})

    paths = re.compile(
        r"/api/v1/plugins/zetslay\.(confirm-reminder|review-reminder|gemini-links)/(install|enable)$"
    )
    p.route(paths, install)
    for short, panel in plugins.items():
        qa["add"](
            "plugins/" + short + "/status",
            dict(tasks=[], products=[], mappings=[], mode="paused"),
        )
        visit(p, short)
        pid = "zetslay." + short
        p.locator(".pp-card [data-plugin-id]").click()
        p.wait_for_selector(".pp-card .plugin-page-tags .plugin-page-status--green")
        assert calls == [(pid, "install"), (pid, "enable")], (short, calls)
        calls.clear()
        shortcut = p.locator(
            ".pp-card :is(.plugin-page-settings, .pp-settings, [data-gm-open])"
        )
        assert shortcut.count() == 1
        shot(p, short)
        shortcut.click()
        assert p.locator("[data-zsf-product-tab=settings][aria-selected=true]").count()
        assert p.locator(panel).is_visible()
        assert p.locator(panel).evaluate("e=>e.contains(document.activeElement)")
        if short != "gemini-links":
            assert p.evaluate("document.activeElement.matches('select,input,textarea')")
        assert p.evaluate("location.hash") == "#plugins/" + pid
    p.unroute(paths, install)
    print("Mocked installation, enable and native settings shortcuts OK", flush=True)


def check(p):
    install = p.locator(".pp-card [data-plugin-id]")
    terms = p.locator(".pp-terms")
    plans = p.locator(".pp-plans")
    heading = p.locator(".plugin-page-tags .plugin-page-status")
    box = p.locator(".pp-access")
    for w, h in [(390, 844), (1440, 900), (320, 640), (768, 1024), (900, 800)]:
        p.set_viewport_size(dict(width=w, height=h))
        for short in ["stars-relay", "auto-gift"]:
            visit(p, short)
            assert (
                install.is_enabled() and install.is_visible() and not plans.is_visible()
            )
            assert p.locator(".pp-card .plugin-page-status:visible").count() == 1
            assert not terms.evaluate("e=>e.open")
            assert (
                install.bounding_box()["y"] + install.bounding_box()["height"] <= h
            ), (short, w, install.bounding_box())
            print(short, w, round(install.bounding_box()["y"]), flush=True)
            assert p.locator(".pp-stage").evaluate("""e=>{
                const gal=e.querySelector('.pp-gal'),art=gal.querySelector('img');
                const a=art.getBoundingClientRect(),g=gal.getBoundingClientRect();
                return getComputedStyle(e,'::before').backgroundImage.includes('cover-sunset.webp')
                    && getComputedStyle(gal).backgroundImage.includes('cover-sunset.webp')
                    && art.naturalWidth>0 && a.width>100 && a.height>100
                    && a.left>=g.left-1 && a.right<=g.right+1 && a.top>=g.top-1 && a.bottom<=g.bottom+1
                    && document.documentElement.scrollWidth<=innerWidth+1;
            }"""), (short, w)
            if short == "auto-gift":
                assert not terms.locator("[data-plugin-buy]").count()
                assert "Бесплатно" in box.inner_text()
            else:
                assert "Максимум" in box.inner_text()
            shot(p, short + "-" + str(w))
            terms.locator("summary").focus()
            p.keyboard.press("Enter")
            assert terms.evaluate("e=>e.open")
            assert terms.evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (short, w)
            assert terms.locator("a:visible").count()
            p.evaluate("ZSCabinetFidelity.refresh()")
            assert terms.evaluate("e=>e.open")
            p.keyboard.press("Enter")
        visit(p, "stars-relay")
        p.locator(".zs-product-tabs").evaluate("e=>e.scrollIntoView({block:'start'})")
        shot(p, "reading-" + str(w))
        # With a non-overlay scrollbar the media width can differ from the viewport setting.
        compact = p.evaluate("matchMedia('(max-width: 899px)').matches")
        assert p.locator(".pp-card").evaluate(
            "e=>getComputedStyle(e).gridTemplateColumns.split(' ').length"
        ) == (1 if compact else 2), (engine, w)
        assert p.locator(".pp-index").count() == int(compact)
        if compact:
            p.locator(".pp-index > summary").click()
            shot(p, "contents-" + str(w))
        toc = p.locator(".plugin-detail-toc")
        link = toc.locator("a").nth(1)
        target = link.get_attribute("data-plugin-detail-jump")
        link.click()
        assert p.evaluate("document.activeElement.id") == target
        assert p.evaluate("location.hash") == "#plugins/zetslay.stars-relay"
        for tab in ["needs", "reviews", "about"]:
            p.locator("[data-zsf-product-tab=" + tab + "]").click()
            assert toc.is_visible() == (tab == "about")
        assert p.locator(".plugin-detail-toc").count() == 1
    print("Covers, actions, terms, contents and tabs OK", flush=True)
    p.set_viewport_size(dict(width=390, height=844))
    visit(p, "stars-relay")
    access(p, "start")
    assert plans.is_visible() and install.is_disabled() and not install.is_visible()
    assert terms.locator("[data-plugin-buy]").count() == 1
    shot(p, "locked")
    access(p, "start", True)
    assert (
        install.is_enabled() and install.is_visible() and "лицензия" in box.inner_text()
    )
    assert not install.get_attribute("title")
    assert not terms.locator("[data-plugin-buy]").count()
    shot(p, "owned")
    for bad in ["trial_3d", None]:
        access(p, bad, True)
        assert (
            not install.is_visible()
            and plans.is_visible()
            and "куплена" in box.inner_text()
        )
    access(p, "maximum")
    assert (
        not plans.is_visible()
        and install.is_enabled()
        and terms.locator("[data-plugin-buy]").count() == 1
    )
    p.evaluate(
        """()=>{Object.assign(pluginPageState,{actionError:'Ошибка тестовой установки',actionErrorId:'zetslay.stars-relay'});renderPluginPage()}"""
    )
    p.wait_for_selector(".pp-card .plugin-page-action-error:visible")
    assert not terms.evaluate("e=>e.open")
    visit(p, "priority-orders")
    assert heading.inner_text() == "Включён"
    for width in [320, 375, 390]:
        p.set_viewport_size(dict(width=width, height=844))
        assert p.locator(".zs-product-tabs").evaluate("""e=>
            e.scrollWidth<=e.clientWidth+1 && [...e.children].every(t=>t.clientWidth>=t.scrollWidth-1)
        """), (engine, width)
    shot(p, "active")
    p.locator(".pp-settings").click()
    assert p.locator("[data-zsf-product-tab=settings]").evaluate(
        "e=>e===document.activeElement && e.getAttribute('aria-selected')==='true'"
    )
    assert p.locator(".plugin-page-main [data-zsf-pane=settings]:visible").count()
    shot(p, "settings")
    access(p, None)
    assert (
        install.is_visible()
        and install.is_enabled()
        and "Отключить" in install.inner_text()
    )
    assert heading.inner_text() == "Приостановлен"
    access(p, "maximum")
    assert heading.inner_text() == "Включён"
    p.evaluate(
        """()=>{Object.assign(state.plugins.find(p=>p.id==='zetslay.priority-orders'),{active:false,installed:true});renderPluginPage()}"""
    )
    p.wait_for_selector(".pp-card .plugin-page-tags .plugin-page-status--blue")
    assert install.inner_text().strip() == "Включить плагин"
    assert not p.locator(".pp-settings").is_visible()
    p.evaluate("window.scrollTo(0,0)")
    shot(p, "paused")
    print("Access, licence, errors, pause, active and settings OK", flush=True)
    check_native_settings(p)
    assert not qa["writes"] and not qa["missing"] and not qa["faults"], (
        qa["writes"],
        qa["missing"],
        qa["faults"],
    )


if __name__ == "__main__":
    with qa["sync_playwright"]() as pw:
        preview = "--preview" in sys.argv
        b, p = qa["setup"](pw, preview=preview)
        try:
            if preview:
                visit(p, "stars-relay")
                p.evaluate("document.title='ZetSlay · Плагины · Учебные данные'")
                p.wait_for_event("close", timeout=0)
            else:
                check(p)
        finally:
            if b.is_connected():
                b.close()
