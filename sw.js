const CACHE='vh-nyheder-1.0.3';
const SHARED=['../vh-faelles/vh-header.css','../vh-faelles/vh-header.js','../vh-faelles/vh-logo.png'].map(p=>new URL(p,self.registration.scope).href);
const FILES=['./','./index.html','./style.css','./app.js','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>(async()=>{await c.addAll(FILES);await Promise.all(SHARED.map(url=>c.add(new Request(url,{cache:'reload'})).catch(()=>{})))})()).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vh-nyheder-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 const shared=SHARED.includes(u.href);
 if(e.request.method!=='GET'||u.origin!==location.origin||(!shared&&!u.href.startsWith(self.registration.scope)))return;
 if(shared){e.respondWith((async()=>{
  const c=await caches.open(CACHE);
  try{const r=await fetch(e.request,{cache:'no-cache'});if(r.ok){try{await c.put(e.request,r.clone())}catch{}return r}return await c.match(e.request)||r}catch{return await c.match(e.request)||Response.error()}
 })());return;}
 e.respondWith(fetch(e.request).catch(async()=>await caches.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await caches.match('./index.html'):Response.error())));
});
