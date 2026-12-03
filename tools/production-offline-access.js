(function(root){
'use strict';
function createApi(config,cryptoImpl=root.crypto){
 const TTL=8*60*60*1000,ITERATIONS=600000,MAX_FAILURES=5,VERSION=2;
 const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
 const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const eq=(a,b)=>{let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;};
 let publicKeyPromise;
 async function derive(password,salt){
  const key=await cryptoImpl.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return hex(new Uint8Array(await cryptoImpl.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:ITERATIONS},key,256)));
 }
 async function commitment(r){return hex(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([r.salt,r.verifier])))));}
 function claims(r,identity){
  if(!r||r.version!==VERSION||r.terminal!==identity.terminal||r.endpoint!==identity.endpoint||identity.endpoint!==config.endpoint||!/^[a-f0-9]{32}$/.test(r.salt)||!/^[a-f0-9]{64}$/.test(r.verifier)||typeof r.payload!=='string'||typeof r.signature!=='string'||!Number.isSafeInteger(r.lastSeen)||!Number.isInteger(r.failures)||r.failures<0||r.failures>MAX_FAILURES)return null;
  let p;try{p=JSON.parse(r.payload);}catch(_){return null;}
  if(p.environment!=='coop-v3-prod'||p.instance!==config.instance||p.terminal!==identity.terminal||p.role!=='VENTAS'||!Number.isSafeInteger(p.issuedAt)||p.expiresAt-p.issuedAt!==TTL||r.issuedAt!==p.issuedAt||r.expiresAt!==p.expiresAt||r.lastSeen<p.issuedAt||!/^[a-f0-9]{64}$/.test(p.commitment))return null;
  return p;
 }
 function status(r,identity,now=Date.now()){
  const p=claims(r,identity);if(!p)return 'NOT_ENROLLED';
  if(now<r.lastSeen-60000)return 'CLOCK_CHANGED';if(now>=p.expiresAt)return 'EXPIRED';if(r.failures>=MAX_FAILURES)return 'LOCKED';return 'READY';
 }
 async function signed(r,identity){
  const p=claims(r,identity);if(!p||!eq(await commitment(r),p.commitment))return false;
  try{publicKeyPromise??=cryptoImpl.subtle.importKey('spki',bytes(config.publicKey),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);return await cryptoImpl.subtle.verify('RSASSA-PKCS1-v1_5',await publicKeyPromise,bytes(r.signature),new TextEncoder().encode(r.payload));}catch(_){return false;}
 }
 async function issue(r,identity,grantFn,now){
  if(typeof grantFn!=='function')throw Error('Se requiere autorización firmada online');
  const grant=await grantFn(await commitment(r));if(!grant?.ok)throw Error('No se autorizó el acceso local');
  let p;try{p=JSON.parse(grant.payload);}catch(_){throw Error('Autorización inválida');}
  const next={...r,payload:grant.payload,signature:grant.signature,issuedAt:p.issuedAt,expiresAt:p.expiresAt,lastSeen:Math.max(now,p.issuedAt),failures:0};
  if(status(next,identity,now)!=='READY'||!await signed(next,identity))throw Error('Autorización firmada inválida');
  return next;
 }
 async function renewed(r,identity,now=Date.now(),grantFn){
  if(!claims(r,identity)||!await signed(r,identity))return null;return issue(r,identity,grantFn,now);
 }
 async function create(password,identity,now=Date.now(),grantFn){
  if(typeof password!=='string'||password.trim().length<12||password.length>200)throw Error('Elegí una frase local de al menos 12 caracteres');
  if(!identity.terminal||identity.endpoint!==config.endpoint)throw Error('Terminal no vinculada');
  const salt=hex(cryptoImpl.getRandomValues(new Uint8Array(16))),verifier=await derive(password,salt);
  return issue({version:VERSION,terminal:identity.terminal,endpoint:identity.endpoint,salt,verifier},identity,grantFn,now);
 }
 async function verify(r,identity,password,now=Date.now()){
  const code=status(r,identity,now);if(code!=='READY')return {ok:false,code,record:r};
  if(!await signed(r,identity))return {ok:false,code:'NOT_ENROLLED',record:null};
  const ok=typeof password==='string'&&password.length<=200&&eq(await derive(password,r.salt),r.verifier);
  const next={...r,lastSeen:Math.max(r.lastSeen,now),failures:ok?0:Math.min(MAX_FAILURES,r.failures+1)};
  return {ok,code:ok?'READY':next.failures===MAX_FAILURES?'LOCKED':'WRONG',record:next};
 }
 function touch(r,identity,now=Date.now()){
  if(status(r,identity,now)!=='READY')throw Error('Autorización local no vigente');return {...r,lastSeen:Math.max(r.lastSeen,now)};
 }
 return {TTL,create,verify,status,renewed,touch};
}
if(typeof module==='object'&&module.exports)module.exports={createApi};else root.CoopOfflineAccess=createApi(root.CoopProdConfig);
})(globalThis);
