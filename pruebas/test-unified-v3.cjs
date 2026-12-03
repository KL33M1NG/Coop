const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {actionFor}=require('../pwa-v3-pruebas/admin-view.js');
const {singleFlight}=require('../pwa-v3-pruebas/sync.js');
assert.equal(actionFor('history'),'obtenerHistorial');assert.equal(actionFor('stats'),'obtenerEstadisticas');assert.equal(actionFor('closures'),'obtenerCierres');assert.throws(()=>actionFor('SALE'));assert.throws(()=>actionFor('__proto__'));
const elements=new Map(),items=[];
function element(){return{hidden:false,disabled:false,value:'',textContent:'',classList:{toggle(){},contains(){return false;}},setAttribute(){},replaceChildren(){},querySelector(){return element();}};}
function get(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);}
let role='ADMIN',mounted=null;
const ctx=vm.createContext({console,document:{getElementById:get,body:element()},navigator:{onLine:true,locks:{request:(_n,_o,cb)=>cb(null)}},window:{addEventListener(){}},localStorage:{getItem(){return null;},setItem(){}},setInterval(){},setTimeout,clearTimeout,confirm:()=>false,AbortController,CoopSync:{singleFlight},CoopTestTransport:{createTransport:()=>({})},CoopAdminView:{mount:(_host,args)=>{mounted=args;}},fetch:async(_url,options)=>{
 const data=options.method==='POST'?JSON.parse(options.body):null;items.push(data?.accion||'marker');
 return {ok:true,json:async()=>data?.accion==='login'?{ok:true,rol:role,token:'test-session'}:data?.accion==='logout'?{ok:true}:{ok:true,environment:'coop-v3-test',protocol:1}};
}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../pwa-v3-pruebas/app.js'),'utf8'),ctx);
(async()=>{
 await new Promise(r=>setImmediate(r));
 get('endpoint').value='https://script.google.com/macros/s/TEST_ONLY/exec';get('password').value='ficticia';
 await get('login').onsubmit({preventDefault(){}});
 assert.equal(mounted.role,'ADMIN');assert.equal(get('roleBadge').textContent,'ADMIN');assert.equal(get('panel').hidden,true);assert.ok(!items.includes('terminalV3Status'));
 await mounted.onClose();assert.equal(get('roleBadge').textContent,'Acceso');
 role='VENTAS';get('password').value='ficticia';
 await get('login').onsubmit({preventDefault(){}});
 assert.match(get('message').textContent,/otra pestaña/);assert.equal(items.at(-1),'logout');assert.equal(get('panel').hidden,true);
 console.log('OK: entrada común, ADMIN sin bloqueo de caja, VENTAS requiere bloqueo, cierre de token temporal, acciones administrativas limitadas.');
})().catch(e=>{console.error(e);process.exitCode=1;});
