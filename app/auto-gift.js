/* Telegram Gifts are paid from the personal bot's Stars balance. */
const autoGiftId = 'zetslay.auto-gift';
const autoGift = { scope: '', revision: 0, data: null, busy: false, error: '', tab: 'orders', order: '', draft: {}, budgets: {},
  link: null, linkTimer: null, messages: {}, intent: null };
const autoGiftModes = { paused: 'На паузе', review: 'С проверкой продавца', auto: 'Автоматически' };
const autoGiftStatuses = {
  waiting_recipient: 'Ждём получателя', waiting_username: 'Ждём @username', review: 'Ждёт решения', queued: 'Готов к отправке', blocked: 'Нужно устранить причину',
  sending: 'Отправляется', uncertain: 'Нужно сверить', completed: 'Доставлено', stopped: 'Остановлено',
};
const autoGiftIssues = {
  GIFT_BALANCE: 'Пополните Stars на выбранном отправителе или проверьте неснижаемый остаток. Затем верните заказ на проверку.',
  GIFT_CATALOG: 'Подарок исчез из каталога или оставшихся экземпляров недостаточно.',
  GIFT_COST: 'Цена в Telegram изменилась или превышает установленный лимит.',
  GIFT_DAILY_LIMIT: 'Достигнут суточный лимит. Он обновляется в 00:00 UTC, в 03:00 по Москве.',
  GIFT_UNCERTAIN: 'Сверьте этот подарок в истории бота и у получателя. Пока он требует сверки, набор приостановлен.',
  GIFT_TELEGRAM_REJECTED: 'Telegram отклонил отправку. Проверьте уже доставленные подарки и решите вопрос с покупателем.',
  GIFT_ORDER_CHANGED: 'Изменились оплата, получатель FunPay или состав заказа. Откройте заказ на FunPay.',
  GIFT_QUANTITY_LIMIT: 'Покупатель заказал больше единиц, чем разрешено для этого лота. Откройте заказ на FunPay.',
  GIFT_CHECK_FAILED: 'Не удалось проверить FunPay или Telegram. Верните заказ на проверку после устранения проблемы.',
  GIFT_SETTINGS_CHANGED: 'Изменились подключение магазина, бот или привязка лота.',
  GIFT_BOT_WEBHOOK: 'Восстановите подключение персонального бота в профиле, затем верните заказ на проверку.',
  GIFT_ACCOUNT_DISCONNECTED: 'Подключите или переподключите Telegram-аккаунт отправителя.',
  GIFT_RECIPIENT_UNKNOWN: 'Telegram не нашёл указанный аккаунт. Ждём новое имя от покупателя.',
  GIFT_RECIPIENT_CHANGED: 'Username теперь ведёт на другой аккаунт. Сверьте получателя и откройте заказ на FunPay.',
  GIFT_FLOOD_WAIT: 'Telegram временно ограничил запросы. Дождитесь окончания ограничения.',
  GIFT_LINK_EXPIRED: 'Получатель не подтвердил ссылку за 72 часа.',
  GIFT_STOPPED: 'Продавец остановил оставшуюся выдачу.',
  FULFILLMENT_CONFLICT: 'Заказ или лот уже назначен другому плагину автовыдачи.',
};
const autoGiftActions = {
  approve: ['Отправить', 'Разрешить отправку оставшихся подарков с баланса бота?'],
  retry: ['Вернуть на проверку', 'Вернуть заказ в очередь проверки продавцом?'],
  stop: ['Остановить выдачу', 'Остановить оставшуюся выдачу по этому заказу? Для возврата откройте заказ на FunPay.'],
  'verify-sent': ['Подтвердить доставку', 'Я сверил историю бота и получателя. Подарок с неизвестным результатом действительно доставлен.'],
  reissue: ['Отправить новую ссылку', 'Отправить новую ссылку в этот заказ? Предыдущая ссылка перестанет работать.'],
};
const autoGiftScope = () => [authState.token, authState.workspace?.id].join(':');
const gE = value => escapeHtml(String(value ?? ''));
const gButton = (label, action, value = '', primary = false, pressed = null) =>
  `<button type="button" class="button button--${primary ? 'primary' : 'ghost'}" data-gift-action="${action}" data-gift-value="${gE(value)}"${pressed === null ? '' : ` aria-pressed="${pressed}"`}>${gE(label)}</button>`;
const gBadge = (label, status) => `<span class="autosmm-badge" data-state="${gE(status)}">${gE(label)}</span>`;

function autoGiftMarkup(plugin) {
  if (plugin.id !== autoGiftId || !plugin.installed) return '';
  if (autoGift.scope !== autoGiftScope()) {
    clearTimeout(autoGift.linkTimer);
    Object.assign(autoGift, { scope: autoGiftScope(), revision: autoGift.revision + 1, data: null, busy: false, error: '',
      tab: 'orders', order: '', draft: {}, budgets: {}, link: null, messages: {}, intent: null });
  }
  if (!autoGift.data && !autoGift.error && !autoGift.busy && authState.token) {
    const scope = autoGift.scope;
    queueMicrotask(() => { if (scope === autoGiftScope()) void autoGiftRequest('status'); });
  }
  const data = autoGift.data;
  return `<section class="autosmm-panel" data-auto-gift aria-label="Управление Auto GIFT" aria-busy="${autoGift.busy}">
    <div class="autosmm-fallback autosmm-bar" role="group" aria-label="Разделы Auto GIFT">
      ${gButton('Очередь', 'tab', 'orders', false, autoGift.tab === 'orders')}
      ${gButton('Настройки', 'tab', 'settings', false, autoGift.tab === 'settings')}
    </div>
    ${autoGiftPane('orders', 'Очередь Auto GIFT', data)}
    ${autoGiftPane('settings', 'Настройки Auto GIFT', data)}
  </section>`;
}

function autoGiftPane(tab, title, data) {
  return `<section class="plugin-page-panel autosmm-pane" data-gift-tab="${tab}" data-smm-active="${autoGift.tab === tab}">
    <header class="autosmm-head"><div><h2>${title}</h2>${data ? gBadge(autoGiftModes[data.mode], data.mode) : ''}</div>${gButton('Обновить', 'reload')}</header>
    ${autoGift.error ? `<p class="autosmm-warning" role="alert">${gE(autoGift.error)}</p>` : ''}
    ${!data ? (autoGift.error ? '' : '<p role="status">Проверяем состояние Auto GIFT…</p>') : `
      <dl class="autosmm-facts"><div><dt>${data.source === 'account' ? 'Максимум на аккаунте' : 'Баланс бота'}</dt><dd>${Number.isSafeInteger(data.telegram?.balance) ? gE(data.telegram.balance) + ' ⭐' : 'Не проверен'}</dd></div>
      <div><dt>Привязки</dt><dd>${data.mappings.length}</dd></div><div><dt>Лимит на заказ</dt><dd>${gE(data.orderBudget || 'Не задан')}${data.orderBudget ? ' ⭐' : ''}</dd></div></dl>
      ${!data.workerEnabled || !data.sendEnabled || !data.buyerMessagesEnabled ? '<p class="autosmm-warning">Выдача пока недоступна. Можно подготовить настройки и проверить бота.</p>'
        : data.mode !== 'paused' && !data.baselineReady ? '<p role="status">Ждём первой синхронизации. Auto GIFT возьмёт в работу новые оплаты.</p>' : ''}
      ${autoGift.intent?.tab === tab ? `<div class="autosmm-confirm" role="group" aria-labelledby="gift-confirmation"><strong id="gift-confirmation" tabindex="-1">${gE(autoGift.intent.question)}</strong>
        <div class="autosmm-bar">${gButton('Подтвердить', 'confirm', '', true)}${gButton('Отмена', 'cancel')}</div></div>` : ''}
      ${tab === 'orders' ? autoGiftOrders(data) : autoGiftSettings(data)}`}
  </section>`;
}

function autoGiftOrders(data) {
  const task = data.tasks.find(order => order.id === autoGift.order);
  const operations = task?.reason === 'GIFT_LINK_EXPIRED' ? ['reissue'] :
    ({ review: ['approve', 'stop'], waiting_recipient: ['reissue', 'stop'], waiting_username: ['stop'], queued: ['stop'], blocked: task?.canRetry ? ['retry', 'stop'] : ['stop'],
      uncertain: ['verify-sent', 'stop'] })[task?.status] || [];
  const order = task ? `<div class="autosmm-provider autosmm-detail">
    <h3 tabindex="-1">Заказ #${gE(task.orderId)}</h3>
    ${gBadge(autoGiftStatuses[task.status] || task.status, task.status)}
    <dl class="autosmm-facts"><div><dt>Отправлено</dt><dd>${task.sent} из ${task.gifts}</dd></div>
    <div><dt>Списано</dt><dd>${gE(task.spent)} ⭐</dd></div><div><dt>Лот FunPay</dt><dd>${gE(task.lotId || '—')}</dd></div></dl>
    ${task.reason ? `<p>${gE(autoGiftIssues[task.reason] || 'Откройте заказ для проверки.')}</p>` : ''}
    ${task.failedGift ? `<p>Требует сверки подарок №${task.failedGift.position}, ${task.failedGift.stars} ⭐.</p>` : ''}
    ${task.reconciliation ? `<p>В проверенной истории Stars возможных совпадений: ${task.reconciliation.matches}. Подтвердите результат после сверки.</p>` : ''}
    ${task.noticeUnconfirmed ? '<p>Доставка сообщения в чате FunPay не подтверждена.</p>' : ''}
    ${task.journal?.length ? `<details><summary>История отправки</summary><ol>${task.journal.map(item =>
      `<li>Подарок №${item.position} · ${item.stars} ⭐ · ${item.verified ? 'Подтверждён продавцом' : 'Подтверждён Telegram'}</li>`).join('')}</ol></details>` : ''}
    <div class="autosmm-bar"><a href="https://funpay.com/orders/${encodeURIComponent(task.orderId)}/" target="_blank" rel="noopener noreferrer">Открыть заказ на FunPay ↗</a>
    ${task.status === 'uncertain' ? gButton('Проверить списания Stars', 'check-stars') : ''}
    ${operations.map(action => gButton(autoGiftActions[action][0], 'order-action', action)).join('')}</div>
  </div>` : '';
  const list = data.tasks.map(item => `<button class="autosmm-order" type="button" data-gift-action="order" data-gift-value="${gE(item.id)}"
    aria-pressed="${autoGift.order === item.id}"><strong>#${gE(item.orderId)}</strong>${gBadge(autoGiftStatuses[item.status] || item.status, item.status)}
    <small>${item.sent} из ${item.gifts}</small></button>`).join('');
  return list ? `<div class="autosmm-queue"><div class="autosmm-order-list" aria-label="Заказы">${list}</div>${order}</div>`
    : '<p class="autosmm-empty">Заказов пока нет. Привяжите лот и выберите режим выдачи в настройках.</p>';
}

function autoGiftLots(storeId) {
  if (!storeId) return [];
  const inventory = typeof lotsPageState === 'undefined' ? null : lotsPageState.inventory;
  const content = inventory?.storeId === storeId ? inventory : state.storeContent;
  return String(content?.storeId) === storeId ? (content.lots || [])
    .filter(lot => /^[1-9]\d{0,19}$/.test(String(lot.id))).slice(0, 250) : [];
}

function autoGiftLotId(input) {
  const value = String(input || '').trim();
  if (/^[1-9]\d{0,19}$/.test(value)) return value;
  try {
    const url = new URL(value);
    const id = url.searchParams.get('id') || url.searchParams.get('offer');
    if (url.origin === 'https://funpay.com' && /^\/lots\/(offer|offerEdit)\/?$/.test(url.pathname) && /^[1-9]\d{0,19}$/.test(id || '')) return id;
  } catch { /* An incomplete value stays in the draft. */ }
  return '';
}

function autoGiftQuote(ids, gifts) {
  if (!ids.length || ids.some(id => !id)) return null;
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  let total = 0;
  for (const [id, count] of counts) {
    const gift = gifts.find(item => item.id === id);
    if (!gift || (gift.remaining != null && gift.remaining < count)) return null;
    total += gift.stars * count;
  }
  return total;
}

function autoGiftCostLabel(ids, data) {
  const total = autoGiftQuote(ids, data.telegram?.gifts || []);
  if (total === null) return ids.every(Boolean) ? 'Проверьте наличие подарков в наборе.' : 'Выберите подарки, чтобы увидеть стоимость.';
  return total + ' ⭐ за единицу лота' + (data.orderBudget && total > data.orderBudget ? ' · выше лимита на заказ' : '');
}

function autoGiftExposure(ids, units, data) {
  const price = autoGiftQuote(ids, data.telegram?.gifts || []);
  const quantity = Number(units || Math.floor(20 / ids.length));
  if (!price || !Number.isInteger(quantity) || quantity < 1 || quantity * ids.length > 20) return '';
  const spend = price * quantity;
  const parts = [`При заказе на ${quantity} ед. потребуется ${spend} ⭐. Подарков к отправке — ${quantity * ids.length}.`];
  if (data.orderBudget && spend > data.orderBudget) parts.push('Такая выдача превысит сохранённый лимит на заказ.');
  if (Number.isSafeInteger(data.telegram?.balance) && spend + (data.buffer || 0) > data.telegram.balance)
    parts.push('По последней проверке баланса с учётом резерва недостаточно.');
  return parts.join(' ');
}

function autoGiftMessagePreview(template) {
  const example = { order_id: 'AB123456', total_sent: 4, amount: 2, total_stars: 80 };
  return (template.trim() || 'Заказ #{order_id}: отправлено подарков — {total_sent}. Проверьте их в Telegram и подтвердите заказ на FunPay.')
    .replace(/\{(order_id|total_sent|amount|total_stars)\}/g, (_, key) => example[key]);
}

function autoGiftLinkMarkup() {
  const link = autoGift.link;
  if (!link) return '';
  const qr = /^data:image\/png;base64,[A-Za-z0-9+/=]{1,65000}$/.test(link.qr || '') ? link.qr : '';
  const state = {
    starting: '<p role="status">Запрашиваем QR-код у Telegram…</p>',
    qr: qr ? `<p>Откройте Telegram на телефоне → Настройки → Устройства → Подключить устройство. Отсканируйте QR-код.</p><img width="192" height="192" alt="QR-код для подключения аккаунта Telegram" src="${gE(qr)}">`
      : '<p role="status">Обновляем QR-код Telegram…</p>',
    password: '<form data-gift-form="account-password"><label class="field">Облачный пароль Telegram<input class="input" type="password" name="password" autocomplete="off" required maxlength="256"></label><button type="submit" class="button button--primary">Подтвердить пароль</button></form>',
    checking: '<p role="status">Проверяем вход…</p>',
    authorized: `<p>Telegram подтвердил ${gE(link.account?.username ? '@' + link.account.username : 'аккаунт ' + link.account?.id)}.</p>${gButton('Сохранить этот аккаунт', 'save-account', '', true)}`,
    failed: '<p role="alert">Telegram не подтвердил вход. Отмените попытку и создайте новый QR-код.</p>',
  }[link.stage] || '';
  return state + '<div class="autosmm-bar">' + gButton('Проверить подключение', 'check-account') + gButton('Отменить подключение', 'cancel-account') + '</div>';
}

function autoGiftAccountsMarkup(data, paused) {
  if (!data.accountAvailable && !data.accounts?.length && data.source !== 'account') return '';
  const accountBased = data.source === 'account';
  return `<div class="autosmm-provider">
    <h3>Telegram-аккаунты отправителей</h3>
    <p>Пополняйте Stars в «Мои звёзды» на выбранном аккаунте. Один заказ оплачивается с одного аккаунта.</p>
    <dl class="autosmm-facts"><div><dt>Отправитель</dt><dd>${accountBased ? 'Telegram-аккаунт' : 'Персональный бот'}</dd></div>
    <div><dt>Аккаунтов</dt><dd>${data.accounts?.length || 0}</dd></div><div><dt>Stars на аккаунтах</dt><dd>${Number.isSafeInteger(data.telegram?.totalBalance) ? gE(data.telegram.totalBalance) + ' ⭐' : 'Не проверено'}</dd></div></dl>
    ${data.accountCooldownUntil && Date.parse(data.accountCooldownUntil) > Date.now() ? `<p role="status">Telegram ограничил выдачу до ${gE(new Date(data.accountCooldownUntil).toLocaleString('ru-RU'))}.</p>` : ''}
    <div class="autosmm-mappings">${(data.accounts || []).map(account => `<article><span><strong>${gE(account.username ? '@' + account.username : 'Аккаунт ' + account.id)}</strong><small>${Number.isSafeInteger(account.balance)
      ? gE(account.balance) + ' ⭐' : account.status ? 'Нужно проверить подключение' : 'Баланс не проверен'}</small></span>
      ${paused && data.accountAvailable ? gButton('Отключить', 'remove-account', account.id) : ''}</article>`).join('')}</div>
    ${paused && data.accountAvailable && !autoGift.link ? `<p>Подключайте свой аккаунт для продаж. Подтверждение QR создаёт сессию «ZetSlay Auto GIFT», которую можно завершить в разделе «Устройства».</p>
      <div class="autosmm-bar">${(data.accounts?.length || 0) < 5 ? gButton('Подключить по QR-коду', 'start-account', '', true) : ''}
      ${!accountBased && data.accounts?.length ? gButton('Выдавать с аккаунтов', 'source', 'account') : ''}</div>` : ''}
    ${data.accountAvailable && (data.accounts?.length || 0) < 5 ? `<p>Чтобы подключить аккаунт по номеру телефона, откройте персонального бота и выберите «Auto GIFT → Telegram-аккаунты → Подключить по номеру».</p>
      ${/^[a-zA-Z0-9_]{4,32}$/.test(data.personalBotUsername || '') ? `<a class="button" href="https://t.me/${data.personalBotUsername}" target="_blank" rel="noopener noreferrer">Открыть персонального бота</a>` : '<a href="#telegram">Перейти к настройкам персонального бота</a>'}` : ''}
    <div data-gift-link>${autoGiftLinkMarkup()}</div>
  </div>`;
}

function autoGiftSettings(data) {
  const paused = data.mode === 'paused';
  const draft = autoGift.draft;
  const gifts = data.telegram?.gifts || [];
  const lots = autoGiftLots(data.storeId);
  const lotOptions = lots.map(lot => `<option value="${gE(lot.id)}" ${String(lot.id) === autoGiftLotId(draft.lotId) ? 'selected' : ''}>${gE(lot.title || lot.description || 'Лот FunPay')} · #${gE(lot.id)}</option>`).join('');
  const wrongStore = data.mappedStoreId && data.storeId && data.mappedStoreId !== data.storeId;
  const canEdit = paused && !wrongStore;
  const slots = draft.gifts || [''];
  const maxUnits = Math.floor(20 / slots.length);
  const options = chosen => gifts.map(gift => `<option value="${gE(gift.id)}" ${chosen === gift.id ? 'selected' : ''}>${gE(gift.emoji)} · ${gE(gift.stars)} ⭐${gift.remaining !== null ? ` · осталось ${gE(gift.remaining)}` : ''}</option>`).join('');
  const selections = slots.map((id, index) =>
    `<label class="field">Подарок ${index + 1}<select class="input" name="gift" required><option value="">Выберите подарок</option>${id && !gifts.some(gift => gift.id === id) ? `<option value="" selected>Подарок недоступен</option>` : ''}${options(id)}</select></label>`).join('');
  return `<div class="autosmm-settings">
    <strong>Режим выдачи · ${gE(autoGiftModes[data.mode])}</strong>
    <div class="autosmm-bar">${[['review','С проверкой'],['auto','Автоматически'],['paused','Пауза']].map(([mode,label]) => gButton(label, 'mode', mode, mode === data.mode, mode === data.mode)).join('')}</div>
    ${!data.storeId ? '<p>Подключите магазин <a href="#connection">в разделе «Аккаунт FunPay»</a>.</p>' : ''}
    ${!data.botConnected && data.source !== 'account' ? '<p>Активируйте <a href="#telegram">персонального Telegram-бота</a>, чтобы загрузить подарки.</p>' : ''}
    ${wrongStore ? '<p class="autosmm-warning">Привязки относятся к предыдущему магазину. На паузе удалите их, чтобы настроить текущий.</p>' : ''}
    ${!paused ? '<p>Чтобы изменить лимиты и наборы, поставьте выдачу на паузу.</p>' : ''}
    ${autoGiftAccountsMarkup(data, paused)}
    <form data-gift-form="budgets"><fieldset class="autosmm-provider" ${paused ? '' : 'disabled'}>
      <legend>Лимиты Stars</legend>
      <label class="field">На заказ<input class="input" name="orderBudget" type="number" min="1" max="100000" required value="${gE(autoGift.budgets.orderBudget ?? (data.orderBudget || ''))}"></label>
      <label class="field">На сутки<input class="input" name="dailyBudget" type="number" min="1" max="1000000" required value="${gE(autoGift.budgets.dailyBudget ?? (data.dailyBudget || ''))}"></label>
      <button type="submit" class="button button--primary">Сохранить лимиты</button>
    </fieldset></form>
    ${(data.source === 'account' ? data.accounts?.length : data.botConnected) ? `<div class="autosmm-bar">${gButton(gifts.length ? 'Обновить подарки и баланс' : 'Загрузить подарки из Telegram', 'diagnose', '', !gifts.length)}
      ${data.telegram?.checkedAt ? `<small>Проверено ${gE(new Date(data.telegram.checkedAt).toLocaleString('ru-RU'))}</small>` : ''}</div>` : ''}
    <form data-gift-form="mapping"><fieldset class="autosmm-provider" ${canEdit ? '' : 'disabled'}>
      <legend>Привязка подарков к лоту</legend>
      ${lotOptions ? `<label class="field">Лоты вашего магазина<select class="input" data-gift-lot-picker><option value="">Выберите лот</option>${lotOptions}</select></label>`
        : '<p>Лоты появятся после синхронизации. Можно указать лот вручную.</p>'}
      <label class="field">Номер или ссылка на лот FunPay<input class="input" name="lotId" required maxlength="240" autocomplete="off" value="${gE(draft.lotId)}"></label>
      ${gifts.length ? `${selections}<p data-gift-quote aria-live="polite">${gE(autoGiftCostLabel(slots, data))}</p>
        <div class="autosmm-bar">${slots.length < 10 ? gButton('Добавить подарок', 'more') : ''}${slots.length > 1 ? gButton('Убрать последний', 'less') : ''}</div>`
        : '<p>Загрузите доступные подарки из Telegram, чтобы составить набор.</p>'}
      <label class="field">Максимум единиц лота в заказе<input class="input" name="maxUnits" type="number" min="1" max="${maxUnits}" placeholder="${maxUnits}" value="${gE(draft.maxUnits)}"></label>
      <small data-gift-exposure aria-live="polite">${gE(autoGiftExposure(slots, draft.maxUnits, data))}</small>
      <label class="autosmm-check"><input type="checkbox" name="requireApproval" ${draft.requireApproval ? 'checked' : ''}>Всегда подтверждать отправку для этого лота</label>
      <div class="autosmm-bar"><button type="submit" class="button button--primary" ${gifts.length && data.storeId && (data.source === 'account' || data.botConnected) ? '' : 'disabled'}>Сохранить привязку</button>
      ${draft.lotId || draft.gifts?.some(Boolean) ? gButton('Очистить черновик', 'clear-draft') : ''}</div>
    </fieldset></form>
    <h4>Сохранённые привязки · ${data.mappings.length}</h4>
    <div class="autosmm-mappings">${data.mappings.map(item => `<article><span><strong>${gE(lots.find(lot => String(lot.id) === item.lotId)?.title || 'Лот #' + item.lotId)}</strong>
      <small>${item.giftIds.length} шт. · ${gE(item.cost)} ⭐ · до ${item.maxUnits ?? Math.floor(20 / item.giftIds.length)} ед.${item.requireApproval ? ' · с подтверждением' : ''}</small></span>
      ${paused ? `<div class="autosmm-bar">${gButton('Изменить', 'edit', item.lotId)}${gButton('Удалить', 'remove', item.lotId)}</div>` : ''}</article>`).join('')}</div>
    <form data-gift-form="messages"><fieldset class="autosmm-provider" ${paused ? '' : 'disabled'}>
      <legend>Сообщения и резерв Stars</legend>
      <label class="field">Подпись к подарку<textarea class="input" name="giftText" maxlength="128" rows="2">${gE(autoGift.messages.giftText ?? data.messages?.giftText)}</textarea></label>
      <label class="field">Сообщение после выдачи<textarea class="input" name="success" maxlength="800" rows="3">${gE(autoGift.messages.success ?? data.messages?.success)}</textarea></label>
      <small>Переменные {order_id}, {total_sent}, {amount}, {total_stars}. Пустое поле использует стандартное сообщение.</small>
      <div><strong>Пример сообщения покупателю</strong><p data-gift-preview style="white-space:pre-wrap;overflow-wrap:anywhere">${gE(autoGiftMessagePreview(autoGift.messages.success ?? data.messages?.success ?? ''))}</p></div>
      <label class="field">Неснижаемый остаток Stars<input class="input" name="buffer" type="number" min="0" max="100000" value="${gE(autoGift.messages.buffer ?? data.buffer ?? 0)}"></label>
      <small>Если после выдачи осталось бы меньше, заказ остановится на проверку.</small>
      <button type="submit" class="button button--primary">Сохранить сообщения и резерв</button>
    </fieldset></form>
  </div>`;
}

function autoGiftRender() {
  if (location.hash.startsWith('#plugins/' + autoGiftId)) renderPluginPage();
}

async function autoGiftRequest(action, body = {}) {
  if (!authState.token || autoGift.busy || autoGift.scope !== autoGiftScope()) return;
  const scope = autoGift.scope;
  const revision = ++autoGift.revision;
  autoGift.busy = true;
  autoGift.error = '';
  const panel = document.querySelector('[data-auto-gift]');
  panel?.setAttribute('aria-busy', 'true');
  panel?.setAttribute('inert', '');
  const current = () => scope === autoGiftScope() && revision === autoGift.revision;
  try {
    const options = { authenticated: true, signal: AbortSignal.timeout(30000) };
    const data = await apiRequest('/api/v1/plugins/auto-gift/' + (action === 'status' ? 'status' : 'action'),
      action === 'status' ? options : { ...options, method: 'POST', body: { action, body } });
    if (!current()) return;
    if (autoGift.data?.storeId && data.storeId && data.storeId !== autoGift.data.storeId) autoGift.draft = {};
    autoGift.data = data;
    if (Object.hasOwn(data, 'link')) { autoGift.link = data.link; autoGiftPollAccount(); }
    if (action === 'mapping') autoGift.draft = {};
    if (action === 'budgets') autoGift.budgets = {};
    if (action === 'messages') autoGift.messages = {};
    const message = { mapping: 'Привязка сохранена', budgets: 'Лимиты Stars сохранены', remove: 'Привязка удалена',
      'account-link-save': 'Аккаунт Telegram подключён', 'account-remove': 'Аккаунт отключён', messages: 'Настройки сохранены' }[action];
    if (message) showToast(message, 'success');
  } catch (error) {
    if (current()) {
      if (action.startsWith('account-link-') && autoGift.link?.expiresAt <= Date.now()) autoGift.link = null;
      autoGift.error = humanError(error);
    }
  } finally {
    if (current()) {
      autoGift.busy = false;
      panel?.removeAttribute('inert');
      autoGiftRender();
    }
  }
}

function autoGiftPollAccount() {
  clearTimeout(autoGift.linkTimer);
  const link = autoGift.link;
  const scope = autoGift.scope;
  if (!link || ['password', 'authorized', 'failed'].includes(link.stage)) return;
  autoGift.linkTimer = setTimeout(async () => {
    if (scope !== autoGiftScope() || autoGift.link?.id !== link.id || !location.hash.startsWith('#plugins/' + autoGiftId)) return;
    try {
      if (autoGift.busy) return autoGiftPollAccount();
      const data = await apiRequest('/api/v1/plugins/auto-gift/action', { authenticated: true, method: 'POST',
        body: { action: 'account-link-status', body: { id: link.id } }, signal: AbortSignal.timeout(8000) });
      if (scope !== autoGiftScope() || autoGift.link?.id !== link.id || autoGift.busy) return;
      const changed = autoGift.link.stage !== data.link.stage || autoGift.link.qr !== data.link.qr;
      autoGift.link = data.link;
      const target = document.querySelector('[data-gift-link]');
      if (target && changed) target.innerHTML = autoGiftLinkMarkup();
      autoGiftPollAccount();
    } catch {
      if (scope !== autoGiftScope() || autoGift.link?.id !== link.id) return;
      if (Date.now() < link.expiresAt) autoGiftPollAccount();
      else {
        autoGift.link = null;
        autoGift.error = 'Срок подключения истёк. Создайте новый QR-код.';
        autoGiftRender();
      }
    }
  }, 2500);
}

function rememberAutoGiftDraft() {
  const messages = document.querySelector('[data-gift-form="messages"]');
  if (messages && !messages.querySelector('fieldset')?.disabled) autoGift.messages = Object.fromEntries(new FormData(messages));
  const budgetForm = document.querySelector('[data-gift-form="budgets"]');
  if (budgetForm && !budgetForm.querySelector('fieldset')?.disabled) {
    const values = new FormData(budgetForm);
    autoGift.budgets = { orderBudget: values.get('orderBudget'), dailyBudget: values.get('dailyBudget') };
  }
  const form = document.querySelector('[data-gift-form="mapping"]');
  if (!form || form.querySelector('fieldset')?.disabled) return;
  const values = new FormData(form);
  autoGift.draft = { lotId: values.get('lotId'), gifts: values.has('gift') ? values.getAll('gift') : autoGift.draft.gifts,
    maxUnits: values.get('maxUnits'), requireApproval: values.has('requireApproval') };
}

document.addEventListener('change', event => {
  const form = event.target.closest?.('[data-auto-gift] [data-gift-form="mapping"]');
  if (!form) return;
  if (event.target.matches('[data-gift-lot-picker]') && event.target.value) {
    form.elements.lotId.value = event.target.value;
    form.elements.lotId.setCustomValidity('');
  }
  rememberAutoGiftDraft();
  const quote = form.querySelector('[data-gift-quote]');
  if (quote) quote.textContent = autoGiftCostLabel(autoGift.draft.gifts || [''], autoGift.data);
  form.querySelector('[data-gift-exposure]').textContent = autoGiftExposure(autoGift.draft.gifts || [''], autoGift.draft.maxUnits, autoGift.data);
});

document.addEventListener('input', event => {
  const input = event.target;
  if (input.matches?.('[data-gift-form="messages"] [name="success"]'))
    input.form.querySelector('[data-gift-preview]').textContent = autoGiftMessagePreview(input.value);
  if (input.matches?.('[data-gift-form="mapping"] [name="maxUnits"]'))
    input.form.querySelector('[data-gift-exposure]').textContent = autoGiftExposure(new FormData(input.form).getAll('gift'), input.value, autoGift.data);
  if (event.target.matches?.('[data-gift-form="mapping"] [name="lotId"]')) event.target.setCustomValidity('');
});

document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-auto-gift] [data-gift-action]');
  if (!button || autoGift.busy || autoGift.scope !== autoGiftScope()) return;
  const { giftAction: action, giftValue: value } = button.dataset;
  rememberAutoGiftDraft();
  if (action === 'reload') return void autoGiftRequest('status');
  if (action === 'diagnose') return void autoGiftRequest('diagnose');
  if (action === 'check-stars') return void autoGiftRequest('task', { id: autoGift.order, operation: action });
  if (action === 'check-account' && autoGift.link) return void autoGiftRequest('account-link-status', { id: autoGift.link.id });
  if (action === 'cancel-account' && autoGift.link) return void autoGiftRequest('account-link-cancel', { id: autoGift.link.id });
  if (action === 'save-account' && autoGift.link) return void autoGiftRequest('account-link-save', { id: autoGift.link.id, confirmed: true });
  if (action === 'confirm' && autoGift.intent) {
    const { action, body } = autoGift.intent;
    autoGift.intent = null;
    return void autoGiftRequest(action, body);
  }
  autoGift.intent = null;
  if (action === 'start-account') autoGift.intent = { tab: 'settings', action: 'account-link-start', body: { confirmed: true },
    question: 'Создать сессию для отправки подарков со Stars вашего Telegram-аккаунта?' };
  if (action === 'remove-account') autoGift.intent = { tab: 'settings', action: 'account-remove', body: { id: value, confirmed: true },
    question: 'Отключить аккаунт для новых отправок? Завершить его сессию можно в разделе «Устройства» Telegram.' };
  if (action === 'source') autoGift.intent = { tab: 'settings', action, body: { source: value },
    question: 'Переключить отправителя на аккаунты Telegram? Незавершённые заказы привязаны к прежнему способу выдачи.' };
  if (action === 'tab') autoGift.tab = value;
  if (action === 'order') autoGift.order = value;
  if (action === 'more') autoGift.draft.gifts.push('');
  if (action === 'less') autoGift.draft.gifts.pop();
  if (action === 'clear-draft') autoGift.draft = {};
  if (action === 'edit') {
    const item = autoGift.data.mappings.find(item => item.lotId === value);
    autoGift.draft = { lotId: item.lotId, gifts: [...item.giftIds], maxUnits: item.maxUnits ?? '', requireApproval: item.requireApproval === true };
  }
  if (action === 'remove') autoGift.intent = { tab: 'settings', action, body: { lotId: value }, question: 'Удалить привязку? История заказа сохранится.' };
  if (action === 'mode') {
    if (value === 'paused') return void autoGiftRequest('mode', { mode: value });
    autoGift.intent = { tab: 'settings', action, body: { mode: value, confirmed: true }, question: `Включить режим «${autoGiftModes[value]}» с расходом Stars в пределах лимитов?` };
  }
  if (action === 'order-action') autoGift.intent = {
    tab: 'orders', action: 'task', body: { id: autoGift.order, operation: value, confirmed: true }, question: autoGiftActions[value][1],
  };
  autoGiftRender();
  if (action === 'edit') document.querySelector('[data-gift-form="mapping"] [name="lotId"]')?.focus();
  if (autoGift.intent) document.getElementById('gift-confirmation')?.focus();
  else if (action === 'order') document.querySelector('[data-auto-gift] .autosmm-detail h3')?.focus();
  else if (action === 'tab') document.querySelector('[data-auto-gift] [data-gift-action="tab"][aria-pressed="true"]')?.focus();
});

document.addEventListener('submit', event => {
  const form = event.target.closest?.('[data-auto-gift] [data-gift-form]');
  if (!form) return;
  event.preventDefault();
  if (autoGift.busy || autoGift.scope !== autoGiftScope()) return;
  const values = new FormData(form);
  rememberAutoGiftDraft();
  if (form.dataset.giftForm === 'mapping') {
    const lotId = autoGiftLotId(values.get('lotId'));
    if (!lotId) {
      form.elements.lotId.setCustomValidity('Укажите номер лота или ссылку на карточку лота FunPay.');
      form.elements.lotId.reportValidity();
      return;
    }
    const maxUnits = values.get('maxUnits');
    void autoGiftRequest('mapping', { lotId, giftIds: values.getAll('gift'), requireApproval: values.has('requireApproval'),
      ...(maxUnits ? { maxUnits: Number(maxUnits) } : {}) });
  } else if (form.dataset.giftForm === 'messages') {
    void autoGiftRequest('messages', { giftText: values.get('giftText'), success: values.get('success'), buffer: Number(values.get('buffer')) });
  } else if (form.dataset.giftForm === 'account-password' && autoGift.link) {
    const password = values.get('password');
    form.reset();
    void autoGiftRequest('account-link-password', { id: autoGift.link.id, password });
  } else {
    void autoGiftRequest('budgets', { orderBudget: Number(values.get('orderBudget')), dailyBudget: Number(values.get('dailyBudget')) });
  }
});
