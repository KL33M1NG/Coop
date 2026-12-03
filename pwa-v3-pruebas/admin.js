'use strict';
const $=id=>document.getElementById(id);
const actions={history:'obtenerHistorial',stats:'obtenerEstadisticas',closures:'obtenerCierres'};
let endpoint=null,token=null,view='history',busy=false,generation=0,expires=0;
function msg(t){$('message').textContent=t;}
function valid(){return !!token&&Date.now()<expires;}
async function fetchJson(url,options={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);
 try{const r=await fetch(url,{...options,credentials:'omit',cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json();}finally{clearTimeout(timer);}
}
const post=(url,body)=>fetchJson(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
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
 if(selected==='history'){report.append(el('p','Bonos: '+data.cantidad+' · Total: $'+data.total),table(['Bono','Fecha','Hora','Vendedor','Monto','Medio','Servicio','ID'],CoopReports.historyRows(data.ventas)));}
 else if(selected==='stats'){report.append(el('p','Bonos: '+data.cantidad+' · Total: $'+data.total),metrics('Por día',data.porDia,true),metrics('Medio de pago',data.porMedio,true),metrics('Por servicio',data.porServicio),metrics('Por vendedor',data.porVendedor));}
 else report.append(el('p',data.cierres.length+' cierres'),table(['Turno','Vendedor','Apertura','Cierre','Bonos','Total'],CoopReports.closureRows(data.cierres)));
 $('export').disabled=false;
}
async function load(){
 if(!valid()||busy)return;busy=true;const gen=++generation,selected=view,period=$('period').value;$('export').disabled=true;$('report').replaceChildren();msg('Consultando servidor…');
 try{const r=await post(endpoint,{accion:actions[selected],token,filtro:period});if(gen!==generation||!valid())return;if(r.codigo==='SIN_SESION'){await logout();throw Error('Sesión vencida');}if(!r.ok)throw Error(r.error||r.codigo||'Consulta rechazada');render(r,selected,period);msg('Informe actualizado');}
 catch(e){msg(e.name==='AbortError'?'Servidor demorado. Reintentá.':e.message);}finally{busy=false;if(valid()&&(view!==selected||$('period').value!==period))void load();}
}
async function logout(){
 generation++;const old=token,url=endpoint;token=null;expires=0;$('report').replaceChildren();$('reportPrint').replaceChildren();$('reportPrint').hidden=true;$('adminPanel').hidden=true;$('adminLogin').hidden=false;$('export').disabled=true;
 if(old&&navigator.onLine)try{await post(url,{accion:'logout',token:old});}catch(_){}msg('Sesión cerrada');
}
$('login').onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true;const button=e.currentTarget.querySelector('button');button.disabled=true;
 try{const url=$('endpoint').value.trim();CoopTestTransport.createTransport({url,terminal:'00000000-0000-4000-8000-000000000000',getToken:()=>null});const marker=await fetchJson(url);if(marker.environment!=='coop-v3-test'||marker.protocol!==1)throw Error('No es el backend V3 experimental');const r=await post(url,{accion:'login',clave:$('password').value});if(!r.ok||r.rol!=='ADMIN'||!r.token)throw Error('Se requiere una clave ADMIN de pruebas');endpoint=url;token=r.token;expires=Date.now()+6*60*60*1000;$('adminLogin').hidden=true;$('adminPanel').hidden=false;msg('Acceso administrativo habilitado');}
 catch(err){msg(err.message);}finally{$('password').value='';button.disabled=false;busy=false;}if(valid())void load();
};
for(const btn of document.querySelectorAll('[data-view]'))btn.onclick=()=>{view=btn.dataset.view;void load();};
$('period').onchange=load;$('refresh').onclick=load;$('logout').onclick=logout;
$('export').onclick=()=>{if(!valid()||$('export').disabled)return;const p=$('reportPrint');p.replaceChildren(el('h2','COOPERADORA HISJB · INFORME EXPERIMENTAL'),...Array.from($('report').children).map(n=>n.cloneNode(true)));p.hidden=false;document.body.classList.add('admin-print');window.print();};
window.addEventListener('afterprint',()=>{$('reportPrint').hidden=true;$('reportPrint').replaceChildren();document.body.classList.remove('admin-print');});
setInterval(()=>{if(token&&!valid())void logout();},30000);
