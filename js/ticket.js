/* Only lays out the confirmed sale; never registers another sale. */
function prepararTicketBono(venta) {
  const ticket = document.getElementById('ticket');
  const fields = {
    fecha: 'FECHA: ' + String(venta.fecha ?? '') + '  ·  ' + String(venta.hora ?? ''),
    monto: '$' + String(venta.monto ?? ''),
    servicio: String(venta.servicio ?? '')
  };
  for (const [field, value] of Object.entries(fields)) {
    for (const node of ticket.querySelectorAll('[data-ticket-field="' + field + '"]')) {
      node.textContent = value;
    }
  }
  // A valid, content-sized paper length: CSS does not support 58mm auto.
  ticket.classList.add('ticket-measuring');
  const height = Math.ceil(ticket.getBoundingClientRect().height * 25.4 / 96 + 2);
  ticket.classList.remove('ticket-measuring');
  let style = document.getElementById('ticketPageSize');
  if (!style) {
    style = document.createElement('style');
    style.id = 'ticketPageSize';
    document.head.appendChild(style);
  }
  style.textContent = '@media print { @page { size: 58mm ' + Math.max(30, height) + 'mm; margin: 0; } }';
}
