"""Stage 09 catalogue checks. All requests use the local read-only fixtures from stage 07."""

import json
import os
from pathlib import Path
import runpy
import sys

qa = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
engine = os.getenv("ZS_QA_BROWSER", "chrome")
capture = os.getenv("ZS09_OUTPUT")
descriptions = os.getenv("ZS09_DESCRIPTIONS")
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
    if pid == "zetslay.lot-cloner":
        item["installation"] = dict(enabled=False, config={})
    if pid == "zetslay.stars-relay" and "--preview" not in sys.argv:
        item["category"] = "sales"
        item["description"] += "\n\nТестовая строка поиска в полном описании."


def shot(p, name):
    if capture:
        folder = Path(capture) / engine
        folder.mkdir(parents=True, exist_ok=True)
        p.mouse.move(1, 1)
        p.wait_for_timeout(145)
        p.screenshot(path=folder / (name + ".png"), animations="disabled")


# Check actual painted cards. Inspecting only the host array misses reordering by the cabinet.
GEOMETRY = """root=>{
const problems=[];
const box=e=>e.getBoundingClientRect();
const visible=e=>e && box(e).width>0;
const overlap=(a,b)=>a.right>b.left+1 && b.right>a.left+1 && a.bottom>b.top+1 && b.bottom>a.top+1;
for(const el of root.querySelectorAll('.e7-tabs, .catalog-search, .pcard__name, .pcard__desc[data-short], .pcard__foot, .pcard__price, .plugin-card__access-note, .plugin-card__status, [data-access-note]')){
 if(visible(el) && (el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1))
  problems.push([el.className,el.textContent.slice(0,30),el.clientHeight,el.scrollHeight,el.clientWidth,el.scrollWidth]);
}
for(const card of root.querySelectorAll('.pcard')){
 const parts=['.pcard__icon','.pcard__name','.pcard__desc','.plugin-card__access-note','[data-access-note]','.pcard__foot','[data-plugin-page-link]','.plugin-rarity'];
 const arrow=box(card.querySelector('[data-plugin-page-link]')), svg=box(card.querySelector('[data-plugin-page-link] svg'));
 if(Math.abs((arrow.left+arrow.right-svg.left-svg.right)/2)>0.9 ||
    Math.abs((arrow.top+arrow.bottom-svg.top-svg.bottom)/2)>0.9) problems.push(['arrow',card.dataset.zsPlugin]);
 for(const [index,selector] of parts.entries()){
  const a=card.querySelector(selector);
  if(!visible(a))continue;
  for(const s of parts.slice(index+1)){
   const b=card.querySelector(s);
   if(visible(b)&&overlap(box(a),box(b)))problems.push([card.dataset.zsPlugin,selector,s]);
  }
 }
}
return problems;
}"""


def geometry(p):
    root = p.locator(".view.is-active[data-view=plugins]")
    p.evaluate("document.fonts.ready.then(()=>true)")
    p.wait_for_timeout(95)
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (
        p.viewport_size
    )
    problems = root.evaluate(GEOMETRY)
    assert not problems, (p.viewport_size, problems[:5])


def check(p):
    cards = p.locator(".pcard")
    tabs = p.locator(".e7-tabs")
    search = p.locator("[data-plugin-search]")
    cat = p.locator("[data-plugin-category]")
    sort = p.locator("[data-plugin-sort]")
    reset = p.locator(".e9-results [data-reset-plugins]")

    def names():
        return cards.evaluate_all("cards=>cards.map(c=>c.dataset.zsPlugin)")

    def scope(key):
        tabs.locator("[data-scope=" + key + "]").click()
        p.wait_for_timeout(140)

    def refresh():
        p.wait_for_selector(".pcard")
        p.wait_for_timeout(120)

    refresh()
    assert cards.count() == 18 and p.locator(".cgroup").count() == 4
    assert p.locator(".pcard__desc[data-short]").count() == 18
    assert tabs.evaluate(
        "e=>[...e.querySelectorAll('button')].map(b=>b.lastElementChild.textContent)"
    ) == ["18", "2", "1"]
    assert not p.locator("[data-plugin-admin-controls]").is_visible()
    assert not p.locator(".pcard .plugin-card__navigation button:visible").count()
    p.locator(".pcard__icon,.cgroup__head img").evaluate_all(
        "imgs=>Promise.all(imgs.map(i=>{i.loading='eager';return i.decode()}))"
    )
    assert p.locator(".pcard__icon").count() == 18
    widths = [
        320,
        350,
        360,
        375,
        380,
        390,
        412,
        480,
        620,
        759,
        768,
        900,
        1024,
        1200,
        1261,
        1280,
        1440,
        1920,
    ]
    for w in widths:
        p.set_viewport_size(dict(width=w, height=844 if w < 760 else 900))
        geometry(p)
        qa["check_art"](p.locator(".view.is-active[data-view=plugins]"), "plugins")
        if w in (320, 390, 768, 1440):
            shot(p, "catalog-" + str(w))
    print("All 18 cards, 4 sections, artwork, layout and arrows", widths, flush=True)
    p.set_viewport_size(dict(width=390, height=844))
    scope("installed")
    assert set(names()) == {"zetslay.priority-orders", "zetslay.lot-cloner"}
    assert set(
        p.locator(".pcard .plugin-card__status:visible").all_text_contents()
    ) == {"Включён", "На паузе"}
    geometry(p)
    shot(p, "installed")
    # Expiry must override the green badge without changing the saved installation.
    active = p.locator('[data-zs-plugin="zetslay.priority-orders"]')
    p.evaluate("()=>{authState.workspace.plan.active=false;subscriptionApply()}")
    active.locator("[data-suspended]").wait_for()
    assert (
        "Приостановлен" in active.inner_text() and "Включён" not in active.inner_text()
    )
    assert "Приостановлен" in active.locator(".plugin-card__cover a").get_attribute(
        "aria-label"
    )
    geometry(p)
    p.evaluate("()=>{authState.workspace.plan.active=true;subscriptionApply()}")
    active.locator("[data-suspended]").wait_for(state="detached")
    assert (
        "Включён" in active.inner_text()
        and not active.locator("[data-access-note]").count()
    )
    print("Suspension and access recovery without reinstall OK", flush=True)
    scope("free")
    assert names() == ["zetslay.auto-gift"]
    geometry(p)
    assert "Старт" in cards.inner_text()
    scope("all")
    for group, n in [
        ("currency", 3),
        ("tools", 6),
        ("reviews", 5),
        ("rent", 4),
        ("sales", 1),
    ]:
        cat.select_option("group:" + group if group != "sales" else group)
        refresh()
        assert len(names()) == n, (group, names())
        geometry(p)
    reset.click()
    assert search.evaluate("e=>e===document.activeElement")
    for term in ["auto gift", "AUTOGIFT", "auto-gift", "подарки в telegram"]:
        search.fill(term)
        refresh()
        assert "zetslay.auto-gift" in names(), term
    search.fill("тестовая строка поиска")
    refresh()
    assert names() == ["zetslay.stars-relay"]
    search.fill("неттакогоплагина")
    p.wait_for_selector("#plugin-grid .content-empty")
    assert not cards.count()
    shot(p, "empty")
    p.locator("#plugin-grid [data-reset-plugins]").click()
    refresh()
    assert len(names()) == 18 and not search.input_value()
    # Ensure explicit sorts survive the final grouping / rendering pass and a rerender.
    for order in [
        "name-asc",
        "name-desc",
        "rarity-asc",
        "rarity-desc",
        "price-asc",
        "price-desc",
        "installed",
        "active",
    ]:
        sort.select_option(order)
        refresh()
        assert names() == p.evaluate(
            "filterPluginCatalog(state.plugins,state.pluginFilter).map(p=>p.id)"
        ), order
        assert p.locator(".e9-sorted").count() == 1
    assert names()[0] == "zetslay.priority-orders"
    cat.select_option("group:tools")
    scope("installed")
    search.fill("lotcloner")
    refresh()
    assert names() == ["zetslay.lot-cloner"]
    geometry(p)
    p.evaluate("renderPlugins()")
    refresh()
    assert names() == ["zetslay.lot-cloner"]
    assert tabs.count() == 1 and cat.locator("optgroup").count() == 2
    reset.click()
    refresh()
    assert names()[0] == "zetslay.auto-gift"
    cat.select_option("group:currency")
    refresh()
    cover = p.locator(".pcard .plugin-card__cover > a")
    cover.first.focus()
    p.keyboard.press("Tab")
    assert cover.nth(1).evaluate("e=>e===document.activeElement")
    cover.first.focus()
    p.keyboard.press("Enter")
    p.wait_for_url("**/#plugins/zetslay.auto-gift")
    p.wait_for_selector(".pp-card")
    p.locator(".plugin-page-back").first.click()
    p.wait_for_url("**/#plugins")
    refresh()
    assert len(names()) == 3 and cat.input_value() == "group:currency"
    reset.click()
    refresh()
    print("Scopes, filters, full text, sort, reset, keyboard and back OK", flush=True)
    p.evaluate(
        "()=>{state.plugins.forEach(p=>{p.installed=false;p.active=false});renderPlugins()}"
    )
    scope("installed")
    assert "Установленных плагинов пока нет" in p.locator("#plugin-grid").inner_text()
    p.locator("#plugin-grid [data-reset-plugins]").click()
    refresh()
    p.evaluate("()=>pluginCatalogFailed(new Error('QA'))")
    p.wait_for_selector(".zs-catalog-error")
    assert (
        not cards.count() and p.locator("[data-plugin-page-retry]:visible").count() == 1
    )
    p.evaluate("()=>{pluginCatalogLoaded();renderPlugins()}")
    refresh()
    assert len(names()) == 18 and not p.locator(".zs-catalog-error").count()
    assert not qa["faults"] and not qa["missing"] and not qa["writes"], (
        qa["faults"],
        qa["missing"],
        qa["writes"],
    )
    print("Empty installed, failure, recovery, offline and no writes OK", flush=True)


if __name__ == "__main__":
    with qa["sync_playwright"]() as pw:
        preview = "--preview" in sys.argv
        b, p = qa["setup"](pw, preview=preview)
        try:
            qa["go"](p, "plugins")
            if preview:
                p.evaluate("document.title='ZetSlay · Каталог · Учебные данные'")
                p.wait_for_event("close", timeout=0)
            else:
                check(p)
        finally:
            if b.is_connected():
                b.close()
