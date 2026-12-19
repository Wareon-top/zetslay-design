/* Only the owner submits new credentials. Stored secrets are never returned. */
const gmVendor=v=>v==='r1x'?'Auto Gemini':'Grade Market';
const geminiView = { session:null, workspace:null, data:null, busy:false, error:'', revision:0 };
const geminiLabels = {
  discovering:'Проверяем заказ',review:'Ждёт подтверждения',queued:'В очереди',purchasing:'Проверяем покупку',
  processing:'Поставщик готовит товар',purchased:'Оплачено, ожидает отправки',delivered:'Выдано',blocked:'На проверке',
  stopped:'Выдача остановлена',purchase_unknown:'Сверьте покупку у поставщика',supplier_check:'Проверьте товар у поставщика',
  delivery_hold:'Проверьте статус заказа на FunPay',delivery_unknown:'Сверьте последнее сообщение в чате FunPay'
};
const geminiReasons = {
  product_unavailable:'Недостаточно товара или изменились условия позиции.',price_changed:'Цена превышает заданный предел или нарушает минимальную разницу.',
  insufficient_balance:'Проверьте баланс, разовый и суточный лимиты поставщика.',disabled:'Проверьте разрешения на покупку и выдачу.',
  invalid_delivery:'Состав, формат или сумма ответа не совпали с заказом. Товар не отправлен.',
  FULFILLMENT_CONFLICT:'У заказа уже есть другой исполнитель.',order_changed:'Заказ или получатель изменился.',
  order_invalid:'Нужен обычный оплаченный заказ в рублях.',mapping_changed:'Условия привязки изменены. Проверьте заказ вручную.',
  key_changed:'Изменился ключ магазина. Проверьте историю поставщика.',supplier_unavailable:'Поставщик не подтвердил операцию.',
  check_chat:'Если товар уже есть в чате, отметьте его выданным.',failed:'Поставщик сообщил об ошибке. Проверьте возврат на баланс.',
  refunded:'Возврат у поставщика',partially_refunded:'Частичный возврат у поставщика',return_requested:'Открыта заявка на возврат'
};
function geminiScope() {
  const v=geminiView,w=authState.workspace?.id;
  if(v.session!==sessionGeneration||v.workspace!==w||v.token!==authState.token)
    Object.assign(v,{session:sessionGeneration,workspace:w,token:authState.token,data:null,busy:false,error:'',revision:v.revision+1});
  return v;
}
async function geminiRequest(action,body={}) {
  const v=geminiScope();
  if(v.busy||!authState.token)return;
  const revision=++v.revision;
  v.busy=true;v.error='';
  const refresh=()=>{if(location.hash.includes('zetslay.gemini-links'))renderPluginPage();};
  refresh();
  try {
    const status=action==='status';
    const result=await apiRequest('/api/v1/plugins/gemini-links/'+(status?'status':'action'),{
      authenticated:true,signal:AbortSignal.timeout(200000),...(status?{}:{method:'POST',body:{action,body}})
    });
    if(geminiScope().revision===revision)v.data=result;
  } catch(e) {
    if(geminiScope().revision===revision)v.error=e.message||'Обновите статус перед повтором.';
  } finally {
    if(geminiScope().revision===revision){v.busy=false;refresh();}
  }
}
function geminiTelegram() {
  const name=String(state.onboarding?.telegram?.bot?.username||'').replace(/^@/,'');
  const linked=state.onboarding?.telegram?.linked!==false&&/^[a-z0-9_]{5,32}$/i.test(name);
  return linked?'<a class="button button--ghost" target="_blank" rel="noopener noreferrer" href="https://t.me/'+name+'?start=gemini">Управлять в Telegram ↗</a>':
    '<a class="button button--ghost" href="#telegram">Подключить Telegram</a>';
}
function geminiLinksNav(plugin) {
  return '<div class="gm-links"><button class="button button--primary" type="button" data-gm-open="gemini-panel">'+
    (plugin.installed?'Управление и настройки':'Как настроить плагин')+'</button>'+geminiTelegram()+'</div>';
}
function geminiCredentials(s,esc,btn,mode,busy){
  if(!s)return '';
  const bound=s.credentialStore;
  const remove=bound?btn('Отключить Grade Market','disconnect','',mode!=='paused'):'';
  if(bound&&bound!==s.storeId)return `<p>Ключи привязаны к магазину № ${esc(bound)}. Для другого магазина отключите прежнюю привязку.</p>${remove}`;
  if(!s.storeId||s.configured&&!bound)return '';
  if(mode!=='paused')return '<p>Для замены или удаления ключей сначала остановите выдачу.</p>';
  const content=`<p>В Grade Market откройте «Профиль → API для реселлеров», создайте ключ и задайте лимиты покупок.${s.supplierIp?' Добавьте в разрешённые IP сервера ZetSlay <code>'+esc(s.supplierIp)+'</code>.':''}</p>
    <form class="autosmm-binding" data-gm-credentials autocomplete="off" method="post" action="about:blank">
      <fieldset ${busy?'disabled':''}>
        <label>API Key<input type="password" data-gm-key required maxlength="256" placeholder="grk_…" autocomplete="new-password" spellcheck="false" autocapitalize="off"></label>
        <label>Signing Secret (API Secret)<input type="password" data-gm-secret required maxlength="512" placeholder="gks_…" autocomplete="new-password" spellcheck="false" autocapitalize="off"></label>
        <button class="button button--primary" type="submit">${busy?'Проверяем…':bound?'Проверить и заменить ключи':'Проверить и подключить'}</button>
      </fieldset>
    </form>
    <p>Проверим баланс и каталог без списаний. Ключи хранятся на сервере в зашифрованном виде. Не отправляйте их в чат.</p>`;
  return bound?`<details data-gm-replace><summary class="button button--ghost">Заменить API-ключи</summary>${content}</details>${remove}`:content;
}
function geminiMarkup(plugin) {
  if(plugin.id!=='zetslay.gemini-links')return '';
  if(!plugin.installed){
    Object.assign(geminiScope(),{data:null,busy:false,error:'',revision:geminiView.revision+1});
    return `<section class="plugin-page-panel autosmm-card" data-gemini-panel id="gemini-panel" tabindex="-1">
      <h2>Как настроить Gemini</h2><ol><li>Установите плагин. Выдача останется на паузе.</li>
      <li>Подключите FunPay и выберите поставщика. Для Grade Market введите пару ключей. Для Auto Gemini требуется привязка ключа на сервере.</li>
      <li>Привяжите лот, выберите ссылку или CDK и задайте лимит. Для первой продажи включите подтверждение.</li></ol>
      <p>Управление появится здесь и в личном боте по команде <code>/gemini</code>.</p>
      <div class="autosmm-bar">${geminiTelegram()}<a class="button button--ghost" href="#support">Поддержка</a></div></section>`;
  }
  const v=geminiScope(),s=v.data;
  if(v.active!==plugin.active){
    v.active=plugin.active; v.data=null; v.busy=false; v.error=''; v.revision++;
    return geminiMarkup(plugin);
  }
  if(!s&&!v.busy&&!v.error){
    const revision=v.revision;
    queueMicrotask(()=>{if(geminiScope().revision===revision&&location.hash.includes(plugin.id))void geminiRequest('status');});
  }
  if(s&&!v.busy&&new URLSearchParams(location.search).get('gemini')==='connect'){
    requestAnimationFrame(()=>{
      if(!location.hash.includes('zetslay.gemini-links')||new URLSearchParams(location.search).get('gemini')!=='connect')return;
      const jump=document.querySelector('[data-gm-open="gm-settings"]');
      if(!jump)return;
      const u=new URL(location.href);u.searchParams.delete('gemini');history.replaceState(null,'',u);
      jump.click();
    });
  }
  const esc=x=>escapeHtml(String(x??'')),money=x=>(x/100).toLocaleString('ru-RU')+' ₽';
  const btn=(label,action,id='',disabled=false)=>`<button type="button" class="button button--ghost" data-gemini-action="${action}" data-gemini-id="${esc(id)}" ${v.busy||disabled?'disabled':''}>${esc(label)}</button>`;
  const modes={paused:'Пауза',review:'С подтверждением',auto:'Автовыдача'};
  const format=f=>f==='link'?'Ссылка':'CDK';
  const stats=s?.stats||{},count=n=>Number.isSafeInteger(n)?n:0;
  const jump=(id,label)=>'<button type="button" data-gm-open="gm-'+id+'">'+label+'</button>';
  const periods=[['today','Сегодня'],['yesterday','Вчера'],['7','7 дней'],['30','30 дней'],['all','Всё время']];
  const fact=(title,value)=>'<div><dt>'+title+'</dt><dd>'+esc(value)+'</dd></div>';
  const mode=s?.mode||'paused',alt=s?.vendor==='r1x',vendor=gmVendor(s?.vendor);
  return `<section class="autosmm-panel" data-gemini-panel id="gemini-panel" tabindex="-1">
    <section class="plugin-page-panel autosmm-card gm-overview">
      <header class="autosmm-head"><h2>Управление Gemini</h2>
      ${s&&mode!=='paused'?btn('Остановить выдачу','mode','paused'):s?'<span class="gm-state">На паузе</span>':''}</header>
      <div class="gm-nav">${jump('settings',s?.configured?'API и баланс':'Подключить API')}${jump('lots','Лоты')}${jump('messages','Сообщения')}${jump('orders','Заказы')}${jump('stats','Статистика')}</div>
      ${s?`<dl class="gm-summary">${fact('Привязано лотов',s.mappings.length)}${fact('В работе',count(stats.active))}${fact('На проверке',count(stats.attention))}${fact('Режим',modes[mode])}</dl>`:''}
      <p>В личном Telegram-боте откройте «Плагины → Gemini Links» или отправьте <code>/gemini</code>.</p>
      <div class="autosmm-bar">${geminiTelegram()}</div>
    </section>
    <section class="plugin-page-panel autosmm-card" id="gm-settings"><header class="autosmm-head"><h2>Поставщик</h2>${btn('Обновить статус','status')}</header>
      ${s?`<div class="autosmm-bar">${btn((alt?'':'✓ ')+'Grade Market','vendor','grade',!alt||mode!=='paused'||!s.storeId)}${btn((alt?'✓ ':'')+'Auto Gemini','vendor','r1x',alt||mode!=='paused'||!s.storeId)}</div>
      <p>${mode!=='paused'?'Остановите выдачу для смены поставщика.':'У каждого поставщика свои привязки лотов. Смена возможна после завершения заказов.'}</p>
      ${alt?'<p><a href="https://t.me/auto_gemini_links_bot" target="_blank" rel="noopener noreferrer">@auto_gemini_links_bot</a> · Ссылки Gemini на 18 месяцев. Проверяем цену перед покупкой, но поставщик может изменить её до списания.</p>':''}`:''}
      ${v.busy?'<p role="status">Обновляем данные…</p>':''}
      ${v.error?'<p role="alert" class="autosmm-warning">'+esc(v.error)+'</p>':''}
      ${!s?'':!s.storeId?'<p>Для начала подключите магазин FunPay.</p><a class="button button--ghost" href="#connection">Подключить FunPay</a>':!s.configured&&alt?'<p>Создайте ключ через /api_create у поставщика. Для магазина № '+esc(s.storeId)+' нужна привязка на сервере. Не вводите секрет на сайте или в чате.'+(s.supplierIp?' IP сервера · '+esc(s.supplierIp):'')+'</p>':!s.configured?'<p>Для магазина № '+esc(s.storeId)+' подключите API Grade Market.</p>':
      `<p>Магазин № ${esc(s.storeId)} · ${vendor} подключён. Оплата с вашего баланса.</p>
      ${s.balance?`<dl class="autosmm-facts"><div><dt>Баланс</dt><dd>${money(s.balance.balance)}</dd></div>${alt?'':`<div><dt>Доступно сегодня</dt><dd>${money(s.balance.remaining)}</dd></div><div><dt>На заказ</dt><dd>${money(s.balance.limit)}</dd></div>`}</dl>`:''}
      ${btn('Проверить баланс и остатки','refresh')}
      ${s.checkedAt?'<p>Проверено '+esc(new Date(s.checkedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}))+' МСК</p>':''}
      ${s.checkedAt&&!s.products.length?'<p>Сейчас нет проверенных товаров Gemini в наличии.</p>':''}`}
      ${alt?'':geminiCredentials(s,esc,btn,mode,v.busy)}</section>
    ${s?`<section class="plugin-page-panel autosmm-card"><h2>Настройки выдачи</h2>
      <p>${!s.storeId?'Подключите FunPay, чтобы выбрать лоты.':!s.configured?'Можно настроить сообщения. Выдача станет доступна после подключения поставщика.':!plugin.active?'Включите плагин в карточке выше.':s.automation===false?'Сервер пока не принимает закупки. Списаний не будет.':!s.ready?'Проверьте разрешения плагина.':s.mode==='paused'?'Для начала привяжите лот и выберите режим. Первая синхронизация пропустит старые заказы.':!s.initialized?'Ожидаем первую синхронизацию.':'Принимаем новые оплаты. Для смены режима поставьте приём на паузу.'}</p>
      <div class="autosmm-bar">${Object.entries(modes).map(([m,label])=>btn(label,'mode',m,m===s.mode||(m!=='paused'&&(!s.ready||s.mode!=='paused'||!s.mappings.length)))).join('')}</div>
    </section>
    <section class="plugin-page-panel autosmm-card" id="gm-lots"><h2>Лоты Gemini</h2>
    ${!s.mappings.length?'<p>Лоты пока не привязаны. Для каждого лота выберите один формат выдачи и предел закупки на весь заказ.</p>':''}
    ${!s.products.length?'<p>Список товаров появится после подключения поставщика и проверки остатков.</p>':mode!=='paused'?'<p>Чтобы изменить лоты, остановите выдачу.</p>':''}
    ${s.mappings.map(m=>`<p><strong>Лот № ${esc(m.lotId)} · ${format(m.format)}</strong><br>${esc(m.name)}<br>До ${money(m.maxCost)} за заказ · разница от ${money(m.margin)}</p>${btn('Убрать привязку','remove',m.lotId,s.mode!=='paused')}`).join('')}
    ${s.products.length&&s.mode==='paused'?`<form class="autosmm-binding" data-gemini-map><fieldset ${v.busy?'disabled':''}>
      <label>Номер лота FunPay<input name="lotId" inputmode="numeric" pattern="[1-9][0-9]{0,19}" required></label>
      <label>Формат выдачи<select name="format" required><option value="">Выберите формат</option><option value="link">Ссылка</option>${alt?'':'<option value="cdk">CDK-код</option>'}</select></label>
      <label>Товар ${vendor}<select name="productId" required><option value="">Выберите позицию</option>${s.products.map(p=>`<option value="${p.id}" data-format="${p.format}" disabled>${esc(p.name)} · ${money(p.price)} · до ${p.max} шт.</option>`).join('')}</select></label>
      <p data-gemini-selection aria-live="polite" hidden></p>
      <label>Предел на весь заказ, ₽<input name="maxCost" type="number" step="0.01" min="0.01" required></label>
      <label>Минимальная разница до комиссий, ₽<input name="margin" type="number" step="0.01" min="0" required></label>
      <button class="button button--primary" type="submit">Сохранить привязку</button>
    </fieldset></form>`:''}</section>
    <section class="plugin-page-panel autosmm-card" id="gm-messages"><h2>Сообщения</h2>
      <p>Покупатель получит номер заказа и товар. Выберите подпись к сообщению.</p>
      <div class="gm-options">${[['plain','Без подписи'],['thanks','Спасибо за покупку!'],['help','Если возникнут вопросы по активации, напишите в этот чат.']].map(([key,title])=>
        btn(((s.style||'plain')===key?'✓ ':'')+title,'style',key,(s.style||'plain')===key)).join('')}</div>
      <p>Личный Telegram-бот может сообщать о выдаче, ожидании подтверждения и проблемах с заказами. Действуют общие настройки уведомлений.</p>
      ${btn(s.alerts?'Отключить уведомления Gemini':'Включить уведомления Gemini','alerts',s.alerts?'off':'on')}
    </section>
    <section class="plugin-page-panel autosmm-card" id="gm-orders"><h2>Заказы</h2>
      <div class="autosmm-bar">${[['active','В работе'],['attention','На проверке'],['all','Все']].map(([key,title])=>btn(title,'filter',key,(s.filter||'all')===key&&!s.search)).join('')}</div>
      <form class="gm-search" data-gm-search><input aria-label="Номер заказа FunPay" placeholder="Номер заказа FunPay" maxlength="80" name="search" value="${esc(s.search)}"><button type="submit" class="button button--ghost">Найти</button></form>
      ${s.tasks.map(t=>`<article><p><strong>#${esc(t.orderId)} · ${esc(geminiLabels[t.status]||t.status)}</strong><br>${esc(t.name)} ${t.quantity?'× '+t.quantity:''} ${t.charged?'· '+money(t.charged):t.estimate?'· до '+money(t.estimate):''}
      ${t.totalMinor?'<br>Оплата '+money(t.totalMinor):''}
      ${t.supplierId?'<br>'+gmVendor(t.vendor)+' · '+esc(t.vendor==='r1x'?t.supplierId.slice(4):t.supplierId):''}
      ${t.reason?'<br>'+esc(geminiReasons[t.reason]||t.reason):''}</p>
      ${t.status==='review'?btn('Подтвердить покупку','approve',t.id,!t.estimate||!s.ready||mode==='paused'):''}
      ${['blocked','purchase_unknown'].includes(t.status)&&!t.supplierId&&t.name?btn('Повторить с тем же ключом','retry',t.id):''}
      ${t.status==='supplier_check'?btn('Сверить выдачу','verify',t.id):''}
      ${t.status==='delivery_hold'?btn('Проверить заказ и отправить без покупки','send',t.id):''}
      ${t.status==='delivery_unknown'?btn('Товар уже в чате','delivered',t.id):''}</article>`).join('')||'<p>Нет заказов по выбранным условиям.</p>'}
      ${s.pages>1?`<div class="autosmm-bar">${btn('Назад','page',s.page-1,!s.page)} <span>${s.page+1} / ${s.pages}</span> ${btn('Далее','page',s.page+1,s.page+1>=s.pages)}</div>`:''}
    </section>
    <section class="plugin-page-panel autosmm-card" id="gm-stats"><h2>Статистика</h2>
      <div class="autosmm-bar">${periods.map(([key,title])=>btn(title,'period',key,(s.period||'all')===key)).join('')}</div>
      <dl class="gm-summary">${fact('Заказы',count(stats.orders))}${fact('Выдано заказов',count(stats.delivered))}${fact('Выдано товаров',count(stats.units))}${fact('Остановлено',count(stats.stopped))}
      ${fact('Оборот выданных',money(count(stats.revenue)))}${fact('Средний чек',stats.delivered?money(Math.round(stats.revenue/stats.delivered)):'—')}${fact('Закупка выданных',money(count(stats.cost)))}${fact('Разница до комиссий',money(count(stats.revenue)-count(stats.cost)))}${fact('Всего закуплено',money(count(stats.spent)))}</dl>
      <p>Период по дате появления заказа в Gemini, МСК. В обороте учтены выданные заказы. Комиссии и последующие возвраты FunPay не вычтены.</p>
    </section>`:''}</section>`;
}
document.addEventListener('change',e=>{
  if(!e.target.matches('[data-gemini-map] select'))return;
  const info=e.target.form.querySelector('[data-gemini-selection]');
  if(e.target.name==='productId'){
    info.textContent=e.target.value?e.target.selectedOptions[0].textContent:'';
    info.hidden=!e.target.value;
    return;
  }
  info.hidden=true;
  const select=e.target.form.elements.productId;
  select.value='';
  for(const opt of select.options)if(opt.value)opt.disabled=opt.dataset.format!==e.target.value;
});
document.addEventListener('submit',e=>{
  if(e.target.matches('[data-gm-credentials]')){
    e.preventDefault();
    const s=geminiScope().data;
    if(!s||geminiView.busy||!s.storeId)return;
    const key=e.target.querySelector('[data-gm-key]').value.trim(),secret=e.target.querySelector('[data-gm-secret]').value.trim();
    if(s.credentialStore&&!confirm('Заменить ключи для магазина № '+s.storeId+'? Привязки лотов будут удалены, выдача останется на паузе.'))return;
    e.target.reset();
    void geminiRequest('connect',{key,secret,expectedStore:s.storeId,expectedVersion:s.version});
    return;
  }
  if(e.target.matches('[data-gm-search]')){
    e.preventDefault();
    const search=e.target.elements.search.value.trim().replace(/^#/,'');
    void geminiRequest('report',{search,period:geminiScope().data?.period||'all'});
    return;
  }
  if(!e.target.matches('[data-gemini-map]'))return;
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));data.productId=Number(data.productId);
  const s=geminiScope().data;
  void geminiRequest('map',{...data,expectedStore:s.storeId,expectedVersion:s.version});
});
document.addEventListener('click',e=>{
  const jump=e.target.closest('[data-gm-open]');
  if(jump){
    // The host hides every plugin section until its own tab is selected.
    const host=document.querySelector('[data-plugin-page]');
    const tab=host?.querySelector('[data-zsf-product-tab="settings"]');
    if(tab&&tab.getAttribute('aria-selected')!=='true')tab.click();
    const target=document.getElementById(jump.dataset.gmOpen);
    target?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    target?.focus({preventScroll:true});return;
  }
  const b=e.target.closest('[data-gemini-action]');
  if(!b||b.disabled)return;
  const action=b.dataset.geminiAction,id=b.dataset.geminiId;
  const s=geminiScope().data;
  if(action==='vendor'){
    if(confirm('Переключить магазин № '+s.storeId+' на '+gmVendor(id)+'? Привязки сохранятся отдельно. Выдача останется на паузе.'))
      void geminiRequest('vendor',{vendor:id,expectedStore:s.storeId,expectedVersion:s.version});
    return;
  }
  if(action==='disconnect'){
    if(confirm('Удалить ключи Grade Market и привязки лотов магазина № '+s.credentialStore+'? История заказов сохранится. Для отзыва ключа удалите его также у поставщика.'))
      void geminiRequest('disconnect',{expectedStore:s.storeId,expectedVersion:s.version,confirmStore:s.credentialStore});
    return;
  }
  if(action==='style'||action==='alerts'){void geminiRequest('preferences',action==='style'?{style:id}:{alerts:id==='on'});return;}
  if(['filter','page','period'].includes(action)){
    void geminiRequest('report',{period:action==='period'?id:s.period||'all',filter:action==='filter'?id:s.filter||'all',
      page:action==='page'?Number(id):action==='filter'?0:s.page||0,search:action==='filter'?'':s.search||''});return;
  }
  if(action==='remove'&&!confirm('Убрать привязку лота № '+id+'?'))return;
  if(action==='mode'&&id==='auto'&&!confirm('Покупать Gemini с вашего баланса '+gmVendor(s.vendor)+' по новым оплаченным заказам и отправлять товар в чат?'+(s.vendor==='r1x'?' Поставщик не фиксирует цену на время запроса.':'')))return;
  if(['approve','retry'].includes(action)&&!confirm('Разрешить покупку с баланса '+gmVendor(s.vendor)+' после проверки цены?'+(s.vendor==='r1x'?' Цена может измениться до списания.':'')))return;
  if(action==='delivered'&&!confirm('Вы проверили чат FunPay и убедились, что товар уже доставлен?'))return;
  void geminiRequest(action,action==='mode'?{mode:id,...(id!=='paused'?{expectedStore:s.storeId,expectedVersion:s.version}:{})}:action==='remove'?{lotId:id,expectedStore:s.storeId,expectedVersion:s.version}:{id,checked:action==='delivered',expectedEstimate:action==='approve'?s.tasks.find(t=>t.id===id)?.estimate:undefined});
});
