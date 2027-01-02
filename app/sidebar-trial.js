/* The server owns eligibility and the 72-hour deadline. This card never buys plugins or supplier goods. */
const sidebarTrialUi = { scope:'', request:0, pending:false, data:null, error:'', receivedAt:0, checkedAt:0 };
function sidebarTrialScope() { return `${authState.token || ''}:${typeof sessionGeneration === 'number' ? sessionGeneration : ''}`; }
function sidebarTrialData(value) {
  const extended = value?.releaseGift?.available === false && value.releaseGift.extended === true;
  const seconds = extended ? 518400 : 259200;
  if (!value || !['available','active','used','plan_active'].includes(value.state) || value.durationHours !== 72 ||
      !Number.isFinite(Date.parse(value.serverNow)) || !Number.isSafeInteger(value.remainingSeconds) || value.remainingSeconds < 0 || value.remainingSeconds > seconds) throw new Error('Не удалось проверить пробный доступ');
  if (value.state === 'active' && (!Number.isFinite(Date.parse(value.startedAt)) || !Number.isFinite(Date.parse(value.expiresAt)) ||
      Date.parse(value.expiresAt)-Date.parse(value.startedAt)!==seconds*1000 || Date.parse(value.serverNow)<Date.parse(value.startedAt) || Date.parse(value.serverNow)>=Date.parse(value.expiresAt) || value.remainingSeconds!==Math.ceil((Date.parse(value.expiresAt)-Date.parse(value.serverNow))/1000))) throw new Error('Не удалось проверить срок пробного доступа');
  return value;
}
function sidebarTrialModel(data, elapsed = 0) {
  const state = data?.state || 'loading';
  if (state === 'active') {
    const remaining = Math.max(0, data.remainingSeconds - Math.max(0, Math.floor(elapsed / 1000)));
    if (!remaining) return { state:'used', title:'Пробный период завершён', description:'Настройки сохранены. Продолжите работу с подходящим тарифом.', metric:'0', label:'часов осталось', action:'Смотреть тарифы', destination:'finance' };
    const hours = Math.ceil(remaining / 3600);
    return { state:'active', title:'Пробный доступ', description:'Выберите тариф, чтобы продолжить работу после пробного периода.', metric:hours > 1 ? String(hours) : String(Math.ceil(remaining / 60)), label:hours > 1 ? 'часов осталось' : 'минут осталось', action:'Выбрать тариф', destination:'finance' };
  }
  if (state === 'used') return { state:'used', title:'Пробный период завершён', description:'Настройки сохранены. Выберите тариф для продолжения работы.', metric:'3', label:'дня пробного доступа', action:'Смотреть тарифы', destination:'finance' };
  if (state === 'plan_active') return { state:'plan_active', hidden:true, title:'Ваш доступ активен', description:'У вас уже есть активный тариф. Всё готово для работы.', metric:'✓', label:'тариф подключён', action:'Мой тариф', destination:'finance' };
  return { state, title:'Попробуйте ZetSlay', description:'Познакомьтесь с сервисом бесплатно — без автосписаний.', metric:'3', label:'дня бесплатно', action:state === 'available' ? 'Начать бесплатно' : 'Проверяем…', destination:null };
}
function renderSidebarTrial() {
  const root = document.querySelector('[data-sidebar-trial]');
  if (!root) return;
  const scope = sidebarTrialScope();
  if (sidebarTrialUi.scope !== scope) {
    const receipt = document.querySelector('.gift-receipt');
    if (receipt?.open) receipt.close();
    if (sidebarTrialUi.claiming && typeof subscriptionUi === 'object') subscriptionUi.activating = false;
    Object.assign(sidebarTrialUi, { claiming:false, scope, request:sidebarTrialUi.request+1, pending:false, data:null, error:'', receivedAt:0, checkedAt:0 });
  }
  if (trialPreparation && !trialPreparationCurrent(trialPreparation)) closeTrialPreparation();
  const confirm = document.querySelector('[data-trial-confirm]');
  if (confirm) confirm.disabled = sidebarTrialUi.pending;
  const signedIn = Boolean(authState.user && authState.token);
  const model = sidebarTrialModel(sidebarTrialUi.data, Date.now()-sidebarTrialUi.receivedAt);
  const activePlan = authState.workspace?.plan;
  const gift = document.querySelector('[data-release-gift]');
  const available = !!(gift && signedIn && authState.workspace?.id && sidebarTrialUi.data?.releaseGift?.available === true);
  if (gift) {
    gift.hidden = !available;
    gift.disabled = sidebarTrialUi.pending;
    gift.setAttribute('aria-busy',String(!!sidebarTrialUi.claiming));
    const label = sidebarTrialUi.claiming ? 'Активируем…' : activePlan?.active ? 'Продлить на 3 дня' : 'Активировать 3 дня';
    gift.title = label+' бесплатно';
    gift.setAttribute('aria-label',gift.title);
    const action = document.querySelector('[data-gift-action]');
    if (action) action.textContent = label;
  }
  root.hidden = available || signedIn && (sidebarTrialUi.data ? model.hidden === true : Boolean(activePlan?.active && ['start','growth','pro','maximum','pro_demo'].includes(activePlan.id)));
  for (const [key,value] of Object.entries(model)) root.querySelector(`[data-trial-${key}]`)?.replaceChildren(document.createTextNode(value ?? ''));
  const button = root.querySelector('[data-trial-action]');
  if (button) {
    button.textContent = !signedIn ? 'Войти и попробовать' : sidebarTrialUi.pending ? 'Проверяем…' : sidebarTrialUi.error ? 'Повторить проверку' : model.action;
    button.disabled = signedIn && (sidebarTrialUi.pending || (!sidebarTrialUi.data && !sidebarTrialUi.error));
    button.setAttribute('aria-busy', String(sidebarTrialUi.pending));
  }
  const status = root.querySelector('[data-trial-status]');
  if (status) { status.textContent = sidebarTrialUi.error; status.hidden = !sidebarTrialUi.error; }
  root.dataset.state = sidebarTrialUi.error ? 'error' : model.state;
  if (signedIn && !sidebarTrialUi.pending && !sidebarTrialUi.checkedAt) void loadSidebarTrial();
}
async function loadSidebarTrial(activate = false) {
  if (!authState.user || !authState.token || sidebarTrialUi.pending) return;
  const scope = sidebarTrialScope(), request = ++sidebarTrialUi.request;
  sidebarTrialUi.scope = scope; sidebarTrialUi.pending = true; sidebarTrialUi.error = ''; sidebarTrialUi.checkedAt = Date.now();
  renderSidebarTrial();
  try {
    const result = await apiRequest('/api/v1/subscription/trial', { authenticated:true, ...(activate ? { method:'POST', body:{} } : {}) });
    if (scope !== sidebarTrialScope() || request !== sidebarTrialUi.request) return;
    const data = sidebarTrialData(activate ? result.trial : result);
    sidebarTrialUi.data = data; sidebarTrialUi.receivedAt = Date.now();
    if (activate) {
      if (!result.workspace || result.workspace.id !== authState.workspace?.id || result.workspace.plan?.id !== 'trial_3d' || result.workspace.plan.active !== true || data.state !== 'active') throw new Error('Не удалось подтвердить активацию');
      authState.workspace = result.workspace;
      if (result.onboarding) { state.onboarding = result.onboarding; if (typeof onboardingRevision === 'number') onboardingRevision++; }
      if (typeof renderDashboard === 'function') renderDashboard();
      if (typeof renderTelegramOnboarding === 'function') renderTelegramOnboarding();
      if (typeof renderBilling === 'function') renderBilling();
      if (typeof showToast === 'function') showToast('Пробный доступ на 3 дня активирован', 'success');
    } else if (data.state === 'active' && authState.workspace && (!authState.workspace.plan?.active || authState.workspace.plan.id === 'trial_3d')) {
      authState.workspace.plan = { id:'trial_3d', active:true, activatedAt:data.startedAt, expiresAt:data.expiresAt };
      if (result.onboarding && (!state.onboarding || state.onboarding.state === 'plan_required')) state.onboarding = result.onboarding;
      if (typeof renderDashboard === 'function') renderDashboard();
      if (typeof renderTelegramOnboarding === 'function') renderTelegramOnboarding();
      if (typeof renderBilling === 'function') renderBilling();
    } else if (data.state === 'used' && authState.workspace?.plan?.id === 'trial_3d') {
      authState.workspace.plan.active = false;
      if (typeof renderDashboard === 'function') renderDashboard();
      if (typeof renderBilling === 'function') renderBilling();
    }
  } catch (error) {
    if (scope !== sidebarTrialScope() || request !== sidebarTrialUi.request) return;
    sidebarTrialUi.error = activate ? 'Не удалось подтвердить активацию. Проверьте состояние перед повтором.' : 'Пробный доступ не удалось проверить. Попробуйте ещё раз.';
    sidebarTrialUi.data = null;
  } finally {
    if (scope === sidebarTrialScope() && request === sidebarTrialUi.request) { sidebarTrialUi.pending = false; renderSidebarTrial(); }
  }
}
// Visiting the checklist can read the catalogue, never activate a trial or create a quote.
let trialPreparation = null;
function trialPreparationCurrent(prep) {
  return prep === trialPreparation && prep.dialog.open && prep.scope === sidebarTrialScope() &&
    prep.workspace === authState.workspace?.id && !!authState.user && !!authState.token &&
    sidebarTrialUi.data?.state === 'available' && !sidebarTrialUi.error;
}
function closeTrialPreparation() {
  const prep = trialPreparation;
  trialPreparation = null;
  if (prep?.dialog.open) prep.dialog.close();
}
async function requestSidebarTrial() {
  if (!authState.user || !authState.token || sidebarTrialUi.pending || sidebarTrialUi.error ||
      sidebarTrialUi.data?.state !== 'available') return sidebarTrialClick();
  const dialog = document.querySelector('[data-trial-prep]');
  if (!dialog || dialog.open || sidebarTrialUi.scope !== sidebarTrialScope()) return;
  const price = dialog.querySelector('[data-trial-price]');
  const prep = { dialog, scope:sidebarTrialScope(), workspace:authState.workspace?.id };
  trialPreparation = prep;
  price.textContent = 'Прокси ZetSlay оплачивается отдельно. Уточняем цену…';
  dialog.showModal();
  dialog.scrollTop = 0;
  try {
    const catalog = await apiRequest('/api/v1/proxy-shop/catalog', { authenticated:true });
    if (!trialPreparationCurrent(prep)) return;
    const prices = catalog.locations.map(item => item.monthlyPriceMinor).filter(n => Number.isSafeInteger(n) && n > 0);
    if (!catalog.enabled || !prices.length) {
      price.textContent = 'Сейчас покупка в ZetSlay недоступна.';
      return;
    }
    const amount = (Math.min(...prices) / 100).toLocaleString('ru-RU');
    price.textContent = 'Прокси ZetSlay — от ' + amount + ' ₽ за 30 дней.';
  } catch {
    if (trialPreparationCurrent(prep)) price.textContent = 'Прокси ZetSlay оплачивается отдельно. Цена сейчас недоступна.';
  }
}
function confirmSidebarTrial() {
  if (!trialPreparation || !trialPreparationCurrent(trialPreparation) || sidebarTrialUi.pending) return;
  closeTrialPreparation();
  sidebarTrialClick();
}
function sidebarTrialClick() {
  if (!authState.user || !authState.token) { if (typeof setAuthModal === 'function') setAuthModal(true); return; }
  if (sidebarTrialUi.pending || sidebarTrialUi.data?.state === 'plan_active') return;
  if (sidebarTrialUi.error || !sidebarTrialUi.data) { void loadSidebarTrial(); return; }
  const model = sidebarTrialModel(sidebarTrialUi.data, Date.now()-sidebarTrialUi.receivedAt);
  if (model.destination) { setView(model.destination); return; }
  if (sidebarTrialUi.data.state === 'available') void loadSidebarTrial(true);
}
function giftConfetti(layer) {
  layer.replaceChildren();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !layer.animate) return;
  const colors = ['#ff9142','#ffcf59','#76baff','#ffffff','#9d8aff'];
  for (let i=0;i<58;i++) {
    const fleck = document.createElement('i');
    fleck.style.background = colors[i%colors.length];
    layer.append(fleck);
    const direction = i%2 ? 1 : -1;
    const dx = direction*(24+Math.random()*Math.min(innerWidth*.51,450));
    const peak = -(80+Math.random()*Math.min(innerHeight*.44,350));
    const spin = direction*(300+Math.random()*400);
    fleck.animate([
      {transform:'translate(0,0) rotate(0)',opacity:0},
      {opacity:1,offset:.06},
      {transform:`translate(${dx*.74}px,${peak}px) rotate(${spin*.53}deg)`,offset:.4,easing:'ease-in'},
      {transform:`translate(${dx}px,${innerHeight*.66}px) rotate(${spin}deg)`,opacity:0}
    ],{duration:1150+Math.random()*640,delay:Math.random()*130,easing:'ease-out'}).onfinish=()=>fleck.remove();
  }
}

function showGiftReceipt(title, details, celebrate=false) {
  const dialog = document.querySelector('.gift-receipt');
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = details;
  dialog.querySelector('.gift-receipt__check').style.display = celebrate ? '' : 'none';
  dialog.showModal();
  if (celebrate) giftConfetti(dialog.querySelector('.gift-receipt__particles'));
}

async function claimReleaseGift() {
  const ui = sidebarTrialUi, scope = sidebarTrialScope(), id = authState.workspace?.id;
  if (!id || !authState.token || !authState.user || ui.scope !== scope || ui.pending ||
      ui.data?.releaseGift?.available !== true) return;
  if (typeof subscriptionUi === 'object' && subscriptionUi.activating) return;
  const request = ++ui.request;
  const current = () => scope === sidebarTrialScope() && id === authState.workspace?.id && request === ui.request;
  ui.pending = ui.claiming = true;
  ui.error = '';
  renderSidebarTrial();
  // Ignore any subscription/status read started before this mutation.
  const access = typeof subscriptionUi === 'object' ? subscriptionUi : null;
  if (access) { access.epoch++; access.pending = false; access.activating = true; }
  let receipt;
  try {
    const result = await apiRequest('/api/v1/subscription/release-gift',{authenticated:true,method:'POST',body:{}});
    if (!current()) return;
    const { workspace, gift, onboarding } = result, data = sidebarTrialData(result.trial);
    const plan = workspace?.plan;
    const repeated = gift === 'claimed';
    if (workspace?.id !== id || !plan || data.releaseGift?.available !== false ||
        !['trial','extended','paid','claimed'].includes(gift) ||
        (!repeated && (plan.active !== true || !(Date.parse(plan.expiresAt)>Date.parse(data.serverNow)) ||
          (gift==='paid' ? data.state!=='plan_active' || !['start','growth','pro','maximum'].includes(plan.id) :
            data.state!=='active' || plan.id!=='trial_3d' || data.expiresAt!==plan.expiresAt)))) throw Error('gift');
    authState.workspace = workspace;
    if (typeof profileState === 'object' && profileState.data) profileState.data.plan = { ...plan };
    ui.data = data;
    ui.checkedAt = ui.receivedAt = Date.now();
    if (onboarding) { state.onboarding = onboarding; if (typeof onboardingRevision==='number') onboardingRevision++; }
    if (access) { access.data = null; access.dataScope = ''; access.error = ''; }
    if (repeated) receipt = ['Подарок уже получен','Три дня уже начислены этому кабинету.'];
    else {
      const until = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(plan.expiresAt));
      receipt = [gift==='paid' ? 'Тариф продлён на 3 дня' : gift==='extended' ? 'Пробный период продлён на 3 дня' : 'Пробный период активирован',
        'До '+until.replace(' г. в ', ' в ')+'\u00a0МСК.\nБез списаний с баланса.',true];
    }
  } catch {
    receipt = ['Не удалось проверить доступ','Попробуйте нажать на баннер ещё раз. Повторное нажатие безопасно.'];
  } finally {
    if (current()) {
      if (access) access.activating = false;
      ui.pending = ui.claiming = false;
      renderSidebarTrial();
    }
  }
  if (!current()) return;
  showGiftReceipt(...receipt);
  if (ui.data?.releaseGift?.available === false) {
    if (typeof renderDashboard === 'function') renderDashboard();
    if (typeof renderTelegramOnboarding === 'function') renderTelegramOnboarding();
    if (typeof renderBilling === 'function') renderBilling();
    if (typeof renderProfile === 'function') renderProfile();
    if (typeof subscriptionApply === 'function') subscriptionApply();
    if (typeof subscriptionLoad === 'function') void subscriptionLoad();
    if (typeof loadPluginCatalog === 'function' && authState.workspace.plan.active) void loadPluginCatalog();
  }
}

function bootstrapSidebarTrial() {
  document.querySelector('[data-release-gift]')?.addEventListener('click',claimReleaseGift);
  document.querySelector('.gift-receipt')?.addEventListener('close',()=>{
    document.querySelector('.gift-receipt__particles')?.replaceChildren();
    document.querySelector('[data-release-gift]:not([hidden]),.sidebar__bottom .nav__access:not([hidden]),[data-sidebar-trial]:not([hidden]) [data-trial-action]')?.focus();
  });
  if (typeof renderDashboard === 'function') {
    const previous = renderDashboard;
    renderDashboard = function(...args) { const result = previous.apply(this,args); renderSidebarTrial(); return result; };
  }
  document.querySelector('[data-trial-action]')?.addEventListener('click', requestSidebarTrial);
  document.querySelector('[data-trial-confirm]')?.addEventListener('click', confirmSidebarTrial);
  document.querySelector('[data-trial-later]')?.addEventListener('click', closeTrialPreparation);
  document.querySelector('[data-trial-prep]')?.addEventListener('close', () => {
    if (trialPreparation && !trialPreparation.dialog.open) trialPreparation = null;
  });
  setInterval(() => {
    if (document.hidden || !authState.user || !authState.token) return;
    renderSidebarTrial();
    if (!sidebarTrialUi.pending && Date.now()-sidebarTrialUi.checkedAt >= 60000 && !sidebarTrialUi.error) void loadSidebarTrial();
  }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderSidebarTrial(); if (authState.user && !sidebarTrialUi.pending && Date.now()-sidebarTrialUi.checkedAt >= 60000) void loadSidebarTrial(); } });
  renderSidebarTrial();
}
bootstrapSidebarTrial();
