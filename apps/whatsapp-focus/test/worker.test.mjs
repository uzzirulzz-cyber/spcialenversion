import {test} from 'node:test';import assert from 'node:assert/strict';import {pbkdf2Sync,randomBytes} from 'node:crypto';import worker from '../cloudflare/worker.mjs';
const pin=process.env.TEST_PIN;if(!pin)throw Error('TEST_PIN is required for this check.');
const salt=randomBytes(16).toString('hex');const env={PIN_VERIFIER:salt+':'+pbkdf2Sync(pin,salt,100000,32,'sha256').toString('hex'),SESSION_SECRET:randomBytes(32).toString('hex'),LOGIN_LIMIT:{limit:async()=>({success:true})},SCAN_LIMIT:{limit:async()=>({success:true})}};
const request=(path,options={})=>new Request('https://pulse.test'+path,options);
async function unlock(value=pin){return worker.fetch(request('/api/auth/unlock',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin:value})}),env)}
test('unauthenticated app shows lock and APIs/assets remain blocked',async()=>{
 const root=await worker.fetch(request('/'),env);assert.match(await root.text(),/unlockForm/);
 assert.equal((await worker.fetch(request('/app.mjs'),env)).status,401);assert.equal((await worker.fetch(request('/api/scan',{method:'POST'}),env)).status,401);
});
test('correct PIN creates secure session, wrong PIN and tampering fail',async()=>{
 assert.equal((await unlock('000000')).status,401);const good=await unlock();assert.equal(good.status,200);const cookie=good.headers.get('set-cookie');assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
 const root=await worker.fetch(request('/',{headers:{cookie}}),env);assert.match(await root.text(),/Find the WhatsApp/);
 assert.equal((await worker.fetch(request('/app.mjs',{headers:{cookie}}),env)).status,200);
 const token=cookie.split(';')[0]+'x';assert.equal((await worker.fetch(request('/app.mjs',{headers:{cookie:token}}),env)).status,401);
});
test('rate limits and missing secrets fail closed',async()=>{
 const limited={...env,LOGIN_LIMIT:{limit:async()=>({success:false})}};
 const req=()=>request('/api/auth/unlock',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin})});
 assert.equal((await worker.fetch(req(),limited)).status,429);assert.equal((await worker.fetch(req(),{})).status,503);
 assert.equal((await worker.fetch(request('/api/auth/unlock',{method:'POST',headers:{origin:'https://evil.test'}}),env)).status,403);
});
test('scanner returns explicit public numbers via bounded native HTTP flow',async()=>{
 const good=await unlock(),cookie=good.headers.get('set-cookie');const original=globalThis.fetch;
 globalThis.fetch=async input=>{const url=new URL(input);if(url.hostname==='cloudflare-dns.com')return Response.json({Answer:[{type:1,data:'8.8.8.8'}]});return new Response(url.pathname==='/robots.txt'?'User-agent: *\nAllow: /':'<a href="https://wa.me/12025550108">WhatsApp</a>',{headers:{'content-type':'text/html'}})};
 try{const response=await worker.fetch(request('/api/scan',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({urls:['https://example.com']})}),env);const data=await response.json();assert.equal(data.contacts[0].number,'+12025550108');assert.ok(data.reports[0].pages>0)}finally{globalThis.fetch=original}
});
