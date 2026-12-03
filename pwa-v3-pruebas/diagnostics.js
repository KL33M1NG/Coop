(function(root){
'use strict';
const same=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<0.005;
function reports(history,stats,closures){
 if(history?.ok!==true||stats?.ok!==true||closures?.ok!==true||!Array.isArray(history.ventas)||!Array.isArray(closures.cierres))throw Error('Informes incompletos');
 const issues=[],ids=new Set(),turns=new Map();let total=0,v3=0;
 for(const row of history.ventas){
  const [id,,,turn,,amount]=row,n=Number(amount);
  if(!id||ids.has(id))issues.push('ID de venta duplicado o ausente: '+String(id||'—'));ids.add(id);
  if(!Number.isFinite(n)||n<=0||!turn){issues.push('Importe o turno inválido: '+String(id));continue;}
  total+=n;const t=turns.get(turn)||{count:0,total:0};t.count++;t.total+=n;turns.set(turn,t);
  if(row[11]||row[12]){v3++;if(typeof row[9]!=='string'||!/^\d{6}$/.test(row[9].replace(/^'/,'')))issues.push('Número V3 no conservado como seis dígitos: '+id);}
 }
 if(Number(history.cantidad)!==history.ventas.length||!same(Number(history.total),total))issues.push('Totales del historial incompatibles');
 if(Number(stats.cantidad)!==history.ventas.length||!same(Number(stats.total),total))issues.push('Totales de estadísticas incompatibles');
 for(const [key,label] of [['porDia','día'],['porMedio','medio de pago'],['porServicio','servicio'],['porVendedor','vendedor']]){
  const group=stats[key];if(!group||typeof group!=='object'||Array.isArray(group)){issues.push('Agrupación ausente: '+label);continue;}
  const values=Object.values(group),count=values.reduce((s,x)=>s+Number(x?.cantidad),0),amount=values.reduce((s,x)=>s+Number(x?.monto),0);
  if(count!==history.ventas.length||!same(amount,total))issues.push('Agrupación incompatible: '+label);
 }
 const closed=new Set();for(const row of closures.cierres){
  const id=row[0],t=turns.get(id)||{count:0,total:0};
  if(!id||closed.has(id))issues.push('Cierre duplicado o ausente: '+String(id||'—'));closed.add(id);
  if(Number(row[7])!==t.count||!same(Number(row[8]),t.total))issues.push('Cierre no coincide con sus ventas: '+id);
 }
 return {ok:issues.length===0,issues,count:history.ventas.length,total,v3,closures:closures.cierres.length};
}
function terminal(checked,remote){
 const state=checked.state;
 if(!remote||remote.ok!==true||remote.environment!=='coop-v3-test'||remote.authorized!==true||remote.terminal!==state.terminal||!Number.isSafeInteger(remote.lastSeq)||remote.lastSeq<state.confirmedSeq||remote.lastSeq>state.lastSeq)throw Error('Secuencia remota incompatible');
 if((remote.turnId||null)!==checked.turnAfter[remote.lastSeq])throw Error('Turno remoto incompatible');
 return {local:state.lastSeq,confirmed:state.confirmedSeq,remote:remote.lastSeq,pending:state.lastSeq-state.confirmedSeq,replay:remote.lastSeq-state.confirmedSeq};
}
const api={reports,terminal};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopDiagnostics=api;
})(globalThis);
