const URL_API = 'https://script.google.com/macros/s/AKfycbyD55uxJu9kLsZd1eOL_NXHYYRoNX2y7konH6qH5_HuQWVBILE2U9-5Vilgd0R_j13S/exec';

async function llamarAPI(accion, datos = {}) {
  if(!URL_API.startsWith('https://script.google.com/macros/s/'))throw Error('Configure la URL de la aplicación V2 antes de usarla');
  const respuesta = await fetch(URL_API, {
    method: 'POST',
    body: JSON.stringify({ ...datos, accion, token: sessionStorage.getItem('coop_token') || '' }),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }
  });
  if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
  const r = await respuesta.json();
  if(r.codigo==='SIN_SESION' && accion!=='sesion') {sessionStorage.removeItem('coop_token');location.replace('index.html');}
  return r;
}

const API = {
  obtenerCierres: filtro => llamarAPI('obtenerCierres',{filtro}),
  iniciarTurno:        (vendedor) => llamarAPI('iniciarTurno', { vendedor }),
  finalizarTurno:      (turno_id) => llamarAPI('finalizarTurno', { turno_id }),
  registrarVenta:      (datos)    => llamarAPI('registrarVenta', datos),
  listarServicios:     ()         => llamarAPI('listarServicios'),
  agregarServicio:     (s)        => llamarAPI('agregarServicio', { servicio: s }),
  obtenerHistorial:    (filtro)   => llamarAPI('obtenerHistorial', { filtro }),
  obtenerEstadisticas: (filtro)   => llamarAPI('obtenerEstadisticas', { filtro }),
  turnoActivo:         ()         => llamarAPI('turnoActivo')
};
