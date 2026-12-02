// Tests the actual private backend source through the public client adapter.
// No real network, Google APIs, credentials or production data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createTransport } = require('../pwa-piloto/transport-test.js');
const { drain } = require('../pwa-piloto/sync.js');
const backendPath = process.argv[2];
if (!backendPath) throw Error('Uso: node pruebas/test-integracion-v3.cjs /ruta/privada/Codigo.js');
const props = new Map(), cache = new Map();
const mapApi = m => ({
  getProperty: k => m.get(k) ?? null, setProperty: (k,v) => m.set(k,v),
  setProperties: o => Object.entries(o).forEach(([k,v]) => m.set(k,v)),
  deleteProperty: k => m.delete(k), get: k => m.get(k) ?? null,
  put: (k,v) => m.set(k,v), remove: k => m.delete(k)
});
function sheet(rows) {
  return { rows, getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
    appendRow: r => rows.push(r.slice()),
    getRange: (r,c) => ({
      setValues: values => values.forEach((row,i) => row.forEach((v,j) => rows[r-1+i][c-1+j] = v)),
      setValue: v => rows[r-1][c-1] = v
    })
  };
}
const sheets = { Ventas: sheet([['ID']]), Turnos: sheet([['ID']]), Servicios: sheet([['Servicio','Activo'],['LABORATORIO','SI']]) };
const ctx = vm.createContext({
  console, Date,
  SpreadsheetApp: { openById: () => ({ getSheetByName: k => sheets[k] }), flush() {} },
  Utilities: {
    getUuid: crypto.randomUUID, computeDigest: (_,v) => crypto.createHash('sha256').update(v).digest(),
    base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'),
    DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
    formatDate: (d,z,f) => f === 'dd/MM/yyyy' ? '02/12/2026' : '12:00:00'
  },
  PropertiesService: { getScriptProperties: () => mapApi(props) },
  CacheService: { getScriptCache: () => mapApi(cache) },
  LockService: { getScriptLock: () => ({ waitLock(){}, hasLock:()=>true, releaseLock(){} }) },
  ContentService: { MimeType: { JSON: 1 }, createTextOutput: s => ({ setMimeType: () => s }) }
});
vm.runInContext(fs.readFileSync(backendPath,'utf8'),ctx);
function request(body) { return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } })); }
(async () => {
  const terminal = crypto.randomUUID();
  const salesKey = crypto.randomUUID(), adminKey = crypto.randomUUID();
  props.set('COOP_CLAVE_VENTAS',salesKey); props.set('COOP_CLAVE_ADMIN',adminKey);
  ctx.prepararCredenciales();
  let token = request({ accion:'login', clave:salesKey }).token;
  assert.ok(token);
  props.set('COOP_V3_TERMINAL',terminal);
  props.set('COOP_V3_ENVIRONMENT','coop-v3-test');
  const turnId = crypto.randomUUID(), at = new Date().toISOString();
  const op = (seq,kind,data,bono) => ({
    id: kind === 'OPEN' ? turnId : crypto.randomUUID(), seq, kind, turnId, at, data, bono,
    environment:'v3-test-authorized'
  });
  const rows = [
    op(1,'OPEN',{seller:'LUIS'}),
    op(2,'SALE',{amount:100,method:'EFECTIVO',service:'LABORATORIO'},'000012'),
    op(3,'SALE',{amount:200,method:'TRANSFERENCIA',service:'LABORATORIO',holder:'FICTICIO'},'000012'),
    op(4,'CLOSE',{})
  ];
  const confirmed = new Set();
  let online = false, lost = true;
  const transport = createTransport({
    url:'https://script.google.com/macros/s/TEST_ONLY/exec', terminal, getToken: async () => token,
    fetchImpl: async (_,opts) => {
      if (!online) throw Error('Sin conexión');
      const body = JSON.parse(opts.body), result = request(body);
      if (result.ok && body.operacion?.seq === 2 && lost) { lost = false; throw Error('Respuesta perdida después de guardar'); }
      return { ok:true,json:async()=>result };
    }
  });
  const args = {
    pending: async () => rows.filter(r=>!confirmed.has(r.id)).reverse(),
    send: transport.send,
    ack: async (id,seq) => { assert.equal(rows.find(r=>r.id===id).seq,seq); confirmed.add(id); }
  };
  assert.equal((await drain(args)).code,'NETWORK'); assert.equal(sheets.Ventas.rows.length,1);
  online = true;
  assert.equal((await drain(args)).code,'NETWORK'); assert.equal(sheets.Ventas.rows.length,2);
  assert.equal(confirmed.size,1);
  token = null;
  assert.equal((await drain(args)).code,'SIN_SESION'); assert.equal(confirmed.size,1);
  token = request({accion:'login',clave:salesKey}).token;
  assert.equal((await drain(args)).ok,true); assert.equal(confirmed.size,4);
  assert.equal(sheets.Ventas.rows.length,3);
  assert.equal(sheets.Turnos.rows[1][6],'CERRADO');
  assert.equal(sheets.Turnos.rows[1][7],2); assert.equal(sheets.Turnos.rows[1][8],300);
  for (const row of rows.slice(1,3)) {
    const sale = sheets.Ventas.rows.find(r=>r[0]==='V-'+row.id);
    assert.equal(sale[9],"'000012");
    assert.equal((await transport.send(row)).ok,true);
  }
  assert.notEqual(rows[1].id,rows[2].id);
  assert.equal(sheets.Ventas.rows.length,3);
  assert.equal((await transport.send({...rows[1],data:{...rows[1].data,amount:999}})).codigo,'UUID_CONFLICTO');
  console.log('OK: cliente + backend real en mocks; offline, FIFO, reconexión, respuesta perdida, sesión renovada, UUID, seis dígitos, cierre e idempotencia.');
})().catch(e=>{console.error(e);process.exitCode=1;});
