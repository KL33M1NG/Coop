const CACHE='coop-v3-authorized-test-ui-v2';
const ASSETS=['./index.html','./core.js','./app.js','./sync.js','./transport-test.js','./style.css','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 const path=e.request.mode==='navigate'?'./index.html':ASSETS.find(p=>new URL(p,self.registration.scope).href===u.href);
 if(path)e.respondWith(caches.open(CACHE).then(c=>c.match(new URL(path,self.registration.scope))).then(r=>r||fetch(e.request)));
});
