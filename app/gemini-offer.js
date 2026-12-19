(() => {
  const script = document.currentScript;
  const start = Number(script.dataset.start);
  if (!Number.isSafeInteger(start) || start <= 0) return;
  const end = start + 120 * 3600000;
  let offset = 0;
  const remaining = () => Math.max(0, end - (Date.now() + offset));
  const active = id => id === 'zetslay.gemini-links' && Date.now()+offset >= start && remaining()>0;
  const pad = n => String(n).padStart(2,'0');
  function countdown(){
    const n = Math.ceil(remaining()/1000);
    return Math.floor(n/86400)+' д '+pad(Math.floor(n/3600)%24)+':'+pad(Math.floor(n/60)%60)+':'+pad(n%60);
  }
  const until = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(end)+' МСК';
  window.zsGeminiOffer = {active,until,clock:()=>'<time class="zs-gm-time" data-gm-countdown datetime="'+new Date(end).toISOString()+'" title="До '+until+'">'+countdown()+'</time>'};
  let previous=active('zetslay.gemini-links');
  function update(){
    const on=active('zetslay.gemini-links');
    const strip=document.querySelector('[data-gm-launch]');
    if(strip)strip.hidden=!on;
    if(previous!==on){
      previous=on;
      if(typeof state!=='undefined'&&Array.isArray(state.plugins)&&typeof renderPlugins==='function'){
        const item=state.plugins.find(p=>p.id==='zetslay.gemini-links');
        if(item)item.price=on?'Бесплатно':'от '+(item.regularPriceRub??item.priceRub??49).toLocaleString('ru-RU')+' ₽';
        renderPlugins();
        if(location.hash.includes('zetslay.gemini-links')&&typeof renderPluginPage==='function')renderPluginPage();
        if(typeof subscriptionApply==='function')subscriptionApply();
      }
    }
    if(!on)return;
    const value=countdown();
    for(const node of document.querySelectorAll('[data-gm-countdown]')){
      if(node.textContent!==value)node.textContent=value;
      if(!node.title){node.title='До '+until;node.dateTime=new Date(end).toISOString();}
    }
  }
  function sync(){
    const t=Date.now();
    fetch(script.src,{method:'HEAD',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(6000)})
      .then(r=>{const time=Date.parse(r.headers.get('Date'));if(r.ok&&Number.isFinite(time))offset=time+500-(t+Date.now())/2;update()}).catch(()=>{});
  }
  sync();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){update();sync();}});
  document.addEventListener('DOMContentLoaded',update);
  setInterval(()=>{if(!document.hidden&&(Date.now()+offset<end+3000||previous))update()},1000);
  update();
})();
