const CACHE='coop-v3-authorized-test-ui-v9';
const ASSETS=['./index.html','./core.js','./app.js','./sync.js','./transport-test.js','./style.css','./manifest.webmanifest','./icon.svg','./admin.html','./admin.js','./reports.css','./reports.js','./ticket.css','./ticket.js','./offline-access.js','./backup.js','./diagnostics.js','./admin-view.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 const path=e.request.mode==='navigate'?(u.pathname.endsWith('/admin.html')?'./admin.html':'./index.html'):ASSETS.find(p=>new URL(p,self.registration.scope).href===u.href);
 if(path)e.respondWith((async()=>{
  const cache=await caches.open(CACHE),key=new URL(path,self.registration.scope);
  // Online: prefer the server version; offline: preserve the installed shell.
  try{
   const response=await fetch(e.request,{cache:'no-store'});
   if(response.ok){await cache.put(key,response.clone());return response;}
   const saved=await cache.match(key);return saved||response;
  }catch(error){
   const saved=await cache.match(key);if(saved)return saved;
   throw error;
  }
 })());
});
