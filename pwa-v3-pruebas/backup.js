(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMAT='coop-v3-test-backup-2',MAX_ROWS=50000,MAX_BYTES=32*1024*1024;
const fail=text=>{throw Error(text);};
const isDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function fingerprint(r){
 return JSON.stringify([r.id,r.seq,r.kind,r.turnId,r.at,r.kind==='SALE'?r.bono:null,r.kind==='OPEN'?[r.data.seller]:r.kind==='SALE'?[r.data.amount,r.data.method,r.data.service,r.data.titular]:[]]);
}
function inspect(state,input){
 if(!state||!UUID.test(state.terminal)||!Array.isArray(input)||input.length>MAX_ROWS||state.lastSeq!==input.length||!Number.isSafeInteger(state.confirmedSeq)||state.confirmedSeq<0||state.confirmedSeq>input.length)fail('Estado o cantidad de operaciones inválidos');
 const ids=new Set(),bonos=new Set(),rows=[];let turn=null;
 const turnAfter=[null];
 for(let i=0;i<input.length;i++){
  const r=input[i],seq=i+1;
  if(!r||r.seq!==seq||!UUID.test(r.id)||ids.has(r.id)||!UUID.test(r.turnId)||!isDate(r.at)||r.environment!=='v3-test-authorized'||!r.data||typeof r.data!=='object'||Array.isArray(r.data))fail('Operación inválida en secuencia '+seq);
  ids.add(r.id);
  const row={id:r.id,seq,kind:r.kind,turnId:r.turnId,at:r.at,environment:'v3-test-authorized',data:{}};
  if(seq<=state.confirmedSeq){if(!isDate(r.ack))fail('Confirmación faltante en '+seq);row.ack=r.ack;}
  else if(r.ack)fail('Confirmación fuera de secuencia '+seq);
  if(r.kind==='OPEN'){
   if(turn||r.id!==r.turnId||!['LUIS','JEREMIAS','GABRIEL'].includes(r.data.seller))fail('Apertura incompatible en '+seq);
   row.data={seller:r.data.seller};turn={id:r.id,seller:r.data.seller,count:0,total:0};
  }else if(r.kind==='SALE'){
   const d=r.data;
   if(!turn||r.turnId!==turn.id||typeof r.bono!=='string'||!/^\d{6}$/.test(r.bono)||bonos.has(r.bono)||!Number.isSafeInteger(d.amount)||d.amount<1||d.amount>100000000||!['EFECTIVO','TRANSFERENCIA'].includes(d.method)||typeof d.service!=='string'||!d.service.trim()||d.service.length>100||typeof d.titular!=='string'||d.titular.length>120||(d.method==='TRANSFERENCIA'?!d.titular.trim():d.titular!==''))fail('Venta incompatible en '+seq);
   bonos.add(r.bono);row.bono=r.bono;row.data={amount:d.amount,method:d.method,service:d.service,titular:d.titular};turn.count++;turn.total+=d.amount;if(!Number.isSafeInteger(turn.total))fail('Total fuera de rango');
  }else if(r.kind==='CLOSE'){
   if(!turn||r.turnId!==turn.id)fail('Cierre incompatible en '+seq);turn=null;
  }else fail('Tipo de operación inválido en '+seq);
  rows.push(row);turnAfter.push(turn?.id||null);
 }
 const t=state.turn;
 if(turn?(!t||t.id!==turn.id||t.seller!==turn.seller||t.count!==turn.count||t.total!==turn.total):t!==null)fail('El turno del respaldo no coincide con sus operaciones');
 return {state:{terminal:state.terminal,lastSeq:rows.length,confirmedSeq:state.confirmedSeq,turn},rows,turnAfter};
}
async function digest(data,cryptoImpl=root.crypto){
 return Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))),b=>b.toString(16).padStart(2,'0')).join('');
}
async function create(snapshot,cryptoImpl=root.crypto){
 const checked=inspect(snapshot.state,snapshot.rows);
 const payload={format:FORMAT,environment:'coop-v3-test',createdAt:new Date().toISOString(),state:checked.state,rows:checked.rows};
 return {...payload,checksum:await digest(payload,cryptoImpl)};
}
async function parse(text,cryptoImpl=root.crypto){
 if(typeof text!=='string'||text.length>MAX_BYTES)fail('Archivo demasiado grande');
 let b;try{b=JSON.parse(text);}catch(_){fail('JSON inválido');}
 if(!b||!['coop-v3-test-backup-1',FORMAT].includes(b.format))fail('Formato de respaldo no compatible');
 if(b.format===FORMAT){
  if(b.environment!=='coop-v3-test'||!isDate(b.createdAt)||!/^([a-f0-9]{64})$/.test(b.checksum||''))fail('Identidad del respaldo inválida');
  const {checksum,...payload}=b;if(await digest(payload,cryptoImpl)!==checksum)fail('El archivo está alterado o dañado');
 }
 return {...inspect(b.state,b.rows),legacy:b.format!==FORMAT};
}
function plan(local,backup,remote,url,services){
 const old=inspect(local.state,local.rows),next=inspect(backup.state,backup.rows);
 const empty=old.rows.length===0&&old.state.confirmedSeq===0&&old.state.turn===null;
 if(!empty&&old.state.terminal!==next.state.terminal)fail('El respaldo corresponde a otra terminal');
 if(local.state.endpoint&&local.state.endpoint!==url)fail('La terminal está vinculada a otra implementación');
 if(old.rows.length>next.rows.length)fail('El respaldo es anterior a la cola local: no se modificaron registros');
 for(let i=0;i<old.rows.length;i++)if(fingerprint(old.rows[i])!==fingerprint(next.rows[i]))fail('El respaldo entra en conflicto con la operación '+(i+1));
 if(!remote||remote.ok!==true||remote.environment!=='coop-v3-test'||remote.authorized!==true||remote.terminal!==next.state.terminal||!Number.isSafeInteger(remote.lastSeq)||remote.lastSeq<0||remote.lastSeq>next.rows.length||remote.lastSeq<Math.max(old.state.confirmedSeq,next.state.confirmedSeq))fail('Secuencia remota incompatible: requiere reconciliación');
 if((remote.turnId||null)!==next.turnAfter[remote.lastSeq])fail('El turno remoto no coincide: requiere reconciliación');
 if(!Array.isArray(services)||!services.length||services.some(s=>typeof s!=='string'||!s.trim()))fail('Catálogo remoto inválido');
 const additions=next.rows.slice(old.rows.length).map(r=>{const {ack,...original}=r;return original;});
 return {state:{...next.state,confirmedSeq:old.state.confirmedSeq,endpoint:url,services:[...new Set(services)]},additions,previousCount:old.rows.length,remoteCount:remote.lastSeq,adopted:old.state.terminal!==next.state.terminal};
}
const api={FORMAT,MAX_BYTES,inspect,fingerprint,create,parse,plan};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopBackup=api;
})(globalThis);
