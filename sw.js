// Il portale si apre anche senza linea: prima la rete, altrimenti l'ultima copia salvata. I dati non passano da qui.
const C='comodati-23zb',BASE=['./','tendine.js?v=23zb','app.js?v=23zb','manifest.webmanifest','img/icona-192.png','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(BASE)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('comodati-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url),mio=u.origin===location.origin,cdn=['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname);
  if(e.request.method!=='GET'||!(mio||cdn))return;
  const rete=()=>fetch(e.request).then(r=>{if(r.ok||r.type==='opaque'){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r});
  e.respondWith(cdn?caches.match(e.request).then(r=>r||rete()):rete().catch(()=>caches.match(e.request).then(r=>r||caches.match(e.request,{ignoreSearch:true})).then(r=>r||caches.match('./'))));
});
