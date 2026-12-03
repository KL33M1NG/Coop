(function(root){
'use strict';
function turnSummary(rows,turnId){
 const relevant=rows.filter(r=>r.turnId===turnId),open=relevant.find(r=>r.kind==='OPEN'),close=relevant.find(r=>r.kind==='CLOSE');
 if(!open||!close)return null;
 const sales=relevant.filter(r=>r.kind==='SALE'),byService=Object.create(null),byMethod=Object.create(null);
 for(const r of sales){for(const [map,key] of [[byService,r.data.service],[byMethod,r.data.method]]){const v=map[key]||(map[key]={count:0,total:0});v.count++;v.total+=r.data.amount;}}
 return {turnId,seller:open.data.seller,opened:open.at,closed:close.at,count:sales.length,total:sales.reduce((n,r)=>n+r.data.amount,0),byService,byMethod,confirmed:relevant.every(r=>!!r.ack)};
}
function historyRows(data){
 if(!Array.isArray(data))throw Error('Historial inválido');
 return data.map(v=>[String(v[9]??'').replace(/^'/,''),v[1],v[2],v[4],v[5],v[6],v[8],v[0]]);
}
function closureRows(data){
 if(!Array.isArray(data))throw Error('Cierres inválidos');
 return data.map(v=>[v[0],v[1],v[2]+' '+v[3],v[4]+' '+v[5],v[7],v[8]]);
}
const api={turnSummary,historyRows,closureRows};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopReports=api;
})(globalThis);
