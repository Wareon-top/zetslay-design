/* Lifetime licenses and subscription access are distinct; only server payment records grant a license. */
function pluginPurchaseModel(plugin, pricing = typeof ZetSlayPricing === 'object' ? ZetSlayPricing : null) {
  const rarity = typeof pluginRarity === 'function' ? pluginRarity(plugin) : { key:'common', label:'Обычный' };
  const amount = typeof pluginCatalogPrice === 'function' ? pluginCatalogPrice(plugin)
    : typeof plugin.priceRub === 'number' && Number.isFinite(plugin.priceRub) && plugin.priceRub >= 0 && Number.isSafeInteger(Math.round(plugin.priceRub * 100)) ? Math.round(plugin.priceRub * 100) : null;
  const format = minor => new Intl.NumberFormat('ru-RU', { minimumFractionDigits:minor % 100 ? 2 : 0, maximumFractionDigits:2 }).format(minor / 100) + ' ₽';
  const available = !plugin.planned && plugin.published !== false;
  const quotes = pricing && Array.isArray(pricing.plans) && typeof pricing.quote === 'function'
    ? pricing.plans.map(plan => pricing.quote(plan.id, 'month')).filter(quote => quote && quote.months === 1 && Number.isSafeInteger(quote.totalKopecks) && quote.totalKopecks > 0 && Array.isArray(quote.includes) && quote.includes.includes(rarity.key)) : [];
  quotes.sort((a,b) => a.totalKopecks - b.totalKopecks || String(a.planId).localeCompare(String(b.planId)));
  const quote = quotes[0] || null;
  const names = { common:'обычные', advanced:'продвинутые', ultra:'ультра', legendary:'легендарные' };
  return { available, amount, price:amount === null ? 'Цена уточняется' : amount === 0 ? 'Бесплатно' : format(amount),
    plan:quote ? { id:quote.planId, name:quote.name, price:format(quote.totalKopecks),
      levels:['common','advanced','ultra','legendary'].filter(key => quote.includes.includes(key)).map(key => names[key]).join(', ') } : null };
}

function pluginPurchaseOptionsMarkup(plugin) {
  const model = pluginPurchaseModel(plugin);
  if (plugin.id === 'zetslay.auto-gift' && model.available && model.amount === 0) {
    return `<div class="plugin-purchase-options" aria-label="Доступ к Auto GIFT">
      <section class="plugin-purchase-option">
        <h2>Бесплатно</h2>
        <p>Auto GIFT доступен с активного тарифа «Старт». Баланс Stars и отправитель настраиваются после установки.</p>
        <a class="button button--ghost button--wide" href="#billing">Посмотреть тарифы</a>
      </section>
    </div>`;
  }
  const starsRelay = plugin.id === 'zetslay.stars-relay';
  const owned = typeof authState !== 'undefined' && authState.workspace?.pluginLicenses?.includes(plugin.id) === true;
  if(!owned&&model.available&&globalThis.zsGeminiOffer?.active(plugin.id)){
    const offer=globalThis.zsGeminiOffer;
    return `<div class="plugin-purchase-options"><section class="plugin-purchase-option zs-gm-offer">
      <span class="plugin-page-eyebrow">До конца акции</span>
      <h2>Бесплатно на всех тарифах</h2>${offer.clock()}
      <p>До ${offer.until} плагин доступен с любой активной подпиской. Товары оплачиваются отдельно.</p>
      <p>После акции — с тарифа «Рост» или с бессрочной лицензией за 49 ₽. Автосписания за плагин нет.</p>
      </section></div>`;
  }
  if (owned) {
    const accessBlocked = typeof subscriptionPluginAllowed === 'function' && !subscriptionPluginAllowed(plugin.id);
    const accessNote = starsRelay ? 'Для работы с купленной лицензией нужен действующий платный тариф ZetSlay. Подойдёт любой.'
      : 'Откройте подписку и проверьте доступ к плагину.';
    const nextStep = !model.available ? 'Модуль сейчас недоступен.'
      : accessBlocked ? accessNote
      : plugin.active ? 'Настройки плагина доступны на этой странице.'
      : plugin.installed ? 'Включите плагин и откройте его настройки.'
      : 'Нажмите «Установить и включить», затем настройте плагин на этой странице.';
    return `<div class="plugin-purchase-options" aria-label="Бессрочная лицензия">
      <section class="plugin-purchase-option plugin-purchase-option--lifetime">
        <span class="plugin-page-eyebrow">Бессрочная лицензия</span>
        <h2>Лицензия уже куплена</h2>
        <p>${nextStep} Повторная покупка не требуется.</p>
        ${model.available && accessBlocked ? '<a class="button button--ghost button--wide" href="#billing">Открыть подписку</a>' : ''}
      </section>
    </div>`;
  }
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const plan = model.plan;
  return `<div class="plugin-purchase-options" aria-label="Варианты доступа к плагину">
    <section class="plugin-purchase-option plugin-purchase-option--lifetime" aria-label="Разовая покупка">
      <div class="plugin-purchase-option__heading"><span>Разовая покупка</span><strong>Без продления лицензии</strong></div>
      <h2>Плагин навсегда</h2><div class="plugin-page-price">${safe(model.price)}${model.amount > 0 ? '<small>один раз</small>' : ''}</div>
      <p>${model.amount === 0 ? 'Лицензия на этот плагин — без отдельной оплаты. Для его работы нужен активный доступ к сервису.' : 'Разовая покупка закрепляет бессрочную лицензию на этот плагин. Повторно оплачивать лицензию не нужно.'}</p>
      <p class="plugin-purchase-option__requires-access"><strong>Для работы нужна активная подписка ZetSlay.</strong> ${starsRelay ? 'С бессрочной лицензией Stars Relay подойдёт любой платный тариф. В пробный период Stars Relay недоступен.' : 'Это условие действует и для плагинов, купленных навсегда. Подойдёт также действующий пробный период с учётом доступных в нём редкостей.'}</p>
      ${model.amount === 0 && model.available ? '<p class="plugin-purchase-option__availability">Этот модуль можно установить бесплатно.</p>' : `<button class="button button--primary button--wide" type="button" ${model.available&&model.amount>0?`data-plugin-buy="${safe(plugin.id)}"`:'disabled'}>${!model.available ? 'Пока недоступен' : 'Купить навсегда с баланса'}</button><p class="plugin-purchase-option__availability">${!model.available ? 'Покупка станет доступна после публикации модуля.' : 'Пополнение внутреннего баланса — только через Platega. Цена проверяется перед списанием.'}</p>`}
    </section>
    <div class="plugin-purchase-options__divider"><span>или тариф с этим плагином</span></div>
    <section class="plugin-purchase-option plugin-purchase-option--subscription" aria-label="Подписка на месяц">
      <div class="plugin-purchase-option__heading"><span>Подписка на месяц</span><strong>Набор плагинов</strong></div>
      ${plan ? `<h2>Тариф «${safe(plan.name)}»</h2><div class="plugin-page-price">${safe(plan.price)}<small>за 1 месяц</small></div><p>Этот плагин и все опубликованные собственные плагины ZetSlay включённых редкостей: ${safe(plan.levels)}.</p><p class="plugin-purchase-option__term">Сервис и включённые плагины доступны на оплаченный месяц. Автоматических списаний нет.</p>${model.available ? `<a class="button button--ghost button--wide" href="#billing" data-plugin-subscription="${safe(plan.id)}" data-plugin-subscription-id="${safe(plugin.id)}">Посмотреть условия тарифа</a>` : '<button class="button button--ghost button--wide" type="button" disabled>Модуль пока недоступен</button>'}` : '<h2>Сравнить тарифы</h2><p>Условия подписки сейчас не загружены. Откройте раздел «Подписка», чтобы посмотреть актуальный состав и стоимость.</p><a class="button button--ghost button--wide" href="#billing">Перейти к тарифам</a>'}
    </section>
    <p class="plugin-purchase-options__note">Без активного тарифа или пробного периода синхронизация магазина и работа плагинов приостанавливаются. Бессрочная лицензия сохраняется. Прокси, покупки у поставщиков и комиссии площадок оплачиваются отдельно.</p>
  </div>`;
}

(() => {
  if (typeof pluginPageMarkup !== 'function' || pluginPageMarkup.purchaseOptions) return;
  const previous = pluginPageMarkup;
  pluginPageMarkup = function(plugin) {
    const html = previous(plugin);
    return html.replace(/<span class="plugin-page-eyebrow">В вашем кабинете<\/span><div class="plugin-page-price">[\s\S]*?<\/div><p class="plugin-page-price-note">[\s\S]*?<\/p>/, () => pluginPurchaseOptionsMarkup(plugin));
  };
  Object.assign(pluginPageMarkup, previous);
  pluginPageMarkup.purchaseOptions = true;
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-plugin-subscription]');
    const root = document.querySelector('[data-plugin-page]');
    if (!button || button.disabled || !root?.contains(button) || typeof authState === 'undefined' || !authState.user || !authState.token) return;
    const plugin = typeof state !== 'undefined' && state.plugins.find(entry => entry.id === button.dataset.pluginSubscriptionId);
    const model = plugin && pluginPurchaseModel(plugin);
    if (!model?.available || !model.plan || model.plan.id !== button.dataset.pluginSubscription) return;
    if (typeof setView !== 'function' || typeof openBillingDialog !== 'function') return;
    event.preventDefault();
    setView('billing');
    const month = document.querySelector('[data-billing-pricing] [data-pricing-period="month"]');
    if (!month || typeof month.click !== 'function') return;
    month.click();
    openBillingDialog(model.plan.id, button);
  });
  if (typeof renderPluginPage === 'function') renderPluginPage();
})();
