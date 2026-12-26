/* Workspace composition over existing modules; no purchase or marketplace write on navigation. */
function workspaceAnalytics(content,period='month',currency='',now=Date.now()){
 return workspaceSalesBreakdown(buildOverview(content,currency,{period,now}));
}
function workspaceSalesBreakdown(model){
 const products=new Map(),hours=Array(24).fill(0);
 for(const order of model.moneyOrders){const name=order.product||'Товар FunPay';const p=products.get(name)||{name,totalMinor:0,count:0};const sum=p.totalMinor+order.amount;if(Number.isSafeInteger(sum)){p.totalMinor=sum;p.count++;products.set(name,p);}if(order.date!==null)hours[new Date(order.date+3*3600000).getUTCHours()]++;}
 const buyers=new Set(model.orders.map(o=>o.buyer).filter(n=>n&&n!=='Покупатель FunPay'));
 return {model,products:[...products.values()].sort((a,b)=>b.totalMinor-a.totalMinor).slice(0,8),hours,buyers:buyers.size||null,cancelled:model.orders.filter(o=>o.status==='cancelled').length};
}
function workspaceOrderWord(n){const a=Math.abs(n)%100,b=a%10;return a>=11&&a<=14?'заказов':b===1?'заказ':b>=2&&b<=4?'заказа':'заказов';}
function workspaceMetricMarkup(label,value,note,iconName='chart'){
 return `<article class="overview-card overview-stat"><div class="overview-stat__label"><h2>${escapeHtml(label)}</h2><span class="overview-icon">${icon(iconName)}</span></div><strong${value==='—'?' class="ws-empty-stat"':''}>${escapeHtml(value)}</strong><p>${escapeHtml(note)}</p></article>`;
}
function workspaceEventTarget(event){return ({orders:'orders',messages:'messages',proxy:'proxy-shop',support:'support',automation:'store-tools'})[event?.kind]||'dashboard';}
function workspaceEventRelative(value,now=Date.now()){
 const at=Date.parse(value);if(!Number.isFinite(at))return '—';const seconds=Math.floor((now-at)/1000);
 if(seconds<0)return new Date(at).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'Europe/Moscow'});
 if(seconds<60)return 'Только что';if(seconds<3600)return Math.floor(seconds/60)+' мин назад';if(seconds<86400)return Math.floor(seconds/3600)+' ч назад';
 return new Date(at).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'Europe/Moscow'});
}
/* Feed state belongs to one authenticated workspace; an obsolete request cannot repaint it. */
function createWorkspaceEventFeed({ui,scope,request,changed,timeoutMs=15000}){
 let active=null,write=null,queued=new Set();
 const key=()=>JSON.stringify([ui.kind,ui.filter,ui.query,ui.offset]);
 const current=job=>job.scope===scope()&&job.epoch===ui.epoch;
 function cancel(){active?.abort.abort();write?.abort.abort();active=null;write=null;queued.clear();ui.loading=false;ui.writing=false;}
 async function bounded(path,options,job){let timer,onAbort;try{return await Promise.race([request(path,{...options,signal:job.abort.signal}),new Promise((_,reject)=>{onAbort=()=>reject(Error('Запрос отменён'));job.abort.signal.addEventListener('abort',onAbort,{once:true});if(job.abort.signal.aborted)onAbort();}),new Promise((_,reject)=>{timer=setTimeout(()=>{reject(Error('Сервер не ответил. Попробуйте обновить список.'));job.abort.abort();},timeoutMs);})]);}finally{clearTimeout(timer);job.abort.signal.removeEventListener('abort',onAbort);}}

 async function load({force=false}={}){
  if(!scope())return;if(active&&!force&&active.key===key()&&current(active))return active.promise;
  active?.abort.abort();const job={scope:scope(),epoch:ui.epoch,key:key(),abort:new AbortController()};active=job;ui.loading=true;changed();
  job.promise=(async()=>{let adjust=false;
   try{
    const params=new URLSearchParams({kind:ui.kind,query:ui.query,offset:String(ui.offset),unread:String(ui.filter==='new'),attention:String(ui.filter==='attention')});
    const result=await bounded('/api/v1/events?'+params,{},job);
    if(active!==job||!current(job))return;
    if(!Array.isArray(result?.events)||!Number.isSafeInteger(result.total)||result.total<0||!Number.isSafeInteger(result.unread)||result.unread<0||!Number.isSafeInteger(result.attention)||result.attention<0||typeof result.readThrough!=='string'||!/^\d{1,18}$/.test(result.readThrough)||!(result.nextOffset===null||Number.isSafeInteger(result.nextOffset)&&result.nextOffset>=0)||!result.events.every(e=>e&&/^[a-f0-9]{64}$/.test(e.id)&&['orders','messages','proxy','support','automation'].includes(e.kind)&&typeof e.title==='string'&&typeof e.detail==='string'&&typeof e.entity==='string'&&typeof e.read==='boolean'&&typeof e.attention==='boolean'))throw Error('Не удалось прочитать ответ сервера. Обновите список.');
    ui.data=result;ui.dataKey=job.key;ui.error='';const selected=result.events.find(e=>e.id===ui.selected);if(selected)ui.selectedEvent=selected;
    if(ui.offset>0&&!result.events.length){ui.offset=result.total?Math.floor((result.total-1)/50)*50:0;adjust=true;}
   }catch(error){if(active===job&&current(job))ui.error=error.message||'Не удалось загрузить события.';}
   finally{if(active===job&&current(job)){active=null;ui.loading=false;changed();if(adjust)await load();}}
  })();return job.promise;
 }
 async function read(ids=[],all=false){
  if(!scope()||!ui.data)return;
  if(write){if(!all)for(const id of ids)queued.add(id);return;}
  const job={scope:scope(),epoch:ui.epoch,abort:new AbortController()};write=job;ui.writing=true;ui.readError='';changed();
  const body=all?{all:true,through:ui.data.readThrough}:{ids:[...new Set(ids)].slice(0,50)};
  try{
   await bounded('/api/v1/events/read',{method:'POST',body},job);if(write!==job||!current(job))return;
   // Only these IDs are safe to update locally; read-all is reconciled by a fresh GET.
   if(!all){let marked=0;for(const e of ui.data.events)if(body.ids.includes(e.id)&&!e.read){e.read=true;marked++;}ui.data.unread=Math.max(0,ui.data.unread-marked);if(ui.selectedEvent&&body.ids.includes(ui.selectedEvent.id))ui.selectedEvent.read=true;}
  }catch(error){if(write===job&&current(job))ui.readError='Не удалось отметить прочитанным. '+(error.message||'Повторите действие.');}
  finally{if(write===job&&current(job)){write=null;ui.writing=false;changed();void load({force:true});if(queued.size){const next=[...queued].slice(0,50);for(const id of next)queued.delete(id);void read(next);}}}
 }
 return {load,read,cancel,key};
}
(()=>{
 'use strict';
 const ui={scope:'',epoch:0,data:null,dataKey:'',error:'',readError:'',loading:false,request:0,writing:false,selected:'',selectedEvent:null,filter:'all',kind:'all',query:'',offset:0,timer:null,searchTimer:null,analyticsPeriod:'month',analyticsCurrency:''};
 const scope=()=>authState.user&&authState.token?[authState.user.id,authState.workspace?.id,sessionGeneration,authState.token].join(':'):'';
 const activeView=()=>document.querySelector('[data-view].is-active')?.dataset.view;
 const safe=v=>escapeHtml(String(v??''));
 const labels={orders:'Заказы',messages:'Сообщения',proxy:'Прокси',support:'Поддержка',automation:'Автоматизация'};
 const symbols={orders:'bag',messages:'chat',proxy:'shield',support:'help',automation:'bolt'};
 const time=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Время не передано';
 function reset(){feed.cancel();ui.epoch++;ui.request++;clearTimeout(ui.timer);clearTimeout(ui.searchTimer);Object.assign(ui,{scope:scope(),data:null,dataKey:'',error:'',readError:'',loading:false,writing:false,selected:'',selectedEvent:null,filter:'all',kind:'all',query:'',offset:0,timer:null,searchTimer:null,analyticsPeriod:'month',analyticsCurrency:''});document.querySelectorAll('[data-ws-unread]').forEach(n=>{n.textContent='';n.hidden=true;});const root=document.querySelector('[data-ws-events]');if(root)root.innerHTML='';const analytics=document.querySelector('[data-ws-analytics]');if(analytics)analytics.innerHTML='';}
 const feed=createWorkspaceEventFeed({ui,scope,request:(path,options)=>apiRequest(path,{...options,authenticated:true}),changed:()=>{badge();renderEvents();renderTasks();arm();}});
 function arm(){clearTimeout(ui.timer);ui.timer=null;if(!scope()||document.hidden||!['dashboard','events'].includes(activeView()))return;ui.timer=setTimeout(()=>{ui.timer=null;void load();},30000);}
 function badge(){const n=ui.data?.unread||0;document.querySelectorAll('[data-ws-unread]').forEach(el=>{el.hidden=!n;el.textContent=n>99?'99+':String(n);});}
 function load(options){if(ui.scope!==scope())reset();return feed.load(options);}
 function markRead(ids=[],all=false){return feed.read(ids,all);}
 function eventsShell(){
  const root=document.querySelector('[data-ws-events]');if(!root||root.querySelector('[data-ws-list]'))return;
  root.classList.add('event-center-v3');
  root.innerHTML=`<header class="ec-heading"><div><div class="ec-eyebrow">${icon('bell')} Рабочий центр</div><h1>Центр событий</h1><p data-ws-summary role="status">Сообщения, заказы и результаты работы магазина</p></div><div class="ec-heading-actions"><button class="ec-button" type="button" data-ws-read-all>${icon('check')} Прочитать всё</button><button class="ec-button ec-button--primary" type="button" data-ws-refresh>${icon('refresh')} Обновить</button></div></header>
  <div class="ec-notice" data-ws-error role="alert" hidden></div>
  <div class="ec-inbox" data-ws-layout data-selected="false"><aside class="ec-sidebar" aria-label="Список событий"><div class="ec-controls"><label class="ec-search">${icon('search')}<input type="search" maxlength="100" data-ws-search placeholder="Событие, покупатель или номер" aria-label="Поиск событий"><button type="button" data-ws-clear aria-label="Очистить поиск" hidden>×</button><kbd>/</kbd></label><div class="ec-filters" aria-label="Состояние событий">${[['all','Все'],['new','Новые'],['attention','Важные']].map(([id,name])=>`<button type="button" data-ws-filter="${id}" aria-pressed="${ui.filter===id}">${id==='attention'?'<i class="ec-priority-dot"></i>':''}${name}${id==='all'?'':`<span data-ws-count="${id}" hidden></span>`}</button>`).join('')}</div><div class="ec-categories" aria-label="Разделы событий">${[['all','Все разделы'],...Object.entries(labels)].map(([id,name])=>`<button type="button" data-ws-category="${id}" aria-pressed="${ui.kind===id}">${safe(name)}</button>`).join('')}</div></div><div class="ec-list-status" data-ws-list-status role="status"></div><div class="ec-list" data-ws-list aria-label="События"></div><footer class="ec-list-footer"><span data-ws-pagination></span><span class="ec-shortcut"><kbd>↑</kbd><kbd>↓</kbd> выбрать <kbd>Esc</kbd> закрыть</span></footer></aside><section class="ec-detail" data-ws-detail aria-label="Подробности события"></section></div>`;
  root.querySelector('[data-ws-search]').value=ui.query;
 }
 function visibleEvents(){return ui.data&&ui.dataKey===feed.key()?[...ui.data.events.filter(e=>!e.read),...ui.data.events.filter(e=>e.read)]:[];}
 function openEvent(id,{focus=false}={}){const item=visibleEvents().find(e=>e.id===id);if(!item)return;ui.selected=id;ui.selectedEvent=item;renderEvents();if(focus)document.querySelector('[data-ws-detail-heading]')?.focus({preventScroll:true});if(!item.read)void markRead([id]);}
 function renderEvents(){
  if(activeView()!=='events')return;eventsShell();const root=document.querySelector('[data-ws-events]');if(!root)return;
  const error=root.querySelector('[data-ws-error]');error.hidden=!(ui.error||ui.readError);error.textContent=ui.readError||ui.error;
  const unread=ui.data?.unread,attention=ui.data?.attention;
  root.querySelector('[data-ws-summary]').textContent=ui.data?`${unread?`Новых событий: ${unread}`:'Все события прочитаны'}${attention?` · требуют внимания: ${attention}`:''}`:'Сообщения, заказы и результаты работы магазина';
  for(const b of root.querySelectorAll('[data-ws-filter]'))b.setAttribute('aria-pressed',String(b.dataset.wsFilter===ui.filter));
  for(const b of root.querySelectorAll('[data-ws-category]'))b.setAttribute('aria-pressed',String(b.dataset.wsCategory===ui.kind));
  for(const [name,n] of [['new',unread],['attention',attention]]){const el=root.querySelector(`[data-ws-count="${name}"]`);el.hidden=!n;el.textContent=n>99?'99+':String(n||0);}
  const refresh=root.querySelector('[data-ws-refresh]');refresh.disabled=ui.loading;refresh.innerHTML=icon('refresh')+(ui.loading?'Обновляем…':'Обновить');root.querySelector('[data-ws-read-all]').disabled=ui.writing||!unread;root.querySelector('[data-ws-clear]').hidden=!ui.query;
  const detailHadFocus=document.activeElement?.hasAttribute('data-ws-detail-heading');const rows=visibleEvents(),list=root.querySelector('[data-ws-list]'),previousFocus=document.activeElement?.closest?.('[data-ws-event]')?.dataset.wsEvent;
  list.setAttribute('aria-busy',String(ui.loading));
  const groups=[['Новые',rows.filter(e=>!e.read)],['Прочитанные',rows.filter(e=>e.read)]];
  list.innerHTML=rows.length?groups.filter(([,items])=>items.length).map(([name,items])=>`<div class="ec-group-label">${name}</div>${items.map(e=>`<button type="button" class="ec-row ${e.read?'':'is-unread'} ${e.attention?'needs-attention':''}" data-ws-event="${safe(e.id)}" aria-current="${ui.selected===e.id}"><span class="ec-symbol" aria-hidden="true">${icon(symbols[e.kind]||'bell')}</span><span class="ec-row-content"><span class="ec-row-top"><strong>${safe(e.title)}</strong><time datetime="${safe(e.occurredAt)}" title="${safe(time(e.occurredAt))} МСК">${safe(workspaceEventRelative(e.occurredAt))}</time></span><span class="ec-row-description">${safe(e.detail)}</span><span class="ec-row-meta">${safe(labels[e.kind])}${e.kind==='orders'?` <span>·</span> #${safe(e.entity)}`:''}${e.attention?'<b>Нужно внимание</b>':''}</span></span>${e.read?'':'<i class="ec-unread-dot" aria-label="Не прочитано"></i>'}</button>`).join('')}`).join(''):
   ui.loading?`<div class="ec-skeleton" role="status" aria-label="Загружаем события">${Array.from({length:5},()=>'<div><i></i><span><b></b><small></small></span></div>').join('')}</div>`:
   `<div class="ec-empty-list"><span class="ec-empty-icon">${icon(ui.error?'help':'check')}</span><h2>${ui.error?'Не удалось загрузить события':ui.query||ui.kind!=='all'?'Ничего не найдено':ui.filter==='new'?'Всё прочитано':ui.filter==='attention'?'Всё под контролем':'Пока тихо'}</h2><p>${ui.error?'Попробуйте ещё раз.':ui.query||ui.kind!=='all'?'Измените запрос или сбросьте фильтры.':ui.filter==='new'?'Новые сообщения и события появятся здесь.':ui.filter==='attention'?'По полученным событиям нет задач, требующих внимания.':'Здесь появятся сообщения покупателей, заказы и ответы поддержки.'}</p>${ui.error?'<button class="ec-button" data-ws-refresh type="button">Повторить</button>':ui.query||ui.kind!=='all'||ui.filter!=='all'?'<button class="ec-button" data-ws-reset type="button">Показать все события</button>':''}</div>`;
  if(previousFocus)list.querySelector(`[data-ws-event="${previousFocus}"]`)?.focus({preventScroll:true});
  const status=root.querySelector('[data-ws-list-status]');status.textContent=ui.loading&&rows.length?'Обновляем список…':ui.error&&rows.length?'Не удалось обновить · показаны последние данные':ui.data?.observedAt?'Обновлено в '+new Date(ui.data.observedAt).toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'})+' МСК':'';
  const selected=rows.find(e=>e.id===ui.selected)||(ui.selectedEvent?.id===ui.selected?ui.selectedEvent:null);root.querySelector('[data-ws-layout]').dataset.selected=String(!!selected);
  const detail=root.querySelector('[data-ws-detail]');
  detail.innerHTML=selected?`<header class="ec-detail-toolbar"><button class="ec-button ec-back" type="button" data-ws-back>${icon('arrow-left')} К списку</button><span class="ec-type">${icon(symbols[selected.kind]||'bell')}${safe(labels[selected.kind]||'Событие')}</span><button type="button" class="ec-close" data-ws-back aria-label="Закрыть событие">×</button></header><article class="ec-detail-body"><div class="ec-detail-meta"><time datetime="${safe(selected.occurredAt)}">${safe(time(selected.occurredAt))} МСК</time>${selected.attention?'<span class="ec-attention-label"><i></i>Нужно внимание</span>':''}</div><h2 tabindex="-1" data-ws-detail-heading>${safe(selected.title)}</h2><p class="ec-detail-description">${safe(selected.detail)}</p><div class="ec-context"><span class="ec-symbol">${icon(symbols[selected.kind]||'bell')}</span><div><small>${safe(({orders:'Заказ FunPay',messages:'Переписка с покупателем',proxy:'Заказ прокси',support:'Обращение в поддержку',automation:'Операция автоматизации'})[selected.kind])}</small><strong>${safe(selected.entity||'Связанный раздел')}</strong></div></div><div class="ec-detail-action"><button class="ec-button ec-button--primary" type="button" data-ws-open="${safe(selected.id)}">${safe(({messages:'Открыть переписку',support:'Открыть обращение',orders:'Открыть заказ',proxy:'Открыть раздел прокси',automation:'Открыть автоматизацию'})[selected.kind])}${icon('arrow-right')}</button><p>${safe(({messages:'Прочитайте сообщение и ответьте покупателю в переписке.',support:'Ответ и история общения доступны в обращении.',orders:'Посмотрите товар, сумму и текущее состояние заказа.',proxy:'Проверьте состояние заказа и данные готового прокси.',automation:'Проверьте результат и настройки в разделе автоматизации.'})[selected.kind])}</p></div><footer class="ec-read-state">${icon(selected.read?'check':'clock')}<span>${selected.read?'Прочитано':ui.writing?'Сохраняем прочтение…':'Не прочитано'}</span>${!selected.read&&!ui.writing?`<button type="button" data-ws-mark="${safe(selected.id)}">Отметить прочитанным</button>`:''}</footer></article>`:
   `<div class="ec-empty-detail"><div class="ec-empty-illustration"><span>${icon('bell')}</span><i></i><i></i></div><h2>Важное — в одном месте</h2><p>Выберите событие слева, чтобы увидеть подробности и перейти к заказу, переписке или результату работы.</p><div class="ec-empty-legend"><span><i class="ec-unread-dot"></i> Новое событие</span><span><i class="ec-priority-dot"></i> Нужно внимание</span></div></div>`;
  if(detailHadFocus)detail.querySelector('[data-ws-detail-heading]')?.focus({preventScroll:true});
  const total=ui.dataKey===feed.key()?ui.data?.total||0:0;root.querySelector('[data-ws-pagination]').innerHTML=`<span>${total?`${ui.offset+1}–${Math.min(ui.offset+rows.length,total)} из ${total}`:'Нет событий'}</span><span><button type="button" data-ws-page="prev" ${ui.offset===0||ui.loading?'disabled':''} aria-label="Предыдущие события">${icon('arrow-left')}</button><button type="button" data-ws-page="next" ${ui.dataKey!==feed.key()||ui.data?.nextOffset==null||ui.loading?'disabled':''} aria-label="Следующие события">${icon('arrow-right')}</button></span>`;
 }
 function renderTasks(){const root=document.querySelector('[data-ws-tasks]');if(!root)return;const connected=selectedStore()?.status==='connected_read_only';const tasks=[];
  if(!connected)tasks.push({title:'Подключите магазин FunPay',note:'Завершите настройку, чтобы получать заказы и сообщения.',target:'connect',symbol:'shield'});
  else if(!state.storeContent?.observedAt)tasks.push({title:'Ожидаем первую синхронизацию',note:'Получим данные подключённого магазина.',target:'refresh',symbol:'clock'});
  if(authState.user&&!authState.workspace?.plan?.active)tasks.push({title:'Выберите доступ к сервису',note:'Пробный период или подписка для работы автоматизации.',target:'billing',symbol:'card'});
  if(ui.data?.unread)tasks.push({title:`Новых событий: ${ui.data.unread}`,note:'Сообщения, заказы и ответы поддержки в одной ленте.',target:'events',symbol:'bell'});
  if(ui.data?.attention)tasks.push({title:`Требуют внимания: ${ui.data.attention}`,note:'Проверьте заказы и результаты автоматизации.',target:'attention',symbol:'help'});
  if(connected&&state.storeContent?.observedAt&&Date.now()-Date.parse(state.storeContent.observedAt)>(window.ZetSlayDesign07?.staleAfterMs ?? 10*60000))tasks.push({title:'Данные магазина давно не обновлялись',note:'Откройте подключение и проверьте состояние синхронизации.',target:'connect',symbol:'clock'});
  root.innerHTML=`<div class="ws-section-title"><h2>Сейчас в работе</h2><button type="button" data-ws-task="events">Все события →</button></div>${tasks.length?`<div class="ws-task-grid">${tasks.slice(0,3).map(t=>`<button class="ws-task" type="button" data-ws-task="${t.target}">${icon(t.symbol)}<span><strong>${safe(t.title)}</strong><small>${safe(t.note)}</small></span></button>`).join('')}</div>`:`<div class="ws-attention-empty">${icon(ui.error?'help':ui.data?'check':'clock')}<span>${ui.error?'История событий временно недоступна. Обновите центр событий.':ui.data?'Срочных задач нет':'Проверяем состояние событий…'}</span></div>`}`;
 }
 function composeDashboard(){if(ui.scope!==scope()){reset();if(scope())queueMicrotask(()=>void load());}const root=document.querySelector('[data-overview]'),grid=root?.querySelector('.overview-grid');if(!root||!grid)return;
  root.dataset.wsConnected=String(selectedStore()?.status==='connected_read_only');const name=document.querySelector('[data-selected-store-name]');if(name&&selectedStore())name.textContent=state.storeContent?.profile?.displayName||selectedStore().displayName||'Магазин FunPay';const connection=document.querySelector('.topbar [data-open-connect]');if(connection)connection.innerHTML=icon('shield')+(selectedStore()?.status==='connected_read_only'?'Подключение':'Подключить FunPay');
  const updated=root.querySelector('[data-overview-updated]');if(updated&&state.storeContent?.observedAt)updated.textContent='Данные от '+time(state.storeContent.observedAt)+' МСК';
  const title=root.querySelector('h1');if(title)title.textContent='Обзор магазина';const sub=root.querySelector('.overview-heading p');if(sub)sub.textContent='Показатели продаж, состояние магазина и задачи на сегодня.';
  let tasks=root.querySelector('[data-ws-tasks]');if(!tasks){tasks=document.createElement('section');tasks.className='ws-attention';tasks.dataset.wsTasks='';tasks.setAttribute('aria-label','Задачи магазина');root.querySelector('.overview-heading').after(tasks);}
  let resources=root.querySelector('[data-ws-resources]');if(!resources){resources=document.createElement('div');resources.className='ws-resources';resources.dataset.wsResources='';grid.after(resources);}
  for(const banner of root.querySelectorAll('[data-video-guide="dashboard"],[data-proxy-invite]'))if(banner.parentNode!==resources)resources.append(banner);

  // Learning and subscription gates keep their own access logic and are not removed.
  for(const strong of grid.querySelectorAll('.overview-stat>strong'))strong.classList.toggle('ws-empty-stat',strong.textContent==='—');renderTasks();
 }
 function renderAnalytics(){if(activeView()!=='analytics')return;const root=document.querySelector('[data-ws-analytics]');if(!root)return;if(typeof subscriptionActive==='function'&&!subscriptionActive()){root.innerHTML='<header class="ws-heading"><div><span class="ws-kicker">ZetSlay / Аналитика</span><h1>Аналитика продаж</h1><p>Для загрузки и анализа магазина нужен активный доступ.</p></div></header><div class="ws-event-empty"><span class="ws-event-symbol">'+icon('chart')+'</span><h2>Активируйте доступ к ZetSlay</h2><p>Выберите пробный период или подписку. Настройки магазина сохранятся.</p><button class="button button--primary" type="button" data-ws-task="billing">Открыть подписку</button></div>';return;}const {model,products,hours,buyers,cancelled}=workspaceAnalytics(state.storeContent,ui.analyticsPeriod,ui.analyticsCurrency);ui.analyticsCurrency=model.currency;const loaded=model.loaded&&!model.periodUnavailable;
  root.innerHTML=`<header class="ws-heading"><div><span class="ws-kicker">ZetSlay / Данные магазина</span><h1>Аналитика продаж</h1><p>Выручка, товары и активность покупателей по загруженной истории.</p></div><button class="button button--ghost" type="button" data-ws-task="finance">Финансовый отчёт ${icon('external')}</button></header><div class="ws-analytic-picker"><div class="ws-tabs">${[['day','Сегодня'],['week','7 дней'],['month','30 дней'],['all','Все данные']].map(([id,name])=>`<button type="button" data-ws-period="${id}" aria-pressed="${id===ui.analyticsPeriod}">${name}</button>`).join('')}</div>${model.currencies.length>1?`<select data-ws-currency aria-label="Валюта аналитики">${model.currencies.map(c=>`<option ${c===model.currency?'selected':''}>${c}</option>`).join('')}</select>`:''}<span class="ws-kicker">${safe(model.range.label)}</span></div><div class="ws-analytics-grid">${workspaceMetricMarkup('Сумма продаж',loaded?overviewMoney(model.totalMinor,model.currency):'—','До комиссий · без возвратов','card')}${workspaceMetricMarkup('Заказы',loaded?String(model.count):'—','За выбранный период','bag')}${workspaceMetricMarkup('Средний заказ',loaded?overviewMoney(model.averageMinor,model.currency):'—','По заказам с известной суммой','chart')}${workspaceMetricMarkup('Возвраты',loaded?overviewMoney(model.refundMinor,model.currency):'—',loaded?`${model.refundedCount} ${workspaceOrderWord(model.refundedCount)}`:'После синхронизации','card')}</div><div class="ws-analytics-panels"><section class="ws-analytics-panel"><h2>Товары по сумме продаж</h2>${products.length?products.map(p=>`<div class="ws-product-row"><span title="${safe(p.name)}">${safe(p.name)}</span><b>${safe(overviewMoney(p.totalMinor,model.currency))}</b></div>`).join(''):'<div class="ws-event-empty"><span class="ws-event-symbol">'+icon('box')+'</span><h2>Нужны данные о продажах</h2><p>Товары появятся после синхронизации заказов за выбранный период.</p></div>'}</section><section class="ws-analytics-panel"><h2>Активность по часам · МСК</h2><p>Заказы выбранной валюты с известной суммой и временем создания. Время оплаты может отличаться.</p>${hours.some(Boolean)?`<div class="ws-hour-chart" role="img" aria-label="Распределение заказов по часам МСК">${hours.map((n,h)=>`<span class="ws-hour-bar" style="height:${Math.max(2,n/Math.max(...hours)*100)}%" title="${h}:00 — ${n} заказов"></span>`).join('')}</div><div class="ws-hour-labels"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div><details class="overview-chart-data"><summary>Точные значения</summary><p>${hours.map((n,h)=>`${h}:00 — ${n}`).join(' · ')}</p></details>`:'<p>Недостаточно заказов с достоверным временем создания.</p>'}<div class="ws-product-row"><span>Покупатели с известным именем</span><b>${loaded&&buyers!==null?buyers:'—'}</b></div><div class="ws-product-row"><span>Отменённые заказы</span><b>${loaded?cancelled:'—'}</b></div></section></div><p class="ws-event-footnote">${model.undatedOrders?`Заказов без достоверной даты: ${model.undatedOrders}. Для них доступен период «Все данные». `:''}История до подключения может быть неполной. Проценты роста не рассчитываются без подтверждённой полноты обоих периодов. Себестоимость и прибыль — в финансовом отчёте.</p>`;
 }
 const metricSelector='.overview-stat>strong,.fin-stat>strong,.orders-page-stat>strong,.tools-metrics strong';let metricFrame=0;const metricCanvas=document.createElement('canvas'),metricContext=metricCanvas.getContext('2d');
 function fitMetrics(){metricFrame=0;if(!metricContext)return;for(const value of document.querySelectorAll(metricSelector)){const parent=value.parentElement;if(!parent.clientWidth)continue;value.style.fontSize='';const style=getComputedStyle(value),box=getComputedStyle(parent);metricContext.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;const width=metricContext.measureText(value.textContent).width,available=parent.clientWidth-parseFloat(box.paddingLeft)-parseFloat(box.paddingRight);if(width>available&&available>0)value.style.fontSize=Math.max(14,parseFloat(style.fontSize)*available/width*.97).toFixed(1)+'px';}}
 function queueMetrics(){if(!metricFrame)metricFrame=requestAnimationFrame(fitMetrics);}
 function shell(){document.body.classList.add('workspace-v2');viewTitles.events='Центр событий';viewTitles.analytics='Аналитика';const stack=document.querySelector('.view-stack');for(const [name,attr] of [['events','wsEvents'],['analytics','wsAnalytics']])if(!stack.querySelector(`[data-view="${name}"]`)){const section=document.createElement('section');section.className='view';section.dataset.view=name;section.dataset[attr]='';section.hidden=true;section.setAttribute('aria-label',viewTitles[name]);stack.append(section);}
  const nav=document.querySelector('.sidebar-nav');const existing=name=>nav.querySelector(`[data-view-target="${name}"]`);const make=(name,label,symbol)=>{let b=existing(name);if(!b){b=document.createElement('button');b.type='button';b.className='nav-item';b.dataset.viewTarget=name;b.innerHTML=icon(symbol)+`<span>${label}</span>`;}return b;};
  const events=make('events','Центр событий','bell');if(!events.querySelector('[data-ws-unread]'))events.insertAdjacentHTML('beforeend','<b data-ws-unread hidden></b>');const analytics=make('analytics','Аналитика','chart');const groups=[['Магазин',['dashboard','events','orders','messages','lots']],['Инструменты',['store-tools','plugins','analytics']],['Аккаунт',['billing','finance','profile','guide','support']]];nav.querySelectorAll('.sidebar-nav__label').forEach(n=>n.remove());
  for(const [label,items] of groups){const heading=document.createElement('span');heading.className='sidebar-nav__label';heading.textContent=label;nav.append(heading);for(const name of items){const node=name==='events'?events:name==='analytics'?analytics:existing(name);if(node)nav.append(node);}}
  const blog=nav.querySelector('[data-blog-link]'),admin=nav.querySelector('[data-admin-nav]');if(blog)nav.append(blog);if(admin)nav.append(admin);
  const bell=document.querySelector('.notification-button');if(bell){bell.removeAttribute('data-toast');bell.dataset.wsTask='events';bell.setAttribute('aria-label','Открыть центр событий');if(!bell.querySelector('[data-ws-unread]'))bell.insertAdjacentHTML('beforeend','<span class="ws-unread-dot" data-ws-unread hidden></span>');}
  const balance=document.querySelector('.balance-chip small');if(balance)balance.textContent='FunPay';
  const oldOverview=renderOverview;renderOverview=function(...args){const result=oldOverview.apply(this,args);composeDashboard();renderAnalytics();return result;};
  const oldView=setView;setView=function(name,...args){const result=oldView.call(this,name,...args);if(ui.scope!==scope())reset();if(name==='events'){renderEvents();void load();}if(name==='dashboard'){composeDashboard();void load();}if(name==='analytics')renderAnalytics();queueMetrics();arm();return result;};
  const oldReset=resetAccountData;resetAccountData=function(...args){reset();return oldReset.apply(this,args);};
  new MutationObserver(queueMetrics).observe(stack,{childList:true,subtree:true,characterData:true});window.addEventListener('resize',queueMetrics);document.fonts?.ready.then(queueMetrics);queueMetrics();
  composeDashboard();if(['events','analytics'].includes(location.hash.slice(1)))setView(location.hash.slice(1),false);else if(scope())void load();
 }
 function goToEvent(e){if(e.storeId&&selectedStore()?.id&&e.storeId!==selectedStore().id){showToast('Событие относится к другому подключению FunPay. Выберите нужный магазин.','error');return;}const target=workspaceEventTarget(e);if(target==='proxy-shop'){void proxyShopOpen();return;}setView(target);if(e.kind==='messages'&&typeof selectMessagesThread==='function'){selectMessagesThread(e.entity);if(typeof messagesPageState!=='undefined'&&messagesPageState.selectedId!==e.entity)showToast('Переписка пока не загружена. Обновите список диалогов.','error');}if(e.kind==='orders'&&typeof ordersPageState!=='undefined'){renderOrderWorkspace();Object.assign(ordersPageState,{detailId:e.entity,query:'',status:'all',period:'all',currency:'all'});renderOrderWorkspace();const dialog=document.querySelector('[data-order-dialog]');if(dialog&&ordersPageState.detailId&&!dialog.open)dialog.showModal();else if(!ordersPageState.detailId)showToast('Заказ пока не найден в загруженной истории. Обновите список заказов.','error');}if(e.kind==='support'&&typeof supportOpen==='function')void supportOpen('user',e.entity);}
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-ws-event],[data-ws-filter],[data-ws-category],[data-ws-reset],[data-ws-clear],[data-ws-mark],[data-ws-read-all],[data-ws-refresh],[data-ws-back],[data-ws-open],[data-home-analytics],[data-home-order],[data-ws-page],[data-ws-task],[data-ws-period]');if(!b||b.disabled)return;
  if(b.hasAttribute('data-home-analytics')){
   ui.analyticsPeriod=overviewState.period;
   ui.analyticsCurrency=overviewState.currency;
   setView('analytics');
   return;
  }
  if(b.hasAttribute('data-home-order')){goToEvent({kind:'orders',entity:b.dataset.homeOrder,storeId:b.dataset.homeStore});return;}
  if(b.hasAttribute('data-ws-event')){openEvent(b.dataset.wsEvent,{focus:window.innerWidth<=900});return;}
  if(b.hasAttribute('data-ws-back')){const id=ui.selected;ui.selected='';ui.selectedEvent=null;renderEvents();document.querySelector(`[data-ws-event="${id}"]`)?.focus({preventScroll:true});return;}
  if(b.hasAttribute('data-ws-open')){const item=visibleEvents().find(r=>r.id===b.dataset.wsOpen)||(ui.selectedEvent?.id===b.dataset.wsOpen?ui.selectedEvent:null);if(item)goToEvent(item);return;}
  if(b.hasAttribute('data-ws-mark')){void markRead([b.dataset.wsMark]);return;}
  if(b.hasAttribute('data-ws-filter')||b.hasAttribute('data-ws-category')||b.hasAttribute('data-ws-reset')||b.hasAttribute('data-ws-clear')){
   clearTimeout(ui.searchTimer);
   if(b.hasAttribute('data-ws-filter'))ui.filter=b.dataset.wsFilter;
   if(b.hasAttribute('data-ws-category'))ui.kind=b.dataset.wsCategory;
   if(b.hasAttribute('data-ws-reset')){ui.filter='all';ui.kind='all';ui.query='';}
   if(b.hasAttribute('data-ws-clear'))ui.query='';
   const search=document.querySelector('[data-ws-search]');if(search)search.value=ui.query;
   ui.offset=0;ui.selected='';ui.selectedEvent=null;void load();return;
  }
  if(b.hasAttribute('data-ws-refresh')){void load({force:true});return;}if(b.hasAttribute('data-ws-read-all')){void markRead([],true);return;}
  if(b.hasAttribute('data-ws-page')){ui.offset=b.dataset.wsPage==='next'?ui.data?.nextOffset||0:Math.max(0,ui.offset-50);ui.selected='';ui.selectedEvent=null;void load();return;}
  if(b.hasAttribute('data-ws-period')){ui.analyticsPeriod=b.dataset.wsPeriod;renderAnalytics();return;}
  if(b.hasAttribute('data-ws-task')){const name=b.dataset.wsTask;if(name==='connect'){setModal(true);return;}if(name==='refresh'){void refreshOverview();return;}if(name==='attention'){ui.filter='attention';ui.offset=0;}setView(name==='attention'?'events':name);}
 });
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-ws-search]'))return;ui.query=e.target.value;ui.offset=0;ui.selected='';ui.selectedEvent=null;clearTimeout(ui.searchTimer);renderEvents();ui.searchTimer=setTimeout(()=>void load(),250);});
 document.addEventListener('change',e=>{if(e.target.matches?.('[data-ws-currency]')){ui.analyticsCurrency=e.target.value;renderAnalytics();}});
 document.addEventListener('keydown',e=>{
  if(activeView()!=='events'||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,textarea,select,[contenteditable="true"],dialog'))return;
  if(e.key==='/'){e.preventDefault();document.querySelector('[data-ws-search]')?.focus();return;}
  if(e.key==='Escape'&&ui.selected){e.preventDefault();document.querySelector('[data-ws-back]')?.click();return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){const rows=visibleEvents();if(!rows.length)return;e.preventDefault();const i=rows.findIndex(r=>r.id===ui.selected),next=i<0?(e.key==='ArrowDown'?0:rows.length-1):Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1)));openEvent(rows[next].id);const row=document.querySelector(`[data-ws-event="${rows[next].id}"]`);row?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'});}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(ui.timer);ui.timer=null;}else if(['dashboard','events'].includes(activeView()))void load();});
 shell();
})();
