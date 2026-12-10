import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {authReady,verifyPin,issueSession,validSession,sessionCookie} from './auth.mjs';
import {scanWebsite} from './scanner.mjs';
import {mergeContacts} from './extract.mjs';
const port=Number(process.env.PORT)||3000;
let active=0;const limits=new Map(),loginAttempts=new Map();
function send(res,status,value){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(value))}
export default async function handler(req,res){
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
 const path=new URL(req.url,'http://localhost').pathname;
 if(req.method==='GET'&&path==='/api/health')return send(res,200,{ok:true});
 const sameOrigin=()=>{try{return !req.headers.origin||new URL(req.headers.origin).host===req.headers.host}catch{return false}};
 if(req.method==='POST'&&path==='/api/auth/unlock'){
  if(!sameOrigin())return send(res,403,{error:'Use this workspace to unlock.'});
  if(!req.headers['content-type']?.startsWith('application/json'))return send(res,415,{error:'JSON is required.'});
  if(!authReady())return send(res,503,{error:'Workspace access is not configured. Contact the administrator.'});
  const ip=process.env.VERCEL?String(req.headers['x-real-ip']||req.socket.remoteAddress):req.socket.remoteAddress;
  const now=Date.now(),attempts=(loginAttempts.get(ip)||[]).filter(t=>now-t<15*60*1000);
  if(attempts.length>=10){res.setHeader('Retry-After','900');return send(res,429,{error:'Too many attempts. Try again in 15 minutes.'})}
  loginAttempts.set(ip,[...attempts,now]);
  if(loginAttempts.size>2000)for(const[k,v]of loginAttempts)if(v.every(t=>now-t>900000))loginAttempts.delete(k);
  try{let body='';for await(const chunk of req){body+=chunk;if(body.length>1000)throw Error('Invalid request.')}
   const {pin}=JSON.parse(body);if(!verifyPin(pin))return send(res,401,{error:'Incorrect PIN. Please try again.'});
   loginAttempts.delete(ip);res.setHeader('Set-Cookie',sessionCookie(issueSession()));return send(res,200,{success:true});
  }catch{return send(res,400,{error:'Invalid request.'})}
 }
 if(req.method==='POST'&&path==='/api/auth/lock'){
  if(!sameOrigin())return send(res,403,{error:'Invalid origin.'});
  res.setHeader('Set-Cookie',sessionCookie('',true));return send(res,200,{success:true});
 }
 if(!validSession(req.headers.cookie)){
  if(path==='/'&&req.method==='GET'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(await readFile(fileURLToPath(new URL('./public/lock.html',import.meta.url))))}
  if(!['/style.css','/lock.mjs'].includes(path))return send(res,401,{error:'Workspace is locked. Enter your PIN to continue.'});
 }
 if(req.method==='POST'&&path==='/api/scan'){
  if(!sameOrigin())return send(res,403,{error:'Use the app to start a scan.'});
  if(!req.headers['content-type']?.startsWith('application/json'))return send(res,415,{error:'JSON is required.'});
  const key=req.socket.remoteAddress,now=Date.now(),recent=(limits.get(key)||[]).filter(t=>now-t<60000);
  if(recent.length>=15||active>=3)return send(res,429,{error:'Scanner is busy. Please try again in a minute.'});
  limits.set(key,[...recent,now]);if(limits.size>2000)for(const[k,v]of limits)if(v.every(t=>now-t>60000))limits.delete(k);
  active++;
  try{
   let body='';for await(const chunk of req){body+=chunk;if(body.length>32000)throw Error('Request is too large.')}
   const data=JSON.parse(body);if(!Array.isArray(data.urls)||!data.urls.length||data.urls.length>10)throw Error('Add between 1 and 10 website URLs.');
   const reports=[];let contacts=[];
   for(const input of data.urls){
    if(typeof input!=='string'||input.length>2048)throw Error('Invalid website URL.');
    try{const report=await scanWebsite(input,{country:String(data.country||'').slice(0,50),kind:['business','personal'].includes(data.kind)?data.kind:'unspecified',includePhones:data.includePhones===true});contacts=mergeContacts(contacts,report.contacts).contacts;reports.push({...report,contacts:undefined,count:report.contacts.length})}
    catch(error){reports.push({url:input,pages:0,count:0,warnings:[error.message]})}
   }
   return send(res,200,{contacts,reports});
  }catch(error){return send(res,400,{error:error.message})}finally{active--}
 }
 if(req.method!=='GET')return send(res,405,{error:'Method not allowed.'});
 const files={'/':['index.html','text/html; charset=utf-8'],'/app.mjs':['app.mjs','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/lock.mjs':['lock.mjs','text/javascript; charset=utf-8'],'/extract.mjs':['../extract.mjs','text/javascript; charset=utf-8']};
 if(!files[path])return send(res,404,{error:'Not found'});
 try{const[file,type]=files[path];res.writeHead(200,{'content-type':type,'cache-control':'no-store'});res.end(await readFile(fileURLToPath(new URL('./public/'+file,import.meta.url))))}catch{send(res,500,{error:'Unable to load app.'})}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const server=http.createServer(handler);
 server.listen(port,'0.0.0.0',()=>console.log(`Pulse WhatsApp Finder: http://localhost:${port}`));
}
