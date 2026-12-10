import {randomBytes,scryptSync,timingSafeEqual,createHmac} from 'node:crypto';
const defaultVerifier='e8a850667095e9eaf1b6c0b1a18c2082:29cfb6dcb23dc6abb8f3880f17d2f7f397d1e914c87f00ae81862a3da8d188e966bba7bc5b8ca19e6e20caff845cf8919caf83c258b7c15d394a05ac4427fb9d';
const verifier=process.env.APP_PIN_VERIFIER||defaultVerifier;
const sessionSecret=process.env.SESSION_SECRET|| (process.env.NODE_ENV==='production'?null:randomBytes(32).toString('hex'));
export function authReady(){return Boolean(sessionSecret&&verifier)}
export function verifyPin(pin){
 if(!/^\d{6}$/.test(String(pin)))return false;
 const [salt,expectedHex]=verifier.split(':');
 const expected=Buffer.from(expectedHex,'hex');if(!salt||expected.length!==64)return false;
 return timingSafeEqual(scryptSync(String(pin),salt,64),expected);
}
export function issueSession(){if(!sessionSecret)throw Error('Session secret is not configured.');const payload=Buffer.from(JSON.stringify({expires:Date.now()+8*60*60*1000,nonce:randomBytes(16).toString('hex')})).toString('base64url');const signature=createHmac('sha256',sessionSecret).update(payload).digest('base64url');return payload+'.'+signature}
export function validSession(cookie=''){
 if(!sessionSecret)return false;const token=cookie.split(';').map(c=>c.trim()).find(c=>c.startsWith('pulse_session='))?.slice(14);if(!token)return false;
 const [payload,signature]=token.split('.');if(!payload||!signature)return false;
 const actual=Buffer.from(signature,'base64url'),expected=createHmac('sha256',sessionSecret).update(payload).digest();if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return false;
 try{return JSON.parse(Buffer.from(payload,'base64url').toString()).expires>Date.now()}catch{return false}
}
export function sessionCookie(token,clear=false){return 'pulse_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(clear?'0':'28800')+(process.env.NODE_ENV==='production'?'; Secure':'')}
