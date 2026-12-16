const http=require('node:http'),assert=require('node:assert/strict');
const {readFileSync,mkdirSync}=require('node:fs'),{resolve,join}=require('node:path'),{randomUUID}=require('node:crypto');
const {chromium}=require(process.env.ZETSLAY_PLAYWRIGHT_MODULE||'playwright');
const root=resolve(__dirname,'..'),out=process.env.ZETSLAY_BROWSER_OUTPUT||'/tmp/zetslay-support-previews';mkdirSync(out,{recursive:true});
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAFUlEQVR4nGP8PzOMgRBgIqhi2CsCAEKDAf6v7BL6AAAAAElFTkSuQmCC','base64');
const cabinet=readFileSync(join(root,'app/index.html'),'utf8'),sidebar=cabinet.slice(cabinet.indexOf('<aside class="sidebar"'),cabinet.indexOf('<main class="workspace"'));
let ticket=null,messages=[],files=new Map(),intents=new Map(),fault=true;
function dto(admin){return ticket?{...ticket,unread:admin?messages.at(-1)?.role==='user':messages.some(m=>m.role==='admin'&&m.sequence>ticket.userReadSequence),...(admin?{owner:{id:'usr_10000000-0000-4000-8000-000000000001',name:'Джалиль',email:'demo@example.invalid',planId:'start'}}:{})}:null;}
function responseList(admin){const t=dto(admin);return {tickets:t?[t]:[],total:t?1:0,offset:0,nextOffset:null,stats:{total:t?1:0,open:t?.status==='open'?1:0,inProgress:t?.status==='in_progress'?1:0,waitingCustomer:t?.status==='waiting_customer'?1:0,completed:['resolved','closed'].includes(t?.status)?1:0,unread:t?.unread?1:0}};}
function append(body,admin){if(intents.has(body.requestId))return intents.get(body.requestId);const m={id:'sm_'+randomUUID(),sequence:messages.length+1,role:admin?'admin':'user',text:body.text,createdAt:new Date().toISOString(),attachment:null};if(body.image){const f={id:'sa_'+randomUUID(),name:body.image.name,mime:body.image.type,data:body.image.data,bytes:Buffer.from(body.image.data,'base64').length};files.set(f.id,f);m.attachment={id:f.id,name:f.name,mime:f.mime,bytes:f.bytes};}messages.push(m);ticket.lastSequence=m.sequence;ticket.version++;ticket.status=admin?'waiting_customer':ticket.status==='waiting_customer'?'in_progress':ticket.status;ticket.preview=m.text;ticket.updatedAt=m.createdAt;if(!admin)ticket.userReadSequence=m.sequence;intents.set(body.requestId,m);return m;}
function html(admin){return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/fonts/fonts.css"><link rel="stylesheet" href="/app/styles.css"><link rel="stylesheet" href="/app/cabinet-ui.css"><link rel="stylesheet" href="/app/admin-panel.css"><link rel="stylesheet" href="/app/support.css"><style>[data-sidebar-trial]{display:none!important}.light{--bg:#f5f6f8;--surface:#fff;--surface-2:#f0f2f5;--surface-3:#e8eaf0;--white:#22252f;--muted:#697180;--line:#dfe3e9;--green:#17845d;--red:#c74e5a;--yellow:#ed9552;color-scheme:light}</style><body><div class="app-shell">${sidebar}<main class="workspace"><header class="topbar"><div class="topbar-context"><strong>${admin?'Админ-панель':'Поддержка'}</strong><small>ZetSlay Control</small></div></header><div class="view-stack"><section class="view is-active ${admin?'admin-page':'support-page'}">${admin?'<div data-admin-root></div>':'<div data-support-root="user"></div>'}</section></div></main></div><script>
const authState={token:'${admin?'owner':'user'}',user:{id:'fixture',telegramUserId:'${admin?'5062414502':'123'}'},workspace:{plan:{active:false}}},state={plugins:[]};let sessionGeneration=1;
function escapeHtml(v){return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')}function humanError(e){return e.message}function setView(){}
async function apiRequest(path,options={}){const response=await fetch(path,{method:options.method||'GET',headers:{'content-type':'application/json','authorization':'Bearer '+authState.token},...(options.body?{body:JSON.stringify(options.body)}:{})});const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error.message),{code:data.error.code});return data.data;}
</script><script src="/app/support.js"></script><script src="/app/admin-panel.js"></script><script>document.querySelectorAll('.nav-item').forEach(e=>e.classList.toggle('is-active',e.dataset.viewTarget==='${admin?'admin':'support'}'));${admin?"adminAccess();adminUi.tab='support';supportRoute('admin');adminLoad();":"supportRoute('support');"}</script></body></html>`;}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://fixture');if(url.pathname==='/'){res.setHeader('content-type','text/html; charset=utf-8');return res.end(html(url.searchParams.get('role')==='admin'));}
 if(url.pathname.startsWith('/api/')){const chunks=[];for await(const c of req)chunks.push(c);const body=chunks.length?JSON.parse(Buffer.concat(chunks)):null,admin=url.pathname.includes('/admin/');let data;
  if(url.pathname.includes('/attachments/'))data=files.get(url.pathname.split('/').at(-1));
  else if(req.method==='POST'&&url.pathname.endsWith('/tickets')){ticket={id:'st_'+randomUUID(),subject:body.subject,category:body.category,priority:body.priority,status:'open',version:1,lastSequence:0,userReadSequence:0,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),preview:''};const m=append(body,false);data={ticket:dto(false),message:m};}
  else if(req.method==='POST'&&url.pathname.endsWith('/messages')){const m=append(body,admin);data={ticket:dto(admin),message:m};if(!admin&&body.text==='Добавляю детали'&&fault){fault=false;res.statusCode=503;res.setHeader('content-type','application/json');return res.end(JSON.stringify({error:{code:'SUPPORT_RESULT_UNKNOWN',message:'Ответ сервера не подтверждён. Проверьте отправку.'}}));}}
  else if(req.method==='POST'&&url.pathname.endsWith('/read')){ticket.userReadSequence=Math.max(ticket.userReadSequence,body.sequence);data={ticket:dto(false)};}
  else if(req.method==='POST'&&url.pathname.endsWith('/status')){ticket.status=body.status;if(body.priority)ticket.priority=body.priority;ticket.version++;data={ticket:dto(admin)};}
  else if(url.pathname.endsWith('/tickets'))data=responseList(admin);
  else{const after=url.searchParams.get('after'),before=url.searchParams.get('before');data={ticket:dto(admin),messages:messages.filter(m=>(after===null||m.sequence>Number(after))&&(before===null||m.sequence<Number(before))),events:[{kind:'created',role:'user',details:{status:'open',priority:ticket.priority},createdAt:ticket.createdAt}],hasEarlier:false,hasMore:false};}
  res.setHeader('content-type','application/json');return res.end(JSON.stringify({data}));
 }
 const path=join(root,url.pathname);if(!path.startsWith(root+require('node:path').sep)){res.statusCode=404;return res.end();}try{res.setHeader('content-type',path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.woff2')?'font/woff2':'application/octet-stream');res.end(readFileSync(path));}catch{res.statusCode=404;res.end();}
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.ZETSLAY_TEST_BROWSER_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{for(const [name,viewport,light]of [['desktop',{width:1440,height:1080},false],['mobile',{width:390,height:844},false],['light',{width:1440,height:1080},true]]){
  ticket=null;messages=[];files=new Map();intents=new Map();fault=true;const customer=await browser.newPage({viewport}),staff=await browser.newPage({viewport}),errors=[];customer.on('pageerror',e=>errors.push(e.message));staff.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
  await customer.goto(base);if(light)await customer.evaluate(()=>document.documentElement.classList.add('light'));await customer.getByRole('button',{name:'Создать обращение',exact:true}).first().click();await customer.getByRole('button',{name:/Подключение FunPay Магазин/}).click();await customer.getByRole('button',{name:'Продолжить →',exact:true}).click();await customer.getByLabel('Тема обращения',{exact:true}).fill('Не обновляются данные магазина');await customer.locator('[data-sup-create-field=text]').fill('Магазин подключён, но список заказов не обновляется. Помогите проверить подключение.');await customer.locator('input[name=priority][value=urgent]').check();await customer.locator('[data-sup-upload=create]').setInputFiles({name:'screen.png',mimeType:'image/png',buffer:pixel});await customer.locator('.sup-upload-preview').waitFor();
  assert.equal(await customer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Intake fits '+name);await customer.screenshot({path:join(out,name+'-intake.png'),fullPage:true});await customer.getByRole('button',{name:'Отправить заявку',exact:true}).click();await customer.locator('.sup-chat-title h2').waitFor();assert.equal(ticket.priority,'urgent');assert.equal(messages.length,1);
  await staff.goto(base+'/?role=admin');if(light)await staff.evaluate(()=>document.documentElement.classList.add('light'));await staff.locator('.sup-chat-title h2').waitFor();await staff.locator('[data-sup-file]').click();await staff.locator('dialog img').waitFor();assert.equal(await staff.locator('dialog img').evaluate(e=>e.naturalWidth>0),true);await staff.keyboard.press('Escape');await staff.locator('[data-sup-draft]').fill('Здравствуйте! Проверим подключение. Уточните, когда обновление прошло успешно в последний раз.');await staff.locator('[data-sup-reply] button[type=submit]').click();await staff.waitForFunction(()=>supportUi.admin.ticket?.status==='waiting_customer'&&!supportUi.admin.posting);
  await customer.getByRole('button',{name:'Обновить',exact:true}).click();await customer.getByText('Мы ответили и ждём вашего дополнения.',{exact:false}).waitFor();assert.equal(await customer.locator('.sup-message').count(),2);
  assert.equal(await customer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Chat fits '+name);assert.equal(await staff.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Staff queue fits '+name);
  await customer.locator('[data-sup-draft]').fill('Добавляю детали');await customer.locator('[data-sup-reply] button[type=submit]').click();await customer.getByRole('button',{name:'Повторить проверку',exact:true}).waitFor();assert.equal(messages.length,3);await customer.getByRole('button',{name:'Повторить проверку',exact:true}).click();await customer.waitForFunction(()=>!supportUi.user.posting&&supportUi.user.pendingReplies.size===0);assert.equal(messages.length,3,'Unknown response is not duplicated');
  await customer.getByRole('button',{name:'Вопрос решён',exact:true}).click();await customer.getByRole('button',{name:'Возобновить обращение',exact:true}).waitFor();await customer.getByRole('button',{name:'Возобновить обращение',exact:true}).click();await customer.locator('[data-sup-reply]').waitFor();assert.equal(ticket.status,'open');
  // A longer fixture conversation exercises reading history while new replies arrive.
  const conversation=[
   [false,'Вчера данные обновлялись без проблем. Сегодня появились новые заказы, а в кабинете они пока не видны.'],
   [true,'Спасибо за подробности. Посмотрим состояние подключения и последнюю синхронизацию.'],
   [true,'Откройте подключённый магазин. Какое время указано рядом с последним обновлением?'],
   [false,'Последнее обновление — вчера, 18:42. Статус магазина: подключён.'],
   [false,'Прокси активен. Проверил срок действия в личном кабинете поставщика.'],
   [true,'Приняли. Дополнительные ключи и пароли не нужны — всё необходимое для проверки уже есть в кабинете.'],
   [false,'Хорошо, спасибо. Прикреплённый скриншот показывает состояние до обновления.'],
   [true,'Видим задержку чтения заказов. Проверяем её отдельно от подключения магазина.'],
   [false,'Подскажите, уже купленные аренды будут продолжать работать?'],
   [true,'Проверим конкретный заказ и его состояние. Пришлите номер заказа без данных аккаунта.'],
   [false,'Заказ #DEMO2026. Данные покупатель получил, вопрос только по списку в кабинете.'],
   [true,'Заказ проверили. Теперь обновите список заказов в кабинете и напишите, появились ли новые записи.'],
   [false,'Да, список обновился. Вижу последние заказы и правильное время обновления.'],
   [true,'Отлично! Оставим обращение открытым до вашего подтверждения. Если всё в порядке, нажмите «Вопрос решён».']
  ];
  for(let i=0;i<conversation.length;i++){
   const [admin,text]=conversation[i],m=append({requestId:randomUUID(),text},admin);
   m.createdAt=new Date(Date.now()-86400000+(i<4?i*120000:86400000-3600000+i*120000)).toISOString();
  }
  await customer.evaluate(async()=>{await loadSupport('user',true);await supportThread('user');});
  await staff.evaluate(async()=>{await loadSupport('admin',true);await supportThread('admin');});
  const log=customer.locator('[data-sup-log]'),draft=customer.locator('[data-sup-draft]');
  await customer.locator('[data-sup-details] > summary').click();
  await log.evaluate(e=>{e.scrollTop=e.scrollHeight;});
  await draft.fill('Проверяю ещё один заказ.\nПосле этого закрою обращение.\nСпасибо за помощь!');
  assert.ok(await log.evaluate(e=>e.scrollHeight-e.scrollTop-e.clientHeight<75),'Growing the draft keeps the latest messages in view');
  await draft.evaluate(e=>e.setSelectionRange(8,8));
  await log.evaluate(e=>{e.scrollTop=100;});
  const oldTop=await log.evaluate(e=>e.scrollTop);
  append({requestId:randomUUID(),text:'Если понадобится помощь, ответьте в этом диалоге — история сохранится.'},true);
  await customer.evaluate(()=>supportThread('user',{after:supportUi.user.messages.at(-1).sequence,quiet:true}));
  assert.equal(await customer.locator('[data-sup-details]').evaluate(e=>e.open),true,'Details survive polling');
  assert.equal(await draft.inputValue(),'Проверяю ещё один заказ.\nПосле этого закрою обращение.\nСпасибо за помощь!','Draft survives polling');
  assert.equal(await draft.evaluate(e=>e===document.activeElement&&e.selectionStart===8),true,'Caret survives polling');
  assert.ok(Math.abs(await log.evaluate(e=>e.scrollTop)-oldTop)<2,'New reply does not jump through history');
  await customer.getByRole('button',{name:'Новые сообщения · 1',exact:true}).click();
  assert.equal(await customer.locator('[data-sup-latest]').isVisible(),false,'Latest button returns to the bottom');
  assert.ok(await log.evaluate(e=>e.scrollHeight-e.scrollTop-e.clientHeight<75));
  assert.ok(await draft.evaluate(e=>e.clientHeight>=80),'Composer grows with a multiline draft');
  assert.equal(await customer.locator('[data-sup-send]').isEnabled(),true);
  await customer.locator('[data-sup-details] > summary').click();
  await draft.fill('Спасибо, всё работает!');
  await customer.locator('[data-sup-action=latest]').evaluate(e=>e.click());
  await customer.screenshot({path:join(out,name+'-chat.png'),fullPage:true});
  await staff.evaluate(()=>supportThread('admin'));
  await staff.screenshot({path:join(out,name+'-staff.png'),fullPage:true});
  for(const page of [customer,staff]){
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Conversation has no horizontal overflow');
   const box=await page.locator('[data-sup-reply]').boundingBox();
   assert.ok(box.height>70&&box.width>200,'Composer has usable space');
   if(name==='mobile')assert.ok(box.y+box.height<=viewport.height+2,'Mobile composer stays inside the viewport');
  }
  await customer.evaluate(()=>{authState.token='';authState.user=null;sessionGeneration++;supportReset();});assert.equal(await customer.locator('[data-support-root=user]').textContent(),'');assert.deepEqual(errors,[]);await customer.close();await staff.close();
 }console.log('Real Chromium: intake/priority/image, staff response, read flow, safe retry, close/reopen, history anchoring, new-reply navigation, draft/caret preservation and desktop/mobile/light layouts verified. No external messages or live requests.');}
 finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
