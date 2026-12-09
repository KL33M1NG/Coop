const TURNO_SELECCIONADO = 'coop_turno_seleccionado';
let TURNO_ACTUAL = null; 

listo.then(async ok => {
  if(!ok)return;
  document.getElementById('saludoBienvenida').textContent = saludoSegunHora();
  await verificarTurno();
  await cargarServicios();
  configurarEventos();
});

function mostrarTurno(turno) {
  TURNO_ACTUAL = turno;
  const activo = Boolean(turno);
  document.getElementById('estadoTurno').textContent = activo
    ? `TURNO ACTIVO — ${turno.vendedor} — INICIADO ${turno.inicio}`
    : 'SELECCIONE SU VENDEDOR PARA INICIAR O RETOMAR SU TURNO';
  document.getElementById('seccionIniciarTurno').style.display = activo ? 'none' : 'block';
  document.getElementById('seccionVenta').style.display = activo ? 'block' : 'none';
  document.getElementById('seccionFinalizar').style.display = activo ? 'block' : 'none';
}

async function verificarTurno() {
  let turnoId = sessionStorage.getItem(TURNO_SELECCIONADO);
  if (!turnoId) {
    // Recupera también una venta pendiente creada con la versión anterior.
    const pendiente = sessionStorage.getItem('coop_venta_pendiente');
    try {
      if (pendiente) turnoId = JSON.parse(JSON.parse(pendiente).firma).turno_id;
    } catch (e) {}
  }
  if (!turnoId) return mostrarTurno(null);

  try {
    const r = await API.turnoActivo(turnoId);
    if (!r.ok || (r.turno_id && r.turno_id !== turnoId)) {
      throw Error(r.error || 'El servidor devolvió un turno diferente');
    }
    if (r.turno_id) {
      sessionStorage.setItem(TURNO_SELECCIONADO, r.turno_id);
      mostrarTurno(r);
    } else {
      sessionStorage.removeItem(TURNO_SELECCIONADO);
      mostrarTurno(null);
    }
  } catch (e) {
    document.getElementById('estadoTurno').textContent = 'ERROR AL VERIFICAR SU TURNO';
    mostrarToast('NO SE PUDO VERIFICAR SU TURNO. ACTUALICE LA PÁGINA.', 'error');
  }
}

async function cargarServicios() {
  try {
    const r = await API.listarServicios();
    if(!r.ok)throw Error(r.error);
    const sel = document.getElementById('servicio');
    sel.innerHTML = '';
    (r.servicios || []).forEach(s => {
      const opt = document.createElement('option');
      opt.value = s; opt.textContent = s;
      sel.appendChild(opt);
    });
  } catch (e) {
    mostrarToast('ERROR AL CARGAR SERVICIOS', 'error');
  }
}

function configurarEventos() {
  document.getElementById('btnIniciarTurno').addEventListener('click', e => {
    const btn = e.currentTarget;
    const vendedor = document.getElementById('selectVendedor').value;
    if (!vendedor) return mostrarToast('SELECCIONE UN VENDEDOR', 'error');

    conCarga(btn, 'INICIANDO...', async () => {
      const r = await API.iniciarTurno(vendedor);
      if (!r.ok) return mostrarToast('ERROR: ' + r.error, 'error');
      if (!r.turno_id || r.vendedor !== vendedor) {
        return mostrarToast('EL SERVIDOR DEVOLVIÓ UN TURNO DIFERENTE', 'error');
      }
      sessionStorage.setItem(TURNO_SELECCIONADO, r.turno_id);
      mostrarTurno(r);
      mostrarToast(`TURNO ${r.retomado ? 'RETOMADO' : 'INICIADO'} — ${vendedor}`, 'success');
    });
  });

  document.getElementById('medioPago').addEventListener('change', e => {
    document.getElementById('bloqueTransferencia').style.display =
      e.target.value === 'TRANSFERENCIA' ? 'block' : 'none';
  });

  document.getElementById('btnAgregarServicio').addEventListener('click', e => {
    const btn = e.currentTarget;
    const nuevo = prompt('NOMBRE DEL NUEVO SERVICIO:');
    if (!nuevo || !nuevo.trim()) return;
    conCarga(btn, 'AGREGANDO...', async () => {
      const r = await API.agregarServicio(nuevo.trim());
      if (!r.ok) return mostrarToast('ERROR: ' + r.error, 'error');
      await cargarServicios();
      mostrarToast('SERVICIO AGREGADO: ' + r.servicio, 'success');
    });
  });

  document.getElementById('btnGenerarBono').addEventListener('click', e => {
    conCarga(e.currentTarget, 'GENERANDO...', generarBono);
  });

  document.getElementById('btnFinalizarTurno').addEventListener('click', e => {
    conCarga(e.currentTarget, 'FINALIZANDO...', finalizarTurno);
  });
}

async function generarBono() {
  const monto = document.getElementById('monto').value;
  const medio = document.getElementById('medioPago').value;
  const titular = document.getElementById('titularTransferencia').value.trim();
  const servicio = document.getElementById('servicio').value;

  if (!monto || Number(monto) <= 0) { mostrarToast('INGRESE UN MONTO VÁLIDO', 'error'); return; }
  if (!servicio) { mostrarToast('SELECCIONE UN SERVICIO', 'error'); return; }
  if (medio === 'TRANSFERENCIA' && !titular) { mostrarToast('INGRESE EL TITULAR DE LA TRANSFERENCIA', 'error'); return; }

  const datos={turno_id:TURNO_ACTUAL.turno_id,monto:Number(monto),medio_pago:medio,titular_transferencia:titular,servicio};
  const firma=JSON.stringify(datos);let pendiente;
  try{pendiente=JSON.parse(sessionStorage.getItem('coop_venta_pendiente')||'null');}catch(e){}
  if(pendiente && pendiente.firma!==firma){if(!confirm('Hay una venta pendiente de confirmación. Revise con administración antes de iniciar otra. ¿Continuar?'))return;pendiente=null;}
  if(!pendiente){pendiente={firma,id:crypto.randomUUID()};sessionStorage.setItem('coop_venta_pendiente',JSON.stringify(pendiente));}
  const r = await API.registrarVenta({
    solicitud_id:pendiente.id,
    turno_id: TURNO_ACTUAL.turno_id,
    vendedor: TURNO_ACTUAL.vendedor,
    monto: Number(monto),
    medio_pago: medio,
    titular_transferencia: titular,
    servicio
  });

  if (!r.ok) { mostrarToast('ERROR AL REGISTRAR: ' + r.error, 'error'); return; }

  sessionStorage.removeItem('coop_venta_pendiente');
  prepararTicketBono(r);

  setTimeout(() => window.print(), 250);

  mostrarToast('BONO REGISTRADO; IMPRESIÓN SOLICITADA', 'success');

  document.getElementById('monto').value = '';
  document.getElementById('titularTransferencia').value = '';
  document.getElementById('medioPago').value = 'EFECTIVO';
  document.getElementById('bloqueTransferencia').style.display = 'none';
  document.getElementById('monto').focus();
}

async function finalizarTurno() {
  if (!confirm('¿CONFIRMAR FINALIZACIÓN DEL TURNO?')) return;
  const r = await API.finalizarTurno(TURNO_ACTUAL.turno_id);
  if (!r.ok) { mostrarToast('ERROR: ' + r.error, 'error'); return; }

  sessionStorage.removeItem(TURNO_SELECCIONADO);
  TURNO_ACTUAL = null;
  document.getElementById('seccionVenta').style.display='none';
  document.getElementById('seccionFinalizar').style.display='none';
  document.getElementById('estadoTurno').textContent='TURNO CERRADO Y GUARDADO';
  const panel=document.createElement('section');panel.className='tarjeta';
  const h=document.createElement('h3');h.textContent='RESUMEN FINAL DEL TURNO';
  const detalle=document.createElement('p');detalle.textContent=`${r.vendedor} · ${r.cantidad} bonos · Total $${r.total} · Cierre ${r.fecha_cierre} ${r.hora_cierre}`;
  const boton=document.createElement('button');boton.textContent='INICIAR NUEVO TURNO';boton.onclick=()=>location.reload();panel.append(h,detalle,boton);document.querySelector('main').append(panel);
  if(!window.jspdf){mostrarToast('Turno guardado; PDF no disponible','error');return;}
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFontSize(14);
  doc.text('COOPERADORA HOSPITAL SAN JUAN BAUTISTA', 105, 20, { align: 'center' });
  doc.setFontSize(11);
  doc.text('RESUMEN DE TURNO', 105, 30, { align: 'center' });
  doc.text(`Turno: ${r.turno_id}`, 20, 45);
  doc.text(`Vendedor: ${r.vendedor}`, 20, 52);
  doc.text(`Inicio: ${r.fecha_inicio} ${String(r.hora_inicio).substring(0,5)}`, 20, 59);
  doc.text(`Cantidad de bonos: ${r.cantidad}`, 20, 72);
  doc.text(`Total recaudado: $${r.total}`, 20, 80);
  doc.text('Detalle por servicio:', 20, 95);

  let y = 105;
  Object.keys(r.porServicio || {}).forEach(s => {
    if(y>275){doc.addPage();y=20;}
    doc.text(`${s}: ${r.porServicio[s].cantidad} bonos — $${r.porServicio[s].monto}`, 25, y);
    y += 8;
  });

  doc.save(`Turno_${r.turno_id}.pdf`);
  mostrarToast('TURNO FINALIZADO — PDF DESCARGADO', 'success');

}

