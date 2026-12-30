const {chromium}=require(process.env.ZETSLAY_PLAYWRIGHT_MODULE||'playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert');
const site=path.resolve(__dirname,'..'),out=process.env.ZETSLAY_BROWSER_OUTPUT||path.join(require('os').tmpdir(),'zetslay-tariff-screenshots');fs.mkdirSync(out,{recursive:true});
// Independently pin every entitlement, including Auto GIFT and AutoSMM.
const groups = [
  ["confirm-reminder","review-reminder","priority-orders","auto-gift"],
  ["lot-cloner","mass-price-editor","sales-pause","auto-review-bonus","gemini-links"],
  ["robux-relay","ai-reviews","ticket-pilot","auto-smm"],
  ["steam-rent","kosell-rent","roblox-lzt-market","stars-relay","tiktok-lzt-market"]
];
const planIds = ['start','growth','pro','maximum'];
function fixture(cabinet){const html=fs.readFileSync(path.join(site,cabinet?'app/index.html':'index.html'),'utf8'),id=cabinet?'billing-tariffs':'tariffs',section=html.match(new RegExp('<section\\b[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</section>'))[0];return'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/landing-pricing.css"><style>*{box-sizing:border-box}body{margin:0;background:#090909}</style></head><body>'+section+'<script src="/'+(cabinet?'app/billing-pricing.js':'landing-pricing.js')+'"></script></body></html>';}
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://local');if(u.pathname==='/preview'||u.pathname==='/cabinet'){res.setHeader('Content-Type','text/html');return res.end(fixture(u.pathname==='/cabinet'));}const f=path.join(site,u.pathname);if(!f.startsWith(site+path.sep)||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.css')?'text/css':'application/javascript');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.ZETSLAY_TEST_BROWSER_PATH||undefined,headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const route of ['/preview','/cabinet']){
  await page.goto('http://127.0.0.1:'+server.address().port+route);assert.equal(await page.locator('[data-pricing-plan]').count(),4);
  const matrix=await page.locator('[data-pricing-plugin]').evaluateAll(rows=>rows.map(row=>[
    row.dataset.pricingPlugin, [...row.querySelectorAll('[data-plan-id]')].map(cell=>[cell.dataset.planId,cell.dataset.included])
  ]));
  assert.equal(matrix.length,18);
  for (const [rank,plugins] of groups.entries()) for(const id of plugins) {
    const row=matrix.find(([key])=>key==='zetslay.'+id);
    assert.ok(row,id);
    assert.deepEqual(row[1],planIds.map((plan,index)=>[plan,String(index>=rank)]),id);
  }
  assert.equal(await page.locator('[data-pricing-platform] li').count(),6);
  await page.locator('[data-pricing-period=year]').click();assert.match(await page.locator('[data-pricing-plan=maximum] [data-pricing-note]').textContent(),/7\s?670,40 ₽.*360 дней/);await page.locator('[data-pricing-period=month]').click();assert.match(await page.locator('[data-pricing-plan=start] [data-pricing-note]').textContent(),/149 ₽ за 30 дней/);
  const summary=page.locator('[data-pricing-comparison] summary');await summary.focus();await page.keyboard.press('Space');assert.equal(await page.locator('[data-pricing-comparison]').getAttribute('open'),'');
  const steam=page.locator('[data-pricing-plugin="zetslay.steam-rent"]');assert.equal(await steam.locator('[data-plan-id=pro]').getAttribute('data-included'),'false');assert.equal(await steam.locator('[data-plan-id=maximum]').getAttribute('data-included'),'true');const ai=page.locator('[data-pricing-plugin="zetslay.ai-reviews"]');assert.equal(await ai.locator('[data-plan-id=pro]').getAttribute('data-included'),'true');
  if(route==='/preview')await page.screenshot({path:path.join(out,'tariffs-desktop.png'),fullPage:true});
 }
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));console.log(JSON.stringify(await page.evaluate(()=>{const scroll=document.querySelector('.pricing-comparison__scroll'),details=document.querySelector('.pricing-comparison');return{mobileLayout:{viewport:innerWidth,width:document.documentElement.scrollWidth,scrollX,body:document.body.scrollWidth,details:details.getBoundingClientRect().width,scroll:{client:scroll.clientWidth,width:scroll.scrollWidth,overflow:getComputedStyle(scroll).overflow,contain:getComputedStyle(scroll).contain},overflow:[...document.querySelectorAll('body *')].filter(n=>!n.closest('.pricing-comparison__scroll')&&n.getBoundingClientRect().right+scrollX>innerWidth+1).slice(0,8).map(n=>({tag:n.tagName,class:n.className,right:n.getBoundingClientRect().right+scrollX,width:n.getBoundingClientRect().width}))}}})));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);const scroll=page.locator('.pricing-comparison__scroll');assert.equal(await scroll.evaluate(n=>n.scrollWidth>n.clientWidth),true);await scroll.evaluate(n=>n.scrollLeft=n.scrollWidth);assert.ok(await scroll.evaluate(n=>n.scrollLeft)>0);await page.locator('[data-pricing-platform]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'tariffs-mobile.png')});assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,currentPlugins:groups.flat().length,correctEntitlements:true,periodDays:[30,90,360],keyboardComparison:true,mobileNoPageOverflow:true,browserErrors:errors}));
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
