/* Transport-independent FIFO synchronization. No endpoint or credentials here. */
(function(root){
'use strict';
async function drain({pending,send,ack,onStatus=()=>{}}){
  let count=0;
  for(;;){
    const rows=(await pending()).slice().sort((a,b)=>a.seq-b.seq);
    if(!rows.length){onStatus('SYNCED',count);return {ok:true,count};}
    const op=rows[0];
    if(!op.id||!Number.isSafeInteger(op.seq)){onStatus('CONFLICT',count);return {ok:false,count,code:'INVALID_LOCAL'};}
    let r;
    try{r=await send(op);}catch(e){onStatus('RETRY',count);return {ok:false,count,code:'NETWORK'};}
    if(!r||r.ok!==true||r.id!==op.id||r.seq!==op.seq){
      onStatus(r?.codigo==='SIN_SESION'?'AUTH_REQUIRED':'CONFLICT',count);
      return {ok:false,count,code:r?.codigo||'INVALID_ACK'};
    }
    await ack(op.id,op.seq,r);
    count++;
  }
}
function singleFlight(fn){let running=null;return function(){if(!running)running=Promise.resolve().then(fn).finally(()=>{running=null;});return running;};}
const api={drain,singleFlight};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopSync=api;
})(globalThis);

