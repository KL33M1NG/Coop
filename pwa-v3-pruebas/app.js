'use strict';
const $=id=>document.getElementById(id);
const DB='coop-v3-authorized-test-only';
const TTL=8*60*60*1000;
let db, token=null, expires=0, transport, endpoint, busy=false, active=false;
let lease=null,identity=null,localMode=false,clockHigh=0;
let adminMode=false,lockTask=null,releaseLock=null,terminalReady=null;
let testPaused=false,testRunning=false,lostSeq=null;
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const complete=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transacción cancelada'));tx.onerror=()=>reject(tx.error);});
async function transaction(mode,fn){
 const tx=db.transaction(['state','ops'],mode),done=complete(tx);
 try{const result=await fn(tx.objectStore('state'),tx.objectStore('ops'));await done;return result;}
 catch(e){try{tx.abort();}catch(_){}await done.catch(()=>{});throw e;}
}
const snapshot=()=>transaction('readonly',async(s,o)=>({state:await request(s.get('main')),rows:await request(o.getAll())}));
function usable(){const now=Date.now();return active&&now<expires&&now>=clockHigh-60000&&(!localMode||CoopOfflineAccess.status(lease,identity,now)==='READY');}
const accessText={READY:'Acceso local válido',NOT_ENROLLED:'Acceso local no habilitado',CLOCK_CHANGED:'El reloj cambió; requiere validación online',EXPIRED:'Autorización local vencida; ingresá online',LOCKED:'Acceso local bloqueado; ingresá online',WRONG:'Frase local incorrecta'};
function refreshAccessUI(){
 $('roleBadge').textContent=adminMode?'ADMIN':usable()?'VENTAS':'Acceso';
 $('accessCard').hidden=adminMode;
 if(adminMode){$('restoreArea').hidden=true;$('panel').hidden=true;return;}
 if(!db||!identity){$('login').hidden=false;$('localLogin').hidden=true;$('logout').hidden=true;$('restoreArea').hidden=true;$('localInfo').textContent='La caja está abierta en otra pestaña o el bloqueo no está disponible; el acceso ADMIN sigue disponible.';return;}
 const allowed=usable(),state=CoopOfflineAccess.status(lease,identity);
 $('login').hidden=allowed&&!!token;$('localLogin').hidden=allowed||state!=='READY';$('logout').hidden=!allowed;
 $('restoreArea').hidden=allowed;
 $('localInfo').textContent=accessText[state]+(state==='READY'?' hasta '+new Date(lease.expiresAt).toLocaleString('es-AR'):'');
 $('enrollOffline').hidden=!allowed||!token||!navigator.onLine;$('revokeOffline').hidden=!allowed||!token||!lease;
 $('leaseInfo').textContent=state==='READY'?'Vence: '+new Date(lease.expiresAt).toLocaleString('es-AR')+'. La sesión remota no se guarda.':accessText[state];
}
async function storeLease(record){
 await transaction('readwrite',async s=>{if(record)s.put(record,'offlineAccess');else s.delete('offlineAccess');});
 lease=record;
}
function showPanel(){
 active=true;$('panel').hidden=false;$('status').textContent=token?'Sesión validada online':'Acceso local · ventas en cola';refreshAccessUI();
}
function random(){const a=new Uint32Array(1);do{crypto.getRandomValues(a);}while(a[0]>=4294000000);return String(a[0]%1000000).padStart(6,'0');}
async function post(url,data){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);
 try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(data),credentials:'omit',cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json();}finally{clearTimeout(timer);}
}
function checkUrl(url){return CoopTestTransport.createTransport({url,terminal:'00000000-0000-4000-8000-000000000000',getToken:()=>null});}
async function marker(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);
 try{const r=await fetch(url,{credentials:'omit',cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('Backend no disponible');const data=await r.json();if(data.environment!=='coop-v3-test'||data.protocol!==1)throw Error('Backend no identifica el entorno V3 experimental');}finally{clearTimeout(timer);}
}
async function login(e){
 e.preventDefault();if(busy)return;busy=true;$('loginButton').disabled=true;
 const preserve=usable()&&!token;let invalidTerminal=false,temporaryToken=null,url=null;
 try{
  url=$('endpoint').value.trim();checkUrl(url);
  await marker(url);
  const result=await post(url,{accion:'login',clave:$('password').value});
  if(!result.ok||!['VENTAS','ADMIN'].includes(result.rol)||!result.token)throw Error('Acceso no válido');
  temporaryToken=result.token;
  if(result.rol==='ADMIN'){
   if(preserve||usable())throw Error('Cerrá la sesión de caja antes de ingresar como ADMIN');
   await sync();await freeTerminal();
   adminMode=true;refreshAccessUI();$('message').textContent='';
   CoopAdminView.mount($('adminHost'),{role:result.rol,endpoint:url,token:temporaryToken,post,printHost:$('reportPrint'),onClose:async()=>{adminMode=false;await ensureTerminal().catch(()=>false);refreshAccessUI();$('message').textContent='Sesión administrativa cerrada';}});
   temporaryToken=null;return;
  }
  if(!await ensureTerminal())throw Error('La caja está abierta en otra pestaña. Cerrala antes de ingresar como VENTAS.');
  const snap=await snapshot();
  if(snap.state.endpoint&&snap.state.endpoint!==url)throw Error('Esta terminal está vinculada a otra implementación. No reiniciar registros.');
  const remote=await post(url,{accion:'terminalV3Status',token:result.token,terminal:snap.state.terminal});
  try{CoopV3Core.verifyState(snap.state,remote);}catch(err){if(remote?.codigo==='TERMINAL_NO_AUTORIZADA'||remote?.ok===true)invalidTerminal=true;throw err;}
  const t=CoopTestTransport.createTransport({url,terminal:snap.state.terminal,getToken:()=>token});
  token=result.token;const catalog=await t.services();
  if(!catalog.ok||!Array.isArray(catalog.servicios)||!catalog.servicios.length||catalog.servicios.some(x=>typeof x!=='string'))throw Error('Catálogo experimental no válido');
  const now=Date.now(),nextIdentity={terminal:snap.state.terminal,endpoint:url};
  const nextLease=CoopOfflineAccess.renewed(lease,nextIdentity,now);
  await transaction('readwrite',async(s)=>{const current=await request(s.get('main'));if(current.lastSeq!==snap.state.lastSeq)throw Error('Estado local cambió');s.put({...current,endpoint:url,services:[...new Set(catalog.servicios)]},'main');if(nextLease)s.put(nextLease,'offlineAccess');});
  endpoint=url;identity=nextIdentity;lease=nextLease;transport=t;expires=now+TTL;clockHigh=now;localMode=false;temporaryToken=null;showPanel();
  await render();await sync();
 }catch(err){token=null;transport=null;adminMode=false;if(invalidTerminal){await storeLease(null);active=false;}else if(!preserve)active=false;if(!active){$('panel').hidden=true;$('ticket').hidden=true;$('ticket').replaceChildren();$('rows').replaceChildren();}refreshAccessUI();$('message').textContent=err.name==='AbortError'?'La API tardó demasiado. Reintentá sin borrar los datos locales.':err.message;}
 finally{$('password').value='';if(temporaryToken)try{await post(url,{accion:'logout',token:temporaryToken});}catch(_){}busy=false;$('loginButton').disabled=false;}
}
async function apply(kind,data={}){
 if(!usable())throw Error('Sesión local vencida; ingresá online');
 return transaction('readwrite',async(s,o)=>{
  if(!usable())throw Error('Acceso vencido');const state=await request(s.get('main')),rows=await request(o.getAll());
  const now=Date.now();clockHigh=Math.max(clockHigh,now);
  if(localMode||CoopOfflineAccess.status(lease,identity,now)==='READY'){lease=CoopOfflineAccess.touch(await request(s.get('offlineAccess')),identity,now);s.put(lease,'offlineAccess');}
  const next=CoopV3Core.build({state,kind,data,rows,uuid:()=>crypto.randomUUID(),now:()=>new Date().toISOString(),random});
  o.add(next.op);s.put(next.state,'main');return next.op;
 });
}
async function ack(id,seq,receipt){
 await transaction('readwrite',async(s,o)=>{const row=await request(o.get(seq)),state=await request(s.get('main'));if(row?.id!==id)throw Error('UUID incorrecto');const next=CoopV3Core.confirm(state,row,receipt);o.put({...row,ack:new Date().toISOString()});s.put(next,'main');});
}
const sync=CoopSync.singleFlight(async()=>{
 if(!usable()||!navigator.onLine||!token||!transport||testPaused)return;
 try{const r=await CoopSync.drain({pending:async()=>usable()&&!testPaused?(await snapshot()).rows.filter(x=>!x.ack):[],send:async(row)=>{
   if(!usable()||testPaused)return {ok:false,codigo:'SIN_SESION'};
   const receipt=await transport.send(row);
   if(receipt?.ok&&row.seq===lostSeq){lostSeq=null;throw Error('Respuesta perdida simulada después de guardar');}
   return receipt;
 },ack,onStatus:status=>{$('syncInfo').textContent=status;}});
 if(r.code==='SIN_SESION'){token=null;$('syncInfo').textContent='Sesión remota vencida. Ingresá online nuevamente; la cola se conserva.';}
 else if(r.code==='TERMINAL_NO_AUTORIZADA'||r.code==='ENTORNO_NO_AUTORIZADO'){await storeLease(null);active=false;await logout();$('message').textContent='Terminal desautorizada. Cola conservada; requiere revisión.';}
 else if(!r.ok)$('syncInfo').textContent='Pendientes conservados: '+r.code;
 return r;
 }catch(e){$('syncInfo').textContent='Sincronización detenida: '+e.message;}finally{await render();}
});
async function render(){
 if(!usable())return;const {state,rows}=await snapshot();if(!usable())return;
 const turn=state.turn,sales=rows.filter(x=>x.kind==='SALE');
 $('status').textContent=token?(navigator.onLine?'Conexión disponible':'Sin conexión · guardado local'):'Acceso local · reingresá online para sincronizar';
 refreshAccessUI();
 $('pending').textContent=sales.filter(x=>!x.ack).length;$('ops').textContent=rows.filter(x=>!x.ack).length;$('confirmed').textContent=sales.filter(x=>x.ack).length;
 $('turn').textContent=turn?turn.seller+' · '+turn.count+' bonos · $'+turn.total:'Sin turno activo';$('open').hidden=!!turn;$('sale').hidden=!turn;$('close').hidden=!turn;
 if([...$('service').options].map(x=>x.value).join('|')!==state.services.join('|'))$('service').replaceChildren(...state.services.map(x=>new Option(x,x)));
 $('rows').replaceChildren(...rows.slice(-20).reverse().map(x=>{const li=document.createElement('li');li.textContent=x.seq+' · '+x.kind+(x.bono?' · '+x.bono:'')+' · '+(x.ack?'Confirmado':'Pendiente');return li;}));
 const last=sales.at(-1);$('print').hidden=!last;$('ticket').hidden=!last;if(last)CoopTicket.render($('ticket'),last);else $('ticket').replaceChildren();
 const close=rows.filter(x=>x.kind==='CLOSE').at(-1),summary=close&&CoopReports.turnSummary(rows,close.turnId);
 $('closurePanel').hidden=!summary;if(summary)$('closureSummary').textContent=summaryText(summary);
 $('addService').querySelector('button').disabled=!navigator.onLine||!token;
}
function summaryText(s){
 return ['COOPERADORA HISJB · RESUMEN DE TURNO EXPERIMENTAL','SIN VALOR CONTABLE',s.confirmed?'CONFIRMADO EN SERVIDOR':'CIERRE LOCAL · PENDIENTE DE SINCRONIZACIÓN','Turno: '+s.turnId,'Vendedor: '+s.seller,'Inicio: '+new Date(s.opened).toLocaleString('es-AR'),'Cierre: '+new Date(s.closed).toLocaleString('es-AR'),'Bonos: '+s.count+' · Total: $'+s.total,'Por servicio:',...Object.entries(s.byService).map(([k,v])=>k+' · '+v.count+' bonos · $'+v.total),'Por medio de pago:',...Object.entries(s.byMethod).map(([k,v])=>k+' · '+v.count+' bonos · $'+v.total)].join('\n');
}
async function run(fn){if(busy||!usable())return;busy=true;try{await fn();await render();$('message').textContent='Guardado local';void sync();}catch(e){$('message').textContent=e.message;}finally{busy=false;}}
async function logout(){
 if(testRunning&&usable())return;
 const oldToken=token,oldEndpoint=endpoint;active=false;token=null;transport=null;expires=0;localMode=false;$('panel').hidden=true;$('ticket').hidden=true;$('ticket').textContent='';$('reportPrint').hidden=true;$('reportPrint').textContent='';$('closureSummary').textContent='';$('rows').replaceChildren();$('status').textContent='Sesión cerrada; cola conservada';refreshAccessUI();
 if(oldToken&&navigator.onLine){try{await post(oldEndpoint,{accion:'logout',token:oldToken});}catch(_){}}
}
$('login').onsubmit=login;$('logout').onclick=logout;$('sync').onclick=sync;
$('localLogin').onsubmit=async e=>{
 e.preventDefault();if(busy||usable()||!identity)return;busy=true;const button=e.currentTarget.querySelector('button');button.disabled=true;
 try{const now=Date.now(),result=await CoopOfflineAccess.verify(lease,identity,$('localPassword').value,now);if(result.record)await storeLease(result.record);if(!result.ok)throw Error(accessText[result.code]||'Acceso local no válido');expires=lease.expiresAt;clockHigh=now;localMode=true;endpoint=identity.endpoint;token=null;transport=null;showPanel();await render();$('syncInfo').textContent='Cola conservada. Reingresá online cuando vuelva la conexión.';}
 catch(err){$('message').textContent=err.message;}finally{$('localPassword').value='';button.disabled=false;busy=false;refreshAccessUI();}
};
$('enrollOffline').onsubmit=async e=>{
 e.preventDefault();if(busy||!usable()||!token||!navigator.onLine)return;busy=true;const button=e.currentTarget.querySelector('button');button.disabled=true;
 try{const password=$('enrollPassword').value;if(password!==$('enrollConfirm').value)throw Error('Las frases no coinciden');
  const confirmedToken=token,snap=await snapshot();const remote=await post(endpoint,{accion:'terminalV3Status',token:confirmedToken,terminal:snap.state.terminal});CoopV3Core.verifyState(snap.state,remote);
  if(token!==confirmedToken||!usable())throw Error('Sesión remota cambió');const now=Date.now(),record=await CoopOfflineAccess.create(password,identity,now);
  if(token!==confirmedToken||!usable())throw Error('Sesión remota cambió');await storeLease(record);expires=record.expiresAt;clockHigh=now;$('message').textContent='Acceso local habilitado durante ocho horas.';
 }catch(err){$('message').textContent=err.message;}finally{$('enrollPassword').value='';$('enrollConfirm').value='';button.disabled=false;busy=false;refreshAccessUI();}
};
$('revokeOffline').onclick=async()=>{if(busy||!token||!usable()||!confirm('Deshabilitar el acceso local de emergencia? Las ventas se conservan.'))return;busy=true;try{await storeLease(null);$('message').textContent='Acceso local deshabilitado.';}finally{busy=false;refreshAccessUI();}};
async function selfTest(){
 if(busy||!usable()||!token||!navigator.onLine)return;
 if(!confirm('Crear dos bonos ficticios ($101 y $202) en la planilla experimental y cerrar el turno de prueba?'))return;
 busy=true;testRunning=true;$('selftest').disabled=true;$('logout').disabled=true;
 const lines=[],log=t=>{lines.push(t);$('testResult').textContent=lines.join('\n');};
 try{
  await sync();
  const before=await snapshot();
  if(before.state.turn||before.rows.some(x=>!x.ack))throw Error('Debe haber un turno cerrado y ninguna operación pendiente');
  const service=before.state.services[0];if(!service)throw Error('Catálogo vacío');
  testPaused=true;log('1. Transporte en pausa; guardando cuatro operaciones localmente.');
  const open=await apply('OPEN',{seller:'LUIS'});
  const a=await apply('SALE',{amount:101,method:'EFECTIVO',service});
  const b=await apply('SALE',{amount:202,method:'TRANSFERENCIA',service,holder:'PRUEBA V3 - SIN VALOR'});
  const close=await apply('CLOSE');
  const queued=await snapshot(),newRows=queued.rows.filter(x=>x.seq>before.state.lastSeq);
  if(newRows.length!==4||newRows.some(x=>x.ack)||queued.state.turn||a.id===b.id||a.bono===b.bono||!/^\d{6}$/.test(a.bono)||!/^\d{6}$/.test(b.bono))throw Error('Cola local no válida');
  log('2. Cola persistente: 4 operaciones, 2 bonos distintos. UUID '+a.id+' / '+b.id);
  await render();
  lostSeq=a.seq;testPaused=false;
  const first=await sync();if(first?.code!=='NETWORK'||lostSeq!==null)throw Error('No se pudo simular pérdida de respuesta');
  log('3. El backend respondió a la primera venta; se simuló la pérdida de su respuesta.');
  const second=await sync();if(!second?.ok)throw Error('Reintento no confirmado: '+(second?.code||'sin respuesta'));
  const after=await snapshot(),confirmed=after.rows.filter(x=>x.seq>before.state.lastSeq);
  if(confirmed.length!==4||confirmed.some(x=>!x.ack)||after.state.confirmedSeq!==close.seq||after.state.turn)throw Error('Confirmación local incompleta');
  // Verify remote replay using the same immutable operation and UUID.
  const retry=await transport.send(a);
  if(!retry?.ok||retry.id!==a.id||retry.seq!==a.seq)throw Error('Reintento del UUID no confirmado');
  const remote=await post(endpoint,{accion:'terminalV3Status',token,terminal:after.state.terminal});
  CoopV3Core.verifyState(after.state,remote);
  log('4. Cuatro operaciones confirmadas, turno cerrado, reenvío UUID confirmado.');
  log('RESULTADO: OK · verificar dos filas y total $303 en Sheets.');
  log('Turno: '+open.turnId+' · Bonos: '+a.bono+' / '+b.bono+' · Secuencia: '+open.seq+'–'+close.seq);
 }catch(e){log('DETENIDO: '+e.message+'. No borrar los registros; conservar cola y revisar.');}
 finally{testPaused=false;lostSeq=null;testRunning=false;busy=false;$('selftest').disabled=false;$('logout').disabled=false;await render();}
}
$('selftest').onclick=selfTest;
$('checkTerminal').onclick=async()=>{
 if(busy||!usable())return;busy=true;$('checkTerminal').disabled=true;
 const output=$('checkTerminalResult');
 try{
  const snap=await snapshot(),checked=CoopBackup.inspect(snap.state,snap.rows);
  const local='Cola local válida: '+checked.state.lastSeq+' operaciones; confirmadas '+checked.state.confirmedSeq+'.';
  if(!token||!navigator.onLine){output.textContent=local+'\nSin sesión remota: falta comprobar el servidor.';return;}
  const remote=await post(endpoint,{accion:'terminalV3Status',token,terminal:snap.state.terminal});
  if(!usable())return;
  const d=CoopDiagnostics.terminal(checked,remote);
  output.textContent=[local,'Servidor: '+d.remote+' operaciones; pendientes locales: '+d.pending+'.',d.replay?'Reintentos idempotentes por confirmar: '+d.replay+'.':'Sin confirmaciones perdidas conocidas.',d.pending?'Cola conservada. Falta finalizar sincronización.':'RESULTADO: OK · caja y servidor reconciliados.'].join('\n');
 }catch(err){output.textContent='REVISAR: '+err.message+'. No borrar la cola.';}
 finally{busy=false;$('checkTerminal').disabled=false;}
};
$('open').onsubmit=e=>{e.preventDefault();run(()=>apply('OPEN',{seller:$('seller').value}));};
$('sale').onsubmit=e=>{e.preventDefault();run(async()=>{await apply('SALE',{amount:Number($('amount').value),method:$('method').value,service:$('service').value,holder:$('holder').value});$('amount').value='';$('holder').value='';$('method').value='EFECTIVO';$('method').onchange();if($('autoPrint').checked){await render();if(usable())CoopTicket.print($('ticket'));}$('amount').focus();});};
$('close').onclick=()=>{if(confirm('Cerrar turno experimental?'))run(()=>apply('CLOSE'));};
$('method').onchange=()=>{$('holderLabel').hidden=$('method').value!=='TRANSFERENCIA';$('holder').required=!$('holderLabel').hidden;};
$('print').onclick=()=>{if(usable())CoopTicket.print($('ticket'));};
$('printClosure').onclick=()=>{if(!usable())return;$('reportPrint').textContent=$('closureSummary').textContent;$('reportPrint').classList.add('summary-report');$('reportPrint').hidden=false;document.body.classList.add('closure-print');window.print();};
window.addEventListener('afterprint',()=>{CoopTicket.clearPrint(document);document.body.classList.remove('closure-print');$('reportPrint').hidden=true;$('reportPrint').textContent='';});
$('autoPrint').checked=localStorage.getItem('coop-v3-test-autoprint')==='true';
$('autoPrint').onchange=()=>localStorage.setItem('coop-v3-test-autoprint',String($('autoPrint').checked));
$('addService').onsubmit=e=>{
 e.preventDefault();run(async()=>{
  if(!navigator.onLine||!token)throw Error('Agregar servicios requiere sesión online');
  const name=$('newService').value.trim().toUpperCase();if(!name||name.length>100||/^[=+@-]/.test(name))throw Error('Nombre inválido');
  const r=await post(endpoint,{accion:'agregarServicio',servicio:name,token});if(!r.ok)throw Error(r.error||r.codigo||'Servicio no agregado');
  const next=await transport.services();if(!next.ok||!Array.isArray(next.servicios)||!next.servicios.length||next.servicios.some(x=>typeof x!=='string'))throw Error('No se pudo actualizar el catálogo');
  await transaction('readwrite',async s=>{const state=await request(s.get('main'));s.put({...state,services:[...new Set(next.servicios)]},'main');});
  $('newService').value='';
 });
};
$('persist').onclick=async()=>{$('message').textContent=await navigator.storage?.persist?.()?'Persistencia concedida':'Persistencia no concedida';};
$('backup').onclick=async()=>{
 if(busy||!usable())return;busy=true;
 try{const backup=await CoopBackup.create(await snapshot()),blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='coop-v3-test-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('message').textContent='Respaldo exportado. Contiene ventas; guardalo en una ubicación privada.';}catch(e){$('message').textContent=e.message;}finally{busy=false;}
};
$('restoreForm').onsubmit=async e=>{
 e.preventDefault();if(!db||busy||usable())return;busy=true;$('restoreButton').disabled=true;let temporaryToken=null,url=null;
 const info=t=>$('restoreInfo').textContent=t;
 try{
  if(!navigator.onLine)throw Error('La recuperación requiere conexión');
  const file=$('restoreFile').files[0];if(!file||file.size>CoopBackup.MAX_BYTES)throw Error('Respaldo ausente o demasiado grande');
  const backup=await CoopBackup.parse(await file.text()),before=await snapshot();
  url=$('restoreEndpoint').value.trim();checkUrl(url);
  if(before.state.endpoint&&before.state.endpoint!==url)throw Error('No cambiar el backend de esta terminal');
  info('Validando '+backup.rows.length+' operaciones y terminal '+backup.state.terminal+'…');
  await marker(url);
  const r=await post(url,{accion:'login',clave:$('restorePassword').value});
  if(!r.ok||r.rol!=='VENTAS'||!r.token)throw Error('Se requiere sesión VENTAS experimental');temporaryToken=r.token;
  const remote=await post(url,{accion:'terminalV3Status',token:temporaryToken,terminal:backup.state.terminal});
  const t=CoopTestTransport.createTransport({url,terminal:backup.state.terminal,getToken:()=>temporaryToken}),catalog=await t.services();
  if(!catalog.ok)throw Error('Catálogo no disponible');
  const plan=CoopBackup.plan(before,backup,remote,url,catalog.servicios);
  if(!plan.additions.length&&!plan.adopted){info('El respaldo coincide con la cola actual. No se modificó ningún registro.');return;}
  if(!confirm('Recuperar '+plan.additions.length+' operaciones conservando las '+plan.previousCount+' existentes? Las recuperadas se verificarán al sincronizar. No se importará acceso offline.')){info('Cancelado; sin cambios.');return;}
  await transaction('readwrite',async(s,o)=>{
   const current=await request(s.get('main'));
   if(current.terminal!==before.state.terminal||current.lastSeq!==before.state.lastSeq||current.confirmedSeq!==before.state.confirmedSeq)throw Error('La cola cambió; reintentá');
   // No clear(), put() or overwrite of existing operations. IDB aborts on a duplicate key.
   for(const row of plan.additions)o.add(row);
   s.put(plan.state,'main');s.delete('offlineAccess');
  });
  identity={terminal:plan.state.terminal,endpoint:url};lease=null;endpoint=url;
  $('terminal').textContent=identity.terminal;$('endpoint').value=url;$('endpoint').readOnly=true;$('restoreEndpoint').value=url;$('restoreEndpoint').readOnly=true;$('restoreFile').value='';
  info('Recuperación local completada: '+plan.additions.length+' operaciones incorporadas sin modificar las existentes. Ingresá online para comprobar y sincronizar la cola.');
 }catch(err){info('Recuperación detenida: '+err.message+'. No borres datos.');}
 finally{$('restorePassword').value='';if(temporaryToken)try{await post(url,{accion:'logout',token:temporaryToken});}catch(_){}busy=false;$('restoreButton').disabled=false;refreshAccessUI();}
};
window.addEventListener('online',()=>{refreshAccessUI();void render();void sync();});window.addEventListener('offline',()=>{refreshAccessUI();void render();});
setInterval(async()=>{if(active&&!usable()){await logout();return;}if(usable()){const now=Date.now();clockHigh=Math.max(clockHigh,now);if(!busy&&CoopOfflineAccess.status(lease,identity,now)==='READY'){try{await storeLease(CoopOfflineAccess.touch(lease,identity,now));}catch(_){if(localMode){await logout();return;}}}void sync();}},30000);
async function ensureTerminal(){
 if(terminalReady)return terminalReady;
 if(db&&releaseLock)return true;
 if(!navigator.locks)return false;
 let resolveReady,rejectReady;
 terminalReady=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
 lockTask=navigator.locks.request(DB,{ifAvailable:true},async lock=>{
  if(!lock){resolveReady(false);return;}
  const hold=new Promise(resolve=>{releaseLock=resolve;});
  try{
  const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore('state');r.result.createObjectStore('ops',{keyPath:'seq'});};db=await request(r);
  await transaction('readwrite',async(s)=>{if(!await request(s.get('main')))s.put({terminal:crypto.randomUUID(),lastSeq:0,confirmedSeq:0,turn:null,services:[]},'main');});
  const {state}=await snapshot();identity={terminal:state.terminal,endpoint:state.endpoint||''};lease=await transaction('readonly',s=>request(s.get('offlineAccess')));$('terminal').textContent=state.terminal;$('endpoint').value=state.endpoint||'';$('endpoint').readOnly=!!state.endpoint;$('restoreEndpoint').value=state.endpoint||'';$('restoreEndpoint').readOnly=!!state.endpoint;$('restoreButton').disabled=false;$('loginButton').disabled=false;refreshAccessUI();
  $('status').textContent='Requiere validación online de terminal experimental';resolveReady(true);
  await hold;
  }catch(err){rejectReady(err);}
  finally{db?.close();db=null;releaseLock=null;identity=null;lease=null;}
 }).catch(rejectReady);
 try{return await terminalReady;}finally{terminalReady=null;}
}
async function freeTerminal(){if(releaseLock){releaseLock();await lockTask;}}
async function init(){
 const theme=$('themeToggle');
 const applyTheme=dark=>{document.body.classList.toggle('dark',dark);theme.textContent=dark?'Modo claro':'Modo oscuro';theme.setAttribute('aria-pressed',String(dark));};
 try{applyTheme(localStorage.getItem('coop-v3-theme')==='dark');theme.onclick=()=>{const dark=!document.body.classList.contains('dark');applyTheme(dark);localStorage.setItem('coop-v3-theme',dark?'dark':'light');};}catch(_){}
 const available=await ensureTerminal().catch(()=>false);
 if(!available){$('terminal').textContent='Caja en uso o bloqueo no disponible';$('status').textContent='Acceso administrativo disponible';}
 $('loginButton').disabled=false;refreshAccessUI();
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>{$('message').textContent='No se pudo preparar la interfaz offline: '+e.message;});
}
init().catch(e=>{$('status').textContent=e.message;});
