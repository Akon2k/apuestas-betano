'use strict';
// Scope-specific prefix keeps other GitHub Pages applications' caches intact.
const PREFIX='betano-'+self.registration.scope+'-',CACHE=PREFIX+'b227a9ae26978f63';
const FILES=['./','./index.html','./panel.css','./minimal.css','./panel.js','./static.js','./insights.js','./simulation.js','./wallet.js','./pwa.js','./manifest.webmanifest','./icon-192.png','./icon-512.png',...["./datos/football.json", "./datos/tennis.json", "./datos/nba.json", "./datos/nfl.json"]];
const URLS=new Set(FILES.map(file=>new URL(file,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(FILES);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);url.search='';
 if(!URLS.has(url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const cached=async()=>{
   const hit=await cache.match(url.href);
   if(!hit)return null;
   const headers=new Headers(hit.headers);headers.set('X-Betano-Offline','1');
   return new Response(hit.body,{status:hit.status,statusText:hit.statusText,headers});
  };
  let response;
  try{
   response=await fetch(event.request);
  }catch{
   return (await cached())||new Response('Sin datos guardados para esta vista.',{status:503});
  }
  if(response.ok){
   try{await cache.put(url.href,response.clone());}catch{/* Caché llena o cuota agotada: se sirve la respuesta igual. */}
   return response;
  }
  if(response.status>=500){
   const fallback=await cached();
   if(fallback)return fallback;
  }
  return response;
 })());
});
