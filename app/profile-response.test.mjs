import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const legalScript=readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<script src="(legal-cabinet(?:-\d{8})?\.js)(?:\?[^"]*)?"/)?.[1];
assert.ok(legalScript,'cabinet loads a legal module');
function fixture(file) {
 const status={isConnected:true,textContent:''};
 const ctx=vm.createContext({
  AbortSignal,authState:{user:null,token:'test'},humanError:e=>e.message,
  document:{addEventListener(){},querySelector:q=>q==='[data-legal-load-status]'?status:null},
  apiRequest:async()=>({}),window:{},icon:()=>'',escapeHtml:String
 });
 vm.runInContext(readFileSync(new URL(file,import.meta.url),'utf8'),ctx);
 ctx.authState.user={id:'fixture'};
 return {ctx,status,run:s=>vm.runInContext(s,ctx)};
}

test('invalid security list never replaces the profile model and loading can retry', async()=>{
 const f=fixture('./account-security.js');
 await f.run('loadAccountSecurity()');
 assert.equal(f.run('accountSecurityUi.data'),null);
 assert.ok(f.run('accountSecurityUi.error'));
 f.ctx.apiRequest=async()=>({sessions:[]});
 await f.run('loadAccountSecurity()');
 assert.equal(f.run('accountSecurityUi.data.sessions.length'),0);
});

for (const admin of [false,true]) test('invalid legal list is recoverable, admin='+admin,async()=>{
 const f=fixture(legalScript),key=admin?'admin':'data';
 await f.run('loadLegalRequests('+admin+')');
 assert.equal(f.run('legalUi.'+key),null);
 assert.ok(f.status.textContent);
 f.ctx.apiRequest=async()=>({requests:[]});
 await f.run('loadLegalRequests('+admin+')');
 assert.equal(f.run('legalUi.'+key+'.requests.length'),0);
 assert.equal(f.status.textContent,'');
});
