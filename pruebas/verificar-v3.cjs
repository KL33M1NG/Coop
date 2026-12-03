// Ejecutor local: no llama a Google ni escribe en producción.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),client=path.join(root,'pwa-v3-pruebas');
const tests=['test-core-v3.cjs','test-sync.cjs','test-transport.cjs','test-ticket-v3.cjs','test-reports-v3.cjs','test-offline-access-v3.cjs','test-backup-v3.cjs','test-unified-v3.cjs','test-diagnostics-v3.cjs'];
const tasks=fs.readdirSync(client).filter(n=>n.endsWith('.js')).map(n=>['--check',path.join(client,n)]);
tasks.push(...tests.map(n=>[path.join(__dirname,n)]));
if(process.argv[2])tasks.push([path.join(__dirname,'test-integracion-v3.cjs'),path.resolve(process.argv[2])]);
let failures=0;
for(const args of tasks){const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});if(r.status!==0||r.error){failures++;console.error('FALLÓ:',args.join(' '));}}
console.log('RESULTADO:',tasks.length-failures+'/'+tasks.length,'comprobaciones locales superadas.');
if(!process.argv[2])console.log('Integración con backend privado omitida: proporcionar ruta a Codigo.js del ZIP de pruebas.');
process.exitCode=failures?1:0;
