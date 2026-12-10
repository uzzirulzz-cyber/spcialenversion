import dns from 'node:dns/promises';
import https from 'node:https';
import http from 'node:http';
import {isIP} from 'node:net';
import {extract,mergeContacts} from './extract.mjs';
export function isPublicIP(ip){
 if(isIP(ip)===4){const [a,b]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19)||a===192&&b===2||a===198&&b===51||a===203&&b===0)}
 if(isIP(ip)===6)return /^[23][0-9a-f]{0,3}:/i.test(ip)&&!/^2001:db8:/i.test(ip);
 return false;
}
export async function validateURL(input){
 const url=new URL(/^https?:\/\//i.test(input)?input:'https://'+input);
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port&&!['80','443'].includes(url.port))throw Error('Use a public HTTP or HTTPS website on a standard port.');
 const hostname=url.hostname.replace(/^\[|\]$/g,'');
 if(hostname==='localhost'||!hostname.includes('.')&&!isIP(hostname))throw Error('Local and private addresses cannot be scanned.');
 const addresses=isIP(hostname)?[{address:hostname,family:isIP(hostname)}]:await dns.lookup(hostname,{all:true});
 if(!addresses.length||addresses.some(item=>!isPublicIP(item.address)))throw Error('Local and private addresses cannot be scanned.');
 url.hash='';return {url,address:addresses[0]};
}
export async function readPublicPage(input,redirects=0){
 if(redirects>4)throw Error('Too many redirects.');
 const {url,address}=await validateURL(input);
 const response=await new Promise((resolve,reject)=>{
  const client=url.protocol==='https:'?https:http;
  const req=client.get(url,{headers:{'user-agent':'PulseContactFinder/1.0','accept':'text/html,text/plain;q=0.9','accept-encoding':'identity'},lookup:(_host,opts,cb)=>opts.all?cb(null,[address]):cb(null,address.address,address.family)},res=>{
   let bytes=0;const chunks=[];
   res.on('data',chunk=>{bytes+=chunk.length;if(bytes>1500000){res.destroy(Error('Page exceeds the 1.5 MB scan limit.'));return}chunks.push(chunk)});
   res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString('utf8'),url:url.href}));
  });
  req.setTimeout(6500,()=>req.destroy(Error('Website took too long to respond.')));req.on('error',reject);
 });
 if(response.status>=300&&response.status<400&&response.headers.location)return readPublicPage(new URL(response.headers.location,url).href,redirects+1);
 return response;
}
export function robotsAllows(text,url){
 const groups=[];let group=null,seenRule=false;
 for(const line of text.split(/\r?\n/)){const clean=line.split('#')[0].trim(),colon=clean.indexOf(':');if(colon<0)continue;const key=clean.slice(0,colon).trim().toLowerCase(),value=clean.slice(colon+1).trim();
  if(key==='user-agent'){if(!group||seenRule){group={agents:[],rules:[]};groups.push(group);seenRule=false}group.agents.push(value.toLowerCase())}
  else if(group&&['allow','disallow'].includes(key)){seenRule=true;if(value)group.rules.push({allow:key==='allow',path:value})}
 }
 const specific=groups.filter(g=>g.agents.some(a=>a!=='*'&&'pulsecontactfinder'.includes(a)));
 const chosen=specific.length?specific:groups.filter(g=>g.agents.includes('*'));
 const target=new URL(url).pathname+new URL(url).search;let best=null;
 for(const rule of chosen.flatMap(g=>g.rules)){
  const pattern=rule.path.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\\\$$/,'$');
  try{if(new RegExp('^'+pattern).test(target)&&(!best||rule.path.length>best.path.length||rule.path.length===best.path.length&&rule.allow))best=rule}catch{}
 }
 return !best||best.allow;
}
export async function scanWebsite(input,options={},reader=readPublicPage){
 const start=Date.now();const initial=new URL(/^https?:\/\//i.test(input)?input:'https://'+input);initial.hash='';
 let contacts=[],pages=0;const warnings=[],visited=new Set(),robots=new Map();
 const queue=[initial.href];
 async function allowed(url){
  const origin=new URL(url).origin;
  if(!robots.has(origin)){
   const response=await reader(origin+'/robots.txt');
   if(response.status===401||response.status===403)throw Error('Website does not permit automated scanning.');
   if(response.status>=500||response.status===429)throw Error('Website robots policy is temporarily unavailable.');
   robots.set(origin,response.status===200?response.body:'');
  }
  return robotsAllows(robots.get(origin),url);
 }
 while(queue.length&&pages<8&&Date.now()-start<45000){
  const target=queue.shift();if(visited.has(target))continue;visited.add(target);
  try{
   if(!await allowed(target)){warnings.push('Skipped a page excluded by robots.txt.');continue}
   const res=await reader(target);
   if(res.status!==200){warnings.push(`HTTP ${res.status}: ${new URL(target).pathname}`);continue}
   if(!await allowed(res.url)){warnings.push('Redirect target is excluded by robots.txt.');continue}
   if(!/text\/(html|plain)|application\/xhtml/i.test(res.headers['content-type']||'')){warnings.push('Skipped a non-text page.');continue}
   pages++;contacts=mergeContacts(contacts,extract(res.body,{...options,source:res.url})).contacts;
   const base=new URL(res.url);
   for(const match of res.body.matchAll(/href\s*=\s*["']([^"']+)["']/gi)){
    try{const next=new URL(match[1].replace(/&amp;/g,'&'),base);next.hash='';
     if(next.origin===base.origin&&/contact|about|support|team|connect|whatsapp|اتصل|联系我们/i.test(next.pathname)&&!visited.has(next.href)&&!queue.includes(next.href)&&queue.length<16)queue.push(next.href);
    }catch{}
   }
   if(pages===1)for(const path of ['/contact','/contact-us','/about']){const next=new URL(path,base).href;if(!queue.includes(next)&&!visited.has(next))queue.push(next)}
  }catch(error){warnings.push(error.message)}
 }
 return {url:initial.href,contacts,pages,warnings:[...new Set(warnings)],limited:queue.length>0};
}
