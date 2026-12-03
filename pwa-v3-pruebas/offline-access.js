(function(root){
'use strict';
const TTL=8*60*60*1000,ITERATIONS=600000,MAX_FAILURES=5,VERSION=1;
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const eq=(a,b)=>{let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;};
async function derive(password,salt,cryptoImpl){
 const key=await cryptoImpl.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 return hex(new Uint8Array(await cryptoImpl.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:ITERATIONS},key,256)));
}
function validRecord(r,identity){
 return !!r&&r.version===VERSION&&r.terminal===identity.terminal&&r.endpoint===identity.endpoint&&typeof identity.endpoint==='string'&&!!identity.endpoint&&/^[a-f0-9]{32}$/.test(r.salt)&&/^[a-f0-9]{64}$/.test(r.verifier)&&Number.isSafeInteger(r.issuedAt)&&Number.isSafeInteger(r.expiresAt)&&r.expiresAt-r.issuedAt===TTL&&Number.isSafeInteger(r.lastSeen)&&r.lastSeen>=r.issuedAt&&Number.isInteger(r.failures)&&r.failures>=0&&r.failures<=MAX_FAILURES;
}
function status(r,identity,now=Date.now()){
 if(!validRecord(r,identity))return 'NOT_ENROLLED';
 if(now<r.lastSeen-60000)return 'CLOCK_CHANGED';
 if(now>=r.expiresAt)return 'EXPIRED';
 if(r.failures>=MAX_FAILURES)return 'LOCKED';
 return 'READY';
}
function renewed(r,identity,now=Date.now()){
 if(!validRecord(r,identity))return null;
 return {...r,issuedAt:now,lastSeen:now,expiresAt:now+TTL,failures:0};
}
async function create(password,identity,now=Date.now(),cryptoImpl=root.crypto){
 if(typeof password!=='string'||password.length<12||password.length>200||password.trim().length<12)throw Error('Elegí una frase local de al menos 12 caracteres');
 if(!identity.terminal||!identity.endpoint)throw Error('Terminal sin validación');
 const salt=hex(cryptoImpl.getRandomValues(new Uint8Array(16)));
 return {version:VERSION,terminal:identity.terminal,endpoint:identity.endpoint,issuedAt:now,lastSeen:now,expiresAt:now+TTL,failures:0,salt,verifier:await derive(password,salt,cryptoImpl)};
}
async function verify(r,identity,password,now=Date.now(),cryptoImpl=root.crypto){
 const code=status(r,identity,now);if(code!=='READY')return {ok:false,code,record:r};
 if(typeof password!=='string'||password.length>200)return {ok:false,code:'WRONG',record:{...r,failures:Math.min(MAX_FAILURES,r.failures+1),lastSeen:Math.max(r.lastSeen,now)}};
 const actual=await derive(password,r.salt,cryptoImpl),ok=eq(actual,r.verifier);
 const next={...r,lastSeen:Math.max(r.lastSeen,now),failures:ok?0:Math.min(MAX_FAILURES,r.failures+1)};
 return {ok,code:ok?'READY':next.failures===MAX_FAILURES?'LOCKED':'WRONG',record:next};
}
function touch(r,identity,now=Date.now()){
 if(status(r,identity,now)!=='READY')throw Error('Autorización local vencida, bloqueada o reloj cambiado');
 return {...r,lastSeen:Math.max(r.lastSeen,now)};
}
const api={TTL,create,verify,status,renewed,touch};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopOfflineAccess=api;
})(globalThis);
