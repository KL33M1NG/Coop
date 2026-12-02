const assert=require('node:assert/strict');
const {createTransport}=require('../pwa-piloto/transport-test.js');
const {drain}=require('../pwa-piloto/sync.js');
const url='https://script.google.com/macros/s/TEST_ONLY/exec',terminal='12345678-1234-1234-1234-123456789012';
const row={id:'11111111-1111-4111-8111-111111111111',seq:1,kind:'SALE',turnId:'22222222-2222-4222-8222-222222222222',at:'2026-12-02T22:00:00.000Z',bono:'000012',data:{amount:2000,method:'TRANSFERENCIA',service:'TEST',holder:'FICTICIO'},environment:'v3-test-authorized'};
(async()=>{
 let token='test-token',requests=[],server=new Map(),lost=true,confirmed=[];
 const transport=createTransport({url,terminal,getToken:async()=>token,fetchImpl:async(u,opts)=>{
  assert.equal(u,url);assert.equal(opts.credentials,'omit');const body=JSON.parse(opts.body);requests.push(body);
  assert.equal(body.token,token);assert.equal(body.terminal,terminal);
  const op=body.operacion;assert.equal(op.bono,'000012');assert.equal(op.at,row.at);assert.equal(op.data.titular,'FICTICIO');
  if(server.has(op.id))assert.deepEqual(server.get(op.id),op);else server.set(op.id,op);
  if(lost){lost=false;throw Error('respuesta perdida');}
  return {ok:true,json:async()=>({ok:true,id:op.id,seq:op.seq})};
 }});
 const args={pending:async()=>confirmed.length?[]:[row],send:transport.send,ack:async(id)=>confirmed.push(id)};
 assert.equal((await drain(args)).code,'NETWORK');assert.equal(confirmed.length,0);
 assert.equal((await drain(args)).ok,true);assert.equal(server.size,1);assert.equal(confirmed.length,1);
 assert.deepEqual(requests[0],requests[1]);
 await assert.rejects(()=>transport.send({...row,environment:undefined}),/piloto ficticio/);
 token='';assert.equal((await transport.send(row)).codigo,'SIN_SESION');assert.equal(requests.length,2);
 assert.throws(()=>createTransport({url:'https://script.google.com/macros/s/AKfycbwGRLT16ItZ83KJ0qJWPFMwF5w6Pw39SSQ02bqhMp3HC5IIMyc-LO9K439ToG31CYjYNQ/exec',terminal,getToken:()=>token}),/pruebas/);
 console.log('OK: transporte, ceros iniciales, fecha original, respuesta perdida, sesion vencida y aislamiento de produccion.');
})().catch(e=>{console.error(e);process.exitCode=1;});
