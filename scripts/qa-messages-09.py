"""Exercise the FunPay inbox with intercepted API calls and synthetic buyers only."""

import tempfile
import os, runpy
from pathlib import Path
from datetime import timedelta

q = runpy.run_path(str(Path(__file__).with_name("qa-design-07.py")))
out = Path(os.environ.get("ZS_MESSAGES_OUTPUT") or tempfile.mkdtemp())
out.mkdir(exist_ok=True, parents=True)
q["msgs"].clear()


def add(index, buyer, minutes, rows):
    for j, (sender, text) in enumerate(rows):
        q["msgs"].append(
            dict(
                threadId=str(51720 + index),
                id=str(170000 - minutes * 20 + j),
                buyer=buyer,
                sender=sender,
                text=text,
                createdAt=(
                    q["now"] - timedelta(minutes=minutes + len(rows) - 1 - j)
                ).isoformat(),
            )
        )


add(
    1,
    "VioletFox",
    2,
    [
        ("buyer", "Здравствуйте! Хочу купить 100 звёзд Telegram."),
        ("seller", "Здравствуйте! Укажите имя получателя в чате после оплаты."),
        ("system", "Покупатель оплатил заказ #TEST90100"),
        ("buyer", "Заказ оплатил. Когда придут звёзды?"),
    ],
)
add(
    2,
    "NeonSky",
    7,
    [("buyer", "Всё пришло, спасибо!"), ("seller", "Спасибо за покупку!")],
)
add(3, "Александр", 19, [("buyer", "Можно отправить подарок другу?")])
add(4, "mintplayer", 44, [("seller", "Да, цена указана за весь набор.")])
add(5, "LittleBear", 68, [("buyer", "Есть ещё в наличии?")])
add(6, "Лиза", 122, [("buyer", "Получила, спасибо!")])
add(7, "pixelstory", 1530, [("seller", "Уже отправили, проверьте, пожалуйста.")])
add(8, "wave_08", 1720, [("buyer", "Когда появится новый набор?")])
q["read_data"]["/api/v1/funpay/message-operations"]["sendEnabled"] = True
for i in range(1, 9):
    q["read_data"]["/api/v1/funpay/threads/" + str(51720 + i)] = dict(
        messages=[], observedAt=q["date"]
    )

axe = os.getenv("ZS_AXE")


def audit():
    if not axe:
        return
    if not p.evaluate("!!window.axe"):
        p.add_script_tag(path=axe)
    violations = p.evaluate(
        """async ()=>(await axe.run(document.querySelector('.e9-messages'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])])"""
    )
    if violations:
        print(violations, flush=True)
    issues.extend(violations)


def check(w, h=844, name=None):
    p.set_viewport_size(dict(width=w, height=h))
    p.mouse.move(1, 1)
    p.wait_for_timeout(175)
    if name:
        p.screenshot(path=out / ("after-" + name + ".png"), animations="disabled")
    bad = p.evaluate(
        """()=>[...document.querySelectorAll('.e9-messages,.messages-page-inbox,.messages-page-chat,.messages-page-filters,.messages-page-list,.messages-page-chat-header,.messages-page-body,.messages-page-composer,.messages-page-chat-footer,.messages-page-sidebar,.messages-page-findbar,.e9-tools>div')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])"""
    )
    assert not bad, (w, name, bad)
    if l(".e9-messages .zs-cover").is_visible():
        assert l(".e9-messages .zs-cover").evaluate(
            """e=>{let b=e.getBoundingClientRect(),a=e.querySelector('.cover__emblem').getBoundingClientRect();return a.height>0&&a.top>=b.top-1&&a.bottom<=b.bottom+1&&a.right<=b.right+1}"""
        ), w
    if (
        l("[data-messages-send]").is_visible()
        and h >= 768
        and name not in ("info", "uncertain")
    ):
        assert l("[data-messages-send]").evaluate(
            "e=>e.getBoundingClientRect().bottom<=innerHeight+1"
        ), (w, name)


def click(s):
    l(s).first.click()


def thread(i):
    with p.expect_response(
        lambda r: r.url.split("?")[0].endswith("/threads/" + str(51720 + i))
    ):
        click(f'[data-messages-thread="{51720 + i}"]')
    p.wait_for_function("!messagesActions.reading")


issues = []
with q["sync_playwright"]() as pw:
    b, p = q["setup"](pw)
    q["go"](p, "messages")
    l = p.locator

    p.set_default_timeout(10000)
    l(".e9-messages").wait_for()
    p.wait_for_function("!document.querySelector('[data-messages-text]').disabled")
    assert "/api/v1/funpay/message-operations" in q["endpoints"]
    # The initial read must respect server denials as well.
    p.evaluate(
        "()=>{messagesActions.capabilities={sendEnabled:false,reason:'PROXY_EXPIRED'};renderMessageActions()}"
    )
    assert l("[data-messages-text]").is_disabled()
    assert "прокси" in l("[data-messages-compose-hint]").inner_text()
    p.evaluate(
        "()=>{messagesActions.capabilities={sendEnabled:true};renderMessageActions()}"
    )
    portraits = l("[data-messages-thread] [data-portrait]").evaluate_all(
        "items=>items.map(e=>e.dataset.portrait)"
    )
    assert set(portraits) == {"blue", "violet"}
    assert (
        l("[data-messages-avatar] [data-portrait]").get_attribute("data-portrait")
        == portraits[0]
    )
    assert l("[data-messages-thread] [data-portrait]").first.evaluate(
        "e=>getComputedStyle(e,'::after').backgroundImage.includes('sidebar-pixels.png')"
    )
    check(1440, 900, "wide")
    audit()
    for w in [
        320,
        360,
        375,
        390,
        430,
        600,
        700,
        701,
        768,
        820,
        850,
        899,
        900,
        960,
        1024,
        1152,
        1280,
        1440,
        1920,
    ]:
        check(w)
    check(390, 844, "list")
    audit()
    click(".e9-preferences .e9-trigger")
    check(390, 844, "settings")
    l("[data-messages-sort]").select_option("name")
    assert l("[data-messages-sort]").input_value() == "name"
    l("[data-messages-sort]").select_option("recent")
    click("[data-messages-poll-toggle]")
    assert p.evaluate("messagesActions.paused")
    p.keyboard.press("Escape")
    click('[data-messages-filter="buyer"]')
    assert l("[data-messages-thread]").count() == 5
    click('[data-messages-filter="all"]')
    l("[data-messages-search]").fill("No such chat")
    assert l("[data-messages-reset]").is_visible()
    click("[data-messages-reset]")
    thread(1)
    check(390, 844, "chat")
    assert l(".messages-page-message--seller .messages-page-bubble").evaluate(
        "e=>e.getBoundingClientRect().right>e.parentElement.getBoundingClientRect().right-3"
    )
    assert l(".messages-page-message--buyer").last.evaluate(
        "e=>e.getBoundingClientRect().bottom<=e.closest('[data-messages-body]').getBoundingClientRect().bottom+1"
    )
    audit()
    check(320, 710, "small")
    check(768, 1024, "tablet")
    check(1152, 768, "laptop")
    check(390)
    click(".e9-more .e9-trigger")
    check(390, 844, "more")
    click("[data-messages-info]")
    assert l("[data-messages-dialog]").is_visible()
    assert (
        l("[data-messages-info-body] [data-portrait]").get_attribute("data-portrait")
        == portraits[0]
    )
    check(390, 844, "info")
    p.keyboard.press("Escape")
    click("[data-messages-find-toggle]")
    l("[data-messages-find]").fill("заказ")
    check(390, 844, "find")
    assert l("[data-message-match]").count() == 2
    p.keyboard.press("Enter")
    assert "2 / 2" in l("[data-messages-matches]").inner_text()
    p.keyboard.press("Escape")
    click(".e9-replies .e9-trigger")
    check(390, 844, "templates")
    click("[data-messages-quick=checking]")
    draft = l("[data-messages-text]")
    assert "Проверяю" in draft.input_value()
    assert l("[data-messages-send]").is_enabled()
    check(390, 844, "reply")
    check(1440, 900, "reply-wide")
    thread(2)
    assert not draft.input_value()
    draft.fill("Пример второго черновика")
    click("[data-messages-pin]")
    assert (
        l("[data-messages-thread]").first.get_attribute("data-messages-thread")
        == "51722"
    )
    thread(1)
    assert "Проверяю" in draft.input_value()
    draft.fill("А" * 1001)
    assert l("[data-messages-send]").is_disabled()
    assert l("[data-messages-compose-error]").is_visible()
    draft.fill("")
    check(390)
    click("[data-messages-back]")
    assert l(".messages-page-sidebar").is_visible()
    thread(2)
    assert draft.input_value() == "Пример второго черновика"
    p.evaluate(
        """()=>{messagesActions.operations.set('qa',{threadId:'51722',status:'unknown',id:'qa',text:'Проверяем результат'});renderMessageActions()}"""
    )
    check(320, 710, "uncertain")
    assert l("[data-messages-send]").is_disabled()
    assert l("[data-message-check]").is_visible()
    p.evaluate(
        """()=>{messagesActions.operations.clear();const sample=state.storeContent.messages.find(m=>m.threadId==='51722');Object.assign(sample,{buyer:'Buyer'.repeat(20),text:'Пример'.repeat(220)});renderMessagesWorkspace()}"""
    )
    check(320, 710, "stress")
    # Rapid navigation while one read is pending must fetch the final selection.
    check(1440, 900)
    held = []
    p.route("**/funpay/threads/51723?*", lambda route: held.append(route))
    with p.expect_request("**/funpay/threads/51723?*"):
        click('[data-messages-thread="51723"]')
    click('[data-messages-thread="51724"]')
    with p.expect_response("**/funpay/threads/51724?*"):
        held[0].fulfill(json={"data": dict(messages=[], observedAt=q["date"])})
    p.wait_for_function("!messagesActions.reading")
    assert l("[data-messages-name]").inner_text() == "mintplayer"
    assert draft.input_value() == ""
    assert not q["missing"] and not q["faults"] and not q["writes"], (
        q["missing"],
        q["faults"],
        q["writes"],
    )
    assert not issues, len(issues)
    print("OK · 19 widths · no writes · axe", bool(axe), flush=True)
    b.close()
