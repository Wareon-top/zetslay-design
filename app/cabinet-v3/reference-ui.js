/* Claude handoff structure bound to the real host DOM. No mock adapter, permissions or writes.
 * Nodes with data-* controller contracts are moved, never replaced by inert copies. */
(function(){
  'use strict';
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],E=v=>escapeHtml(v??''),I=n=>ZSIcons.svg(n);
  const specs=window.ZSCabinetDesign, F=window.ZSCabinetFidelity={refresh};
  const A=n=>'cabinet-v3/assets/quality-v2/'+n+'.webp', image=(n,c='')=>`<img class="${c}" src="${A(n)}" alt="" loading="lazy" decoding="async">`;
  const planNames={start:'Старт',growth:'Рост',pro:'Профи',maximum:'Максимум',trial_3d:'Пробный период'};
  const alias={ 'store-tools':'automation','proxy-shop':'proxy' },openGroups=new Set(),tabsByPlugin=new Map();
  let modal=null,rendering=false;const painted=new WeakMap();
  function html(node,value){if(node&&painted.get(node)!==value){painted.set(node,value);node.innerHTML=value;}}
  const R=()=>window.ZetSlayCabinet,plan=()=>typeof profileState!=='undefined'&&profileState.data?.plan||authState.workspace?.plan||{};
  const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}):'';
  function put(parent,node,before=null){if(node&&node.parentNode!==parent)parent.insertBefore(node,before);}
  function make(tag,cls,html=''){const n=document.createElement(tag);n.className=cls;n.innerHTML=html;return n;}
  function show(node,yes){if(node&&node.hidden===yes)node.hidden=!yes;}
  function label(node,text){if(node&&node.textContent!==text)node.textContent=text;}
  function decorateCover(view){
    const key=view.dataset.view,cover=$(':scope > .zs-cover',view);if(!cover)return;
    const d=specs[alias[key]||key]||{},copy=$('.cover__copy',cover),isProfile=key==='profile';
    const title=isProfile?($('.cover__copy h1',cover)?.textContent||'Профиль'):(d.title||$('.cover__copy h1',cover)?.textContent||'');
    const group=key==='plugins'?'Автоматизация':d.group||'Аккаунт';
    label($('h1',copy),title);label($('p',copy),isProfile?'Профиль продавца':d.eyebrow||'ZetSlay · '+group);
    let lead=$('.cover__lead',copy);
    if(d.lead&&!lead){lead=make('span','cover__lead');copy.append(lead);}if(lead&&!isProfile)label(lead,d.lead||'');
    let meta=$('.cover__chips',copy);if(!meta){meta=make('span','cover__chips');copy.append(meta);}
    const current=typeof selectedStore==='function'?selectedStore():null,p=plan();let chips=[];
    if(['dashboard','orders','messages','lots','analytics','finance','store-tools','connection'].includes(key))chips.push([current?.status==='connected_read_only'?'Магазин подключён':'Магазин не подключён',current?.status==='connected_read_only'?'check':'plug']);
    if(p.active===true)chips.push([(planNames[p.id]||'Активный доступ')+(date(p.expiresAt)?' · до '+date(p.expiresAt):''),'card']);
    const next=chips.map(([t,i])=>`<span class="cover-chip">${I(i)}${E(t)}</span>`).join('');html(meta,next);
    let actions=$('.cover__actions',copy);if(!actions){actions=make('span','cover__actions');copy.append(actions);}
    const actionSelectors={guide:'[data-video-guide="guide"] .video-guide-banner__action','proxy-shop':'[data-zs-proxy-buy]',dashboard:'[data-overview-refresh],[data-overview-connect]',orders:'[data-orders-refresh],[data-orders-connect]',messages:'[data-messages-refresh],[data-messages-connect]',lots:'[data-lots-refresh]',billing:'[data-billing-open="topup"],[data-billing-open="promo"]',finance:'[data-finance-refresh]'};
    if(actionSelectors[key])for(const b of $$(actionSelectors[key],view)){b.classList.add('btn','btn--glass','btn--sm');put(actions,b);}
    /* Old per-view headings repeat the banner title. Their live controls move into the banner; the rest is hidden. */
    for(const old of $$(':scope > header:not(.zs-cover)',view)){
      if(!/-heading\b/.test(old.className))continue;
      for(const ctl of $$('button,a',old)){if([...ctl.attributes].some(x=>x.name.startsWith('data-'))){ctl.classList.add('btn','btn--glass','btn--sm');put(actions,ctl);}}
      old.classList.add('zsf-old-heading');
    }
    const art=$('.cover__emblem img',cover);
    if(art&&d.emblem){const name=d.emblem.split('/').pop().replace('.webp','');const src=A(name);if(art.getAttribute('src')!==src)art.setAttribute('src',src);}
  }
  // Reuse the host's session, billing, drawer and logout controls.
  function appearanceButton(full=false){
    const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="9" cy="9" r="2"/><path d="m4 18 4-4 3 3 5-6 5 5"/></svg>';
    const button=make('button',full?'zs-account-row row':'',full?
      '<span>'+icon+'</span><span class="row__copy"><strong>Оформление</strong><small>Фон и своё изображение</small></span>'+I('chevron'):
      icon+'Оформление');
    button.type='button';
    button.dataset.appearanceOpen='';
    button.setAttribute('aria-haspopup','dialog');
    return button;
  }
  function setupSidebar(sidebar, foot){
    const trend=$('[data-view-target="analytics"] svg',sidebar);
    if(trend)trend.innerHTML='<path d="M4 19V5m0 14h16M8 14l4-5 3 2 5-6"/>';
    const toggle=$('[data-zs-collapse]',sidebar);
    if(toggle){
      put($('.sidebar__top',sidebar),toggle);
      toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="4"/><path d="M9 4v16m7-11-3 3 3 3"/></svg>';
    }
    const access=make('button','nav__access',
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 1.4c.8 5.2 1.6 6 6.7 6.7-5.1.8-5.9 1.6-6.7 6.8C6.7 9.7 5.9 8.9.8 8.1c5.1-.7 5.9-1.5 6.7-6.7Zm9 7.7c.8 5.4 1.6 6.2 6.8 7-5.2.7-6 1.5-6.8 6.9-.8-5.4-1.6-6.2-6.8-6.9 5.2-.8 6-1.6 6.8-7Z"/></svg>'+
      '<b data-zsf-plan-name></b> <small data-zsf-plan-summary></small> <span class="zs-plan-action" data-zsf-plan-action></span>');
    access.type='button';
    access.dataset.zsfRoute='billing/plans';
    foot.prepend(access);
    const account=make('button','zs-account-trigger','<span class="zs-account-initials" aria-hidden="true"></span><span class="zs-account-copy"><b></b> <small></small></span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/></svg>');
    account.type='button';
    foot.append(account);
    if(!('showPopover' in HTMLElement.prototype)){
      account.dataset.zsfRoute='profile';
      return;
    }
    const panel=make('div','zs-account-menu');
    panel.id='zs-sidebar-account';
    panel.setAttribute('popover','auto');
    account.setAttribute('popovertarget',panel.id);
    for(const [route,icon,name] of [['profile','user','Мой профиль'],['telegram','message','Telegram-бот'],['security','shield','Безопасность']]){
      const link=make('button','',I(icon)+name);
      link.type='button';
      link.dataset.zsfRoute=route;
      panel.append(link);
    }
    if(window.ZetSlayAppearance)panel.append(appearanceButton());
    put(panel,foot.querySelector('[data-account-signout]'));
    foot.append(panel);
    const position=()=>{
      const rect=account.getBoundingClientRect();
      panel.style.left=Math.max(8,rect.left)+'px';
      panel.style.bottom=Math.max(8,innerHeight-rect.top+8)+'px';
      panel.style.width=Math.max(220,rect.width)+'px';
      panel.style.maxHeight=Math.max(100,rect.top-16)+'px';
    };
    panel.addEventListener('beforetoggle',e=>{if(e.newState==='open')position();});
    const dismiss=()=>{if(panel.matches(':popover-open'))panel.hidePopover();};
    window.addEventListener('resize',dismiss);
    document.addEventListener('click',e=>{if(e.target.closest('[data-zsf-route],[data-account-signout],[data-sidebar-close]'))dismiss();},true);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&panel.matches(':popover-open')){
        e.preventDefault();e.stopPropagation();dismiss();account.focus();
      }
    },true);
    document.addEventListener('focusin',e=>{if(!panel.contains(e.target)&&e.target!==account)dismiss();});
  }

  const upgradeBenefits={
    growth:'Копирование лотов и массовая смена цен.',
    pro:'Ответы ИИ на отзывы и обработка заказов Robux.',
    maximum:'Аренда аккаунтов Steam и все плагины ZetSlay.'
  };
  function sidebarPlan(sidebar, current){
    const access=$('.nav__access',sidebar);
    if(!access)return;
    const plans=window.ZetSlayPricing?.plans||[];
    const index=plans.findIndex(p=>p.id===current.id);
    const next=current.active&&index>=0?plans[index+1]:null;
    const benefit=!window.ZetSlayDesign07&&next&&upgradeBenefits[next.id];
    const planTitle=planNames[current.id];
    const title=window.ZetSlayDesign07&&current.active&&planTitle?planTitle:benefit?'Что даёт «'+next.name+'»?':
      current.active&&planTitle?(current.id==='trial_3d'?planTitle:'Тариф «'+planTitle+'»'):'Подписка ZetSlay';
    const until=date(current.expiresAt);
    const summary=benefit||(current.active?(until?(window.ZetSlayDesign07?'До ':'Действует до ')+until:'Подписка активна'):'Выберите тариф для магазина.');
    const action=benefit?'Улучшить тариф':current.active?'Управлять тарифом':'Выбрать тариф';
    label($('[data-zsf-plan-name]',access),title);
    label($('[data-zsf-plan-summary]',access),summary);
    label($('[data-zsf-plan-action]',access),action);
    access.title=current.active&&planTitle?planTitle+(until?' · до '+until:''):'Тарифы ZetSlay';
    access.setAttribute('aria-label',title+' '+summary+' · '+action);
  }

  function sidebarPortrait(slot){
    if(!slot)return;
    const user=authState.user;
    if(!user){if(slot.firstChild)slot.replaceChildren();return;}
    let hash=2166136261;
    for(const c of String(user.id||user.email||authState.workspace?.id||'')){
      hash=Math.imul(hash^c.charCodeAt(0),16777619);
    }
    const variant=(hash>>>31)?'violet':'blue';
    const photo=typeof profileState!=='undefined' && profileState.token===authState.token &&
      typeof safeProfileAvatar==='function' && safeProfileAvatar(profileState.data?.profile?.avatar);
    const pixels='/app/cabinet-v3/assets/sidebar-pixels.png';
    const old=slot.firstElementChild;
    if(old?.getAttribute('src')===(photo||pixels) && old.dataset.variant===variant)return;
    const img=new Image();
    img.alt='';
    img.dataset.variant=variant;
    const fallback=()=>{
      img.onerror=null;
      img.className='zs-pixel-'+variant;
      img.src=pixels;
    };
    if(photo){img.onerror=fallback;img.src=photo;}else fallback();
    slot.replaceChildren(img);
  }
  document.addEventListener('zs-profile-refresh',()=>sidebarPortrait($('.zs-account-trigger .zs-account-initials')));
  function sidebarIdentity(sidebar, currentPlan){
    const email=authState.user?.email||'';
    const name=(typeof profileState!=='undefined'&&profileState.data?.profile?.displayName)||email.split('@')[0]||'Мой профиль';
    const account=$('.zs-account-trigger',sidebar);
    if(account){
      label($('b',account),name);
      label($('small',account),email||'Telegram-аккаунт');
      sidebarPortrait($('.zs-account-initials',account));
      account.title='Аккаунт · '+(email||name);
      account.setAttribute('aria-label',name+' '+(email||'Telegram-аккаунт')+' · Аккаунт');
    }
    sidebarPlan(sidebar,currentPlan);
    const store=$('.workspace-switcher',sidebar);
    if(store){
      store.title=$('[data-selected-store-name]',store)?.textContent||'Аккаунт FunPay';
      store.setAttribute('aria-label',($('small',store)?.textContent||'Ваш магазин FunPay')+' '+store.title);
    }
  }

  let activeGroup=null,foldActive=false;
  function navigation(){
    const sidebar=$('.sidebar'),nav=$('.sidebar-nav');if(!sidebar||!nav)return;
    sidebar.classList.add('nav');$('.sidebar__top')?.classList.add('nav__head');
    const switcher=$('.workspace-switcher');if(switcher){switcher.classList.add('store-switch');$('.workspace-switcher__avatar',switcher)?.classList.add('store-switch__mark');}
    if(!nav.dataset.reference){
      nav.dataset.reference='true';
      const items=new Map($$('[data-view-target]',nav).map(n=>[n.dataset.viewTarget,n]));
      const groups=[['Магазин',['dashboard','events','orders','messages','lots']],['Автоматизация',['store-tools','plugins','proxy-shop']],['Отчёты',['analytics','finance']],['Аккаунт',['billing','profile','guide','support']]];
      const oldAdmin=$('[data-zs-admin-group]',nav);nav.replaceChildren();
      for(const [title,ids]of groups){
        const group=make('div','zs-nav-group nav__group',`<span class="nav__group-label">${title}</span>`);
        for(const id of ids){
          const item=items.get(id);if(!item)continue;const row=make('div','nav__row');row.append(item);group.append(row);
          let children=[];
          if(id==='store-tools')children=[['automation/scenarios','Сценарии'],['automation/warehouse','Склад и выдача'],['automation/templates','Шаблоны ответов'],['automation/commands','Команды покупателей'],['automation/notifications','Уведомления'],['automation/bot','Доступ к боту']];
          if(id==='billing')children=[['billing/plans','Тарифы'],['billing/balance','Баланс и платежи'],['billing/licenses','Лицензии']];
          if(id==='profile')children=[['profile','Мой профиль'],['connection','Аккаунт FunPay'],['telegram','Telegram-бот'],['security','Безопасность'],['documents','Документы']];
          if(children.length){
            const expand=make('button','nav__expand',I('chevron'));expand.type='button';expand.dataset.zsfExpand=id;expand.setAttribute('aria-controls','zs-sub-'+id);expand.setAttribute('aria-label','Подразделы: '+item.textContent.trim());row.append(expand);
            const sub=make('div','nav__sub');sub.id='zs-sub-'+id;sub.dataset.zsfSub=id;
            for(const [route,name]of children){const retained=items.get(route);if(retained&&route!==id){retained.classList.add('nav__subitem');sub.append(retained);}else{const a=make('a','nav__subitem',E(name));a.href='#'+route;a.dataset.zsfRoute=route;sub.append(a);}}
            group.append(sub);
          }
        }nav.append(group);
      }
      if(oldAdmin)nav.append(oldAdmin);
      const foot=$('.sidebar__bottom');if(foot){
        setupSidebar(sidebar,foot);
        const blog=$('[data-blog-link]');if(blog){blog.classList.add('nav__blog');put(foot,blog);}
      }
    }
    const view=R()?.route||state.view,sub=R()?.sub||'',parent=['connection','telegram','security','documents'].includes(view)?'profile':view;
    const changed=parent!==activeGroup;
    if(changed){activeGroup=parent;foldActive=false;}
    for(const n of $$('[data-zsf-sub]')){const id=n.dataset.zsfSub,on=id===parent?!foldActive:openGroups.has(id);show(n,on);$(`[data-zsf-expand="${id}"]`)?.setAttribute('aria-expanded',String(on));}
    for(const n of $$('[data-zsf-route]',nav))n.setAttribute('aria-current',n.dataset.zsfRoute===(view==='store-tools'?'automation/'+(sub||'scenarios'):view+(sub?'/'+sub:''))?'page':'false');
    if(changed)requestAnimationFrame(()=>{
      const active=$('.nav-item.is-active',nav);
      if(active?.getClientRects().length){
        const box=active.getBoundingClientRect(),bounds=nav.getBoundingClientRect();
        if(box.bottom>bounds.bottom)nav.scrollTop+=box.bottom-bounds.bottom+4;
        if(box.top<bounds.top)nav.scrollTop-=bounds.top-box.top+4;
      }
    });
    const p=plan();document.body.dataset.zsfPaid=String(p.active===true&&p.id!=='trial_3d');
    sidebarIdentity(sidebar,p);
    const d=specs[alias[view]||view],tab=d?.tabs?.find(t=>t[0]===sub);
    const pluginId=String(view).startsWith('plugins/')?view.slice(8):'',pluginName=pluginId&&typeof state!=='undefined'?(state.plugins||[]).find(x=>x.id===pluginId)?.name:'';
    const crumb=pluginId?'Автоматизация / Плагины'+(pluginName?' / '+pluginName:''):view==='plugins'?'Автоматизация / Плагины':(d?d.group+' / '+d.title:view==='profile'?'Аккаунт / Профиль':'Аккаунт / '+(viewTitles[view]||view))+(tab?' / '+tab[1]:'');
    label($('#current-view-label'),crumb);
    const avatar=$('.topbar [data-auth-open]');if(avatar&&authState.user){avatar.removeAttribute('data-auth-open');avatar.dataset.zsfRoute='profile';}
  }
  function dashboard(){
    const root=$('[data-view="dashboard"]'),grid=$('.overview-grid',root);if(!root||!grid)return;
    if(!grid.dataset.reference){
      grid.dataset.reference='true';const stats=make('div','cab-stats zsf-overview-stats');grid.before(stats);
      for(const card of $$('.overview-stat',grid)){card.classList.add('cab-stat');$('.overview-stat__label',card)?.classList.add('cab-stat__head');$('.overview-icon',card)?.classList.add('cab-stat__icon');stats.append(card);}
      grid.classList.add('cab-grid','cab-grid--dash');
      for(const name of ['revenue','structure','orders','products','finance','refunds']){const card=$('.overview-'+name,grid);if(card){card.classList.add('cab-panel');if(['revenue','orders'].includes(name))card.classList.add('span-2');grid.append(card);}}
      const additional=make('details','zsf-additional cab-panel','<summary>Быстрые действия и инструкции</summary>');grid.after(additional);
      for(const selector of ['.overview-actions','.video-guide-banner','.ps-invite']){const node=$(selector,root);if(node)additional.append(node);}
      const scope=$('.overview-scope',root);if(scope)scope.classList.add('caption');
    }
    $('.overview-period-toolbar',root)?.classList.add('cab-toolbar');$('.overview-periods',root)?.classList.add('chips');
    for(const b of $$('[data-overview-period]',root))b.classList.add('chip');
    for(const head of $$('.overview-card__heading',root))head.classList.add('cab-panel__head');
    // The onboarding checklist stays in the main flow (a new seller must see it); it hides itself when done.
    const extra=$('.zsf-additional',root);if(extra)for(const sel of ['.ws-resources'])put(extra,$(sel,root));
    const checklist=$('.learning-checklist',root);if(checklist&&extra&&extra.contains(checklist))extra.before(checklist);
    const tasks=$('[data-ws-next-actions],.ws-next-actions',root);if(tasks)tasks.classList.add('cab-tasks');
    for(const task of $$('.ws-task',root))task.classList.add('cab-task');
  }
  function rarity(includes){return '<ul class="rar-row" aria-label="Редкости в тарифе">'+[['common','◇'],['advanced','◆'],['ultra','✦'],['legendary','✧']].map(([r,s])=>`<li class="rar rar--${r}${includes.includes(r)?' is-on':''}"><span aria-hidden="true">${s}</span></li>`).join('')+'</ul>';}
  function billing(){
    const root=$('[data-view="billing"]'),pricing=$('[data-billing-pricing]',root),P=window.ZetSlayPricing;if(!root||!pricing||!P)return;
    // Build once, and only after the section cover exists: refresh can run (e.g. from renderStoreTools) before
    // decorateCover has painted billing; marking first left the section half-built for good.
    if(!root.dataset.referenceBilling){
      if(!$('.zs-cover',root))return;
      root.dataset.referenceBilling='true';const tabs=make('nav','sec-tabs','<div class="tabs">'+[['plans','Тарифы'],['balance','Баланс и платежи'],['licenses','Лицензии']].map(([id,t])=>`<a class="tab" href="#billing/${id}" data-zsf-route="billing/${id}">${t}</a>`).join('')+'</div>');tabs.setAttribute('aria-label','Подписка и баланс');$('.zs-cover',root).after(tabs);
      const access=make('section','acc-card',`<img class="acc-card__sky" src="cabinet-v3/assets/img/cover-sunset.webp" alt=""><div class="acc-card__copy"><span class="acc-card__eyebrow">Ваш доступ</span><h2 data-zsf-access-name></h2><div data-zsf-rarities></div><p data-zsf-access-until></p><div data-zsf-access-meter></div></div>${image('plan-'+(['start','growth','pro','maximum'].includes(plan().id)?plan().id:'start'),'acc-card__art')}`);access.dataset.zsfBillPart='plans';tabs.after(access);
      pricing.dataset.zsfBillPart='plans';
      for(const n of $$('.billing-summary,.billing-store,[data-payments-history]',root))n.dataset.zsfBillPart='balance';
      const licenses=make('section','cab-panel zsf-licenses','<header class="cab-panel__head"><div><h2>Лицензии плагинов</h2><p>Отдельно купленные бессрочные лицензии сохраняются в аккаунте</p></div></header><div data-zsf-license-list></div>');licenses.dataset.zsfBillPart='licenses';pricing.after(licenses);
    }
    let tab=R()?.sub||'plans';if(!['plans','balance','licenses'].includes(tab))tab='plans';
    for(const n of $$('[data-zsf-bill-part]',root))show(n,n.dataset.zsfBillPart===tab);
    for(const n of $$('.sec-tabs a',root))n.setAttribute('aria-current',n.dataset.zsfRoute==='billing/'+tab?'page':'false');
    const current=plan();label($('[data-zsf-access-name]',root),planNames[current.id]||'Выберите тариф');label($('[data-zsf-access-until]',root),current.active?date(current.expiresAt)?'Действует до '+date(current.expiresAt):'Доступ активен':'Синхронизация и операции доступны при активном доступе');
    const includes=P.plans.find(p=>p.id===current.id)?.includes||[],rar=$('[data-zsf-rarities]',root),markup=rarity(includes);html(rar,markup);
    const meter=$('[data-zsf-access-meter]',root),end=Date.parse(current.expiresAt),start=Date.parse(current.activatedAt);
    const days=Number.isFinite(end)?Math.max(0,Math.ceil((end-Date.now())/86400000)):null,total=Number.isFinite(start)&&end>start?Math.ceil((end-start)/86400000):null;
    const meterText=total!==null?`<div class="acc-meter" role="meter" aria-label="Осталось дней доступа" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${Math.min(days,total)}"><i style="width:${Math.min(100,days/total*100)}%"></i></div><div class="acc-meter__legend"><b>Осталось ${days} дней</b><span>из ${total}</span></div>`:'';html(meter,meterText);
    const plans=$$('[data-pricing-plan]',pricing),grid=plans[0]?.parentElement;
    const groupSize={};let totalPlugins=0;for(const g of P.pluginGroups){groupSize[g.rarity]=g.plugins.length;totalPlugins+=g.plugins.length;}
    const countOf=pl=>pl.includes.reduce((a,k)=>a+(groupSize[k]||0),0),plu=n=>n%10===1&&n%100!==11?'плагин':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'плагина':'плагинов';
    const kinds={1:'Обычные',2:'Обычные и продвинутые',3:'Все, кроме легендарных',4:'Все четыре редкости'};
    if(grid&&!grid.closest('.pstage')){
      grid.classList.remove('tar-grid');grid.classList.add('pc2-grid');
      const head=$('.landing-pricing__heading',pricing),trial=$('[data-pricing-trial]',pricing),stage=make('section','pstage',`<img class="pstage__sky" src="cabinet-v3/assets/img/cover-sunset.webp" alt="" loading="lazy" decoding="async">`);
      grid.before(stage);if(head){head.classList.add('pstage__head');stage.append(head);}stage.append(grid);if(trial)stage.append(trial);
    }
    for(const [n,card] of plans.entries()){
      const p=P.plans.find(p=>p.id===card.dataset.pricingPlan);if(!p)continue;
      if(!card.dataset.reference){
        card.dataset.reference='true';const price=$('[data-pricing-price]',card),original=$('[data-pricing-original]',card),note=$('[data-pricing-note]',card),button=$('[data-billing-plan]',card),badge=$('[data-billing-current]',card);
        const cnt=countOf(p),next=P.plans[P.plans.indexOf(p)+1];
        const more=next?`В «${E(next.name)}» — ещё ${countOf(next)-cnt} ${plu(countOf(next)-cnt)}`:`Все ${totalPlugins} плагинов каталога ZetSlay`;
        card.className='pricing-card pc2'+(p.featured?' pc2--featured':'');
        card.innerHTML=`${image('plan-'+p.id,'pc2__art')}<h3 id="billing-pricing-${p.id}-title">${E(p.name)}${p.featured?` <span class="pc2__badge">${E(p.featured)}</span>`:''}</h3><div class="pc2__price" data-zsf-price><span>в месяц</span></div><div data-zsf-plan-note></div><div class="pc2__plugins"><p><strong>${cnt} ${plu(cnt)}</strong> в подписке</p><small>${kinds[p.includes.length]||''}</small><p class="pc2__more">${more}</p></div><p class="pc2__label">Что входит:</p><ul class="pc2__feat">${p.features.map(t=>`<li>${I('check')}<span>${E(t)}</span></li>`).join('')}</ul><div data-zsf-plan-button></div>`;
        const value=$('[data-zsf-price]',card);if(price){price.classList.add('num');value.prepend(price);}if(original){original.classList.add('num');price?price.after(original):value.prepend(original);}
        if(note){note.className='pc2__note num';$('[data-zsf-plan-note]',card).replaceWith(note);}else $('[data-zsf-plan-note]',card).remove();
        if(button){button.className='pricing-card__cta pc2__cta';$('[data-zsf-plan-button]',card).replaceWith(button);}else $('[data-zsf-plan-button]',card).remove();
        if(badge){badge.classList.add('zsf-current-plan');$('h3',card).append(badge);}
      }
      card.classList.toggle('is-current',p.id===current.id);
    }
    const picker=$('[data-pricing-periods]',pricing);if(picker){picker.classList.add('zs-periods');}
    const platform=$('[data-pricing-platform]',pricing);if(platform){platform.classList.add('cab-panel');label($('h3',platform),'Во всех тарифах');$('ul',platform)?.classList.add('pf-grid');for(const li of $$('li',platform))li.classList.add('pf');}
    const shell=$('.landing-pricing__shell',pricing),notes=$('.landing-pricing__notes',pricing);if(notes&&!notes.closest('details')){const detail=make('details','cab-panel zsf-terms','<summary><strong>Условия подписки</strong><span>Срок доступа, оплата, ограничения и возвраты</span></summary>');notes.before(detail);detail.append(notes);}
    const comparisonSource=$('[data-pricing-comparison]',pricing);if(comparisonSource&&!$('[data-zsf-rarity-matrix]',pricing)){
      const panel=make('section','cab-panel','<header class="cab-panel__head"><div><h2>Плагины по редкостям</h2><p>Какие опубликованные плагины ZetSlay входят в подписку</p></div></header><div class="cab-table-wrap" data-zsf-rarity-matrix></div>');comparisonSource.before(panel);
      html($('[data-zsf-rarity-matrix]',panel),'<table class="rar-matrix"><thead><tr><th>Редкость и плагины</th>'+P.plans.map(p=>'<th>'+E(p.name)+'</th>').join('')+'</tr></thead><tbody>'+P.pluginGroups.map(g=>'<tr><th><strong>'+E(g.label||g.title||g.name||g.rarity)+'</strong><small>'+g.plugins.map(p=>E(p.name)).join(' · ')+'</small></th>'+P.plans.map(p=>'<td>'+ (p.includes.includes(g.id||g.rarity)?I('check'):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>');
    }
    if(shell){const matrix=$('[data-zsf-rarity-matrix]',pricing)?.closest('section');if(matrix&&platform&&matrix.nextElementSibling!==platform)matrix.after(platform);}

    const comparison=$('[data-pricing-comparison]',pricing);if(comparison)comparison.classList.add('cab-panel');
    const owned=authState.workspace?.pluginLicenses,list=$('[data-zsf-license-list]',root);const licenseHtml=Array.isArray(owned)?owned.length?'<div class="cab-list">'+owned.map(id=>`<a class="cab-row" href="#plugins/${E(id)}">${image(ZSCabinetModel.art[id]||'cat-tools','row__art')}<span>${E(state.plugins.find(p=>p.id===id)?.name||id)}</span>${I('chevron')}</a>`).join('')+'</div>':'<p class="caption">Отдельно купленных лицензий нет. Плагины подписки доступны в каталоге.</p>':'<p class="caption">Лицензии будут показаны после получения данных аккаунта.</p>';html(list,licenseHtml);
  }
  function panels(){
    const selectors=['.orders-page-panel','.inventory-panel','.fin-panel','.sup-panel','.ws-panel','.tools-panel','.mp-panel','.profile-panel','.plugin-page-panel','.as-panel','.kb-panel','.fin-chart','.fin-stat','.orders-page-stat'];
    for(const node of $$(selectors.join(','))){node.classList.add(/(?:fin-stat|orders-page-stat)/.test(node.className)?'cab-stat':'cab-panel');}
    for(const node of $$('.orders-page-stats,.fin-stats,.ws-stats'))node.classList.add('cab-stats');
    for(const node of $$('.orders-page-toolbar,.orders-page-period-panel,.inventory-tools,.fin-period-panel,.tools-toolbar,.ws-toolbar'))node.classList.add('cab-toolbar');
    for(const node of $$('.orders-page-table-wrap,.inventory-table-wrap,.fin-table-wrap,.tools-table-wrap'))node.classList.add('cab-table-wrap');
    // These regions may overflow after asynchronous data loads or a viewport change.
    for(const wrap of $$('.tools-table-wrap:not([tabindex]),[data-zsf-rarity-matrix]:not([tabindex])')){
      wrap.tabIndex = 0;
      wrap.setAttribute('role','region');
      const panel = wrap.closest('section,details');
      wrap.setAttribute('aria-label',panel?.querySelector('h2,summary')?.textContent.trim() || 'Таблица');
    }
    for(const h of $$('.orders-page-panel__heading,.fin-panel-head,.ws-panel-head,.tools-panel-heading'))h.classList.add('cab-panel__head');
  }
  function refresh(){
    if(rendering)return;rendering=true;
    try{window.ZetSlayAppearance?.sync();document.body.classList.add('zs-reference');auth();if(!authState.user){$('.zs-account-menu:where([popover])')?.hidePopover?.();activeGroup=null;openGroups.clear();return;}navigation();for(const view of $$('[data-view]'))decorateCover(view);dashboard();billing();panels();profile();catalogue();product();commands();accountLayout();syncModal();
      window.ZetSlayDesign07?.refresh();
    }
    finally{rendering=false;}
  }
  function profile(){
    const body=$('[data-zs-profile]');if(!body)return;
    body.classList.add('profile');const aside=$('.zs-profile-aside',body),main=$('.zs-profile-main',body);aside.classList.add('profile__aside');
    if(!aside.dataset.reference){
      aside.dataset.reference='true';const rows=$$('.zs-account-row',aside),get=t=>rows.find(n=>n.textContent.includes(t));
      const groups=[['Данные аккаунта','Telegram-бот'],['Магазин FunPay','Подписка и баланс'],['Прокси','Безопасность','Поддержка']];aside.replaceChildren();
      const kinds={'Данные аккаунта':'account','Telegram-бот':'telegram','Магазин FunPay':'connection','Подписка и баланс':'subscription','Прокси':'proxy-shop','Безопасность':'security','Поддержка':'support'};
      for(const items of groups){const group=make('div','group zs-account-group');for(const title of items){const row=get(title);if(!row)continue;row.classList.add('row');row.dataset.zsfOpen=kinds[title];$('img',row)?.classList.add('row__art');$('span',row)?.classList.add('row__copy');$('svg:last-child',row)?.classList.add('row__chev');group.append(row);}aside.append(group);}
      if(window.ZetSlayAppearance)$('.zs-account-group',aside)?.append(appearanceButton(true));
      const account=$('[data-zsf-open="account"] small',aside);label(account,'Имя и подпись в кабинете');
    }
    const store=$('.zs-store-card',main);
    if(store&&!store.dataset.reference){
      store.dataset.reference='true';const button=$('[data-profile-connect]',store),name=$('.profile-store strong',store)?.textContent||'Магазин FunPay',status=$('.profile-status',store)?.textContent||'Не подключён',facts=$('.profile-facts',store);
      store.classList.add('card','store-card');store.innerHTML=`<div class="store-card__head">${image('funpay-store','store-card__art')}<div class="store-card__titles"><h2>Магазин FunPay</h2><p>${E(name)}</p></div><span class="status">${E(status)}</span></div><p class="store-card__lead">${typeof selectedStore==='function'&&selectedStore()?'Управляйте подключением и проверяйте состояние магазина.':'Подключите магазин, чтобы заказы, сообщения и плагины работали вместе.'}</p><div data-zsf-store-facts></div><div class="store-card__foot"><span class="meta">${I('shield')}Доступы вводятся в защищённом мастере</span></div>`;
      if(facts){facts.classList.add('facts');$('[data-zsf-store-facts]',store).replaceWith(facts);}if(button){button.className='btn btn--primary';button.dataset.zsfOpen='connection';$('.store-card__foot',store).append(button);}
    }
    const plugins=$('[data-zs-profile-plugins]',body);if(plugins){plugins.classList.add('profile__plugins');$('.zs-section-heading',plugins)?.classList.add('section-head');label($('.zs-section-heading h2',plugins),'Мои плагины');}
    const oldPlan=$$('.profile-panel',main).find(n=>$('h2',n)?.textContent==='Доступ и тариф');
    if(oldPlan){
      const signout=$('[data-auth-logout]',oldPlan);if(signout){signout.classList.add('zsf-profile-signout');put(aside,signout);}
      const p=plan();oldPlan.className='card plan-card zsf-profile-plan';oldPlan.innerHTML=image('subscription')+`<div class="plan-card__copy"><h2>${E(planNames[p.id]?'Подписка '+planNames[p.id]:'Подписка ZetSlay')}</h2><p>${E(p.active?date(p.expiresAt)?'Активна до '+date(p.expiresAt):'Доступ активен':'Выберите подходящий тариф')}</p></div><button class="btn btn--secondary" type="button" data-zsf-open="subscription">Подробнее</button>`;
    }
  }
  function catalogue(){
    const root=$('[data-view="plugins"]');if(!root)return;
    for(const group of $$('.zs-catalog-group',root)){
      group.classList.add('cgroup');$('.zs-catalog-group-head',group)?.classList.add('cgroup__head');$('.zs-catalog-tiles',group)?.classList.add('cgroup__grid');
    }
    for(const card of $$('.zs-plugin-tile',root)){
      if(card.dataset.reference)continue;card.dataset.reference='true';card.classList.add('pcard');
      const bg=make('span','pcard__bg');bg.setAttribute('aria-hidden','true');card.prepend(bg);
      const cover=$('.plugin-card__cover',card),img=$('img',cover||card);if(img){img.classList.add('pcard__icon');card.prepend(img);}
      const body=$('.plugin-card__body',card);body?.classList.add('pcard__body');$('h3,h2',card)?.classList.add('pcard__name');$('.plugin-card__body>p',card)?.classList.add('pcard__desc');
      const footer=$('.plugin-card__bottom',card);footer?.classList.add('pcard__foot');$('.plugin-card__price',card)?.classList.add('pcard__price');
    }
  }
  function product(){
    const root=$('[data-plugin-page]'),hero=$('[data-zs-product]',root||document);if(!root||!hero)return;
    if(!hero.dataset.reference){
      hero.dataset.reference='true';hero.classList.add('pp-stage');const card=make('div','pp-card');
      const art=$('.zs-product-art',hero),summary=$('.zs-product-summary',hero);if(art){art.classList.add('pp-media');art.innerHTML='<div class="pp-gal slide">'+art.innerHTML+'</div>';$('.slide img',art)?.classList.add('slide__obj');card.append(art);}if(summary){summary.classList.add('pp-info');card.append(summary);}hero.append(card);
    }
    productFacts(hero);
    const nav=$('.zs-product-tabs',root),main=$('.plugin-page-main',root);if(!nav||!main)return;
    // Handoff tabs built from the host's own blocks: nothing is invented, a tab exists only when a real block backs it.
    // Reviews of this plugin (reviews.js): one block of our own at the end, always a tab of its own.
    const pid=typeof parsePluginPageRoute==='function'?parsePluginPageRoute(location.hash.slice(1))?.id:'';
    let reviews=$(':scope > [data-zsf-role="reviews"]',main);
    if(window.ZSReviews&&pid){if(!reviews){reviews=make('section','zsf-reviews');reviews.dataset.zsfRole='reviews';main.append(reviews);}window.ZSReviews.mountPlugin(reviews,pid,$('h1',hero)?.textContent.trim()||'');}
    else if(reviews){reviews.hidden=true;reviews=null;}
    const sections=$$(':scope > section',main).filter(n=>n.dataset.zsfRole!=='reviews'||n===reviews);
    for(const n of sections)if(!n.dataset.zsfRole)n.dataset.zsfRole=n.matches('[aria-labelledby="plugin-description-title"]')?'about':n.matches('[aria-labelledby="plugin-access-title"]')?'needs':'plugin';
    const about=sections.find(n=>n.dataset.zsfRole==='about')||sections[0],needs=sections.find(n=>n.dataset.zsfRole==='needs'),panels=sections.filter(n=>n!==about&&n!==needs&&n!==reviews),kinds=new Set();
    for(const panel of panels){const subs=$$('section.plugin-page-panel',panel).filter(n=>{const outer=n.parentElement.closest('section.plugin-page-panel');return !outer||outer===panel||!panel.contains(outer);});
      const tag=box=>{for(const child of box.children){const sub=subs.includes(child)?child:null;const kind=sub?paneKind(sub):subs.some(n=>child.contains(n))?null:'settings';if(kind===null){tag(child);continue;}if(child.dataset.zsfPane!==kind)child.dataset.zsfPane=kind;kinds.add(kind);}};
      if(subs.length)tag(panel);else{for(const child of panel.children)if(child.dataset.zsfPane!=='settings')child.dataset.zsfPane='settings';kinds.add('settings');}}
    const available=productTabs.filter(([k])=>k==='about'?!!about:k==='needs'?!!needs:k==='reviews'?!!reviews:kinds.has(k)),id=R()?.route||'';
    let selected=tabsByPlugin.get(id);if(!available.some(([k])=>k===selected))selected='about';
    const polished=document.body.classList.contains('zs2');
    if(polished){
      productContents(root);
      for(const [key,title] of [['about','Описание'],['needs','Разрешения']]){
        const idx=available.findIndex(([k])=>k===key);
        if(idx!==-1)available[idx]=[key,title];
      }
    }
    const signature=available.map(([k])=>k).join(',')+(polished?':09':'');
    if(nav.dataset.zsfTabs!==signature){nav.dataset.zsfTabs=signature;nav.replaceChildren(...available.map(([k,label])=>{const b=make('button','tab',label);b.type='button';b.id='zs-pp-tab-'+k;b.dataset.zsfProductTab=k;b.setAttribute('role','tab');return b;}));}
    if(polished)productSettings(hero,nav);
    nav.classList.add('tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Разделы плагина');
    for(const b of $$('[data-zsf-product-tab]',nav)){const on=b.dataset.zsfProductTab===selected;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;}
    const visible=selected==='about'?[about]:selected==='needs'?[needs]:selected==='reviews'?[reviews]:panels;
    for(const section of sections){section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby','zs-pp-tab-'+selected);show(section,visible.includes(section));}
    if(root.dataset.zsfTab!==selected)root.dataset.zsfTab=selected;
    if(!productObserver){productObserver=new MutationObserver(()=>{if(!productQueued){productQueued=true;requestAnimationFrame(()=>{productQueued=false;product();});}});}
    if(productObserved!==main){productObserver.disconnect();productObserver.observe(main,{childList:true,subtree:true});productObserved=main;}
  }
  // Buyer commands as compact table rows (handoff): the host form, inputs and drafts stay; a row only folds the fields.
  const openCommands=new Set();
  function commandSummary(row){
    const trigger=$('input[name="trigger"]',row)?.value.trim()||'',text=$('textarea[name="text"]',row)?.value.trim()||'';
    $('.zsf-cmd-trigger',row).textContent=trigger||'Новая команда';$('.zsf-cmd-text',row).textContent=text||'Ответ не задан';
    return trigger;
  }
  function commandFold(row,open){
    row.classList.toggle('zsf-cmd-open',open);const b=$('.zsf-cmd-edit',row);if(b){b.setAttribute('aria-expanded',String(open));b.textContent=open?'Свернуть':'Изменить';}
  }
  function commands(){
    for(const row of $$('[data-tools-command-rows] > .tools-command')){
      if(!$('.zsf-cmd-row',row)){
        const head=make('div','zsf-cmd-row','<code class="zsf-cmd-trigger"></code><span class="zsf-cmd-text"></span>');
        const edit=make('button','zsf-cmd-edit','Изменить');edit.type='button';edit.dataset.zsfCmdEdit='';head.append(edit);row.prepend(head);
      }
      const trigger=commandSummary(row),invalid=$$('input,textarea',row).some(n=>!n.checkValidity()),first=!row.dataset.zsfCmd;
      // A command that is not saved yet (just added, or edited into a new trigger) opens so its fields can be filled.
      const saved=new Set((typeof storeToolsUi!=='undefined'&&storeToolsUi.data?.commands||[]).map(c=>c.trigger));
      row.dataset.zsfCmd='';commandFold(row,invalid||(first?(!trigger||!saved.has(trigger)||openCommands.has(trigger)):row.classList.contains('zsf-cmd-open')));
    }
  }
  document.addEventListener('click',event=>{
    const edit=event.target.closest?.('[data-zsf-cmd-edit]');if(!edit)return;const row=edit.closest('.tools-command'),trigger=commandSummary(row),open=!row.classList.contains('zsf-cmd-open');
    if(open)openCommands.add(trigger);else openCommands.delete(trigger);commandFold(row,open);if(open)$('input[name="trigger"]',row)?.focus();
  });
  document.addEventListener('input',event=>{const row=event.target.closest?.('[data-tools-command-rows] > .tools-command');if(row&&$('.zsf-cmd-row',row))commandSummary(row);});
  // Browser validation cannot focus a folded field: open the row first.
  document.addEventListener('invalid',event=>{const row=event.target.closest?.('[data-tools-command-rows] > .tools-command');if(row)commandFold(row,true);},true);
  // Keep the host controls and their listeners. The page can refresh while a seller
  // is reading the purchase terms, so keep the disclosure and its open state.
  function productOverview(hero,plugin,rarity){
    const card=$('.pp-card',hero),action=$('.plugin-page-action',hero);
    const toggle=action&&$('[data-plugin-id]',action);
    if(!toggle||toggle.dataset.pluginId!==plugin.id)return;
    const model=pluginPurchaseModel(plugin),ws=authState.workspace;
    const allowed=subscriptionPluginAllowed(plugin.id),locked=model.available&&!allowed;
    const owned=ws?.pluginLicenses?.includes(plugin.id)===true;
    const promo=!owned&&!!globalThis.zsGeminiOffer?.active(plugin.id);
    const free=model.amount===0&&model.available;
    if(!card.hasAttribute('data-overview')){
      card.dataset.overview='';
      const tags=$('.plugin-page-tags',hero);
      if(rarity&&tags){
        if(tags.firstElementChild?.textContent==='Плагин')tags.firstElementChild.remove();
        const badge=make('span','pp-rarity');
        badge.dataset.rank=rarity.key;
        badge.textContent=rarity.label;
        tags.prepend(badge);
      }
      const access=make('div','pp-access','<span aria-hidden="true"></span><strong></strong>');
      access.setAttribute('role','status');
      action.prepend(access);
      const plans=make('a','button button--primary pp-plans','Выбрать тариф');
      plans.href='#billing/plans';
      toggle.before(plans);
      const options=$('.plugin-purchase-options',action);
      if(options){
        const terms=make('details','pp-terms','<summary><span></span><strong></strong></summary>');
        terms.append(options);
        card.append(terms);
      }
    }
    const access=$('.pp-access',action),plans=$('.pp-plans',action);
    const current=ws?.plan?.id,minimum=model.plan?.name;
    let copy='';
    if(locked){
      copy=owned?'Лицензия куплена. Нужен платный тариф'
        :promo?'Для акции нужен действующий тариф'
        :free?'Бесплатно с тарифа «Старт»'
        :minimum?'Доступен с тарифа «'+minimum+'»':'Проверьте условия доступа';
    }else if(model.available){
      copy=owned?'Бессрочная лицензия активна'
        :promo?'Входит в тариф до конца акции'
        :free?'Бесплатно на вашем тарифе'
        :current==='trial_3d'?'Доступен в пробный период'
        :planNames[current]?'Входит в тариф «'+planNames[current]+'»':'Входит в ваш тариф';
    }
    show(access,!!copy);
    label($('strong',access),copy);
    if(card.dataset.access!==(locked?'locked':'included')){
      card.dataset.access=locked?'locked':'included';
      html($('span',access),locked?icon('lock'):icon('check'));
    }
    show(plans,locked);
    if(allowed&&toggle.title==='Не входит в действующий тариф')toggle.removeAttribute('title');
    const status=$('.plugin-page-tags .plugin-page-status',hero);
    if(model.available&&plugin.active&&status){
      const paused=locked?'Приостановлен':pluginDisplayStatus(plugin)[0];
      if(status.textContent!==paused)status.replaceChildren(make('i',''),document.createTextNode(paused));
    }
    const terms=$('.pp-terms',card);
    if(!terms)return;
    // A licence can arrive from another tab, without a new page render.
    const variant=[owned,promo,owned&&locked].join('/');
    if(terms.dataset.variant!==variant){
      if(terms.dataset.variant) $('.plugin-purchase-options',terms).outerHTML=pluginPurchaseOptionsMarkup(plugin);
      terms.dataset.variant=variant;
      terms.open=promo;
    }
    const purchasable=model.available&&!!$('[data-plugin-buy]',terms);
    label($('summary span',terms),promo?'Условия акции':purchasable?'Бессрочная лицензия':owned?'Условия лицензии':'Условия доступа');
    label($('summary strong',terms),purchasable?model.price:'');
  }

  // One index for both layouts. Only move it at the breakpoint, never clone links.
  const compactArticle=matchMedia('(max-width: 899px)');
  function productContents(root){
    if(!root||!document.body.classList.contains('zs2'))return;
    const about=$('[data-zsf-role="about"]',root),aside=$('.plugin-page-sidebar',root);
    if(!about||!aside)return;
    const intro=$('.plugin-detail-content--intro',about);
    const lead=$('.plugin-page-heading p',root)?.textContent.trim();
    if(intro?.nextElementSibling&&lead&&intro.textContent.trim()===lead)show(intro,false);
    const toc=$('.plugin-detail-toc',root);
    if(!toc)return;
    let fold=$('.pp-index',about);
    if(compactArticle.matches){
      if(!fold){
        fold=make('details','pp-index','<summary>Содержание</summary>');
        about.prepend(fold);
      }
      put(fold,toc);
    }else if(fold){
      aside.prepend(toc);
      fold.remove();
    }
  }
  compactArticle.addEventListener('change',()=>productContents($('[data-plugin-page]')));

  function productSettings(hero,nav){
    const toggle=$('.plugin-page-action [data-plugin-id]',hero);
    const settings=$('[data-zsf-product-tab="settings"]',nav);
    let link=$('.pp-settings',hero);
    const native=$('.plugin-page-settings, .gm-links',hero);
    const active=toggle&&state.plugins.find(p=>p.id===toggle.dataset.pluginId)?.active;
    if(native&&active&&native.nextElementSibling!==toggle)toggle.before(native);
    if(!active||!settings||native){
      link?.remove();return;
    }
    if(!link){
      link=make('button','button button--primary pp-settings',icon('gear')+'Открыть настройки');
      link.type='button';
      link.addEventListener('click',()=>{
        const tab=$('[data-zsf-product-tab="settings"]',nav);
        if(!tab)return;
        tab.click();
        tab.focus({preventScroll:true});
        tab.scrollIntoView({block:'start',inline:'nearest'});
      });
      toggle.before(link);
    }
    show(link,!$('.pp-plans:not([hidden])',hero));
  }
  // Handoff fact strip from catalogue data the host already has: rarity, installed in this cabinet, catalogue price.
  function productFacts(hero){
    const info=$('.pp-info',hero),route=typeof parsePluginPageRoute==='function'?parsePluginPageRoute(location.hash.slice(1)):null;
    const plugin=typeof state!=='undefined'&&route?state.plugins.find(p=>p.id===route.id):null;
    let box=$('.zsf-pp-facts',hero);if(!info||!plugin){box?.remove();return;}
    const rarity=typeof pluginRarity==='function'?pluginRarity(plugin):null;
    if(document.body.classList.contains('zs2')&&typeof pluginPurchaseModel==='function'&&typeof subscriptionPluginAllowed==='function'){
      productOverview(hero,plugin,rarity);return;
    }
    const facts=[rarity&&[rarity.label,'редкость'],[plugin.installed?'Установлен':'Не установлен','в кабинете'],[plugin.price||'—','в каталоге']].filter(Boolean);
    const html=facts.map(([v,l])=>`<div><strong>${E(v)}</strong><span>${E(l)}</span></div>`).join('');
    if(!box){box=make('div','zsf-pp-facts');box.setAttribute('role','list');$('.plugin-page-heading',info)?.after(box);}
    if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html;for(const n of box.children)n.setAttribute('role','listitem');}
  }
  // Account screens as handoff cards. Host nodes are only regrouped inside their own section
  // (delegated data-* handlers keep working); the host may re-render, so grouping is idempotent.
  function group(panel,cls,nodes){const card=make('div','zsf-card '+cls);nodes[0].before(card);for(const n of nodes)card.append(n);return card;}
  function accountLayout(){
    const sec=$('[data-account-security-panel]');
    if(sec&&!$(':scope > .zsf-card',sec)){
      const kids=[...sec.children].filter(n=>!n.matches('.profile-panel-heading')),cards=[];let cur=null;
      for(const n of kids){if(n.matches('.account-sync-health')){cards.push({cls:'zsf-card--sync',nodes:[n]});cur=null;continue;}
        if(n.tagName==='H3'||!cur){cur={cls:n.tagName==='H3'?'zsf-card--sessions':'zsf-card--mfa',nodes:[]};cards.push(cur);}cur.nodes.push(n);}
      for(const c of cards)if(c.nodes.length)group(sec,c.cls,c.nodes);sec.classList.add('zsf-cards');
    }
    const legal=$('[data-view="documents"] [data-legal-cabinet]');
    if(legal&&!$(':scope > .zsf-card',legal)){
      const pick=s=>$$(`:scope > ${s}`,legal);
      const docs=[...pick('h2'),...pick('h2 + p'),...pick('.legal-links'),...pick('[data-legal-acceptance]')];
      const req=[...pick('.legal-actions'),...pick('[data-legal-load-status]'),...pick('[data-legal-requests]'),...pick('[data-legal-deletion]')];
      const form=pick('[data-legal-request]');
      if(docs.length)group(legal,'zsf-card--docs',docs);
      if(req.length){const card=group(legal,'zsf-card--requests',req);card.prepend(make('h3','zsf-card__title','Мои обращения'));}
      if(form.length){const card=group(legal,'zsf-card--form',form);card.prepend(make('h3','zsf-card__title','Новое обращение'));}
      legal.classList.add('zsf-cards');
    }
    const bot=$('[data-view="telegram"] [data-zs-account-content]');
    if(bot&&bot.children.length&&!$('.zsf-bot-links',bot)){
      const links=[['store-tools/notifications','Уведомления','Заказы, сообщения, проблемы подключения','Открыть'],['store-tools/bot','Пароль доступа к боту','Отдельный от пароля аккаунта','Открыть'],['store-tools/commands','Команды покупателей','Ответы на команды в чате','Открыть']];
      const card=make('section','zsf-card zsf-bot-links',`<h2 class="zsf-card__title">Что настроить</h2><ul>${links.map(([r,t,s,b])=>`<li><div><strong>${t}</strong><small>${s}</small></div><button type="button" class="btn btn--quiet btn--sm" data-zsf-route="${r}">${b}</button></li>`).join('')}</ul>`);
      bot.append(card);bot.classList.add('zsf-bot-grid');
    }
  }
  const productTabs=[['about','Умеет'],['needs','Нужно'],['settings','Настройки'],['queue','Очередь'],['history','История'],['reviews','Отзывы']];
  let productObserver=null,productObserved=null,productQueued=false;
  // A host block goes to the tab its own eyebrow or title names; anything unclear stays in «Настройки».
  function paneKind(section){
    const settings=/правил|подключ|ассортимент|настро|доступ|бюджет|привяз|кош[её]л|аккаунт|профил|витрин|создани|маршрут/i,
      queue=/очеред|расписани|заказы и|выдач|покупк|управлени[ея] аренд/i,history=/аналитик|истори|журнал|отч[её]т|дни и номинал/i;
    const head=section.querySelector('[class*="section-head"]'),texts=[head?.querySelector('span')?.textContent||'',section.querySelector('h3,h2')?.textContent||''];
    for(const t of texts){if(!t.trim())continue;if(settings.test(t))return 'settings';if(queue.test(t))return 'queue';if(history.test(t))return 'history';}
    return 'settings';
  }
  function auth(){
    const box=$('.auth-modal');if(!box||box.dataset.reference)return;box.dataset.reference='true';box.classList.add('lg-card');
    $('.auth-content',box)?.classList.add('lg-main');$('.auth-intro',box)?.classList.add('lg-sub');
    const art=make('div','lg-art',image('zetslay-z'));art.setAttribute('aria-hidden','true');box.prepend(art);
    $('.auth-form',box)?.classList.add('lg-panel');
  }
  const detailKinds={account:['Данные аккаунта','Имя, аватарка и карточка автора','account'],telegram:['Telegram-бот','Уведомления и управление магазином','telegram-bot'],connection:['Аккаунт FunPay','Подключение и проверка магазина','funpay-store'],subscription:['Подписка','Ваш доступ к ZetSlay','subscription'],'proxy-shop':['Прокси','Маршрут подключения магазина','proxy-router'],security:['Безопасность','Вход, сессии и защита аккаунта','account'],support:['Поддержка','Обращения и ответы','funpay-link']};
  function moveToModal(node){if(!node)return;const marker=document.createComment('ZetSlay detail source');node.before(marker);modal.moved.push({node,marker});modal.body.append(node);node.classList.add('zsf-modal-source');if(node.matches('[data-view]')){node.hidden=false;node.classList.add('is-active');}}
  function openModal(kind,opener){
    if(!authState.user)return;const def=detailKinds[kind];if(!def)return;
    if(modal&&!closeModal())return;
    const dialog=make('dialog','sheet zsf-detail');dialog.setAttribute('aria-labelledby','zs-detail-title');dialog.dataset.art=kind==='telegram'?'large':'default';
    dialog.innerHTML=`<div class="sheet__art" aria-hidden="true"><div class="art" style='--art-src:url("${new URL(A(def[2]),document.baseURI).href}")'>${image(def[2])}<span class="art__glint"></span></div><span class="art__shadow"></span></div><button class="sheet__close icon-btn" type="button" data-zsf-close aria-label="Закрыть">${I('close')}</button><header class="sheet__head"><h2 id="zs-detail-title">${def[0]}</h2><p>${def[1]}</p></header><div class="sheet__body" data-zsf-body></div><footer class="sheet__foot"><span data-zsf-draft-note></span><button class="btn btn--quiet" type="button" data-zsf-close>Закрыть</button>${kind==='account'?'<button class="btn btn--primary" type="button" data-zsf-save>Сохранить изменения</button>':''}</footer>`;
    document.body.append(dialog);modal={kind,dialog,opener,body:$('[data-zsf-body]',dialog),moved:[],version:typeof profileState!=='undefined'?profileState.data?.profile?.version:null};
    if(kind==='account'){const source=$('[data-zs-profile-editor]');if(source)for(const node of [...source.children].filter(n=>n.tagName!=='SUMMARY'))moveToModal(node);}
    else if(kind==='subscription'){
      const p=plan();modal.body.innerHTML=`<dl class="kv"><div><dt>Тариф</dt><dd>${E(planNames[p.id]||'Не выбран')}</dd></div><div><dt>Доступ</dt><dd>${E(p.active?'Активен':'Не активен')}</dd></div>${date(p.expiresAt)?`<div><dt>Окончание</dt><dd>${E(date(p.expiresAt))}</dd></div>`:''}</dl><p class="caption">Бессрочные лицензии сохраняются в аккаунте. Для работы магазина нужен активный доступ к сервису.</p><button class="btn btn--primary" type="button" data-zsf-route="billing/plans">Тарифы и баланс ${I('arrow')}</button>`;
    }else if(['connection','telegram','security','proxy-shop'].includes(kind))moveToModal($(`[data-view="${kind}"]`));
    else if(kind==='support')modal.body.innerHTML='<p class="caption">Список обращений и создание нового доступны в разделе поддержки.</p><button class="btn btn--primary" type="button" data-zsf-route="support">Открыть поддержку</button>';
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeModal();});dialog.addEventListener('click',event=>{if(event.target===dialog)closeModal();});
    dialog.showModal();document.body.classList.add('zsf-detail-open');syncModal();
  }
  function syncModal(){
    if(!modal)return;
    if(modal.kind==='account'){
      const fresh=$('[data-profile] .profile-editor');
      if(fresh&&!modal.body.contains(fresh)){for(const old of $$('.profile-editor',modal.body))old.remove();moveToModal(fresh);}
      mirrorSave();
    }
    for(const panel of $$('.zsf-modal-source .profile-panel',modal.dialog))panel.classList.add('block');
  }
  /* The host form owns the save lifecycle (busy, failure, retry). Mirror its submit button so a failed
     save that only resets the button in profile.js `finally` also releases the dialog button. */
  function mirrorSave(){
    if(!modal||modal.kind!=='account')return;
    const button=$('[data-zsf-save]',modal.dialog),host=$('[data-profile-form] [type="submit"]',modal.body);if(!button)return;
    const apply=()=>{const busy=host?host.disabled&&profileState.saving===true:profileState.saving===true;button.disabled=busy||!host;button.textContent=busy?'Сохраняем…':'Сохранить изменения';button.setAttribute('aria-busy',String(busy));};
    if(modal.saveObserver&&modal.saveHost!==host){modal.saveObserver.disconnect();modal.saveObserver=null;}
    if(host&&!modal.saveObserver){modal.saveHost=host;modal.saveObserver=new MutationObserver(apply);modal.saveObserver.observe(host,{attributes:true,attributeFilter:['disabled'],childList:true,characterData:true,subtree:true});}
    apply();
  }
  function closeModal(discard=false,force=false){
    if(!modal)return true;if(!force&&modal.kind==='account'&&profileState.saving)return false;
    if(!force&&modal.kind==='account'&&profileState.dirty&&!discard){html($('[data-zsf-draft-note]',modal.dialog),'Есть несохранённые изменения <button type="button" class="btn btn--quiet" data-zsf-discard>Закрыть без сохранения</button>');return false;}
    const current=modal;modal=null;current.saveObserver?.disconnect();
    if(discard&&typeof profileState!=='undefined'){profileState.dirty=false;profileState.avatarDraft=null;}
    for(const {node,marker}of current.moved){node.classList.remove('zsf-modal-source');if(marker.isConnected){marker.replaceWith(node);}else if(node.isConnected&&node.matches('.profile-editor'))$('[data-zs-profile-editor]')?.append(node);if(node.matches('[data-view]')){node.hidden=true;node.classList.remove('is-active');}}
    current.dialog.close();current.dialog.remove();document.body.classList.remove('zsf-detail-open');if(current.opener?.isConnected)current.opener.focus();
    if(discard&&typeof renderProfile==='function')renderProfile(true);return true;
  }
  F.closeModal=closeModal;F.reset=()=>closeModal(false,true);
  document.addEventListener('click',event=>{
    const target=event.target.closest('button,a');if(!target)return;
    const open=target.dataset.zsfOpen;if(open){event.preventDefault();event.stopImmediatePropagation();openModal(open,target);return;}
    if(target.hasAttribute('data-zsf-close')||target.hasAttribute('data-zsf-discard')){event.preventDefault();event.stopImmediatePropagation();closeModal(target.hasAttribute('data-zsf-discard'));return;}
    if(target.hasAttribute('data-zsf-save')){event.preventDefault();event.stopImmediatePropagation();$('[data-profile-form]',modal?.body||document)?.requestSubmit();syncModal();return;}
    const expand=target.closest('[data-zsf-expand]');if(expand){event.preventDefault();event.stopImmediatePropagation();const id=expand.dataset.zsfExpand;if(id===activeGroup){foldActive=!foldActive;openGroups.delete(id);}else if(openGroups.has(id))openGroups.delete(id);else openGroups.add(id);navigation();
      if(expand.getAttribute('aria-expanded')==='true'){
        const sub=document.getElementById(expand.getAttribute('aria-controls'));
        const nav=expand.closest('nav'),bounds=nav.getBoundingClientRect();
        const shift=Math.min(sub.getBoundingClientRect().bottom-bounds.bottom+6,expand.getBoundingClientRect().top-bounds.top-4);
        if(shift>0)nav.scrollTop+=shift;
      }
      return;}
    const tab=target.dataset.zsfProductTab;if(tab){event.preventDefault();event.stopImmediatePropagation();tabsByPlugin.set(R()?.route||'',tab);product();return;}
    const route=target.dataset.zsfRoute;if(route){event.preventDefault();event.stopImmediatePropagation();if(!closeModal())return;setView(route);return;}
    if(target.hasAttribute('data-zs-editor')){event.preventDefault();event.stopImmediatePropagation();openModal('account',target);}
  },true);
  // Host overlays that are not native dialogs (FunPay wizard, sign-in) would open under the detail dialog,
  // which sits in the browser top layer. Close the detail first (moved nodes go back), then run the host once.
  for(const name of ['setModal','setAuthModal']){
    const host=window[name];if(typeof host!=='function')continue;
    window[name]=function(open,...args){if(open&&modal&&!closeModal())return;return host.call(this,open,...args);};
  }
  document.addEventListener('keydown',event=>{
    const tab=event.target.closest?.('[data-zsf-product-tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const list=$$('[data-zsf-product-tab]',tab.parentElement),i=list.indexOf(tab);let n=event.key==='Home'?0:event.key==='End'?list.length-1:i+(event.key==='ArrowRight'?1:-1);
    n=(n+list.length)%list.length;event.preventDefault();const next=list[n].dataset.zsfProductTab;tabsByPlugin.set(R()?.route||'',next);product();$(`[data-zsf-product-tab="${next}"]`)?.focus();
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh);else refresh();
})();
