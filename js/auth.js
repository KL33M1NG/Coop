const listo = (async()=>{
  await new Promise(resolve=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',resolve,{once:true});else resolve();});
  const token=sessionStorage.getItem('coop_token');
  if(!token){location.replace('index.html');return false;}
  try{
    const r=await llamarAPI('sesion');
    if(!r.ok || !['ADMIN','VENTAS'].includes(r.rol)){sessionStorage.removeItem('coop_token');location.replace('index.html');return false;}
    const requerido=document.body.dataset.rol;
    if(requerido && requerido!==r.rol){location.replace(r.rol==='ADMIN'?'ingresos.html':'ventas.html');return false;}
    document.querySelectorAll('nav a').forEach(a=>{
      const destino=a.getAttribute('href');
      if(r.rol==='VENTAS' && ['historial.html','ingresos.html','cierres.html'].includes(destino))a.remove();
      else if(r.rol==='ADMIN' && ['index.html','ventas.html'].includes(destino))a.remove();
      else if(destino==='index.html')a.href='ventas.html';
    });
    const nav=document.querySelector('nav');
    if(r.rol==='ADMIN' && !nav.querySelector('[href="cierres.html"]')){const a=document.createElement('a');a.href='cierres.html';a.textContent='CIERRES';nav.append(a);}
    const salida=document.createElement('button');salida.className='secundario';salida.textContent='CERRAR SESIÓN';salida.onclick=async()=>{salida.disabled=true;try{const r=await llamarAPI('logout');if(!r.ok)throw Error();}catch(e){alert('No se confirmó la revocación en el servidor. Se cerrará el acceso local.');}finally{sessionStorage.removeItem('coop_token');location.replace('index.html');}};nav.append(salida);
    document.body.style.visibility='visible';return true;
  }catch(e){document.body.style.visibility='visible';document.body.replaceChildren(document.createTextNode('No se pudo verificar la sesión. Recargue la página.'));return false;}
})();
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
