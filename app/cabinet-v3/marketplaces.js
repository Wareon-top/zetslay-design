/* Authenticated seller pilot. No persisted market selection, messages or login material. */
(function () {
  'use strict';
  const base = '/api/v1/marketplaces/starvell';
  const direct = () => /^#starvell\/(connection|events|orders|messages|lots|manage|automation)$/.test(location.hash);
  // Never flash the legacy dashboard while resolving an authenticated store link.
  if(direct())document.body.dataset.svPending='';
  const $ = s => document.querySelector(s);
  const esc = v => escapeHtml(v ?? '');
  const icon = key => window.ZSIcons.svg(key);
  const pages = {
    connection: ['Подключение', 'key'],
    events: ['Центр событий', 'bell', 'events.read'],
    orders: ['Заказы', 'orders', 'orders.read'],
    messages: ['Сообщения', 'message', 'chats.read'],
    lots: ['Лоты и товары', 'grid', 'offers.read'],
    automation: ['Автоматизация', 'sliders', 'automation.manage']
  };
  const names = {ready:'Подключён', not_connected:'Не подключён', reauth:'Нужен вход',
    initializing:'Подключение', paused:'На паузе', blocked:'Доступ ограничен', unavailable:'Нет связи'};
  const scope = () => authState.user?.id && authState.workspace?.id && authState.token
    ? JSON.stringify([sessionGeneration, authState.user.id, authState.workspace.id]) : '';
  const shape = c => c?.state === 'not_connected' ||
    (/^[a-f0-9-]{36}$/.test(c?.connectionId) && Number.isSafeInteger(c.generation) && c.generation > 0);
  const same = (a,b) => a?.connectionId && a.connectionId === b?.connectionId && a.generation === b.generation;
  const get = (url, body, signal) => apiRequest(url,{authenticated:true, method:body?'POST':'GET',body,signal});
  const date = value => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) : 'Пока нет данных';
  let owner='', epoch=0, controller, info, fp, caps=[], trigger, dialog, panel, group, page='', selected=false;
  let approval, expiry, openingChat, offset=0, category='', query='', peer, filter='all', unread=false, through, badge;
  const valid = tick => tick === epoch && owner && owner === scope();
  const allowed = key => Object.hasOwn(pages,key) && (!pages[key][2] || caps.includes(pages[key][2]));
  const mark = sv => `<span class="mm-mark ${sv?'sv':'fp'}"><img alt="" src="/assets/platforms/${sv?'starvell':'funpay'}.svg"></span>`;
  function identity(sv,showSeller=false) {
    const row = sv?info:fp;
    const sub = (sv && !showSeller && row.state !== 'ready' && row.state !== 'not_connected' ? names[row.state] : row?.displayName) ||
      names[row?.state] || (sv?'Нет связи':'Не подключён');
    return `${mark(sv)}<span class="mm-ident"><strong>${sv?'Starvell':'FunPay'}</strong><small title="${esc(sub)}">${esc(sub)}</small></span>`;
  }
  function cancel() {
    epoch++;
    controller?.abort();
    approval=null;
    proposal=null;settings=null;inventory=[];deliveryDraft=null;
    clearTimeout(expiry);
    through=null;
    panel?.replaceChildren();
  }
  function clearFilters() {
    offset=0; category=''; query=''; peer=null; filter='all'; unread=false;
  }
  function reset() {
    const restore = Boolean(page);
    cancel(); clearFilters();
    dialog?.close();
    for(const node of [trigger,dialog,panel,group])node?.remove();
    trigger=dialog=panel=group=info=fp=badge=null;
    caps=[]; owner=page=''; selected=false;
    document.body.removeAttribute('data-mm');
    document.body.removeAttribute('data-sv-page');
    if(restore){
      // A replacement session may have no pilot at all.
      const dashboard=$('[data-view="dashboard"]');
      if(dashboard){dashboard.hidden=false;dashboard.classList.add('is-active');}
      if(direct())history.replaceState(null,'','#dashboard');
    }
  }
  function menu() {
    const choices = [false,true].map(sv=>`<button type="button" class="mm-row" data-market="${sv?'starvell':'funpay'}" aria-current="${selected===sv}">${identity(sv)}${selected===sv?icon('check'):''}</button>`);
    dialog.innerHTML=`<div class="mm-header">Площадка<button type="button" class="mm-close" aria-label="Закрыть">${icon('close')}</button></div>
      ${choices.join('')}<div class="mm-divider"></div>
      <button type="button" class="mm-row mm-settings" data-market="manage">${icon('sliders')}Управление магазинами</button>`;
    const box=trigger.getBoundingClientRect();
    dialog.style.setProperty('--x',Math.max(6,Math.min(innerWidth-264,box.left))+'px');
    dialog.style.setProperty('--y',box.bottom+6+'px');
    trigger.setAttribute('aria-expanded','true');
    dialog.showModal();
    dialog.querySelector('[aria-current=true]').focus();
  }
  function paint() {
    if(!trigger)return;
    document.body.dataset.mm=selected?'starvell':'funpay';
    trigger.innerHTML=identity(selected)+icon('chevron');
    group.innerHTML=Object.entries(pages).filter(([id])=>allowed(id)).map(([id,[label,symbol]])=>
      `<div class="nav__row"><button title="${label}" type="button" data-sv-nav="${id}" class="nav-item nav__item${page===id?' is-active':''}" aria-current="${page===id?'page':'false'}">
        ${icon(symbol)}<span class="nav__label">${label}</span>${id==='events' && badge>0?`<b>${esc(badge)}</b>`:''}</button></div>`).join('');
  }
  function mount() {
    trigger=document.createElement('button');
    trigger.type='button'; trigger.className='mm-trigger';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-controls','mm-dialog');
    trigger.setAttribute('aria-expanded','false');
    $('.topbar-context').before(trigger);
    dialog=document.createElement('dialog');
    dialog.id='mm-dialog';dialog.className='mm-pop';dialog.setAttribute('aria-label','Выбор площадки');
    document.body.append(dialog);
    group=document.createElement('div');group.className='zs-nav-group nav__group mm-nav';
    $('.sidebar-nav').prepend(group);
    panel=document.createElement('section'); panel.id='sv-panel';panel.hidden=true;
    panel.setAttribute('aria-label','Starvell');panel.tabIndex=-1;
    $('.view-stack').before(panel);
    trigger.onclick=menu;
    dialog.onclose=()=>trigger?.setAttribute('aria-expanded','false');
    dialog.onclick=e=>{
      const choice=e.target.closest('[data-market]')?.dataset.market;
      if(e.target===dialog || choice || e.target.closest('.mm-close')) dialog.close();
      if(choice==='funpay' && (selected || page))setView(selected && allowed(page) && page!=='connection'?page:'dashboard');
      if(choice==='starvell' && (!selected || !page || page==='manage')){
        const from=window.ZetSlayCabinet.route;
        setView('starvell/'+(allowed(from)?from:allowed('events')?'events':'connection'));
      }
      if(choice==='manage')setView('starvell/manage');
    };
    dialog.onkeydown=e=>{
      const rows=[...dialog.querySelectorAll('.mm-row')];
      const i=rows.indexOf(document.activeElement);
      const n={ArrowDown:(i+1)%rows.length,ArrowUp:(i+rows.length-1)%rows.length,Home:0,End:rows.length-1}[e.key];
      if(Number.isInteger(n)){e.preventDefault();rows[n].focus();}
    };
    group.onclick=e=>{
      const id=e.target.closest('[data-sv-nav]')?.dataset.svNav;
      if(id)setView('starvell/'+id);
    };
    panel.onclick=click;
    panel.onsubmit=submit;
    panel.onchange=e=>{
      if(valid(epoch)&&e.target.matches('[name="schedule"]')){
        const set=e.target.form.querySelector('fieldset');
        set.disabled=set.hidden=!e.target.checked;
      }
      if(valid(epoch)&&e.target.matches('.sv-filters select')){filter=e.target.value;offset=0;render();}
    };
    paint();
  }
  async function discover(tick) {
    // The owner endpoint stays available for disconnect even after subscription expiry.
    const connection=await get(base+'/connection');
    if(!valid(tick))return;
    if(!shape(connection))throw Error();
    const rows=await get('/api/v1/marketplaces').catch(()=>[]);
    if(!valid(tick))return;
    const sv=Array.isArray(rows) && rows.find(x=>x.market==='starvell');
    fp=Array.isArray(rows) && rows.find(x=>x.market==='funpay');
    if(!same(info,connection)) {badge=null;clearFilters();}
    info=connection;
    caps=same(connection,sv) && connection.state===sv.state && Array.isArray(sv.capabilities)?sv.capabilities:[];
    if(!trigger)mount();else paint();
  }
  function sync() {
    const key=scope();
    if(owner===key)return;
    reset();
    if(!key)return;
    owner=key;
    if(authState.user.starvellPilot!==true){
      document.body.removeAttribute('data-sv-pending');
      if(direct())setView('dashboard');
      return;
    }
    const tick=epoch;
    discover(tick).then(()=>{
      if(valid(tick)&&info&&direct())setView(location.hash.slice(1),false);
    }).catch(()=>{
      // Ordinary deployments have no pilot route.
      if(valid(tick)&&direct())setView('dashboard');
    }).finally(()=>{if(valid(tick))document.body.removeAttribute('data-sv-pending');});
  }
  function leave(view) {
    if(!direct())document.body.removeAttribute('data-sv-pending');
    if(!trigger)return;
    cancel();clearFilters();page='';panel.hidden=true;
    document.body.removeAttribute('data-sv-page');
    selected=selected && ['billing','profile','security','documents','telegram','guide','support','admin'].includes(view);
    paint();
  }
  function route(value,updateHash) {
    const match=/^starvell\/(connection|events|orders|messages|lots|manage|automation)$/.exec(value);
    if(!match||!info||!valid(epoch))return false;
    if(window.ZSCabinetFidelity?.closeModal()===false)return true;
    const id=match[1];
    document.body.removeAttribute('data-sv-pending');
    if(id!=='manage')selected=true;
    page=id==='manage'||allowed(id)?id:'connection';
    if(updateHash)history.replaceState(null,'','#starvell/'+page);
    clearFilters();
    document.body.dataset.svPage=page;
    panel.hidden=false;
    setSidebar(false);
    document.querySelectorAll('.view-stack [data-view]').forEach(n=>{n.hidden=true;n.classList.remove('is-active');});
    window.ZetSlayCabinet.route='starvell';
    window.ZetSlayCabinet.sub=page;
    document.title=`${pages[page]?.[0]||'Управление магазинами'} · Starvell — ZetSlay`;
    if(page==='messages' && openingChat && caps.includes('messages.read'))peer=openingChat;
    paint(); render();
    panel.focus({preventScroll:true});window.scrollTo(0,0);
    return true;
  }

  const button=(action,text,style='',attrs='')=>`<button type="button" class="sv-btn ${style}" data-sv="${action}" ${attrs}>${text}</button>`;
  const empty=(title,copy='')=>`<div class="sv-empty" role="status"><strong>${title}</strong>${copy?`<p>${copy}</p>`:''}</div>`;
  const stack=html=>`<div class="sv-card">${html}</div>`;
  const row=(title,value)=>`<div class="sv-row"><span>${title}</span><strong>${esc(value)}</strong></div>`;
  function shell(body, subtitle='', action='') {
    const title=page==='manage'?'Управление магазинами':page==='connection'?'Starvell':pages[page][0];
    panel.innerHTML=`<div class="sv-wrap">
      <header class="sv-title"><div><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div>${action}</header>
      ${body}</div>`;
  }
  function manage() {
    shell(stack([false,true].map(sv=>`<div class="sv-row sv-account">${identity(sv)}
      ${button(sv?'connection':'funpay',`Настроить ${icon('chevron')}`,'sv-flat',`aria-label="Настроить ${sv?'Starvell':'FunPay'}"`)}</div>`).join('')),
      'Выберите магазин, чтобы проверить подключение или изменить настройки.');
  }
  function connect() {
    shell(`<form class="sv-card sv-connect" data-task="preview" autocomplete="off">
      <h2>Подключить магазин</h2>
      <label for="sv-session">Сессия продавца</label>
      <input id="sv-session" aria-describedby="sv-session-help" type="password" required autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="4096" placeholder="Вставьте значение session">
      <p id="sv-session-help">Используйте сессию своего аккаунта. Никому её не отправляйте. После переподключения правила автоматизации потребуется включить заново.</p>
      <div class="sv-actions"><button class="sv-btn sv-primary">Проверить аккаунт</button>${button('cancel','Отмена','sv-flat')}</div>
      <details><summary>Где найти сессию?</summary><ol>
        <li>Войдите в свой магазин на <a href="https://starvell.com/" target="_blank" rel="noopener noreferrer">starvell.com</a> с компьютера. Проверьте, что продажи включены.</li>
        <li>Откройте инструменты разработчика браузера. В Chrome перейдите в Application → Cookies → https://starvell.com.</li>
        <li>Скопируйте только значение <code>session</code>. После проверки сверьте имя продавца и подтвердите подключение.</li>
      </ol></details></form>`,'Подключите магазин, чтобы видеть продажи и переписку в ZetSlay.');
  }
  function connection() {
    if(info.state==='not_connected')return connect();
    const status=names[info.state]||'Проверяем состояние';
    const note=info.state==='reauth'?'Сессия истекла. Подключите тот же аккаунт снова, чтобы возобновить обновления.':
      info.reason||(!caps.length?'Данные магазина недоступны. Проверьте подписку и обновите состояние.':'');
    const chats=info.chatStatus;
    shell(stack(`<div class="sv-row sv-account">${identity(true,true)}<span class="${info.state==='ready'?'sv-good':'sv-warning'}">${status}</span></div>
      ${note?`<p class="sv-note">${esc(note)}</p>`:''}
      ${row('Обновление заказов',date(info.lastSuccess))}
      ${chats?row('Обновление чатов',date(chats.lastSuccess)):''}
      ${chats?.failureCode?row('Чаты','Не удалось обновить'):''}
      ${info.nextAttempt?row('Следующая проверка',date(info.nextAttempt)):''}
      <div class="sv-actions">${button('reconnect','Переподключить','sv-primary')}${button('disconnect','Отключить','sv-red')}</div>`),
      'Состояние магазина и синхронизации',button('refresh',`${icon('refresh')} Обновить`));
  }
  function issue(err,uncertain=false) {
    const hints={
      ACTION_UNKNOWN:'Нет подтверждения от Starvell. Проверьте результат на площадке. Повтор заблокирован до проверки в разделе «Автоматизация».',
      ALREADY_SUBMITTED:'Это действие уже отправлено или ждёт проверки. Откройте «Автоматизация» → «Последние действия».',
      ACTION_REJECTED:'Starvell отклонил запрос. Проверьте ограничения и параметры магазина.',
      DELIVERY_INCOMPLETE:'Starvell вернул неполные данные. Настройте автовыдачу в кабинете Starvell, чтобы сохранить остальные параметры.',
      OFFER_CHANGED:'Товар изменился или больше недоступен. Обновите список и проверьте его заново.',
      AUTH_REJECTED:'Starvell не принял сессию. Войдите заново и скопируйте новое значение.',
      SELLER_DISABLED:'Сначала включите продажи в своём аккаунте Starvell.',
      ACCOUNT_RESTRICTED:'Starvell ограничил доступ. Проверьте статус аккаунта.',
      IMITATED_PROFILE:'Войдите в свой аккаунт продавца обычным способом.',
      UNVERIFIED:'Не удалось подтвердить права продавца. Проверьте аккаунт на Starvell.',
      ACCESS_DENIED:'Площадка ограничила доступ. Проверьте права продавца.',
      INVALID_INPUT:'Проверьте введённые данные и повторите попытку.',
      STALE_CONTEXT:'Подключение изменилось или истекло время подтверждения. Обновите состояние.',
      CONNECTION_CONFLICT:'Магазин уже привязан или изменился. Проверьте подключение.',
      RATE_LIMITED:'Слишком много запросов. Подождите минуту и попробуйте снова.',
      READ_FAILED:'Starvell временно не отвечает. Повторите попытку позже.',
      SCHEMA:'Формат ответа Starvell изменился. Обратитесь в поддержку.'
    };
    const hint=hints[err?.code]||(uncertain?'Результат операции неизвестен. Сначала обновите состояние магазина.':'Не удалось получить данные. Проверьте подключение и повторите попытку.');
    shell(stack(`<div role="alert" class="sv-note">${hint}</div><div class="sv-actions">${button('refresh','Обновить состояние','sv-primary')}${uncertain&&allowed('automation')?button('history','Проверить действия','sv-flat'):button('connection','К подключению','sv-flat')}</div>`));
  }
  async function change(action,body) {
    cancel();
    const tick=epoch, startOwner=owner;
    shell(empty(action==='preview'?'Проверяем продавца…':'Обновляем подключение…'),
      '',action==='preview'?button('cancel','Отмена'):'');
    try {
      const result=await get(base+'/'+action,body);
      if(!valid(tick)){
        if(action!=='preview'&&owner===startOwner&&owner===scope()&&!page)discover(epoch).catch(()=>{});
        return;
      }
      if(action==='preview') {
        if(!result.challenge || !result.displayName || !(result.expiresAt>Date.now()))throw Error();
        approval={challenge:result.challenge,session:body.session};
        expiry=setTimeout(()=>{if(valid(tick)){cancel();issue({code:'STALE_CONTEXT'});}},Math.min(120000,result.expiresAt-Date.now()));
        shell(stack(`<div class="sv-note"><h2>Это ваш магазин?</h2><p>Проверьте имя продавца. После подтверждения ZetSlay сохранит сессию для обновления данных магазина.</p></div>
          ${row('Продавец',result.displayName)}
          <div class="sv-actions">${button('confirm',result.reconnect?'Переподключить':'Подключить','sv-primary')}${button('cancel','Отмена','sv-flat')}</div>`));
        return;
      }
      if(action==='disconnect' ? result.state!=='disconnected' : result.state!=='ready')throw Error();
      await refresh(true);
    }catch(error){if(valid(tick))issue(error,action!=='preview');}
  }
  async function refresh(afterChange=false) {
    cancel();
    const tick=epoch;
    shell(empty('Обновляем данные…'));
    try{
      await discover(tick);
      if(!valid(tick))return;
      if(afterChange||!allowed(page))return setView('starvell/'+(afterChange&&allowed('events')?'events':'connection'));
      render();
    }catch(error){if(valid(tick))issue(error,afterChange);}
  }
  const pager=next=>`<div class="sv-actions sv-pages">${offset?button('prev','← Назад'):''}
    ${offset||next!=null?`<span>Страница ${offset/50+1}</span>`:''}
    ${Number.isInteger(next)&&next===offset+50?button('next','Далее →'):''}</div>`;
  const preview=m=>esc(!m?'Нет сообщений':m.hidden?'Сообщение скрыто':m.direction==='system'?'Системное сообщение':m.content||'Вложение');
  const reload=()=>button('refresh',icon('refresh')+' Обновить');
  function orders({items}) {
    const status={PRE_CREATED:'Предварительный',CREATED:'Создан',COMPLETED:'Завершён',REFUND:'Возврат',FAILED:'Ошибка'};
    shell(stack(items.map(o=>row('№ '+esc(o.id),status[o.status]||'Статус неизвестен')).join('')||
      empty('Заказов пока нет','Здесь появятся продажи после синхронизации.'))+pager(items.length===50&&offset<1000?offset+50:null),
      'Загруженная часть истории Starvell. Статус «Создан» не подтверждает оплату.',reload());
  }
  let inventory=[],settings,proposal;
  const can=feature=>caps.includes(feature);
  const primary=label=>`<button class="sv-btn sv-primary" type="submit">${label}</button>`;
  const numeric=(key,value='',attrs='')=>`<input type="text" inputmode="numeric" name="${key}" pattern="[1-9][0-9]{0,14}" value="${esc(value)}" ${attrs}>`;
  function composer(){
    return can('messages.send')?`<form class="sv-compose" data-task="send">
      <textarea name="content" required maxlength="2000" rows="2" placeholder="Написать сообщение" aria-label="Текст сообщения"></textarea>
      ${primary('Отправить')}</form>`:'';
  }
  function editor(o,i){
    if(!can('offers.edit')||!o.publicId)return '';
    return `<details class="sv-edit"><summary>Изменить</summary>
      <form data-task="edit" data-index="${i}">
        <div class="sv-pair">
          ${o.priceRaw!=null?`<label>Цена в формате Starvell<input name="price" inputmode="decimal" value="${esc(o.priceRaw)}" required maxlength="24"></label>`:''}
          ${o.availability!=null?`<label>Остаток<input type="number" name="availability" min="0" max="1000000000" required value="${esc(o.availability)}"></label>`:''}
        </div>
        ${typeof o.active==='boolean'?`<label class="sv-toggle"><input type="checkbox" name="active" ${o.active?'checked':''}>В продаже</label>`:''}
        <p>Цена показана так, как её передаёт Starvell. Сверьте значение на площадке перед изменением.</p>
        <div class="sv-actions">${primary('Проверить изменения')}</div>
      </form></details>`;
  }
  let deliveryDraft=null;
  function deliveryLink(o,i){
    if(!can('offers.delivery')||!o.publicId)return '';
    return o.active===false?button('delivery','Настроить автовыдачу','sv-flat',`data-id="${i}"`):
      '<p class="sv-hint">Для настройки автовыдачи снимите товар с продажи.</p>';
  }
  async function deliveryEditor(o){
    if(!o?.publicId||o.active!==false||!can('offers.delivery'))return;
    const {id,publicId,active,priceRaw,availability}=o;
    const selection={categoryId:Number(category),publicId,offset,query,expected:{id,active,priceRaw,availability}};
    cancel();
    const tick=epoch;
    shell(empty('Сверяем карточку со Starvell…'));
    try{
      const data=await get(`${base}/${info.connectionId}/delivery-preview?generation=${info.generation}`,
        {...selection,confirm:true,requestId:crypto.randomUUID()},AbortSignal.timeout(25000));
      if(!valid(tick))return;
      if(data?.market!=='starvell'||!same(info,data)||!data.revision||!Number.isSafeInteger(data.count))throw Error();
      deliveryDraft={selection,revision:data.revision,count:data.count};
      shell(`<form class="sv-card sv-delivery" data-task="delivery" autocomplete="off">
        <h2>Автовыдача · ${esc(o.title||publicId)}</h2>
        <p>№ ${esc(publicId)} · Снят с продажи · ${data.enabled?'Автовыдача включена':'Автовыдача выключена'}</p>
        <p>Сейчас позиций — ${data.count}. После оплаты Starvell передаст покупателю одну строку за единицу товара.</p>
        <label>Новый список целиком<textarea required name="goods" rows="5" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Одна позиция на строку"></textarea></label>
        <small aria-live="polite">Позиций в новом списке — 0</small>
        <label>Инструкция покупателю<textarea name="instruction" maxlength="1500" rows="2" placeholder="Как использовать товар"></textarea></label>
        <label>Сообщение после оплаты<textarea name="message" maxlength="1500" rows="2" placeholder="Что получит покупатель вместе с товаром"></textarea></label>
        <p>${data.hasInstruction||data.hasMessage?'В карточке уже есть текст для покупателя. ':''}Пустые поля удалят прежнюю инструкцию и сообщение на русском языке. Товар останется снятым с продажи.</p>
        <label class="sv-toggle"><input required type="checkbox" name="replace">Заменить весь список и включить автовыдачу</label>
        <div class="sv-actions">${primary('Проверить замену')}${button('inventory','Отмена','sv-flat')}</div>
      </form>`,'Автовыдача',button('inventory','К товарам','sv-flat'));
      const input=panel.querySelector('[name="goods"]');
      input.oninput=()=>{panel.querySelector('.sv-warning')?.remove();panel.querySelector('.sv-delivery small').textContent='Позиций в новом списке — '+positions(input.value).length;};
    }catch(error){if(valid(tick))issue(error);}
  }
  const positions=value=>value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  function confirmDelivery(data){
    if(!deliveryDraft||!data.has('replace'))return;
    const {selection,revision,count}=deliveryDraft;
    const goods=positions(data.get('goods'));
    if(!goods.length||goods.length>100||goods.some(g=>g.length>512))return note('Укажите от 1 до 100 строк, до 512 символов в каждой.',true);
    if(new Set(goods).size!==goods.length)return note('В списке есть одинаковые позиции. Удалите дубликаты.',true);
    const fields={...selection,revision,goods,instruction:data.get('instruction'),message:data.get('message')};
    if(new Blob([JSON.stringify(fields)]).size>29500)return note('Список и тексты слишком длинные. Уменьшите объём до 29 КБ.',true);
    propose('delivery',fields,'Заменить весь список?',`Товар № ${selection.publicId}\nПозиций сейчас — ${count}. Станет — ${goods.length}.\n\nStarvell получит новый список и тексты. После проверки верните товар в продажу отдельно.`,'Заменить и включить');
  }
  function bumpForm(data){
    if(!can('offers.bump')||!data?.items.some(o=>o.active===true))return '';
    return `<form class="sv-bump" data-task="bump"><label>ID игры ${numeric('gameId','','required')}</label>
      ${primary('Поднять категорию')}<p>Все ваши предложения в категории № ${esc(category)}. Укажите ID игры из Starvell.</p></form>`;
  }
  function keyword(rule={}){
    return `<div class="sv-rule"><label>Ключевое слово<input name="keyword" maxlength="60" required value="${esc(rule.keyword)}" placeholder="Например, доставка"></label>
      <label>Ответ<textarea name="answer" required maxlength="800" rows="2" placeholder="Здравствуйте, {name}!">${esc(rule.answer)}</textarea></label>
      ${button('delete-rule',icon('trash'),'sv-flat','aria-label="Удалить правило"')}</div>`;
  }
  const actionNames={delivery:'Автовыдача',edit:'Изменение товара',send:'Сообщение',bump:'Поднятие категории',schedule:'Поднятие по расписанию',reply:'Автоответ'};
  const results={unknown:'Проверьте на Starvell',reviewed:'Проверено вами',accepted:'Принято Starvell',rejected:'Отклонено'};
  function automation(data){
    settings=data;
    const b=data.bump;
    const history=data.history.map((item,i)=>`<div class="sv-row"><div>${esc(actionNames[item.kind])}
      <small>${date(item.createdAt)} · ${esc(item.target.replace(/^chat:/,'чат № ').replace(/^offer:/,'товар № ').replace(/^bump:/,'категория № '))}</small></div><div>${esc(results[item.state])}
      ${item.state==='unknown'?button('review','Я проверил','sv-link',`data-id="${i}"`):''}</div></div>`).join('');
    shell(`<form data-task="automation">
      ${data.paused?'<p class="sv-note">Автоматизация на паузе. Сохранение настроек возобновит работу правил и расписания.</p>':''}
      <div class="sv-card sv-rulebook"><h2>Автоответы</h2>
      <p>Срабатывает первое совпадение без учёта регистра. Подставьте имя покупателя через <code>{name}</code>. Чтобы отключить ответы, удалите правила и сохраните.</p>
      <div class="sv-rules">${data.rules.map(keyword).join('')}</div>
      ${button('add-rule',icon('plus')+' Добавить правило','sv-link')}
      <p>Проверяем последнее входящее сообщение в 50 недавних чатах. Старые сообщения пропускаем. Не чаще одного автоответа в чат за 5 минут.</p></div>
      <div class="sv-card sv-rulebook"><label class="sv-toggle"><input type="checkbox" name="schedule" ${b?'checked':''}>Поднимать предложения по расписанию</label>
      <fieldset class="sv-pair" ${b?'':'disabled hidden'}><label>ID игры${numeric('gameId',b?.gameId,'required')}</label>
        <label>ID категории${numeric('categoryId',b?.categoryId,'required')}</label>
        <label>Интервал в минутах<input name="minutes" type="number" required min="15" max="10080" value="${esc(b?.minutes??60)}"></label></fieldset>
      <p>${b&&!data.paused?`Следующая проверка — ${date(data.nextBump)}. `:''}Поднятие относится ко всей категории. Минимальный интервал — 15 минут.</p></div>
      <div class="sv-actions">${primary('Сохранить настройки')}</div></form>
      <section class="sv-card sv-rulebook"><h2>Последние действия</h2>${history||'<p>Пока нет отправленных сообщений и изменений товаров.</p>'}</section>`,
      'Правила работают на сервере, пока подключён магазин и действует подписка.',reload());
  }
  function note(message,isError=false){
    panel.querySelector('.sv-feedback')?.remove();
    const el=document.createElement('p');
    el.className='sv-feedback'+(isError?' sv-warning':' sv-good');
    el.setAttribute('role',isError?'alert':'status');
    el.textContent=message;
    panel.querySelector('.sv-title').after(el);
    el.scrollIntoView({block:'nearest'});
  }
  function propose(kind,fields,title,description,label){
    if(proposal)return;
    const dlg=document.createElement('dialog');
    dlg.className='sv-confirm';
    dlg.setAttribute('aria-labelledby','sv-prompt');
    dlg.innerHTML=`<h2 id="sv-prompt">${esc(title)}</h2><p>${esc(info.displayName)} · Starvell</p>
      <div class="sv-preview">${esc(description)}</div><div class="sv-actions">
      ${button('dismiss','Отмена','','autofocus')}${button('apply',label,'sv-primary')}</div>`;
    proposal={kind,fields:{...fields,confirm:true,requestId:crypto.randomUUID()},tick:epoch};
    panel.append(dlg);
    dlg.onclose=()=>{if(dlg.isConnected){proposal=null;dlg.remove();}};
    dlg.showModal();
  }
  function actionForm(form){
    const data=new FormData(form);
    const kind=form.dataset.task;
    const gameId=Number(data.get('gameId'));
    if(kind==='send'){
      const content=data.get('content').trim();
      if(!content)return note('Введите сообщение.',true);
      propose(kind,{chatId:peer.id,content},'Отправить сообщение?',`${peer.name} · чат ${peer.id}\n\n${content}`,'Отправить');
    }else if(kind==='bump'){
      propose(kind,{gameId,categoryId:Number(category)},'Поднять предложения?',`Игра № ${gameId} · категория № ${category}\nБудут подняты все ваши предложения этой категории.`,'Поднять');
    }else if(kind==='edit'){
      const o=inventory[form.dataset.index];
      if(!o?.publicId)return;
      const {id,publicId,active,priceRaw,availability}=o;
      const changes={},lines=[];
      const price=data.get('price')?.replace(',','.');
      if(price!=null&&price!==priceRaw){
        if(!/^(0|[1-9]\d{0,14})(\.\d{1,8})?$/.test(price)||Number(price)<=0)return note('Укажите положительную цену.',true);
        changes.price=price;lines.push(`Цена Starvell   ${priceRaw} → ${price}`);
      }
      if(data.has('availability')&&data.get('availability')!==availability){
        changes.availability=Number(data.get('availability'));lines.push(`Остаток   ${availability} → ${changes.availability}`);
      }
      if(typeof active==='boolean'&&active!==data.has('active')){
        changes.isActive=!active;lines.push(active?'Снять с продажи':'Вернуть в продажу');
      }
      if(!lines.length)return note('Вы пока ничего не изменили.',true);
      propose(kind,{categoryId:Number(category),publicId,offset,query,changes,expected:{id,active,priceRaw,availability}},
        'Изменить товар?',`${o.title||'Товар'} · № ${publicId}\n\n${lines.join('\n')}`,'Сохранить');
    }else if(kind==='automation'){
      const answers=data.getAll('answer');
      const rules=data.getAll('keyword').map((keyword,i)=>({keyword:keyword.trim(),answer:answers[i].trim()}));
      const bump=data.has('schedule')?{gameId,categoryId:Number(data.get('categoryId')),minutes:Number(data.get('minutes'))}:null;
      propose(kind,{revision:settings.revision,rules,bump},settings.paused?'Сохранить и возобновить автоматизацию?':'Сохранить автоматизацию?',
        `${rules.length?'Автоответы включены. Правил — '+rules.length:'Автоответы отключены'}\n${bump?`Поднимать категорию № ${bump.categoryId} игры № ${gameId} каждые ${bump.minutes} мин.`:'Поднятие по расписанию отключено'}`,'Сохранить');
    }
  }
  async function applyAction(){
    if(!proposal||!valid(proposal.tick))return;
    const {kind,fields}=proposal;
    cancel();
    const tick=epoch;
    shell(empty('Проверяем действие…'));
    try{
      const data=await get(`${base}/${info.connectionId}/${kind}?generation=${info.generation}`,fields,AbortSignal.timeout(32000));
      if(!valid(tick))return;
      if(data?.market!=='starvell'||!same(info,data))throw Error();
      if(kind==='automation'||kind==='review'){
        automation(data);note(kind==='review'?'Проверка отмечена. Действие не повторялось.':'Настройки сохранены.');
      }else{
        if(data.accepted!==true)throw Error();
        const current=epoch+1;
        await render();
        if(valid(current))note(kind==='delivery'?'Starvell принял запрос. Проверьте список на площадке перед возвратом товара в продажу.':'Starvell принял запрос. Проверьте обновлённые данные.');
      }
    }catch(error){if(valid(tick))issue(error,true);}
  }

  function chats({items,nextOffset}) {
    const open=caps.includes('messages.read');
    shell(stack(items.map(c=>`<button type="button" class="sv-row sv-chat" data-sv="chat" data-id="${esc(c.id)}" ${open?'':'disabled'}>
      <span><strong>${esc(c.peer||'Собеседник')}</strong><small>${preview(c.lastMessage)}</small></span>
      <span>${c.lastMessage?`<time>${date(c.lastMessage.createdAt)}</time>`:''}${c.unread>0?`<b>${esc(c.unread)}</b>`:''}</span>
      ${open?icon('chevron'):''}</button>`).join('')||empty('Диалогов пока нет'))+pager(nextOffset),
      'Просмотр переписки не помечает сообщения прочитанными на Starvell.',reload());
  }
  function thread(data) {
    if(data.chatId!==peer.id)throw Error();
    const items=data.items.slice().sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt));
    shell(stack(`<div class="sv-row">${button('back',peer.event?'← События':'← Чаты','sv-flat')}<strong>${esc(peer.name)}</strong></div>
      <div class="sv-thread">${data.beforeId?button('older','Показать более ранние','',`data-id="${esc(data.beforeId)}"`):''}
      ${items.map(m=>`<article class="sv-bubble ${m.direction==='outgoing'?'sv-me':''}"><small>${m.direction==='outgoing'?'Вы':m.direction==='system'?'Starvell':esc(peer.name)} · ${date(m.createdAt)}</small><div>${preview(m)}</div></article>`).join('')||empty('Пока нет сообщений')}
      ${data.afterId?button('newer','Показать более новые','',`data-id="${esc(data.afterId)}"`):''}</div>${composer()}`),
      can('messages.send')?'Сообщение отправится после вашего подтверждения.':'Переписка доступна только для чтения.',reload());
    const body=panel.querySelector('.sv-thread');body.scrollTop=body.scrollHeight;
  }
  function lots(data) {
    const form=`<form data-task="lots" class="sv-search">
      <label>ID категории<input required inputmode="numeric" name="category" pattern="[1-9][0-9]{0,14}" value="${esc(category)}" placeholder="Например, 182"></label>
      <label>Название, ссылка или ID товара<input name="query" maxlength="150" value="${esc(query)}" placeholder="Все предложения"></label>
      <button class="sv-btn sv-primary">Показать</button></form>
      <div class="sv-suggestion">${button('stars','Звёзды Telegram · 182','sv-flat')}</div>`;
    inventory=data?.items||[];
    const result=data?stack(data.items.map((o,i)=>`<div class="sv-offer"><div class="sv-row"><div><strong>${esc(o.title||'Без названия')}</strong>
      <small>№ ${esc(o.publicId||o.id)} · Остаток ${esc(o.availability??'не указан')}</small></div>
      <span>${o.active===true?'В продаже':o.active===false?'Снят с продажи':'Статус неизвестен'}</span></div><div class="sv-tools">${editor(o,i)}${deliveryLink(o,i)}</div></div>`).join('')||
      empty('Нет подходящих предложений','Проверьте категорию или измените поиск.'))+pager(data.nextOffset):'';
    shell(form+result+bumpForm(data),'Укажите категорию Starvell, чтобы увидеть свои предложения.');
  }

  function events(data) {
    through=data.readThrough;
    badge=data.unread;
    paint();
    const kinds={all:'Все',orders:'Заказы',messages:'Сообщения',offers:'Товары',connection:'Подключение'};
    const tabs=`<div class="sv-filters"><select aria-label="Тип событий">${Object.entries(kinds).map(([id,text])=>`<option value="${id}" ${filter===id?'selected':''}>${id==='all'?'Все события':text}</option>`).join('')}</select>${Object.entries(kinds).map(([id,text])=>button('filter',text,'',`data-id="${id}" aria-pressed="${id===filter}"`)).join('')}
      ${button('unread','Непрочитанные · '+esc(badge),'',`aria-pressed="${unread}"`)}</div>`;
    const rows=data.events.map(e=>`<div class="sv-row sv-event">
      ${icon(({orders:'orders',messages:'message',offers:'grid',connection:'key'})[e.kind]||'bell')}
      <div><small>${date(e.occurredAt)}${e.attention?' · Требует внимания':''}</small>
      <strong>${esc(e.title)}${e.kind==='orders'&&e.entity?' № '+esc(e.entity):''}</strong>
      ${e.kind==='messages'&&e.entity&&allowed('messages')&&caps.includes('messages.read')?
        button('thread','Открыть переписку '+icon('chevron'),'sv-link',`data-id="${esc(e.entity)}"`):
        `<p>${esc(e.detail)}</p>`}
      ${e.kind==='connection'?button('connection','К подключению '+icon('chevron'),'sv-link'):''}</div>
      ${!e.read?button('read',icon('check'),'sv-flat',`data-id="${esc(e.id)}" aria-label="Отметить прочитанным" title="Отметить прочитанным"`):''}</div>`).join('');
    const all=badge && !unread && filter==='all'?button('readAll','Прочитать все','sv-flat'):'';
    shell(`${tabs}${stack(rows||empty('Событий нет',filter!=='all'||unread?'Измените фильтр.':'Здесь появятся изменения заказов, товаров и новые сообщения.'))}${pager(data.nextOffset)}`,
      'События этого магазина. Отметки о прочтении видны только в ZetSlay.',`<div class="sv-actions">${all}${reload()}</div>`);
  }
  async function render(cursor={},markRead) {
    cancel();
    const tick=epoch;
    if(page==='manage')return manage();
    if(page==='connection')return connection();
    if(!allowed(page)||!info.connectionId)return issue();
    if(page==='lots'&&!category)return lots();
    shell(empty('Загружаем данные…'));
    controller=new AbortController();
    const abort=controller;
    const timer=setTimeout(()=>abort.abort(),35000);
    const {connectionId,generation}=info;
    const eventArgs=new URLSearchParams({market:'starvell',connectionId,generation});
    const checked=async (url,body)=>{
      const data=await get(url,body,abort.signal);
      if(!valid(tick)||data?.market!=='starvell'||!same(info,data))throw Error();
      return data;
    };
    try{
      if(page==='automation'){
        automation(await checked(`${base}/${connectionId}/settings?generation=${generation}`));
      }else if(page==='events') {
        if(markRead)await checked('/api/v1/events/read?'+eventArgs,markRead);
        const params=new URLSearchParams({kind:filter,offset,...(unread?{unread:'true'}:{})});
        const data=await checked(`/api/v1/events?${eventArgs}&${params}`);
        if(data.events.some(e=>e.market!=='starvell'||e.storeId!==connectionId))throw Error();
        events(data);
      }else{
        const type=page==='messages'?(peer?'messages':'chats'):page==='lots'?'offers':'orders';
        const params=new URLSearchParams({generation,...(peer?{chatId:peer.id,...cursor}:{offset}),
          ...(page==='lots'?{categoryId:category,...(query?{query}:{})}:{})});
        const data=await checked(`${base}/${connectionId}/${type}?${params}`);
        ({messages:thread,chats,offers:lots,orders})[type](data);
      }
    }catch(error){if(valid(tick))issue(error);}
    finally{clearTimeout(timer);}
  }
  function submit(e) {
    e.preventDefault();
    if(!valid(epoch))return;
    if(e.target.dataset.task==='delivery')return confirmDelivery(new FormData(e.target));
    if(['edit','send','automation','bump'].includes(e.target.dataset.task))return actionForm(e.target);
    if(e.target.dataset.task==='preview'){
      const input=panel.querySelector('#sv-session');
      const session=input.value.trim();input.value='';
      if(!session||/\s|;/.test(session)||/^session=/i.test(session)){
        input.setCustomValidity('Вставьте только значение session без имени и других cookies.');
        input.reportValidity();input.oninput=()=>input.setCustomValidity('');return;
      }
      change('preview',{session});
    }else if(e.target.dataset.task==='lots'){
      const form=new FormData(e.target);
      category=form.get('category');query=form.get('query').trim();offset=0;render();
    }
  }
  function click(e) {
    const btn=e.target.closest('button[data-sv]');
    if(!btn||btn.disabled||!valid(epoch))return;
    const {sv,id}=btn.dataset;
    switch(sv) {
      case 'delivery':deliveryEditor(inventory[Number(id)]);return;
      case 'inventory':render();return;
      case 'history':setView('starvell/automation');return;
      case 'apply':applyAction();return;
      case 'dismiss':btn.closest('dialog').close();return;
      case 'review':{
        const item=settings.history[Number(id)];
        propose('review',{key:item.key},'Результат проверен?',`${actionNames[item.kind]} · ${date(item.createdAt)}\nПодождите 30 секунд после отправки. Убедитесь на Starvell, что действие выполнено или отклонено. Блокировка будет снята без повтора.`,'Я проверил');return;
      }
      case 'delete-rule':btn.closest('.sv-rule').remove();return;
      case 'add-rule':{
        const list=panel.querySelector('.sv-rules');
        if(list.children.length>=10)return note('Можно задать до 10 правил.',true);
        list.insertAdjacentHTML('beforeend',keyword());list.lastElementChild.querySelector('input').focus();return;
      }
      case 'funpay':setView('connection');return;
      case 'connection':setView('starvell/connection');return;
      case 'reconnect':cancel();connect();return;
      case 'cancel':if(info.state==='not_connected')setView('dashboard');else render();return;
      case 'confirm':if(approval)change('confirm',approval);return;
      case 'disconnect':
        cancel();
        shell(stack(`<div class="sv-note"><h2>Отключить ${esc(info.displayName)}?</h2>
          <p>Синхронизация Starvell остановится, сохранённая сессия будет удалена. История сохранится. FunPay продолжит работать.</p></div>
          <div class="sv-actions">${button('remove','Отключить магазин','sv-red')}${button('cancel','Отмена')}</div>`));return;
      case 'remove':change('disconnect',{connectionId:info.connectionId,generation:info.generation,confirm:true});return;
      case 'refresh':refresh();return;
      case 'filter':filter=id;offset=0;break;
      case 'unread':unread=!unread;offset=0;break;
      case 'read':if(unread)offset=0;render({},{ids:[id]});return;
      case 'readAll':if(through)render({},{all:true,through});return;
      case 'stars':category='182';query='';offset=0;break;
      case 'chat':peer={id,name:btn.querySelector('strong').textContent};break;
      case 'thread':
        openingChat={id,name:'Собеседник',event:true};
        try{setView('starvell/messages');}finally{openingChat=null;}
        return;
      case 'back':if(peer.event){setView('starvell/events');return;}peer=null;break;
      case 'older':render({beforeId:id});return;
      case 'newer':render({afterId:id});return;
      case 'next':offset+=50;break;
      case 'prev':offset=Math.max(0,offset-50);break;
      default:return;
    }
    render();
  }
  window.addEventListener('pagehide',()=>{if(panel)cancel();});
  window.addEventListener('pageshow',e=>{if(e.persisted){if(page)refresh();else sync();}});
  window.ZSMarkets={route,sync,reset,leave};
})();
