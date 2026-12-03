const assert=require('node:assert/strict');
const {turnSummary,historyRows,closureRows}=require('../pwa-v3-pruebas/reports.js');
const rows=[
 {kind:'OPEN',turnId:'t',at:'2026-12-03T09:00:00Z',data:{seller:'LUIS'},ack:true},
 {kind:'SALE',turnId:'t',data:{amount:101,service:'Laboratorio',method:'EFECTIVO'},ack:true},
 {kind:'SALE',turnId:'t',data:{amount:202,service:'Laboratorio',method:'TRANSFERENCIA'}},
 {kind:'CLOSE',turnId:'t',at:'2026-12-03T09:01:00Z',ack:true},
 {kind:'OPEN',turnId:'other',data:{seller:'GABRIEL'},ack:true}
];
let s=turnSummary(rows,'t');assert.equal(s.count,2);assert.equal(s.total,303);assert.equal(s.byService.Laboratorio.total,303);assert.equal(s.byMethod.TRANSFERENCIA.total,202);assert.equal(s.confirmed,false);assert.equal(turnSummary(rows,'other'),null);
rows[2].ack=true;assert.equal(turnSummary(rows,'t').confirmed,true);
assert.deepEqual(historyRows([['V-id','03/12','09:00','T-id','LUIS',101,'EFECTIVO','','Lab','000012']])[0],['000012','03/12','09:00','LUIS',101,'EFECTIVO','Lab','V-id']);
assert.deepEqual(closureRows([['T-id','LUIS','03/12','09:00','03/12','09:05','CERRADO',2,303]])[0],['T-id','LUIS','03/12 09:00','03/12 09:05',2,303]);
console.log('OK: resumen local, confirmación, historial con seis dígitos, cierres y separación de turnos.');
