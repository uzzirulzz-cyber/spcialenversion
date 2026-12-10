import {timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {extract,mergeContacts} from '../extract.mjs';
import {scanWebsite} from './scanner.mjs';
import assets from './assets.mjs';
const encoder=new TextEncoder();
const security={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cache-Control':'no-store'};
function json(value,status=200,extra={}){return new Response(JSON.stringify(value),{status,headers:{...security,'Content-Type':'application/json',...extra}})}
async function boundedText(stream,max){if(!stream)return '';const reader=stream.getReader();let size=0,text='';const decoder=new TextDecoder();try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('Input exceeds the size limit.')}text+=decoder.decode(value,{stream:true})}return text+decoder.decode()}finally{reader.releaseLock()}}
const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unbase64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function keyFor(env){if(!env.SESSION_SECRET)throw Error('Workspace is not configured.');return crypto.subtle.importKey('raw',encoder.encode(env.SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function verifyPin(pin,env){
 if(typeof pin!=='string'||!/^\d{6}$/.test(pin)||!env.PIN_VERIFIER)return false;
 const [salt,expectedHex]=env.PIN_VERIFIER.split(':');if(!salt||!/^[a-f0-9]{64}$/.test(expectedHex||''))return false;
 const material=await crypto.subtle.importKey('raw',encoder.encode(pin),'PBKDF2',false,['deriveBits']);
 const bytes=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},material,256));
 const expected=Uint8Array.from(expectedHex.match(/../g),hex=>parseInt(hex,16));return timingSafeEqual(bytes,expected);
}
async function issueSession(env){const payload=base64url(encoder.encode(JSON.stringify({expires:Date.now()+28800000,nonce:crypto.randomUUID()})));const sig=await crypto.subtle.sign('HMAC',await keyFor(env),encoder.encode(payload));return payload+'.'+base64url(sig)}
async function validSession(request,env){
 if(!env.SESSION_SECRET)return false;const token=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('pulse_session='))?.slice(14);if(!token)return false;
 try{const parts=token.split('.');if(parts.length!==2)return false;const [payload,sig]=parts;if(!await crypto.subtle.verify('HMAC',await keyFor(env),unbase64(sig),encoder.encode(payload)))return false;return JSON.parse(new TextDecoder().decode(unbase64(payload))).expires>Date.now()}catch{return false}
}
const cookie=(token,clear=false)=>'pulse_session='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(clear?'0':'28800');
function publicIP(ip){
 if(isIP(ip)===4){const [a,b]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===2)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51)||a===203&&b===0)}
 return isIP(ip)===6&&/^[23][0-9a-f]{0,3}:/i.test(ip)&&!/^2001:db8:/i.test(ip);
}
function publicReader(){const dnsCache=new Map();let requests=0;
 return async function read(input,redirects=0){
  if(redirects>4||++requests>28)throw Error('Website request limit reached.');
  const url=new URL(input),host=url.hostname.replace(/^\[|\]$/g,'');
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port&&!['80','443'].includes(url.port))throw Error('Use a public HTTP or HTTPS URL on a standard port.');
  if(host==='localhost'||!host.includes('.')&&!isIP(host)||/\.(?:local|internal|localhost)$/i.test(host))throw Error('Private addresses cannot be scanned.');
  if(isIP(host)){if(!publicIP(host))throw Error('Private addresses cannot be scanned.')}
  else if(!dnsCache.has(host)){
   const addresses=[];
   for(const type of ['A','AAAA']){
    const res=await fetch('https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(host)+'&type='+type,{headers:{Accept:'application/dns-json'},signal:AbortSignal.timeout(5000)});
    if(!res.ok)throw Error('Unable to resolve the website.');const data=JSON.parse(await boundedText(res.body,64000));
    addresses.push(...(data.Answer||[]).filter(answer=>answer.type===1||answer.type===28).map(answer=>answer.data));
   }
   if(!addresses.length||addresses.some(ip=>!publicIP(ip)))throw Error('Website must resolve to public IP addresses.');dnsCache.set(host,true);
  }
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
  try{
   const res=await fetch(url.href,{redirect:'manual',headers:{'User-Agent':'PulseContactFinder/1.0','Accept':'text/html,text/plain;q=0.9'},signal:controller.signal});
   if(res.status>=300&&res.status<400&&res.headers.get('location')){await res.body?.cancel();return read(new URL(res.headers.get('location'),url).href,redirects+1)}
   const type=res.headers.get('content-type')||'';
   if(!/text\/(html|plain)|application\/xhtml/i.test(type)&&res.status===200){await res.body?.cancel();return {status:res.status,url:url.href,headers:{'content-type':type},body:''}}
   return {status:res.status,url:url.href,headers:{'content-type':type},body:await boundedText(res.body,1500000)};
  }finally{clearTimeout(timer)}
 };
}
export default {async fetch(request,env){
 try{
  const url=new URL(request.url),path=url.pathname,origin=request.headers.get('origin');
  if(request.method==='GET'&&path==='/api/health')return json({ok:true,service:'Pulse WhatsApp Finder'});
  if(request.method==='POST'&&origin&&origin!==url.origin)return json({error:'Invalid origin.'},403);
  if(request.method==='POST'&&path==='/api/auth/unlock'){
   if(!env.SESSION_SECRET||!env.PIN_VERIFIER||!env.LOGIN_LIMIT)return json({error:'Workspace is not configured.'},503);
   if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON is required.'},415);
   const {success}=await env.LOGIN_LIMIT.limit({key:request.headers.get('cf-connecting-ip')||'unknown'});
   if(!success)return json({error:'Too many attempts. Try again in one minute.'},429,{'Retry-After':'60'});
   let data;try{data=JSON.parse(await boundedText(request.body,1000))}catch{return json({error:'Invalid request.'},400)}
   if(!await verifyPin(data.pin,env))return json({error:'Incorrect PIN. Please try again.'},401);
   return json({success:true},200,{'Set-Cookie':cookie(await issueSession(env))});
  }
  if(request.method==='POST'&&path==='/api/auth/lock')return json({success:true},200,{'Set-Cookie':cookie('',true)});
  const authenticated=await validSession(request,env);
  if(!authenticated&&!(request.method==='GET'&&['/','/style.css','/lock.mjs'].includes(path)))return json({error:'Workspace is locked. Enter your PIN to continue.'},401);
  if(request.method==='POST'&&path==='/api/scan'){
   if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON is required.'},415);
   if(!env.SCAN_LIMIT||!(await env.SCAN_LIMIT.limit({key:request.headers.get('cf-connecting-ip')||'unknown'})).success)return json({error:'Scanner is busy. Try again in a minute.'},429);
   let data;try{data=JSON.parse(await boundedText(request.body,32000))}catch{return json({error:'Invalid or oversized request.'},400)}
   if(!Array.isArray(data.urls)||data.urls.length!==1||typeof data.urls[0]!=='string'||data.urls[0].length>2048)return json({error:'Send one website URL per scan request.'},400);
   const input=data.urls[0],options={country:String(data.country||'').slice(0,50),kind:['business','personal'].includes(data.kind)?data.kind:'unspecified',includePhones:data.includePhones===true};
   try{const report=await scanWebsite(input,options,publicReader());return json({contacts:report.contacts,reports:[{...report,contacts:undefined,count:report.contacts.length}]})}
   catch(error){return json({contacts:[],reports:[{url:input,pages:0,count:0,warnings:[error.message]}]})}
  }
  if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'Method not allowed.'},405);
  const asset=path==='/'?assets[authenticated?'index.html':'lock.html']:assets[path.slice(1)];
  if(!asset)return json({error:'Not found.'},404);
  return new Response(request.method==='HEAD'?null:asset.body,{headers:{...security,'Content-Type':asset.type}});
 }catch{return json({error:'Unable to complete this request. Please try again.'},500)}
}};
