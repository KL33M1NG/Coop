(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function verifyState(local,remote){
  if(!remote||remote.ok!==true||remote.environment!=='coop-v3-test'||remote.terminal!==local.terminal||remote.authorized!==true)throw Error('Terminal experimental no autorizada');
  if(!Number.isSafeInteger(remote.lastSeq)||remote.lastSeq<0||remote.lastSeq>local.lastSeq||remote.lastSeq<local.confirmedSeq)throw Error('Secuencia incompatible; requiere reconciliación');
  if(remote.lastSeq===local.lastSeq&&(remote.turnId||null)!==(local.turn?.id||null))throw Error('Turno incompatible; requiere reconciliación');
}
function reserve(used,random){
  if(used.size>=1000000)throw Error('Numeración local agotada');
  for(let i=0;i<128;i++){const n=random();if(/^\d{6}$/.test(n)&&!used.has(n))return n;}
  throw Error('No se pudo reservar número');
}
function build({state,kind,data,rows,uuid,now,random}){
  const id=uuid();if(!UUID.test(id))throw Error('UUID inválido');
  if(!Number.isSafeInteger(state.lastSeq)||state.lastSeq<0||state.lastSeq>=Number.MAX_SAFE_INTEGER)throw Error('Secuencia inválida');
  const op={id,seq:state.lastSeq+1,kind,at:now(),environment:'v3-test-authorized',data:{}};
  let turn=state.turn?{...state.turn}:null;
  if(kind==='OPEN'){
    if(turn||!['LUIS','JEREMIAS','GABRIEL'].includes(data.seller))throw Error('Apertura inválida');
    op.turnId=id;op.data={seller:data.seller};turn={id,seller:data.seller,count:0,total:0};
  }else if(kind==='SALE'){
    if(!turn||!Number.isSafeInteger(data.amount)||data.amount<1||data.amount>100000000||!['EFECTIVO','TRANSFERENCIA'].includes(data.method)||!state.services.includes(data.service))throw Error('Venta inválida');
    const titular=String(data.holder||'').trim();if(data.method==='TRANSFERENCIA'&&(!titular||titular.length>120))throw Error('Titular inválido');
    op.turnId=turn.id;op.bono=reserve(new Set(rows.filter(r=>r.kind==='SALE').map(r=>r.bono)),random);
    op.data={amount:data.amount,method:data.method,service:data.service,titular:data.method==='TRANSFERENCIA'?titular:''};
    turn.count++;turn.total+=data.amount;
  }else if(kind==='CLOSE'){
    if(!turn)throw Error('No hay turno activo');op.turnId=turn.id;turn=null;
  }else throw Error('Operación inválida');
  return {op,state:{...state,lastSeq:op.seq,turn}};
}
function confirm(state,row,receipt){
  if(!row||row.ack||row.seq!==state.confirmedSeq+1||receipt?.ok!==true||receipt.id!==row.id||receipt.seq!==row.seq)throw Error('Confirmación incompatible');
  return {...state,confirmedSeq:row.seq};
}
const api={verifyState,build,confirm,reserve};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopV3Core=api;
})(globalThis);
