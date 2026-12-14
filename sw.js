const CACHE='tat-shell-v1-3-2';
const SHELL=['./','./index.html','./style.css?v=1.3.2','./app.js?v=1.3.2','./inspiration.js?v=1.3.2','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tat-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!SHELL.some(p=>new URL(p,self.registration.scope).href===u.href))return;e.respondWith(fetch(e.request,{cache:'no-cache'}).catch(()=>caches.match(e.request).then(r=>r||Response.error())));});
