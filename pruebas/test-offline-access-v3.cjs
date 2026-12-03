const assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const a=require('../pwa-v3-pruebas/offline-access.js');
(async()=>{
 const id={terminal:'terminal-a',endpoint:'https://example.test/exec'},other={...id,terminal:'terminal-b'},now=1796280000000,password='Frase local experimental 2026';
 const r=await a.create(password,id,now,webcrypto);
 assert.equal(a.status(r,id,now),'READY');
 assert.equal(a.status(r,other,now),'NOT_ENROLLED');
 assert.equal(r.expiresAt-now,a.TTL);
 assert.equal(JSON.stringify(r).includes(password),false);
 assert.equal(a.status(r,id,now+a.TTL),'EXPIRED');
 assert.equal(a.status(r,id,now-60001),'CLOCK_CHANGED');
 // Serialize and reload the grant to model closing the app/restarting the computer.
 const restored=JSON.parse(JSON.stringify(r));
 let x=await a.verify(restored,id,password,now+1000,webcrypto);
 assert.equal(x.ok,true);assert.equal(x.record.expiresAt,r.expiresAt);
 for(let i=0;i<5;i++){x=await a.verify(x.record,id,'incorrecta',now+2000+i,webcrypto);assert.equal(x.ok,false);}
 assert.equal(a.status(x.record,id,now+3000),'LOCKED');
 assert.equal((await a.verify(x.record,id,password,now+3000,webcrypto)).ok,false);
 const renewed=a.renewed(x.record,id,now+6000);
 assert.equal(a.status(renewed,id,now+6000),'READY');assert.equal(renewed.expiresAt,now+6000+a.TTL);
 assert.equal((await a.verify(renewed,id,password,now+7000,webcrypto)).ok,true);
 assert.throws(()=>a.touch(renewed,id,renewed.expiresAt));
 assert.equal(a.renewed(r,other,now),null);
 console.log('OK: reinicio simulado, expiración, vinculación, cinco intentos, reloj cambiado, renovación online y ausencia de contraseña en disco.');
})().catch(e=>{console.error(e);process.exitCode=1;});
