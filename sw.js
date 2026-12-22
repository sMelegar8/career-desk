'use strict';
// Career Desk service worker (22 Dec 2026): offline copy of the app and its encrypted data, and phone notifications.
// Everything cached here is either public code or data already encrypted with the dashboard password.
const CACHE='career-desk-v1';
const SHELL=['./','manifest.webmanifest','icon.png','icon-512.png','badge.png'];
const scopePath=new URL(self.registration.scope).pathname;
const TARGET=/^[A-Za-z0-9_.:=-]{0,160}$/;

self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).catch(()=>{}).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('career-desk-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});

async function store(request,response){
  if(!response||response.status!==200||response.type!=='basic')return;
  const cache=await caches.open(CACHE),url=new URL(request.url);
  // One copy per file: an older revision (?v=...) of the same script is dropped.
  if(url.search)for(const key of await cache.keys()){const other=new URL(key.url);if(other.pathname===url.pathname&&other.search!==url.search)await cache.delete(key);}
  await cache.put(request,response);
}
async function cacheFirst(request){
  const cached=await caches.match(request);if(cached)return cached;
  const response=await fetch(request);store(request,response.clone()).catch(()=>{});return response;
}
async function networkFirst(request,revalidate){
  try{
    // 'no-cache' revalidates with the server: an unchanged multi-megabyte catalog comes back from the HTTP cache.
    const response=await fetch(revalidate?new Request(request.url,{cache:'no-cache',credentials:'same-origin'}):request);
    if(response.ok)store(request,response.clone()).catch(()=>{});
    return response;
  }catch(error){
    const cached=await caches.match(request,{ignoreSearch:request.mode==='navigate'})||(request.mode==='navigate'?await caches.match('./'):null);
    if(cached)return cached;throw error;
  }
}
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(scopePath))return;
  const path=url.pathname.slice(scopePath.length);
  // CV and posting files are fetched on demand; the PC dashboard API and this worker are never cached.
  if(path.startsWith('files/')||path.startsWith('api/')||path==='sw.js'||path.startsWith('oauth-callback'))return;
  if(url.searchParams.has('v')){event.respondWith(cacheFirst(request));return;}
  event.respondWith(networkFirst(request,/\.(enc|json)$/.test(path)));
});

self.addEventListener('push',event=>{
  let data={};try{data=event.data?event.data.json():{};}catch{}
  const text=(value,limit)=>typeof value==='string'?value.slice(0,limit):'';
  const target=typeof data.target==='string'&&TARGET.test(data.target)?data.target:'today';
  event.waitUntil(self.registration.showNotification(text(data.title,120)||'Career Desk',{
    body:text(data.body,240),tag:text(data.id,120)||'career-desk',icon:'icon.png',badge:'badge.png',lang:'it',
    timestamp:Date.parse(data.at)||Date.now(),data:{target},actions:[{action:'open',title:'Apri'}]}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const value=event.notification.data&&event.notification.data.target,target=typeof value==='string'&&TARGET.test(value)?value:'today';
  event.waitUntil((async()=>{
    for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
      if(client.url.startsWith(self.registration.scope)){await client.focus();client.postMessage({type:'career-open',target});return;}
    }
    await self.clients.openWindow(self.registration.scope+'#'+target);
  })());
});
