const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const {prepare}=require('../tools/preparar-produccion-v3.cjs');
const {createApi}=require('../tools/production-offline-access.js');
const source=process.argv[2];if(!source)throw Error('Indicar Codigo.js privado experimental');
const endpoint='https://script.google.com/macros/s/FICTICIO_PRODUCCION_NO_REAL/exec',sheetId='FICTICIO_SOLO_VALIDACION_12345678901234567890';
const base=fs.mkdtempSync(path.join(os.tmpdir(),'coop-v3-candidate-')),out=path.join(base,'candidata');
const candidate=prepare({backend:source,'sheet-id':sheetId,out,endpoint});
assert.equal(candidate.enabled,false);
const site=path.join(out,'sitio'),privateDir=path.join(out,'backend-privado'),backend=fs.readFileSync(path.join(privateDir,'Codigo.js'),'utf8'),key=fs.readFileSync(path.join(privateDir,'CLAVE-FIRMA-PRIVADA.pem'),'utf8');
const conf=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(site,'production-config.js'),'utf8'),conf);const config=conf.CoopProdConfig;
assert.equal(config.enabled,false);assert.equal(config.endpoint,endpoint);
for(const f of fs.readdirSync(site)){
 const content=fs.readFileSync(path.join(site,f),'utf8');assert.ok(!content.includes('BEGIN PRIVATE KEY'));assert.ok(!content.includes('v3-test-authorized'));assert.ok(!content.includes('coop-v3-test-backup-'));assert.ok(!content.includes('selftest'));if(f.endsWith('.js'))assert.equal(spawnSync(process.execPath,['--check',path.join(site,f)]).status,0);
}
assert.equal(spawnSync(process.execPath,['--check',path.join(privateDir,'Codigo.js')]).status,0);
assert.throws(()=>prepare({backend:source,'sheet-id':sheetId,out,endpoint}),/existe/);
const sourceId=fs.readFileSync(source,'utf8').match(/const ID_HOJA_CALCULO\s*=\s*'([^']+)'/)[1];
assert.throws(()=>prepare({backend:source,'sheet-id':sourceId,out:path.join(base,'fail'),endpoint}),/experimental/);
const props=new Map(),cache=new Map(),map=m=>({getProperty:k=>m.get(k)||null,setProperty:(k,v)=>m.set(k,v),setProperties:o=>Object.entries(o).forEach(([k,v])=>m.set(k,v)),deleteProperty:k=>m.delete(k),get:k=>m.get(k)||null,put:(k,v)=>m.set(k,v),remove:k=>m.delete(k)});
function sheet(rows){return{rows,getDataRange:()=>({getValues:()=>rows.map(x=>x.slice())}),appendRow:r=>rows.push(r.slice()),getRange:(r,c)=>({setValues:v=>v.forEach((row,i)=>row.forEach((x,j)=>rows[r-1+i][c-1+j]=x)),setValue:v=>rows[r-1][c-1]=v})};}
const sheets={Ventas:sheet([['ID']]),Turnos:sheet([['ID']]),Servicios:sheet([['Servicio','Activo'],['LABORATORIO','SI']])};
const ctx=vm.createContext({console,Date,SpreadsheetApp:{openById:id=>{assert.equal(id,sheetId);return {getSheetByName:k=>sheets[k]};},flush(){}},Utilities:{getUuid:crypto.randomUUID,computeDigest:(_,v)=>crypto.createHash('sha256').update(v).digest(),base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url'),base64Encode:b=>Buffer.from(b).toString('base64'),computeRsaSha256Signature:(p,k)=>crypto.sign('sha256',Buffer.from(p),k),DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},formatDate:(d,z,f)=>f==='dd/MM/yyyy'?'03/12/2026':'12:00:00'},PropertiesService:{getScriptProperties:()=>map(props)},CacheService:{getScriptCache:()=>map(cache)},LockService:{getScriptLock:()=>({waitLock(){},hasLock:()=>true,releaseLock(){}})},ContentService:{MimeType:{JSON:1},createTextOutput:s=>({setMimeType:()=>s})}});
vm.runInContext(backend,ctx);
const req=(accion,data={})=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({accion,...data})}}));
(async()=>{
 assert.equal(JSON.parse(ctx.doGet()).enabled,false);
 assert.equal(req('login',{clave:'ficticia'}).codigo,'PRODUCCION_NO_HABILITADA');
 const salesKey=crypto.randomUUID(),adminKey=crypto.randomUUID(),terminal=crypto.randomUUID();
 props.set('COOP_CLAVE_VENTAS',salesKey);props.set('COOP_CLAVE_ADMIN',adminKey);ctx.prepararCredenciales();
 props.set('COOP_V3_ENVIRONMENT','coop-v3-prod');props.set('COOP_V3_TERMINAL',terminal);props.set('COOP_V3_SIGNING_KEY',key);props.set('COOP_V3_ENABLED','YES');
 const mark=JSON.parse(ctx.doGet());assert.equal(mark.enabled,true);assert.equal(mark.instance,config.instance);
 const sales=req('login',{clave:salesKey}).token,admin=req('login',{clave:adminKey}).token;
 assert.equal(req('offlineGrantV3',{token:admin,terminal,commitment:'a'.repeat(64)}).codigo,'PROHIBIDO');
 assert.equal(req('iniciarTurno',{token:sales,vendedor:'LUIS'}).codigo,'TERMINAL_V3_ACTIVA');
 const api=createApi(config,crypto.webcrypto),identity={terminal,endpoint},password='Frase experimental diferente';
 const grant=commitment=>req('offlineGrantV3',{token:sales,terminal,commitment});
 const record=await api.create(password,identity,Date.now(),grant);
 assert.equal((await api.verify(record,identity,password)).ok,true);
 const tampered={...record,verifier:'a'.repeat(64)};assert.equal((await api.verify(tampered,identity,password)).ok,false);
 const bad={...record,signature:Buffer.from('falsa').toString('base64')};assert.equal((await api.verify(bad,identity,password)).ok,false);
 assert.equal((await api.verify(record,{...identity,terminal:crypto.randomUUID()},password)).ok,false);
 assert.equal((await api.verify(record,identity,password,record.expiresAt)).ok,false);
 const turn=crypto.randomUUID(),op={id:turn,turnId:turn,seq:1,kind:'OPEN',at:new Date().toISOString(),data:{seller:'LUIS'},environment:'v3-prod-authorized'};
 assert.equal(req('syncV3',{token:sales,terminal,environment:'coop-v3-test',operacion:op}).codigo,'ENTORNO_NO_AUTORIZADO');
 assert.equal(req('syncV3',{token:sales,terminal,environment:'coop-v3-prod',operacion:{...op,environment:'v3-test-authorized'}}).codigo,'ENTORNO_NO_AUTORIZADO');
 assert.equal(req('syncV3',{token:sales,terminal,environment:'coop-v3-prod',operacion:op}).ok,true);
 assert.equal(req('syncV3',{token:sales,terminal,environment:'coop-v3-prod',operacion:op}).ok,true);assert.equal(sheets.Turnos.rows.length,2);
 console.log('OK: candidata deshabilitada, aislamiento, firma real RSA, rechazo de manipulación, rol ADMIN, bloqueo escritura V2, UUID idempotente. Sin Google real.');
})().catch(e=>{console.error(e);process.exitCode=1;});
