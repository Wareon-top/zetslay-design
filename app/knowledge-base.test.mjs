import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./knowledge-base.js',import.meta.url),'utf8');
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
function harness({href='https://zetslay.pro/app/#guide',clipboard=async()=>{},missing=false}={}) {
 const nodes=new Map(),listeners=new Map(),calls=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',value:'',hidden:false,attributes:{},dataset:{},setAttribute(k,v){this.attributes[k]=v},focus(){calls.push(['focus',id])},select(){calls.push(['select',id])},scrollIntoView(options){calls.push(['scroll',id,options])},querySelector:node});return nodes.get(id)};
 const categories=['all','connection','store','plugins','kosell','account','diagnostics'].map(id=>{const n=node('category-'+id);n.dataset.kbCategory=id;return n});
 const root={querySelector:node,querySelectorAll:()=>categories,addEventListener:(type,callback)=>listeners.set(type,callback)};
 let address=new URL(href);
 const context=vm.createContext({document:{querySelector:()=>missing?null:root},URL,history:{replaceState(_a,_b,url){address=new URL(url,address);calls.push(['history',address.href])}},location:{get href(){return address.href},get origin(){return address.origin},get pathname(){return address.pathname}},navigator:{clipboard:{writeText:clipboard}},window:{matchMedia:()=>({matches:true})},setView:(...args)=>calls.push(['route',...args]),fetch:()=>{throw Error('Guides must not fetch private data')}});
 const run=code=>vm.runInContext(code,context);
 run(source.replace('(()=>{','').replace(/\}\)\(\);\s*$/, ''));
 const search=(query,category='all')=>{context.query=query;context.category=category;return JSON.parse(JSON.stringify(run('kbSearch(query,category)')))};
 const click=(selector,data={})=>listeners.get('click')({target:{closest:s=>s.split(',').map(x=>x.trim()).includes(selector)?{dataset:data}:null}});
 return {run,node,search,context,calls,click,listeners,categories,get href(){return address.href}};
}
test('the library includes core, plugin and developer guides with valid related links',()=>{
 const app=harness(),articles=app.search('');assert.equal(app.node('[data-kb-count]').textContent,String(app.search('').length));assert.equal(app.node('[data-kb-total]').textContent,String(app.search('').length));
 assert.ok(articles.length>=38);assert.equal(new Set(articles.map(a=>a.id)).size,articles.length);assert.deepEqual(articles.slice(0,5).map(a=>a.id),['connect','golden-key','golden-key-android','golden-key-iphone','connection-errors']);
 for(const article of articles){assert.ok(article.sections.length);for(const id of article.related)assert.ok(articles.some(a=>a.id===id));}
 assert.doesNotMatch(app.node('[data-kb-categories]').innerHTML,/Kosell Rent/);
 assert.equal(app.categories[0].attributes['aria-pressed'],'true');
});
test('search finds device guides and connection errors and installation guides',()=>{
 const app=harness();assert.equal(app.search('proxy_timeout')[0].id,'connection-errors');assert.equal(app.search('Golden Key')[0].id,'golden-key');
 assert.equal(app.search('Android')[0].id,'golden-key-android');assert.equal(app.search('Orion')[0].id,'golden-key-iphone');
 assert.equal(app.search('','keys').length,3);assert.equal(app.search('KOSELL_UNAVAILABLE').length,0);assert.equal(app.run("kbNormalize('ЗАВЕРШЁН')"),'завершен');
 assert.equal(app.search('[.*<script>not-in-articles</script>]').length,0);
});
test('search and reset preserve focus and reject unknown categories',()=>{
 const app=harness();app.click('[data-kb-category]',{kbCategory:'keys'});assert.equal(app.node('[data-kb-count]').textContent,'3');
 app.listeners.get('input')({target:{matches:()=>true,value:'нету такого материала'}});assert.match(app.node('[data-kb-results]').innerHTML,/Ничего не найдено/);
 app.click('[data-kb-reset]');assert.equal(app.node('[data-kb-count]').textContent,String(app.search('').length));assert.equal(app.run('kbState.query'),'');assert.equal(app.run('kbState.category'),'all');
 assert.deepEqual(app.calls.at(-1),['focus','[data-kb-search]']);app.click('[data-kb-category]',{kbCategory:'made-up'});assert.equal(app.run('kbState.category'),'all');
});
test('reader and Escape preserve search state without requesting credentials or automation',()=>{
 const app=harness();app.click('[data-kb-category]',{kbCategory:'keys'});app.click('[data-kb-open]',{kbOpen:'golden-key-android'});
 assert.equal(app.run('kbState.article'),'golden-key-android');assert.equal(app.node('[data-kb-library]').hidden,true);
 assert.match(app.node('[data-kb-reader]').innerHTML,/Firefox/);assert.match(app.node('[data-kb-reader]').innerHTML,/data-open-connect/);
 assert.equal(new URL(app.href).searchParams.get('kb'),'golden-key-android');let prevented=false;app.listeners.get('keydown')({key:'Escape',preventDefault(){prevented=true}});
 assert.ok(prevented);assert.equal(app.node('[data-kb-library]').hidden,false);assert.equal(app.node('[data-kb-count]').textContent,'3');assert.equal(new URL(app.href).searchParams.has('kb'),false);
 assert.equal(app.run("kbOpen('<script>')"),false);
});
test('old proxy and Telegram links open their own guides; malformed links cannot inject HTML',()=>{
 const app=harness({href:'https://zetslay.pro/app/?kb=proxy#guide'});assert.equal(app.run('kbState.article'),'proxy');assert.ok(app.calls.some(c=>c[0]==='route'&&c[1]==='guide'));
 assert.equal(app.run("kbOpen('telegram')"),true);assert.equal(app.run('kbState.article'),'telegram');
 const unknown=harness({href:'https://zetslay.pro/app/?kb=%3Cscript%3E#guide'});assert.equal(unknown.run('kbState.article'),null);assert.equal(unknown.node('[data-kb-count]').textContent,String(unknown.search('').length));
 assert.equal(app.run("kbEscape('<img onerror=1>')"),'&lt;img onerror=1&gt;');
});
test('copy shares only the guide URL, with a selectable fallback and stale-result isolation',async()=>{
 let copied='';const app=harness({href:'https://zetslay.pro/app/?auth_token=SECRET&other=PRIVATE#guide',clipboard:async text=>{copied=text}});
 app.run("kbOpen('golden-key')");await app.run('kbCopy()');assert.equal(copied,'https://zetslay.pro/app/?kb=golden-key#guide');assert.doesNotMatch(copied,/SECRET|PRIVATE/);
 const fallback=harness({clipboard:async()=>{throw Error('denied')}});fallback.run("kbOpen('connect')");await fallback.run('kbCopy()');assert.equal(fallback.node('[data-kb-share-link]').hidden,false);
 let finish;const late=harness({clipboard:()=>new Promise(resolve=>{finish=resolve})});late.run("kbOpen('connect')");const pending=late.run('kbCopy()');late.run("kbOpen('golden-key')");finish();await pending;assert.equal(late.node('[data-kb-copy-status]').textContent,'');
});
test('device guidance sends keys to the web field, includes the iOS limitation and uses verified extension sources',()=>{
 const app=harness();for(const id of ['golden-key','golden-key-android','golden-key-iphone']){
  const a=app.search('').find(a=>a.id===id);assert.match(JSON.stringify(a),/не отправляйте боту или поддержке/);assert.match(JSON.stringify(a),/поле Golden Key/);
 }
 assert.match(JSON.stringify(app.search('').find(a=>a.id==='golden-key-iphone')),/экспериментальная/);
 assert.doesNotMatch(JSON.stringify(app.search('')),/Kiwi|самое популярное|Add to Chrome/);
 assert.match(source,/https:\/\/cookie-editor\.com\//);assert.match(source,/https:\/\/addons\.mozilla\.org\/en-US\/firefox\/addon\/cookie-editor\//);
});
test('article actions and icons resolve, banners remain outside the reader, and reduced motion works',()=>{
 const app=harness();for(const article of app.search('')){app.context.article=article;const markup=app.run('kbAction(article)');assert.doesNotMatch(markup,/data-kosell-buy|data-toggle|data-plugin-id/);}
 for(const name of ['shield','user','help','search','chevron','external'])assert.ok(html.includes(`id="i-${name}"`));
 assert.match(html,/data-video-guide="guide"/);assert.match(html,/data-proxy-invite="guide"/);assert.match(html,/for="kb-search"/);
 app.run("kbOpen('golden-key')");app.click('[data-kb-section]',{kbSection:'1'});assert.equal(app.calls.find(c=>c[0]==='scroll'&&c[2].behavior)[2].behavior,'auto');assert.doesNotThrow(()=>harness({missing:true}));
});

test('every plugin has one guide, one working illustration and an explicit destination',()=>{
 const app=harness();
 const plugins=app.search('','plugins').filter(a=>a.plugin);
 assert.equal(plugins.length,18);
 for(const a of plugins){
  app.context.a=a;
  const src=app.run('kbCard(a)').match(/<img [^>]+src="([^"]+)"/)?.[1];
  assert.ok(src&&readFileSync(new URL(src,import.meta.url)).length,a.id);
  assert.ok(app.run('kbAction(a)').includes('data-view-link="plugins/'+a.plugin+'"'),a.id);
 }
});
test('seller searches from the onboarding audit rank the intended guide first',()=>{
 const app=harness();
 const queries={
  connect:['как подключить магазин'],telegram:['бот','BotFather','токен','где взять токен','пароль бота','ботфазер'],
  'bot-help':['код не приходит','не работает бот'],'golden-key':['ключ','голден кей','golden_key'],
  'golden-key-iphone':['айфон','на айфоне','iphnoe'],'golden-key-android':['андроид','andriod'],
  proxy:['купить прокси','прокси','свой прокси','прокис'],
  'connection-errors':['ошибка 502','не подключается'],starvell:['Starvell','старвелл'],sync:['не вижу заказы']
 };
 for(const [id,words] of Object.entries(queries)){
  for(const word of words)assert.equal(app.search(word)[0]?.id,id,word);
 }
 assert.equal(app.search('андроид','billing').length,0);
 assert.equal(app.search('ошибка 502','plugins').length,0);
});
test('FunPay walkthrough has five navigable steps and seven local screens per layout',()=>{
 for(const [device,hint] of [['pc','Desktop'],['iphone','Safari'],['android','Недавние приложения']]){
  const app=harness();
  app.click('[data-kb-open]',{kbOpen:'connect',kbDevice:device});
  const screens=new Set();
  for(let i=1;i<=5;i++){
   if(i>1)app.click('[data-walk-step]',{walkStep:String(i)});
   const html=app.node('[data-kb-reader]').innerHTML;
   assert.ok(html.includes('data-walk-step="'+i+'" aria-current="step"'));
   assert.ok(html.includes('data-open-connect'));
   if(i===1)assert.ok(html.includes(hint));
   if(i===3)assert.ok(html.includes('data-kb-open="golden-key'+(device==='pc'?'':'-'+device)+'"'));
   for(const [,file] of html.matchAll(/<img [^>]*src="(assets\/guide\/[^"]+)"/g)){
    assert.ok(file.startsWith('assets/guide/'+(device==='pc'?'pc-':'mobile-')));
    assert.ok(readFileSync(new URL(file,import.meta.url)).length);
    screens.add(file);
   }
  }
  assert.equal(screens.size,7);
 }
});
test('walkthrough links keep only the selected device and step, with safe fallbacks',async()=>{
 let link;
 const app=harness({href:'https://zetslay.pro/app/?kb=connect&kbDevice=iphone&kbStep=4&extra=PRIVATE#guide',clipboard:async v=>{link=v}});
 app.click('[data-walk-device]',{walkDevice:'android'});
 await app.run('kbCopy()');
 assert.equal(link,'https://zetslay.pro/app/?kb=connect&kbDevice=android&kbStep=4#guide');
 app.click('[data-kb-back]');
 assert.equal(app.href,'https://zetslay.pro/app/#guide');
 const bad=harness({href:'https://zetslay.pro/app/?kb=connect&kbDevice=__proto__&kbStep=56#guide'});
 assert.equal(bad.run('kbState.device'),'pc');
 assert.equal(bad.run('kbState.step'),0);
});
test('key shortcut picks the phone guide while the manual device choice stays available',()=>{
 for(const [agent,id] of [['iPhone','golden-key-iphone'],['Android','golden-key-android'],['Windows','golden-key']]){
  const app=harness();
  app.context.navigator.userAgent=agent;
  app.click('[data-kb-open]',{kbOpen:'golden-key',kbDeviceKey:''});
  assert.equal(app.run('kbState.article'),id);
  app.click('[data-kb-open]',{kbOpen:'golden-key'});
  assert.equal(app.run('kbState.article'),'golden-key');
 }
});
test('Telegram article offers creation and linking separately before any audio or video loads',()=>{
 const app=harness();
 app.run("kbOpen('telegram')");
 const html=app.node('[data-kb-reader]').innerHTML;
 assert.match(html,/data-kb-lesson="0".*?aria-controls="kb-player-0"/);
 assert.match(html,/data-kb-lesson="1".*?aria-controls="kb-player-1"/);
 assert.doesNotMatch(html,/<video|<audio|\.mp4|\.vtt/);
 const video=app.run("kbMedia(['fp-link.mp4','Привязка Telegram','fp-link.vtt'])");
 assert.match(video,/fp-link\.mp4\?v=5/);
 assert.match(video,/fp-link\.vtt\?v=5/);
 assert.doesNotMatch(video,/autoplay|track default/);
});
test('each FunPay lesson loads on demand and has a complete local Russian caption track',()=>{
 const app=harness();
 const clips=app.run('kbClips');
 assert.equal(clips.length,5);
 for(const [index,[slug,,duration]] of clips.entries()){
  app.click('[data-kb-open]',{kbOpen:'connect',kbStep:index+1});
  const reader=app.node('[data-kb-reader]').innerHTML;
  assert.ok(reader.includes('data-kb-lesson="'+index+'"'));
  assert.doesNotMatch(reader,/<video|\.mp4|\.vtt/);
  const src=new URL('assets/guide/fp-'+slug+'.mp4',import.meta.url);
  const bytes=readFileSync(src);
  assert.equal(bytes.toString('ascii',4,8),'ftyp');
  assert.ok(bytes.indexOf('moov')>0&&bytes.indexOf('moov')<bytes.indexOf('mdat'));
  const text=readFileSync(new URL('fp-'+slug+'.vtt',src),'utf8');
  assert.match(text,/^WEBVTT/);
  const cues=[...text.matchAll(/00:00:(\d+\.\d{3}) --> 00:00:(\d+\.\d{3})[^\n]*\n([^\n]+)/g)];
  assert.ok(cues.length>=4);
  let t=0;
  for(const [,start,end,line] of cues){
   assert.equal(Number(start),t);
   assert.ok(Number(end)>t);
   assert.match(line,/[а-яё]/i);
   t=Number(end);
  }
  assert.equal(t,duration);
 }
});
test('device links, static screenshots and captioned videos are bounded to the guide',()=>{
 const app=harness();
 app.run("kbOpen('golden-key-android')");
 const html=app.node('[data-kb-reader]').innerHTML;
 assert.match(html,/data-kb-open="golden-key-android" aria-current="page"/);
 assert.match(html,/data-kb-film/);
 for(const [key,[file]] of Object.entries(app.run('kbFigures'))){
  const [id,index]=key.split(':');
  app.run("kbOpen('"+id+"')");
  const markup=app.node('[data-kb-reader]').innerHTML;
  assert.ok(markup.includes('id="kb-section-'+index+'"')&&markup.includes('assets/guide/'+file));
  assert.ok(readFileSync(new URL('assets/guide/'+file,import.meta.url)).length);
 }
 assert.equal(app.run("kbMedia(['../outside.png','title'])"),'');
 assert.equal(app.run("kbMedia(['demo.mp4','title'])"),'');
 assert.equal(app.run("kbMedia(['https://external.org/demo.mp4','title','demo.vtt'])"),'');
 const video=app.run("kbMedia(['demo.mp4','<script>','demo.vtt'])");
 assert.match(video,/controls playsinline preload="none"/);
 assert.match(video,/kind="captions"/);
 assert.doesNotMatch(video,/autoplay|<script>/);
});
test('support queries and filtered exports work without session data',()=>{
 const app=harness({href:'https://zetslay.pro/app/?session=PRIVATE#guide'});
 for(const [query,id] of [['не могу купить прокси','proxy'],['почему не приходят деньги','topup'],['массовая витрина','kosell-rent'],['не получается привязать бота','telegram']]){
  assert.ok(app.search(query).some(a=>a.id===id),query);
 }
 const docs=app.run("kbText(kbSearch('','dev'))");
 assert.match(docs,/telegram.notify/);
 assert.doesNotMatch(docs,/PRIVATE|kb=golden-key/);
});

test('full video follows all six chapters with continuous captions and lazy loading',()=>{
 const app=harness();
 app.run("kbOpen('connect')");
 const reader=app.node('[data-kb-reader]').innerHTML;
 assert.match(reader,/data-kb-lesson="full"/);
 assert.match(reader,/2:23/);
 assert.doesNotMatch(reader,/<video|\.mp4|\.vtt/);
 const file=new URL('assets/guide/fp-full.mp4',import.meta.url);
 const mp4=readFileSync(file);
 assert.ok(mp4.indexOf('moov')>0&&mp4.indexOf('moov')<mp4.indexOf('mdat'));
 const track=readFileSync(new URL('fp-full.vtt',file),'utf8');
 const times=[...track.matchAll(/00:(\d\d):(\d\d\.\d{3}) --> 00:(\d\d):(\d\d\.\d{3})/g)];
 let t=0;
 const starts=[];
 for(const [,m,s,n,e] of times){
  assert.equal(60*m+Number(s),t);
  starts.push(t);
  assert.ok(60*n+Number(e)>t);
  t=60*n+Number(e);
 }
 assert.equal(t,143);
 for(const [sec] of app.run('kbChapters'))assert.ok(starts.includes(sec));
 assert.equal(app.run('kbClips.reduce((t,c)=>t+c[2],0)'),t);
});
