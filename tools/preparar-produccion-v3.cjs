#!/usr/bin/env node
'use strict';
// Offline packaging only. No network, no deployment, no writes to the repository.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),src=path.join(root,'pwa-v3-pruebas');
function replace(source,old,next){
 if(!source.includes(old))throw Error('La fuente cambió; verificar transformación: '+old.slice(0,100));
 return source.replace(old,next);
}
function args(argv){const out={};for(let i=0;i<argv.length;i+=2){if(!['--backend','--sheet-id','--out','--endpoint'].includes(argv[i])||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('Argumentos inválidos');out[argv[i].slice(2)]=argv[i+1];}return out;}
function prepare(options){
 const target=options['sheet-id'],output=path.resolve(options.out||''),backendPath=options.backend;
 if(!backendPath||!options.out||!target||!/^[A-Za-z0-9_-]{30,}$/.test(target))throw Error('Uso: --backend Codigo.js --sheet-id ID_REAL_VERIFICADO --out CARPETA_NUEVA [--endpoint URL_NUEVA]');
 if(fs.existsSync(output))throw Error('La carpeta de salida ya existe; no se sobrescribe');
 const relative=path.relative(root,output);if(!relative.startsWith('..'+path.sep)&&relative!=='..')throw Error('La salida debe quedar fuera del repositorio');
 let backend=fs.readFileSync(backendPath,'utf8');
 const id=backend.match(/const ID_HOJA_CALCULO\s*=\s*'([^']+)'/);
 if(!id||!backend.includes('coop-v3-test')||target===id[1])throw Error('El ID debe ser distinto de la planilla experimental; usar el backend privado V3 de pruebas');
 const endpoint=options.endpoint||null;
 if(endpoint&&(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint)||endpoint.includes('AKfycbwGRLT16ItZ83KJ0qJWPFMwF5w6Pw39SSQ02bqhMp3HC5IIMyc-LO9K439ToG31CYjYNQ')))throw Error('Se requiere una implementación nueva, no la API V2');
 const instance=crypto.randomUUID(),keys=crypto.generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'der'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 const config={enabled:false,endpoint,instance,publicKey:keys.publicKey.toString('base64')};
 backend=replace(backend,id[0],`const ID_HOJA_CALCULO = '${target}';\nconst COOP_V3_INSTANCE_ID = '${instance}'`).replace(';;',';');
 backend=backend.replaceAll('coop-v3-test','coop-v3-prod');
 backend=replace(backend,"    if(d.accion==='login')", "    if(!productionEnabled_())return json({ok:false,codigo:'PRODUCCION_NO_HABILITADA'});\n    if(d.accion==='login')");
 backend=replace(backend,"    if(d.accion==='terminalV3Status'){", "    if(d.accion==='offlineGrantV3'){if(ses.rol!=='VENTAS')return json({ok:false,codigo:'PROHIBIDO'});return json(offlineGrantV3_(d));}\n    if(d.accion==='terminalV3Status'){");
 backend=replace(backend,"    if(ses.rol==='VENTAS' && PropertiesService.getScriptProperties().getProperty('COOP_V3_TERMINAL') && ['iniciarTurno','registrarVenta','finalizarTurno'].includes(d.accion))", "    if(['iniciarTurno','registrarVenta','finalizarTurno'].includes(d.accion))");
 backend=replace(backend,"  if(PropertiesService.getScriptProperties().getProperty('COOP_V3_ENVIRONMENT')==='coop-v3-prod')\n    return json({ok:true,environment:'coop-v3-prod',protocol:1});\n  return json({ ok: true, mensaje: 'API Cooperadora activa', hora: fechaHoraBonita() });",
 "  return json({ok:productionEnabled_(),environment:'coop-v3-prod',protocol:1,instance:COOP_V3_INSTANCE_ID,enabled:productionEnabled_()});");
 backend=replace(backend,"  if(p.getProperty('COOP_V3_ENVIRONMENT')!=='coop-v3-prod')return fail('ENTORNO_NO_AUTORIZADO');","  if(!productionEnabled_()||d.environment!=='coop-v3-prod'||d.operacion?.environment!=='v3-prod-authorized')return fail('ENTORNO_NO_AUTORIZADO');");
 backend+=`
// Production gate: disabled by default. Enable only after the V2 write path is stopped.
function productionEnabled_(){
 const p=PropertiesService.getScriptProperties();
 return p.getProperty('COOP_V3_ENVIRONMENT')==='coop-v3-prod'&&p.getProperty('COOP_V3_ENABLED')==='YES'&&!!p.getProperty('COOP_V3_SIGNING_KEY');
}
function offlineGrantV3_(d){
 const status=terminalV3Status_(d);
 if(!productionEnabled_()||!status.ok||typeof d.commitment!=='string'||!/^[a-f0-9]{64}$/.test(d.commitment))return {ok:false,codigo:'AUTORIZACION_NO_VALIDA'};
 const now=Date.now(),payload=JSON.stringify({environment:'coop-v3-prod',instance:COOP_V3_INSTANCE_ID,terminal:d.terminal,role:'VENTAS',issuedAt:now,expiresAt:now+8*60*60*1000,commitment:d.commitment});
 const key=PropertiesService.getScriptProperties().getProperty('COOP_V3_SIGNING_KEY');
 return {ok:true,payload,signature:Utilities.base64Encode(Utilities.computeRsaSha256Signature(payload,key,Utilities.Charset.UTF_8))};
}
`;
 const files={};
 for(const name of ['index.html','app.js','core.js','sync.js','backup.js','diagnostics.js','ticket.js','ticket.css','reports.js','reports.css','admin-view.js','style.css','manifest.webmanifest','icon.svg','sw.js','transport-test.js'])files[name]=fs.readFileSync(path.join(src,name),'utf8');
 for(const name of Object.keys(files))files[name]=files[name].replaceAll('coop-v3-test','coop-v3-prod').replaceAll('v3-test-authorized','v3-prod-authorized').replaceAll('coop-v3-authorized-test','coop-v3-authorized-prod');
 let app=files['app.js'];
 const start=app.indexOf('async function selfTest(){'),end=app.indexOf("$('selftest').onclick=selfTest;",start);
 if(start<0||end<0)throw Error('No se encontró la prueba ficticia');
 app=app.slice(0,start)+app.slice(end+"$('selftest').onclick=selfTest;".length);
 app=replace(app,"let testPaused=false,testRunning=false,lostSeq=null;","");
 app=app.replaceAll('||testPaused','').replaceAll('&&!testPaused','');
 app=replace(app,"   if(receipt?.ok&&row.seq===lostSeq){lostSeq=null;throw Error('Respuesta perdida simulada después de guardar');}\n","");
 app=replace(app," if(testRunning&&usable())return;\n","");
 app=replace(app,"function checkUrl(url){return CoopTestTransport.createTransport(","function checkUrl(url){if(!CoopProdConfig.enabled||url!==CoopProdConfig.endpoint)throw Error('Producción no configurada');return CoopTestTransport.createTransport(");
 app=replace(app,"if(data.environment!=='coop-v3-prod'||data.protocol!==1)","if(data.ok!==true||data.enabled!==true||data.environment!=='coop-v3-prod'||data.protocol!==1||data.instance!==CoopProdConfig.instance)");
 app=replace(app,'const nextLease=CoopOfflineAccess.renewed(lease,nextIdentity,now);',"const nextLease=await CoopOfflineAccess.renewed(lease,nextIdentity,now,commitment=>post(url,{accion:'offlineGrantV3',token:result.token,terminal:snap.state.terminal,commitment}));");
 app=replace(app,'record=await CoopOfflineAccess.create(password,identity,now);',"record=await CoopOfflineAccess.create(password,identity,now,commitment=>post(endpoint,{accion:'offlineGrantV3',token:confirmedToken,terminal:identity.terminal,commitment}));");
 app=replace(app,"if(result.record)await storeLease(result.record);","if(result.record!==undefined)await storeLease(result.record);");
 app=replace(app,"async function init(){","async function init(){\n if(!CoopProdConfig.enabled||!CoopProdConfig.endpoint){$('status').textContent='Candidata de producción deshabilitada';return;}\n $('endpoint').value=CoopProdConfig.endpoint;$('endpoint').readOnly=true;$('restoreEndpoint').value=CoopProdConfig.endpoint;$('restoreEndpoint').readOnly=true;");
 app=replace(app,"$('endpoint').value=state.endpoint||'';$('endpoint').readOnly=!!state.endpoint;$('restoreEndpoint').value=state.endpoint||'';$('restoreEndpoint').readOnly=!!state.endpoint;","$('endpoint').value=CoopProdConfig.endpoint;$('endpoint').readOnly=true;$('restoreEndpoint').value=CoopProdConfig.endpoint;$('restoreEndpoint').readOnly=true;");
 files['app.js']=app.replaceAll('EXPERIMENTAL','').replaceAll('experimental','de producción').replaceAll("'SIN VALOR CONTABLE',",'');
 let html=files['index.html'];
 html=replace(html,'SOLO PRUEBAS · SIN VALOR CONTABLE · NO UTILIZAR EN CAJA REAL · REV. 9','COOPERADORA HISJB · V3 · CANDIDATA DE PRODUCCIÓN');
 html=replace(html,'<h2>Prueba integral experimental</h2><p>Verificá primero la cola y la secuencia del servidor sin registrar ventas. La prueba integral crea dos bonos ficticios de $101 y $202, simula una interrupción de transporte y exige turno cerrado y cola confirmada. No usar en caja real.</p>','<h2>Control de sincronización</h2><p>Comprobación de solo lectura de la cola y el servidor.</p>');
 html=replace(html,'<button id="selftest" class="secondary" type="button">Ejecutar prueba integral</button><pre id="testResult" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>','');
 html=replace(html,'<script src="core.js">','<script src="production-config.js"></script><script src="core.js">');
 files['index.html']=html.replaceAll('de pruebas','').replaceAll('experimental','de producción').replaceAll('ficticio','');
 let transport=files['transport-test.js'];
 transport=replace(transport,' if(!/^https:'," if(!root.CoopProdConfig?.enabled||url!==root.CoopProdConfig.endpoint)throw Error('Endpoint de producción no autorizado');\n if(!/^https:");
 transport=replace(transport,"return call('syncV3',{terminal,operacion:{id,seq,kind,turnId,at,bono,data}});","return call('syncV3',{environment:'coop-v3-prod',terminal,operacion:{id,seq,kind,turnId,at,bono,data,environment:'v3-prod-authorized'}});");
 files['transport-test.js']=transport.replaceAll('pruebas','producción').replaceAll('piloto ficticio','otro entorno');
 files['ticket.js']=files['ticket.js'].replaceAll('PRUEBA · ','').replaceAll('SIN VALOR CONTABLE','¡GRACIAS POR SU COLABORACIÓN!');
 files['admin-view.js']=files['admin-view.js'].replaceAll('SOLO PRUEBAS','PRODUCCIÓN').replaceAll('EXPERIMENTAL','');
 files['core.js']=files['core.js'].replaceAll('experimental','de producción');
 files['manifest.webmanifest']=files['manifest.webmanifest'].replaceAll('Pruebas integradas','Producción').replaceAll('Coop V3 Test','Coop V3');
 files['sw.js']=files['sw.js'].replaceAll("'./admin.html','./admin.js',","").replace("'./index.html',","'./index.html','./production-config.js',").replace("?(u.pathname.endsWith('/admin.html')?'./admin.html':'./index.html')","?'./index.html'");
 files['offline-access.js']=fs.readFileSync(path.join(__dirname,'production-offline-access.js'),'utf8');
 files['production-config.js']='globalThis.CoopProdConfig=Object.freeze('+JSON.stringify(config,null,2)+');\n';
 if(files['app.js'].includes('selftest')||files['index.html'].includes('selftest')||files['app.js'].includes('PRUEBA V3 - SIN VALOR'))throw Error('Persistió código de prueba: cancelar generación');
 fs.mkdirSync(output,{recursive:false,mode:0o700});const privateDir=path.join(output,'backend-privado'),site=path.join(output,'sitio');fs.mkdirSync(privateDir,{mode:0o700});fs.mkdirSync(site);
 fs.writeFileSync(path.join(privateDir,'Codigo.js'),backend,{mode:0o600});
 fs.writeFileSync(path.join(privateDir,'CLAVE-FIRMA-PRIVADA.pem'),keys.privateKey,{mode:0o600});
 fs.writeFileSync(path.join(privateDir,'CONFIGURACION.txt'),'NO PUBLICAR ESTA CARPETA.\nInstancia: '+instance+'\nCOOP_V3_ENVIRONMENT=coop-v3-prod\nCOOP_V3_ENABLED=NO\nCOOP_V3_SIGNING_KEY: contenido de CLAVE-FIRMA-PRIVADA.pem\nCOOP_V3_TERMINAL: UUID de la nueva caja real, no experimental.\nNo activar hasta cerrar V2 y verificar respaldo.\n');
 for(const [name,data] of Object.entries(files))fs.writeFileSync(path.join(site,name),data);
 return {output,instance,enabled:false,files:Object.keys(files).length};
}
if(require.main===module){try{console.log(JSON.stringify(prepare(args(process.argv.slice(2))),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={prepare};
