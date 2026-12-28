/* Stage 07. Only presentation changes. The host owns routes, access, snapshots and money. */
(() => {
  'use strict';
  if (document.body.dataset.design !== '07' || new URLSearchParams(location.search).get('design') === 'classic') return;
  if (!getComputedStyle(document.body).getPropertyValue('--zs-design-ready').trim()) return;

  const paths = {
    "book": "M12 6C9 4 6 4 2 4v14q6 0 10 2 4-2 10-2V4c-4 0-7 0-10 2Zm0 0v14",
    "wallet": "M20 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h15V6ZM3 8V6a2 2 0 0 1 1.6-2L16 2v4M20 11h-5v4h5",
    "plus": "M12 5v14M5 12h14",
    "orders": "M5 3h14v18l-3-1.6L12 21l-4-1.6L5 21ZM9 8h6M9 12h6M9 16h3",
    "chat": "M4 4h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-5 3v-3H3V5a1 1 0 0 1 1-1Z",
    "box": "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    "stock": "m3 7 9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M8 4l9 5",
    "calendar": "M6 3v4m12-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
    "more": "M5 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2m7 0a1 1 0 1 0 0 2 1 1 0 1 0 0-2m7 0a1 1 0 1 0 0 2 1 1 0 1 0 0-2",
    "copy": "M9 9h11v12H9zM15 6V3H4v12h2",
    "controls": "M3 6h3m4 0h11M3 12h11m4 0h3M3 18h4m4 0h10M8 4v4m8 2v4m-7 2v4",
    "plug": "M8 3v5m8-5v5M6 8h12v3a6 6 0 0 1-12 0ZM12 17v4",
    "chart": "M3 3v17h18M7 14l4-5 4 2 6-7",
    "bell": "M6 10a6 6 0 1 1 12 0c0 3 1 5 2 6v1H4v-1c1-1 2-3 2-6M10 20a2.5 2.5 0 0 0 4 0M12 2v2",
    "right": "m9 6 6 6-6 6",
    "bot": "M4 7h16a1 1 0 0 1 1 1v11H3V8a1 1 0 0 1 1-1ZM12 3v4M8 12v2m8-2v2M1 11v4m22-4v4",
    "proxy": "M9 18H6a3 3 0 1 1 0-6h12a3 3 0 0 0 0-6h-3M5 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM13 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z",
    "refresh": "M20 5v5h-5M4 19v-5h5M4.6 9a8 8 0 0 1 13.1-2.7L20 10M4 14l2.3 3.7A8 8 0 0 0 19.4 15",
    "top": "M6 18 18 6M6 6h12v12",
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const icon = key => `<svg class="e7-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  // Only constant templates go into this helper. Values from stores and accounts use textContent.
  const link = (route, key, title, tail = '') =>
    `<button type="button" data-zsf-route="${route}">${icon(key)}<span>${title}</span>${tail}</button>`;
  const text = (node, value) => {
    if (node && node.textContent !== value) node.textContent = value;
  };
  const jumps = [
    ['orders', 'orders', 'Заказы'], ['messages', 'chat', 'Сообщения', 'Чаты'],
    ['lots', 'box', 'Лоты и товары', 'Товары'], ['automation/warehouse', 'stock', 'Склад и выдача', 'Склад'],
    ['automation/scenarios', 'controls', 'Автоматизация', 'Сценарии'], ['plugins', 'plug', 'Плагины'],
    ['analytics', 'chart', 'Аналитика', 'Отчёты'], ['events', 'bell', 'События']
  ];
  const connections = [
    ['connection', 'funpay-store', 'FunPay'], ['telegram', 'telegram-bot', 'Telegram-бот'], ['proxy-shop', 'proxy-router', 'Прокси']
  ];
  function jumpButton([route, key, label, compact]) {
    const title = compact
      ? `<span class="e7-wide">${label}</span><span class="e7-short">${compact}</span>`
      : `<span>${label}</span>`;
    return `<button type="button" data-zsf-route="${route}" title="${label}">
      <span class="e7-symbol">${icon(key)}</span>${title}${icon('right')}
    </button>`;
  }
  function wallet() {
    const current = typeof paymentsUi !== 'undefined' && paymentsUi.scope === paymentsScope() && !paymentsUi.error;
    const value = current ? paymentsUi.data?.balanceMinor : null;
    return Number.isSafeInteger(value) ? paymentsMoney(value) : '—';
  }
  let balanceGeneration;
  function shell() {
    // Bootstrap the same scoped wallet once, including sessions restored after script load.
    if (typeof paymentsLoad === 'function' && balanceGeneration !== sessionGeneration) {
      balanceGeneration = sessionGeneration;
      if (paymentsUi.scope !== paymentsScope() || (!paymentsUi.data && !paymentsUi.loading)) {
        void paymentsLoad().then(() => { if (authState.token) refresh(); });
      }
    }
    const actions = $('.topbar__actions');
    if (!actions) return;
    if (!$('.e7-wallet', actions)) {
      $('.notification-button', actions)?.insertAdjacentHTML('beforebegin',
        `<button class="e7-guide" type="button" aria-label="База знаний" title="База знаний" data-zsf-route="guide">${icon('book')}</button>`);
      actions.insertAdjacentHTML('beforeend',
        `<button class="e7-wallet" type="button" data-zsf-route="billing/balance" title="Баланс ZetSlay">${icon('wallet')}<strong></strong>${icon('plus')}</button>`);
    }
    const balance = $('.e7-wallet', actions);
    const value = wallet();
    text($('strong', balance), value);
    balance.setAttribute('aria-label', 'Баланс ZetSlay ' + value + '. Перейти к платежам');
    const plan = authState.workspace?.plan;
    const tile = $('.sidebar .nav__access');
    if (tile) {
      const id = plan?.active && ['start','growth','pro','maximum'].includes(plan.id) ? plan.id : '';
      tile.dataset.tier = id;
      if (id && !$('.e7-gem', tile)) tile.insertAdjacentHTML('afterbegin','<img class="e7-gem" alt="">');
      const gem = $('.e7-gem', tile);
      if (gem && !id) gem.remove();
      if (id && gem.dataset.tier !== id) {
        gem.dataset.tier = id;
        gem.src = `/app/cabinet-v3/assets/plans/plan-${id}.png`;
      }
    }
  }

  function buildHome(root) {
    const copy = $('.zs-cover .cover__copy', root);
    const grid = $('.overview-grid[data-reference]', root);
    if (!copy || !grid) return;
    const refresh = $('[data-overview-refresh]', root);
    if (refresh && !$('.e7-icon', refresh)) {
      refresh.title = 'Обновить данные';
      $('svg', refresh)?.remove();
      refresh.insertAdjacentHTML('afterbegin', icon('refresh'));
    }
    if (!$('.e7-welcome', copy)) {
      copy.insertAdjacentHTML('afterbegin', `<div class="e7-welcome">
        <div class="e7-source"><span class="e7-shop"></span></div>
        <strong role="heading" aria-level="1"></strong><span class="e7-today"></span>
        <div class="e7-actions">${link('orders','orders','Заказы')}${link('messages','chat','Сообщения')}</div>
      </div>`);
    }
    if ($('.e7-jumps', grid)) return;
    $('.overview-revenue', grid).insertAdjacentHTML('afterend', `
      <section class="e7-panel e7-jumps"><h2>Быстрые переходы</h2>
        <div>${jumps.map(jumpButton).join('')}</div>
      </section>
      <section class="e7-panel e7-links"><h2>Подключения</h2>
        ${connections.map(([id, art, label]) => `<button type="button" data-zsf-route="${id}">
          <img src="cabinet-v3/assets/quality-v2/${art}.webp" width="32" height="32" alt="" decoding="async">
          <span>${label}</span><small></small>${icon('right')}</button>`).join('')}
      </section>
      <section class="e7-panel e7-balance"><h2>Баланс ZetSlay ${icon('wallet')}</h2><strong></strong>
        <div class="e7-actions"><button type="button" data-e7-topup>${icon('plus')}Пополнить</button>
          <button type="button" data-zsf-route="billing/plans">Тарифы</button></div>
      </section>`);
    $('[data-e7-topup]', grid).addEventListener('click', () => {
      // The payment dialog belongs to the billing view. Let it own focus and form validation.
      const owner = sessionGeneration;
      setView('billing/balance');
      requestAnimationFrame(() => {
        if (owner !== sessionGeneration || !authState.token) return;
        const opener = $('.view.is-active[data-billing] [data-billing-open="topup"]');
        if (opener?.getClientRects().length && !opener.disabled) opener.click();
      });
    });
    const targets = ['finance','orders','analytics','messages'];
    root.querySelectorAll('.overview-stat').forEach((stat, index) => {
      if (!targets[index] || $('.e7-metric', stat)) return;
      stat.insertAdjacentHTML('beforeend', `<button type="button" class="e7-metric" data-zsf-route="${targets[index]}">${icon('top')}</button>`);
      $('.e7-metric', stat).setAttribute('aria-label', 'Открыть раздел · ' + $('h2',stat).textContent);
    });
  }

  const formatter = new Intl.DateTimeFormat('ru-RU', {timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const plural = new Intl.PluralRules('ru');
  function today() {
    const source = state.storeContent;
    const cacheKey = [sessionGeneration,overviewDayKey(Date.now()),source?.observedAt,overviewState.currency].join('/');
    if (source && lastDay.get(source)?.key === cacheKey) return lastDay.get(source).value;
    const value = todaySummary(buildOverview(source,overviewState.currency,{period:'day'}));
    if (source) lastDay.set(source,{key:cacheKey,value});
    return value;
  }
  const lastDay = new WeakMap();
  function todaySummary(model) {
    if (!model.loaded) return 'Ждём первую синхронизацию с FunPay.';
    if (model.periodUnavailable) return 'У части заказов нет даты. Проверьте историю продаж.';
    if (!model.count) return 'Сегодня новых заказов пока нет.';
    const word = ({one:'заказ',few:'заказа',many:'заказов'})[plural.select(model.count)] || 'заказов';
    const sum = model.totalMinor != null && model.count === model.moneyOrders.length
      ? ' на ' + overviewMoney(model.totalMinor, model.currency) : '';
    return `Сегодня ${model.count} ${word}${sum}.`;
  }
  function home(root, store, ok, delayed, hasSnapshot) {
    buildHome(root);
    const welcome = $('.e7-welcome', root);
    if (!welcome) return;
    const hour = Number(formatter.format(new Date()).split(':')[0]);
    const greet = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
    const name = typeof profileState !== 'undefined' && profileState.token === authState.token
      ? profileState.data?.profile?.displayName?.trim() : '';
    const display = name && name.length <= 22 ? ', ' + name : '';
    const shop = $('.e7-shop',welcome);
    text(shop, ok ? store.displayName || 'Магазин' : 'ZetSlay');
    shop.title = shop.textContent + ' · FunPay';
    const reconnect = !ok && (store || hasSnapshot);
    let heading = 'Добро пожаловать!';
    let summary = 'Подключите FunPay, чтобы видеть продажи и сообщения покупателей.';
    if (ok) {
      heading = greet + display + '!';
      summary = delayed ? 'Показаны данные последней синхронизации.' : today();
    } else if (reconnect) {
      heading = 'Подключите FunPay снова';
      summary = hasSnapshot ? 'Показаны сохранённые данные. Новые заказы пока не загружаются.'
        : 'Проверьте доступ к магазину, чтобы возобновить синхронизацию.';
    }
    text($('strong',welcome), heading);
    text($('.e7-today',welcome), summary);
    welcome.dataset.connected = String(ok);
    text($('.e7-balance strong',root), wallet());
    const proxy = typeof managedProxyUi !== 'undefined' && managedProxyUi.token === authState.token
      ? managedProxyUi.data?.current : null;
    const expiry = Date.parse(proxy?.expiresAt);
    const expired = store?.proxyConfigured && proxy && typeof proxyShopExpired === 'function' && proxyShopExpired(proxy);
    const proxyText = !store?.proxyConfigured ? 'Настроить' : expired
      ? 'Срок истёк' : Number.isFinite(expiry) ? 'До ' + new Date(expiry).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}) : 'Настроен';
    const telegramLinked = state.onboarding?.telegram?.linked;
    const details = [
      [ok ? store.displayName || 'Подключён' : reconnect ? 'Проверить' : 'Подключить',
        reconnect || delayed ? 'warning' : ok ? 'ok' : 'setup'],
      [telegramLinked ? 'Подключён' : 'Настроить', telegramLinked ? 'ok' : 'setup'],
      [proxyText, expired ? 'warning' : store?.proxyConfigured ? 'configured' : 'setup']
    ];
    root.querySelectorAll('.e7-links small').forEach((node, i) => {
      const [label, status] = details[i];
      text(node, label);
      node.dataset.state = status;
    });
  }

  // Short card copy only. The full guide and unknown plugins use the publisher's text.
  const summaries = new Map([
    ['zetslay.auto-gift', 'Отправляет подарки в Telegram после оплаты.'],
    ['zetslay.robux-relay', 'Выдаёт Robux через покупку Game Pass.'],
    ['zetslay.stars-relay', 'Отправляет звёзды Telegram после оплаты.'],
    ['zetslay.kosell-rent', 'Сдаёт в аренду Steam-аккаунты из Kosell.'],
    ['zetslay.steam-rent', 'Сдаёт ваши Steam-аккаунты и следит за сроком аренды.'],
    ['zetslay.roblox-lzt-market', 'Подбирает и выдаёт аккаунты Roblox с LZT Market.'],
    ['zetslay.tiktok-lzt-market', 'Выдаёт аккаунты TikTok с LZT Market по вашим фильтрам.'],
    ['zetslay.confirm-reminder', 'Напоминает покупателю подтвердить заказ.'],
    ['zetslay.review-reminder', 'Просит оставить отзыв в выбранное время.'],
    ['zetslay.auto-review-bonus', 'Отправляет бонус за отзыв о заказе.'],
    ['zetslay.ai-reviews', 'Готовит ответы на отзывы в вашем стиле.'],
    ['zetslay.ticket-pilot', 'Собирает заказы без подтверждения в заявку в поддержку.'],
    ['zetslay.priority-orders', 'Выделяет крупные оплаты в Telegram-боте.'],
    ['zetslay.sales-pause', 'Временно снимает лоты с продажи.'],
    ['zetslay.gemini-links', 'Ссылки и ключи Gemini из Grade Market и Auto Gemini.'],
    ['zetslay.lot-cloner', 'Создаёт копию лота без публикации.'],
    ['zetslay.mass-price-editor', 'Меняет цены группы лотов после предпросмотра.'],
    ['zetslay.auto-smm', 'Передаёт заказы в Soxy Liker или SOC-ROCKET.']
  ]);

  function setupCatalogue(root) {
    const bar = $('.catalog-search',root);
    const input = $('[data-plugin-search]',bar);
    input.placeholder = 'Поиск плагинов';
    bar.insertAdjacentHTML('afterbegin',
      '<div class="e7-tabs" role="group" aria-label="Подборки плагинов">' +
      '<button type="button" data-scope="all">Все <span></span></button>' +
      '<button type="button" data-scope="installed"><span class="e9-long">Установленные</span><span class="e9-short">Мои</span> <span></span></button>' +
      '<button type="button" data-scope="free">Бесплатные <span></span></button></div>');
    bar.insertAdjacentHTML('afterend',
      '<div class="e9-results"><span role="status" aria-atomic="true"></span>' +
      '<button type="button" data-reset-plugins>Сбросить фильтры</button></div>');
    const categories = $('[data-plugin-category]',bar);
    const kinds = document.createElement('optgroup');
    kinds.label = 'По назначению';
    kinds.append(...Array.from(categories.options).slice(1));
    const groups = document.createElement('optgroup');
    groups.label = 'Раздел каталога';
    for (const cat of globalThis.ZSCabinetModel.categories) {
      groups.append(new Option(cat.title, 'group:' + cat.id));
    }
    categories.append(groups,kinds);
    const labels = {
      default: 'По разделам', 'price-asc': 'Сначала дешевле', 'price-desc': 'Сначала дороже',
      'rarity-asc': 'От обычных', 'rarity-desc': 'От редких',
      'name-asc': 'Название А–Я', 'name-desc': 'Название Я–А',
      active: 'Сначала активные'
    };
    for (const option of $('[data-plugin-sort]',bar).options) {
      if (labels[option.value]) option.textContent = labels[option.value];
    }
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-scope],[data-reset-plugins]');
      if (!button) return;
      if (button.hasAttribute('data-reset-plugins')) {
        Object.assign(state.pluginFilter,{scope:'all',cat:'all',query:'',sort:'default'});
        input.value = '';
        input.focus();
      } else {
        state.pluginFilter.scope = button.dataset.scope;
      }
      renderPlugins();
    });
  }

  function catalogue(root, visible, found) {
    if (!root || !globalThis.ZSCabinetModel || !$('.catalog-search',root)) return;
    if (!$('.e7-tabs',root)) setupCatalogue(root);
    const {scope = 'all', cat, sort, query} = state.pluginFilter;
    const counts = {
      all: visible.length,
      installed: visible.filter(p => p.installed).length,
      free: visible.filter(p => pluginCatalogPrice(p) === 0).length
    };
    for (const button of root.querySelectorAll('.e7-tabs button')) {
      const key = button.dataset.scope;
      button.setAttribute('aria-pressed',String(scope === key));
      text(button.lastElementChild,String(counts[key]));
    }
    const category = $('[data-plugin-category]',root);
    for (const option of category.querySelectorAll('optgroup:last-child option')) {
      option.hidden = !visible.some(p => p.category === option.value);
    }
    category.lastElementChild.hidden = !category.querySelector('optgroup:last-child option:not([hidden])');
    const results = $('.e9-results',root);
    const filtered = Boolean(query.trim() || cat !== 'all');
    results.hidden = !found || (!filtered && sort === 'default');
    text($('[role=status]',results), 'Найдено ' + found + ' из ' + counts[scope]);
    const empty = $('#plugin-grid .content-empty',root);
    if (!empty) return;
    empty.setAttribute('role','status');
    if (typeof pluginPageState !== 'undefined' && !pluginPageState.loaded && !visible.length) {
      text($('strong',empty), 'Загружаем плагины…');
      text($('p',empty), '');
      return;
    }
    if (!counts[scope]) {
      const messages = {
        installed:['Установленных плагинов пока нет', 'Выберите плагин в каталоге и откройте его страницу для установки.'],
        free:['Бесплатных плагинов пока нет', 'Откройте весь каталог, чтобы посмотреть другие предложения.'],
        all:['Каталог пока пуст', 'Здесь появятся доступные плагины.']
      };
      text($('strong',empty),messages[scope][0]);
      text($('p',empty),messages[scope][1]);
    } else {
      text($('p',empty), 'Измените запрос или вернитесь ко всем плагинам.');
    }
    if (visible.length) empty.insertAdjacentHTML('beforeend',
      '<button type="button" class="button button--primary" data-reset-plugins>Показать все плагины</button>');
  }

  // subscriptionApply owns the presence of the access note, including after a plan change.
  function catalogueAccess(root) {
    for (const card of root.querySelectorAll('.pcard[data-zs-plugin]')) {
      const id = card.dataset.zsPlugin;
      const note = $('[data-access-note]',card);
      const status = $('.plugin-card__status',card);
      if (!note && !status?.hasAttribute('data-suspended')) continue;
      const plugin = state.plugins.find(p => p.id === id);
      if (!plugin || plugin.published === false || plugin.planned) continue;
      const suspended = !!note && !!plugin.active;
      if (status && plugin.active) {
        const label = suspended ? 'Приостановлен' : 'Включён';
        text(status,label);
        status.toggleAttribute('data-suspended',suspended);
        status.dataset.active = String(!suspended);
        $('.plugin-card__cover a',card)?.setAttribute('aria-label',plugin.name+' · '+label+' · Подробнее');
      }
      if (!note) continue;
      const foot = $('.pcard__foot',card);
      if (foot && note.nextElementSibling !== foot) foot.before(note);
      const owned = authState.workspace?.pluginLicenses?.includes(id);
      const promo = globalThis.zsGeminiOffer?.active(id);
      const minimum = typeof pluginPurchaseModel === 'function' && pluginPurchaseModel(plugin).plan?.name;
      text(note, owned ? 'Для лицензии нужен платный тариф' :
        promo ? 'Для акции нужен действующий тариф' :
        minimum ? 'С тарифа «'+minimum+'»' : 'Проверьте условия доступа');
    }
  }

  function orders(root) {
    const filters = $('.orders-page-controls', root);
    if (!filters || $('.e7-filters',root)) return;
    const search = $('[data-orders-search]', root);
    search.placeholder = 'Номер, товар или ник…';
    const panel = $('.orders-page-panel',root);
    const tabs = $('.orders-page-tabs',panel);
    panel.prepend(tabs);
    $('.orders-page-toolbar',panel).after($('[data-orders-date-range]',root),$('.orders-page-panel__heading',panel));
    // Keep the native button as the single keyboard action. Let pointer users open
    // a row from any cell without interfering with text selection.
    panel.addEventListener('click', event => {
      if (event.target.closest('button,a,input,select') || window.getSelection()?.isCollapsed === false) return;
      const row = event.target.closest('#orders-table-body tr');
      if (row) $('.orders-page-order',row)?.click();
    });
    // Keep the original presets for classic mode. One native picker fits all nine on a phone.
    const period = document.createElement('label');
    period.className = 'e9-period';
    period.innerHTML = icon('calendar') + '<select aria-label="Период заказов по Москве" data-orders-period-select></select>';
    const select = $('select',period);
    for (const button of root.querySelectorAll('[data-orders-period]')) {
      const active = button.getAttribute('aria-pressed') === 'true';
      select.add(new Option(button.textContent,button.dataset.ordersPeriod,active,active));
    }
    filters.before(period);
    filters.id = 'e7-order-options';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'e7-filters';
    toggle.innerHTML = icon('controls') + '<span>Фильтры</span>';
    toggle.setAttribute('aria-label','Фильтры по валюте и сортировка');
    toggle.setAttribute('aria-controls',filters.id);
    toggle.setAttribute('aria-expanded','false');
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded') !== 'true'));
    });
    filters.before(toggle);
    const dialog = $('[data-order-dialog]',root);
    $('[data-order-detail-title]',dialog).insertAdjacentHTML('afterend',
      '<button class="e9-copy" type="button" aria-label="Скопировать номер заказа" title="Скопировать номер заказа">' +
      icon('copy') + '</button><span class="e9-copy-result" role="status"></span>');
    const copy = $('.e9-copy',dialog);
    const result = $('.e9-copy-result',dialog);
    let timer;
    function clearCopy() {
      clearTimeout(timer);
      text(result,'');
    }
    dialog.addEventListener('close',clearCopy);
    copy.addEventListener('click',async () => {
      const id = ordersPageState.detailId;
      if (!id || !dialog.open) return;
      clearCopy();
      let message;
      try {
        await navigator.clipboard.writeText(id);
        message = 'Скопировано';
      } catch {
        message = 'Выделите номер и скопируйте вручную';
      }
      if (!dialog.open || ordersPageState.detailId !== id) return;
      text(result,message);
      timer = setTimeout(clearCopy,2600);
    });
    dialog.querySelector('footer').insertAdjacentHTML('beforebegin',
      '<div class="e9-adjacent"><button type="button" data-order-shift="-1">' + icon('right') +
      'Предыдущий</button><span aria-live="polite" data-order-position></span>' +
      '<button type="button" data-order-shift="1">Следующий' + icon('right') + '</button></div>');
    root.classList.add('e9-orders');
  }

  function messages(root) {
    if (root.classList.contains('e9-messages')) return;
    const chat = $('.messages-page-chat',root);
    const tools = $('.messages-page-chat-tools',chat);
    const quick = $('.messages-page-quick',chat);
    const sidebar = $('.messages-page-sidebar',root);
    const body = $('[data-messages-body]',chat);
    const reply = $('[data-messages-text]',chat);
    const search = $('[data-messages-search]',sidebar);
    search.placeholder = 'Имя, ID или текст…';
    $('[data-messages-find]',chat).placeholder = 'Поиск в чате…';
    reply.rows = 1;
    reply.title = 'Enter — отправить · Shift+Enter — новая строка';
    for (const field of [search,reply,$('[data-messages-find]',chat)]) {
      field.name = field === reply ? 'reply' : field === search ? 'dialogs' : 'find';
      field.autocomplete = 'off';
    }
    const panels = [];
    function disclosure(parent, name, label, symbol, content, caption = '') {
      const area = document.createElement('div');
      area.className = 'e9-tools e9-' + name;
      area.innerHTML = '<button type="button" class="e9-trigger" aria-expanded="false" aria-label="'+label+
        '" title="'+label+'" aria-controls="msg-'+name+'">'+icon(symbol)+caption+'</button>';
      parent.append(area);
      const button = area.firstElementChild;
      content.id = 'msg-' + name;
      content.hidden = true;
      area.append(content);
      const close = () => { content.hidden = true; button.setAttribute('aria-expanded','false'); };
      panels.push({area,button,content,close});
      button.addEventListener('click',() => {
        if (!content.hidden) return close();
        panels.forEach(panel => panel.close());
        content.hidden = false;
        button.setAttribute('aria-expanded','true');
      });
      return area;
    }

    const settings = $('.messages-page-sidebar-controls',root);
    const poll = $('[data-messages-poll-toggle]',root);
    poll.innerHTML = icon('refresh')+'<span>Автообновление</span>';
    disclosure($('.messages-page-sidebar-top',sidebar),'preferences','Порядок и автообновление','controls',settings);
    const extra = document.createElement('div');
    const info = $('[data-messages-info]',tools);
    const external = $('[data-messages-external]',tools);
    info.append('О диалоге');
    external.append('Открыть на FunPay');
    extra.append(info,external);
    disclosure(tools,'more','Действия с диалогом','more',extra);
    const bottom = $('.messages-page-compose-bottom',chat);
    bottom.prepend(disclosure(bottom,'replies','Быстрые ответы и шаблоны','chat',quick,'<span>Быстрые ответы</span>'));
    const closeOutside = e => {
      for (const panel of panels) if (!panel.content.hidden && !panel.area.contains(e.target)) panel.close();
    };
    document.addEventListener('pointerdown',closeOutside);
    document.addEventListener('focusin',closeOutside);
    window.addEventListener('hashchange',()=>panels.forEach(panel=>panel.close()));
    // A pointer click need not transfer keyboard focus to a button in WebKit.
    document.addEventListener('keydown',e => {
      if (e.key !== 'Escape' || root.hidden) return;
      const panel = panels.find(item => !item.content.hidden);
      if (panel) {
        e.preventDefault();
        panel.close();
        panel.button.focus({preventScroll:true});
      }
    });
    root.addEventListener('click',e => {
      if (e.target.closest('[data-messages-quick]')) panels.forEach(panel => panel.close());
      if (e.target.closest('[data-messages-info],[data-messages-external]')) {
        const panel = panels.find(item => item.content === extra);
        panel.close();
        panel.button.focus({preventScroll:true});
      }
    });
    const age = document.createElement('small');
    age.className = 'e7-chat-age';
    $('.messages-page-history',chat).prepend(age);
    root.classList.add('e9-messages');

    // Keep the latest message in view as the editor grows. Leave readers of
    // earlier messages at their current position, including after a refresh.
    let height = 0;
    new ResizeObserver(() => {
      if (!body.clientHeight) return;
      if ((!height || body.scrollHeight - body.scrollTop - height < 40) && !messagesPageState.findQuery)
        body.scrollTop = body.scrollHeight;
      height = body.clientHeight;
    }).observe(body);
    if (typeof renderMessageActions === 'function') renderMessageActions();
  }

  const staleAfterMs = 180000;
  let health = {};
  const syncedViews = new Set(['dashboard','orders','messages','lots','finance']);
  function refresh() {
    if (!authState.user || !authState.token) return;
    shell();
    const root = $('.view.is-active[data-view]');
    if (root?.dataset.view === 'plugins') catalogueAccess(root);
    if (root?.dataset.view === 'orders') orders(root);
    if (root?.dataset.view === 'messages') messages(root);
    if (!root || !syncedViews.has(root.dataset.view)) return;
    const store = selectedStore();
    const ok = store?.status === 'connected_read_only';
    const inventory = root.dataset.view === 'lots' && typeof lotsPageState !== 'undefined' &&
      lotsPageState.inventory?.storeId === String(store?.id) && lotsPageState.inventory;
    const at = Date.parse(inventory?.observedAt || state.storeContent?.observedAt);
    const valid = Number.isFinite(at);
    const current = health.store === store?.id && Object.is(health.at,at) && health.generation === sessionGeneration;
    const delayed = ok && (navigator.onLine === false || (current && health.delayed) || (valid && Date.now() - at > staleAfterMs));
    const dashboard = root.dataset.view === 'dashboard';
    if (dashboard) home(root,store,ok,delayed,valid);
    const cover = $(':scope > .zs-cover',root);
    if (!cover) return;
    let sync = $('.e7-sync',root);
    if (!sync) {
      const button = '<button type="button" class="e7-sync" data-zsf-route="connection"><i></i><span></span>' + icon('right') + '</button>';
      if (dashboard) root.insertAdjacentHTML('beforeend',button);
      else $('.cover__actions',cover).insertAdjacentHTML('beforeend',button);
      sync = $('.e7-sync',root);
    }
    const timestamp = valid ? formatter.format(at) + ' МСК' : '';
    const when = valid && overviewDayKey(at) !== overviewDayKey(Date.now())
      ? new Date(at).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short'}) + ' ' + timestamp : timestamp;
    const label = !ok ? 'Проверить подключение' : navigator.onLine === false ? 'Нет сети' :
      delayed ? 'Обновление задерживается' : valid ? 'Данные на ' + when : 'Ожидаем данные FunPay';
    sync.dataset.state = !ok || delayed ? 'warning' : valid ? 'ok' : 'waiting';
    text($('span',sync),label + (delayed && valid ? ' · ' + when : ''));
    sync.title = 'Открыть настройки подключения FunPay';
    const footer = $('[data-order-dialog] footer > span',root);
    if (footer) text(footer,'FunPay · ' + $('span',sync).textContent);
    const chat = $('.messages-page-chat-header',root);
    if (chat) {
      if (!$('.e7-chat-age',root)) chat.insertAdjacentHTML('afterend','<small class="e7-chat-age"></small>');
      const age = $('.e7-chat-age',root);
      text(age,$('span',sync).textContent);
      age.dataset.state = sync.dataset.state;
    }
    // A first visit has no previous connection to diagnose. Keep the native connect action.
    if (dashboard) sync.toggleAttribute('hidden', !ok && !valid && !store);
    if (dashboard && delayed && cover.nextElementSibling !== sync) cover.after(sync);
    if (dashboard && !delayed) {
      const source = $('.e7-source', cover);
      if (source && sync.parentNode !== source) source.append(sync);
    }
  }
  document.body.classList.add('zs2');
  window.ZetSlayDesign07 = {
    refresh, staleAfterMs, catalogue, cardSummary: id => summaries.get(id),
    snapshot({delayed}) {
      health = { delayed, store:selectedStore()?.id, at:Date.parse(state.storeContent?.observedAt), generation:sessionGeneration };
      refresh();
    }
  };
})();
