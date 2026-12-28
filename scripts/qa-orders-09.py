"""Offline checks for the Orders view. Reuse 07's read-only, synthetic API fixtures."""

import json
import os
from pathlib import Path
import runpy
import tempfile

q = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
out = Path(os.environ.get("ZS_ORDERS_OUTPUT") or tempfile.mkdtemp())
out.mkdir(parents=True, exist_ok=True)
axe = os.getenv("ZS_AXE")
results = {}


def layout(w, h=844, name=None):
    p.set_viewport_size(dict(width=w, height=h))
    p.mouse.move(1, 1)
    p.wait_for_timeout(240)
    if name:
        p.screenshot(path=out / (name + ".png"), animations="disabled")
    bad = p.evaluate(
        """()=>[...document.querySelectorAll('.e9-orders,.orders-page-tabs,.orders-page-toolbar,.orders-page-table-wrap,.orders-page-controls,.orders-page-date-range,dialog.orders-page-dialog[open]')].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])"""
    )
    assert not bad, (w, bad)
    assert loc("[data-orders-filter]").evaluate_all(
        """els=>els.length===4 && els.every(e=>{let b=e.getBoundingClientRect();return b.width && b.x>=0 && b.right<=innerWidth && e.scrollWidth<=e.clientWidth+1})"""
    ), w
    if name:
        results[name] = loc("#orders-table-body tr").evaluate_all(
            "els=>els.filter(e=>e.getBoundingClientRect().top>=0 && e.getBoundingClientRect().bottom<=innerHeight).length"
        )


def audit(selector):
    if not axe:
        return
    if not p.evaluate("!!window.axe"):
        p.add_script_tag(path=axe)
    violations = p.evaluate(
        """async s=>(await axe.run(document.querySelector(s),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])])""",
        selector,
    )
    assert not violations, violations


with q["sync_playwright"]() as pw:
    b, p = q["setup"](pw)
    p.set_default_timeout(10000)
    loc = p.locator
    q["go"](p, "orders")
    loc(".e9-orders .orders-page-order").first.wait_for()
    for w, h in [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 710)]:
        layout(w, h, "after-" + str(w))
        if w in (1440, 390):
            audit(".e9-orders")
    for w in [360, 375, 430, 600, 660, 700, 701, 820, 850, 851, 920, 1100, 1280, 1920]:
        layout(w)
    layout(390)
    loc(".e7-filters").click()
    assert loc("[data-orders-sort]").is_visible()
    layout(390, name="after-filters")
    layout(320, 710, "small-filters")
    layout(390)
    loc(".e7-filters").click()
    loc(".orders-page-buyer-cell").first.click()
    dialog = loc("dialog[open][data-order-dialog]")
    dialog.wait_for()
    layout(390, name="after-detail")
    audit("dialog.orders-page-dialog[open]")
    layout(1440, 900, "after-wide-detail")
    layout(320, 710, "small-detail")
    assert loc('[data-order-shift="-1"]').get_attribute("aria-disabled") == "true"
    p.evaluate(
        "Object.defineProperty(navigator,'clipboard',{value:{writeText:async id=>{window.testCopied=id}},configurable:true})"
    )
    loc(".e9-copy").click()
    assert p.evaluate("window.testCopied===ordersPageState.detailId")
    assert loc(".e9-copy-result").inner_text() == "Скопировано"
    p.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error()}}")
    loc(".e9-copy").click()
    assert "вручную" in loc(".e9-copy-result").inner_text()
    for _ in range(10):
        loc('[data-order-shift="1"]').click()
    assert loc("[data-order-position]").inner_text() == "11 из 32"
    assert not loc(".e9-copy-result").inner_text()
    expected = p.evaluate("ordersPageState.detailId")
    p.keyboard.press("Escape")
    dialog.wait_for(state="hidden")
    p.wait_for_function(
        "id=>document.activeElement.dataset.orderOpen===id", arg=expected
    )
    loc('[data-orders-page="prev"]').click()
    assert p.evaluate("ordersPageState.page===1")
    layout(390)
    loc("[data-orders-filter=refunded]").click()
    assert 0 < loc(".orders-page-order").count() < 10
    loc(".orders-page-reset").click()
    period = loc("[data-orders-period-select]")
    assert period.locator("option").count() == 9
    period.select_option("custom")
    assert loc(".orders-date-prompt").is_visible()
    layout(320, 710, "small-custom")
    today = p.evaluate("orderDayKey(Date.now())")
    loc("[data-orders-from]").fill(today)
    loc("[data-orders-to]").fill(today)
    # Do not blur the end date. WebKit fires change later than input.
    assert loc(".orders-page-order").count() > 0
    layout(390, name="date-range")
    audit(".e9-orders")
    loc(".orders-page-reset").click()
    assert period.input_value() == "all"
    search = loc("[data-orders-search]")
    search.fill("TEST99999")
    assert not loc(".orders-page-order").count()
    layout(390, name="empty")
    search.fill("TEST90100")
    assert loc(".orders-page-order").count() == 1
    loc(".orders-page-order").first.click()
    assert not loc("[data-order-position]").is_visible()
    loc("[data-order-close]").first.click()
    loc(".orders-page-reset").click()
    p.evaluate(
        """()=>{Object.assign(state.storeContent.orders[0],{buyer:'@'+ 'User'.repeat(20),product:'НовыйТовар'.repeat(40),totalMinor:123456788900,id:'X'.repeat(75)});renderOrderWorkspace()}"""
    )
    assert loc("tr.orders-wide-amount").count() == 1
    layout(768, 1024, "stressD")
    layout(320, 710, "stress")
    loc(".orders-page-order").first.click()
    layout(320, 710, "stress-detail")
    assert not q["missing"] and not q["faults"] and not q["writes"], (
        q["missing"],
        q["faults"],
        q["writes"],
    )
    print("OK", json.dumps(results), "axe", bool(axe), flush=True)
    b.close()
