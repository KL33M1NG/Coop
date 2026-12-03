(function(root){
'use strict';
const actions=Object.freeze({history:'obtenerHistorial',stats:'obtenerEstadisticas',closures:'obtenerCierres'});
function actionFor(view){if(!Object.hasOwn(actions,view))throw Error('Informe no disponible');return actions[view];}
function mount(host,{role,endpoint,token,post,onClose,printHost}){
 if(role!=='ADMIN'||!token)throw Error('Se requiere sesión ADMIN');
 const doc=host.ownerDocument,win=doc.defaultView;
 host.innerHTML='<section><h2>Administración · consultas confirmadas</h2><p>Información del servidor. Las ventas pendientes no se incluyen.</p><div class="actions"><button data-view="history">Historial</button><button data-view="stats">Ingresos y estadísticas</button><button data-view="closures">Cierres</button><button data-role="logout" class="secondary">Cerrar sesión</button></div><label>Período<select data-role="period"><option value="dia">Hoy</option><option value="semana">Últimos 7 días</option><option value="mes">Mes</option><option value="anio">Año</option><option value="todo">Todos</option></select></label><button data-role="refresh">Actualizar</button><button data-role="export" class="secondary" disabled>Imprimir / guardar PDF</button><button data-role="diagnostic" class="secondary">Verificar informes</button><pre data-role="diagnosticResult" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre><p data-role="message" role="status"></p></section><section data-role="report" aria-live="polite"></section>';
 const $=name=>host.querySelector('[data-role="'+name+'"]'),message=t=>$('message').textContent=t;
 let view='history',busy=false,closed=false,generation=0;
 const expires=Date.now()+6*60*60*1000,valid=()=>!closed&&Date.now()<expires;
 function el(tag,text){const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;}
 function table(headers,rows){
  const wrap=el('div');wrap.className='table-wrap';const t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
  for(const h of headers)tr.append(el('th',h));head.append(tr);
  for(const row of rows){const x=el('tr');for(const value of row)x.append(el('td',String(value??'')));body.append(x);}
  t.append(head,body);wrap.append(t);return wrap;
 }
 function metrics(title,data,chart=false){
  const div=el('div');div.className='report-section';div.append(el('h3',title));const entries=Object.entries(data||{});
  if(chart){const max=Math.max(1,...entries.map(([,v])=>Number(v.monto)||0));for(const [name,v] of entries){const row=el('div'),bar=el('div');row.className='chart-row';bar.className='chart-bar';bar.style.width=Math.max(0,Math.min(100,Number(v.monto)/max*100))+'%';row.append(el('span',name+' · $'+v.monto),bar);div.append(row);}}
  div.append(table(['Concepto','Bonos','Monto'],entries.map(([k,v])=>[k,v.cantidad,'$'+v.monto])));return div;
 }
 function render(data,selected,period){
  const report=$('report');report.replaceChildren(el('h2',({history:'Historial de ventas',stats:'Ingresos y estadísticas',closures:'Cierres de turno'})[selected]),el('p','Período: '+period+' · SOLO PRUEBAS'));
  if(selected==='history')report.append(el('p','Bonos: '+data.cantidad+' · Total: $'+data.total),table(['Bono','Fecha','Hora','Vendedor','Monto','Medio','Servicio','ID'],root.CoopReports.historyRows(data.ventas)));
  else if(selected==='stats')report.append(el('p','Bonos: '+data.cantidad+' · Total: $'+data.total),metrics('Por día',data.porDia,true),metrics('Medio de pago',data.porMedio,true),metrics('Por servicio',data.porServicio),metrics('Por vendedor',data.porVendedor));
  else report.append(el('p',data.cierres.length+' cierres'),table(['Turno','Vendedor','Apertura','Cierre','Bonos','Total'],root.CoopReports.closureRows(data.cierres)));
  $('export').disabled=false;
 }
 function cleanPrint(){printHost.hidden=true;printHost.replaceChildren();doc.body.classList.remove('admin-print');}
 async function close(){
  if(closed)return;closed=true;generation++;clearInterval(timer);win.removeEventListener('afterprint',cleanPrint);cleanPrint();host.replaceChildren();host.hidden=true;
  const old=token;token=null;try{if(old&&win.navigator.onLine)await post(endpoint,{accion:'logout',token:old});}catch(_){}finally{await onClose();}
 }
 async function load(){
  if(!valid()||busy)return;busy=true;const gen=++generation,selected=view,period=$('period').value;$('export').disabled=true;$('report').replaceChildren();message('Consultando servidor…');
  try{const r=await post(endpoint,{accion:actionFor(selected),token,filtro:period});if(gen!==generation||!valid())return;if(r.codigo==='SIN_SESION'){await close();return;}if(!r.ok)throw Error(r.error||r.codigo||'Consulta rechazada');render(r,selected,period);message('Informe actualizado');}
  catch(e){if(valid())message(e.name==='AbortError'?'Servidor demorado. Reintentá.':e.message);}
  finally{busy=false;if(valid()&&(view!==selected||$('period').value!==period))void load();}
 }
 for(const btn of host.querySelectorAll('[data-view]'))btn.onclick=()=>{view=btn.dataset.view;void load();};
 $('period').onchange=load;$('refresh').onclick=load;$('logout').onclick=close;
 $('diagnostic').onclick=async()=>{
  if(!valid()||busy)return;busy=true;$('diagnostic').disabled=true;const output=$('diagnosticResult');
  const query=async accion=>{if(!valid())throw Error('Sesión cerrada');const r=await post(endpoint,{accion,token,filtro:'todo'});if(r.codigo==='SIN_SESION'){await close();throw Error('Sesión vencida');}if(!r.ok)throw Error(r.error||r.codigo||'Consulta rechazada');return r;};
  try{
   output.textContent='Consultando historial…';
   const h=await query('obtenerHistorial');output.textContent='Consultando estadísticas…';
   const s=await query('obtenerEstadisticas');output.textContent='Consultando cierres…';
   const c=await query('obtenerCierres'),h2=await query('obtenerHistorial');
   if(JSON.stringify(h.ventas)!==JSON.stringify(h2.ventas))throw Error('El historial cambió durante la comprobación; repetir con la caja inactiva');
   const d=root.CoopDiagnostics.reports(h,s,c);
   if(valid())output.textContent=[d.ok?'RESULTADO: OK':'REVISAR: se detectaron diferencias',d.count+' ventas · $'+d.total+' · '+d.v3+' ventas V3 · '+d.closures+' cierres',...d.issues].join('\n');
  }catch(err){if(valid())output.textContent='REVISAR: '+err.message;}
  finally{busy=false;if(valid())$('diagnostic').disabled=false;}
 };
 $('export').onclick=()=>{if(!valid()||$('export').disabled)return;printHost.replaceChildren(el('h2','COOPERADORA HISJB · INFORME EXPERIMENTAL'),...Array.from($('report').children).map(n=>n.cloneNode(true)));printHost.hidden=false;doc.body.classList.add('admin-print');win.print();};
 win.addEventListener('afterprint',cleanPrint);
 const timer=setInterval(()=>{if(!valid())void close();},30000);
 host.hidden=false;void load();return {close};
}
const api={mount,actionFor};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopAdminView=api;
})(globalThis);
