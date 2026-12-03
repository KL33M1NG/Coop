(function(root){
'use strict';
function fields(row){
 if(!row||row.kind!=='SALE'||!/^\d{6}$/.test(row.bono)||!row.data)throw Error('Bono local inválido');
 return {number:'BONO N.º '+row.bono,date:new Date(row.at).toLocaleString('es-AR'),amount:'$'+row.data.amount,service:row.data.service,payment:row.data.method,status:row.ack?'PRUEBA · CONFIRMADO':'PRUEBA · GUARDADO LOCAL',footer:'SIN VALOR CONTABLE'};
}
function render(ticket,row){
 const f=fields(row),doc=ticket.ownerDocument;ticket.replaceChildren();ticket.hidden=false;
 function line(parent,cls,text){const n=doc.createElement('div');n.className=cls;n.textContent=text;parent.append(n);}
 for(const label of ['ORIGINAL','COPIA']){
  if(label==='COPIA')line(ticket,'ticket-cut','');
  const copy=doc.createElement('div');copy.className='ticket-copy';ticket.append(copy);
  line(copy,'ticket-name','COOPERADORA HISJB');line(copy,'ticket-copy-label',label+' · '+f.status);
  line(copy,'ticket-number',f.number);line(copy,'ticket-date',f.date);line(copy,'ticket-amount',f.amount);
  line(copy,'ticket-service',f.service);line(copy,'ticket-payment',f.payment);line(copy,'ticket-thanks',f.footer);
 }
}
function clearPrint(doc){doc.body.classList.remove('ticket-printing');doc.getElementById('ticketPageSize')?.remove();}
function print(ticket){
 if(ticket.hidden||!ticket.children.length)return;
 const doc=ticket.ownerDocument;ticket.classList.add('ticket-measuring');
 const height=Math.max(30,Math.ceil(ticket.getBoundingClientRect().height*25.4/96+2));ticket.classList.remove('ticket-measuring');
 clearPrint(doc);const style=doc.createElement('style');style.id='ticketPageSize';style.textContent='@media print { @page { size: 58mm '+height+'mm; margin: 0; } }';doc.head.append(style);doc.body.classList.add('ticket-printing');
 try{doc.defaultView.print();}finally{clearPrint(doc);}
}
const api={fields,render,print,clearPrint};if(typeof module==='object'&&module.exports)module.exports=api;else root.CoopTicket=api;
})(globalThis);
