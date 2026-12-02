const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const c=require('../pwa-v3-pruebas/core.js');
let state={terminal:crypto.randomUUID(),lastSeq:0,confirmedSeq:0,turn:null,services:['LABORATORIO']};
const rows=[], remote={ok:true,environment:'coop-v3-test',terminal:state.terminal,authorized:true,lastSeq:0,turnId:null};
c.verifyState(state,remote);
assert.throws(()=>c.verifyState(state,{...remote,terminal:crypto.randomUUID()}));
assert.throws(()=>c.verifyState(state,{...remote,lastSeq:1}));
const numbers=['000012','000012','000013'];
function op(kind,data){const result=c.build({state,kind,data,rows,uuid:crypto.randomUUID,now:()=>new Date().toISOString(),random:()=>numbers.shift()});state=result.state;rows.push(result.op);return result.op;}
const open=op('OPEN',{seller:'LUIS'});
const a=op('SALE',{amount:100,method:'EFECTIVO',service:'LABORATORIO'});
const b=op('SALE',{amount:200,method:'TRANSFERENCIA',service:'LABORATORIO',holder:'FICTICIO'});
assert.equal(a.bono,'000012');assert.equal(b.bono,'000013');assert.notEqual(a.id,b.id);
assert.equal(state.turn.total,300);assert.equal(state.turn.count,2);
assert.equal(op('CLOSE',{}).seq,4);
assert.throws(()=>c.confirm(state,a,{ok:true,id:a.id,seq:2}));
for(const row of rows){state=c.confirm(state,row,{ok:true,id:row.id,seq:row.seq});row.ack=true;}
assert.equal(state.confirmedSeq,4);
assert.throws(()=>c.verifyState(state,remote));
c.verifyState(state,{...remote,lastSeq:4});
console.log('OK: terminal, secuencia, reservas, UUID, ventas, cierre y confirmaciones.');
