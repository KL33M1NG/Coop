/* Adapter for a separately deployed V3 TEST backend. Never connect fictitious pilot rows. */
(function(root){
'use strict';
function createTransport({url,terminal,getToken,fetchImpl=globalThis.fetch,timeoutMs=60000}){
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)||url.includes('AKfycbwGRLT16ItZ83KJ0qJWPFMwF5w6Pw39SSQ02bqhMp3HC5IIMyc-LO9K439ToG31CYjYNQ'))throw Error('URL de pruebas inválida');
 if(!/^[a-f0-9-]{36}$/i.test(terminal))throw Error('Terminal inválida');
 async function call(accion,data={}){
  const token=await getToken();if(!token)return {ok:false,codigo:'SIN_SESION'};
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{const response=await fetchImpl(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...data,accion,token}),cache:'no-store',credentials:'omit',signal:controller.signal});
   if(!response.ok)throw Error('HTTP '+response.status);
   const result=await response.json();if(!result||typeof result.ok!=='boolean')throw Error('Respuesta inválida');return result;
  }finally{clearTimeout(timer);}
 }
 async function send(row){
  if(row.environment!=='v3-test-authorized')throw Error('No enviar registros del piloto ficticio');
  const {id,seq,kind,turnId,at,bono}=row;
  const d=row.data||{};
  const data=kind==='OPEN'?{seller:d.seller}:kind==='SALE'?{amount:d.amount,method:d.method,service:d.service,titular:d.titular??d.holder??''}:{};
  return call('syncV3',{terminal,operacion:{id,seq,kind,turnId,at,bono,data}});
 }
 return {send,services:()=>call('listarServicios'),session:()=>call('sesion')};
}
const api={createTransport};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopTestTransport=api;
})(globalThis);

