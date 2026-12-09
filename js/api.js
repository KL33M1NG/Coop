const URL_API = 'https://script.google.com/macros/s/AKfycbwGRLT16ItZ83KJ0qJWPFMwF5w6Pw39SSQ02bqhMp3HC5IIMyc-LO9K439ToG31CYjYNQ/exec';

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
  turnoActivo:         (turno_id) => llamarAPI('turnoActivo', { turno_id })
};
