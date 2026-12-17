const files = /*FILES*/[];
const shell = 'yahalloe-shell-'+files.join('-');
const images = 'yahalloe-images-v1';
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(shell).then(cache=>cache.addAll(['/index.html',...files])));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('yahalloe-shell-')&&k!==shell).map(k=>caches.delete(k)))));
});
async function artwork(request){
  const cache=await caches.open(images);
  const hit=await cache.match(request);
  let response;
  try {
    response=await fetch(request,{cache:'no-cache'});
  } catch(error) {
    if(hit)return hit;
    throw error;
  }
  if(response.ok && response.headers.get('content-type')?.startsWith('image/') && !/private|no-store/i.test(response.headers.get('cache-control')||'')){
    try{
      await cache.put(request,response.clone());
      const keys=await cache.keys();
      await Promise.all(keys.slice(0,Math.max(0,keys.length-80)).map(key=>cache.delete(key)));
    }catch{ /* Storage quota must not block viewing. */ }
  }
  return response;
}
self.addEventListener('fetch',event=>{
  const r=event.request,url=new URL(r.url);
  if(r.method!=='GET'||url.pathname.startsWith('/admin'))return;
  if(url.origin!==location.origin){
    if(r.destination==='image' && url.protocol==='https:' && !url.search &&
      ['cdn.myanimelist.net','media.kitsu.app','s4.anilist.co','media.kitsu.io'].includes(url.hostname)){
      event.respondWith(artwork(new Request(url.href,{credentials:'omit',mode:'cors'})).then(res=>res.ok?res:fetch(r)).catch(()=>fetch(r)));
    }
    return;
  }
  if(r.mode==='navigate' && /^\/(?:$|anime\/|collection\/|(?:collections|music|romcom|drama|about)\/?$)/.test(url.pathname)){
    event.respondWith(fetch(r).catch(()=>caches.open(shell).then(c=>c.match('/index.html'))));
  }else if(files.includes(url.pathname.slice(1))){
    // Precache and module requests can have different Origin headers. Only
    // these same-origin, content-hashed build files are invariant across origins.
    event.respondWith(caches.open(shell).then(async c=>(await c.match(r,{ignoreVary:true}))||fetch(r)));
  }else if(r.destination==='image' && /^\/(anime|assets)\//.test(url.pathname)){
    event.respondWith(artwork(r));
  }
});


