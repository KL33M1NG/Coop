/* Local pilot credential verifier. Not a server authorization or a device attestation. */
(function(root){
'use strict';
const iterations=600000, ttl=8*60*60*1000;
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
async function derive(password,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations},k,256)));}
async function create(password,terminal,now=Date.now()){if(typeof password!=='string'||password.length<12||password.length>200)throw Error('Clave de prueba de 12 a 200 caracteres');if(!terminal)throw Error('Terminal inválida');const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return {version:1,terminal,role:'VENTAS',salt,verifier:await derive(password,salt),issuedAt:now,expiresAt:now+ttl};}
function valid(record,terminal,now=Date.now()){return !!record&&record.version===1&&record.role==='VENTAS'&&record.terminal===terminal&&Number.isFinite(now)&&now>=record.issuedAt&&now<record.expiresAt&&record.expiresAt-record.issuedAt===ttl&&/^[a-f0-9]{32}$/.test(record.salt)&&/^[a-f0-9]{64}$/.test(record.verifier);}
async function verify(record,password,terminal,now=Date.now()){if(!valid(record,terminal,now)||typeof password!=='string'||password.length>200)return false;const candidate=await derive(password,record.salt);let diff=0;for(let i=0;i<64;i++)diff|=candidate.charCodeAt(i)^record.verifier.charCodeAt(i);return diff===0;}
const api={create,valid,verify,ttl};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopOfflineAuth=api;
})(globalThis);
