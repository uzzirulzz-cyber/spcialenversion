const codes = { pakistan:'92',pk:'92',india:'91',in:'91',uae:'971','united arab emirates':'971','saudi arabia':'966',ksa:'966',uk:'44','united kingdom':'44',usa:'1','united states':'1',canada:'1',bangladesh:'880',australia:'61',germany:'49',singapore:'65',malaysia:'60',qatar:'974',kuwait:'965',bahrain:'973',oman:'968',egypt:'20',indonesia:'62',nigeria:'234',brazil:'55','south africa':'27',philippines:'63'};
export function normalize(value,country='',international=false){
 let raw=String(value).trim();try{raw=decodeURIComponent(raw)}catch{return null}
 if(!/^[+\d\s().-]+$/.test(raw))return null;
 let digits=raw.replace(/\D/g,'');
 if(raw.startsWith('00'))digits=digits.slice(2);
 else if(!raw.startsWith('+')&&!international){
  const code=codes[country.toLowerCase()];
  if(!code)return null;
  if(!digits.startsWith(code))digits=code+digits.replace(/^0/,'');
 }
 return /^[1-9]\d{7,14}$/.test(digits)?'+'+digits:null;
}
export function extract(input,{country='',source='Pasted text',kind='unspecified',includePhones=false}={}){
 const decoded=String(input).replace(/&amp;|&#38;|&#x26;/gi,'&').replace(/&#43;|&#x2b;/gi,'+').replace(/&nbsp;/gi,' ').replace(/\\u0026/gi,'&').replace(/\\u002f/gi,'/').replace(/\\\//g,'/');
 const results=new Map();
 function add(value,evidence,explicit=true,international=false){
  const number=normalize(value,country,international);if(!number)return;
  const current=results.get(number);
  if(current){if(explicit)current.status='public_whatsapp';if(!current.evidence.includes(evidence))current.evidence.push(evidence);return}
  results.set(number,{number,status:explicit?'public_whatsapp':'phone_only',kind,sources:[source],evidence:[evidence.slice(0,180)],link:explicit?'https://wa.me/'+number.slice(1):null});
 }
 for(const match of decoded.matchAll(/(?:https?:\/\/)?(?:www\.)?(?:wa\.me\/[^\s"'<>]+|(?:api|web)\.whatsapp\.com\/send[^\s"'<>]*|whatsapp:\/\/send[^\s"'<>]*)/gi)){
  try{
   const url=new URL(/^(https?:|whatsapp:)/i.test(match[0])?match[0]:'https://'+match[0]);
   const value=url.hostname.replace(/^www\./,'')==='wa.me'?url.pathname.slice(1).replace(/\/$/,''):url.searchParams.get('phone');
   if(value)add(value,match[0],true,true);
  }catch{}
 }
 const visible=decoded.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ');
 for(const match of visible.matchAll(/\bwhats\s*app(?:\s+(?:business|orders?|number|no\.?))?[\s:=–-]+(\+?[0-9][0-9\s().-]{7,24})/gi))add(match[1].trim(),match[0]);
 if(includePhones){
  for(const match of decoded.matchAll(/(?:tel:)(\+?[\d\s().-]{8,24})/gi))add(match[1].trim(),'Phone link: '+match[1].trim(),false);
  for(const match of visible.matchAll(/(?:\+\d[\d ().-]{7,22}\d|\b0\d[\d ().-]{7,18}\d)/g))add(match[0].trim(),'Phone number: '+match[0].trim(),false);
 }
 return [...results.values()];
}
export function mergeContacts(existing,incoming){
 const map=new Map(existing.map(row=>[row.number,{...row,sources:[...row.sources],evidence:[...row.evidence]}]));let duplicates=0;
 for(const row of incoming){
  const old=map.get(row.number);
  if(!old){map.set(row.number,row);continue}
  duplicates++;old.sources=[...new Set([...old.sources,...row.sources])];old.evidence=[...new Set([...old.evidence,...row.evidence])];
  if(row.status==='public_whatsapp'){old.status=row.status;old.link=row.link}
  if(old.kind==='unspecified'&&row.kind!=='unspecified')old.kind=row.kind;
 }
 return {contacts:[...map.values()],duplicates};
}
