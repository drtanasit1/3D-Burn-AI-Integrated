const VERSION = "a5821a2d55c68455e7f7"
const ASSETS = [{"path":"anatomy.html","bytes":9981,"sha256":"b36bb98e5d0ac26267564dc5cfb5a4379c6d08f73489e1ceec65b2f5d3b3ab40","group":"shell"},{"path":"assets/anatomy-CpOYlI-V.js","bytes":35916,"sha256":"923c9922a4909fa0b94b4d147b0b851fce347515acee7a7c007a85ffb9f965d8","group":"shell"},{"path":"assets/anatomy-case-afYzQ1h_.js","bytes":19564,"sha256":"2457651de347750f2fb9d1a284a1acbec428f5bab345e99db3da6a43ebe1e820","group":"shell"},{"path":"assets/anatomy-e23GkPpp.css","bytes":11984,"sha256":"4b62d68c07298f80708c04ddde3d671cdac17c6d5b8b29d7fc9bcbb304f48041","group":"shell"},{"path":"assets/case-2mjrbOiE.js","bytes":53435,"sha256":"d60741c8fb4e90a46deec8d2e5b1362cf8e0b185556f3b7d8296b91dbbc85f47","group":"shell"},{"path":"assets/case-B731lJRW.css","bytes":10550,"sha256":"0e215409944efe105bd32d6847580fc7fa6ab1b76d71f68ae0d7b770aa0a2a14","group":"shell"},{"path":"assets/segmentation-worker-B0V6SvMq.js","bytes":5337,"sha256":"ad648da66a27363b5c7d6b29fa91f7b1c7a804ee05bd319fc237d576171535d0","group":"shell"},{"path":"icons/app-192.png","bytes":5489,"sha256":"87e1137cb32a9e68edba1b6505f2c37b60f83c0e2fb6838abcba35a7635e9d45","group":"shell"},{"path":"icons/app-512.png","bytes":13482,"sha256":"e9d0748abb9459a1b19dfaabd90a323094a9a94eadeca128d97b45be05b74042","group":"shell"},{"path":"icons/apple-touch-180.png","bytes":5129,"sha256":"2f6d3c4168b795bc905ae5d4c4d8cfb11db3e84a844c5c007387157801bcd1bc","group":"shell"},{"path":"icons/maskable-512.png","bytes":11378,"sha256":"6ef9fb8c08ce980dcb0e1ad11b5b2f2720f8a32bca18f34ebc8ef71886fc4418","group":"shell"},{"path":"index.html","bytes":13782,"sha256":"e3d32b858081d0b12e1e7c018b0fc4f7ea2719316541ad6feb81f68dc305effa","group":"shell"},{"path":"manifest.webmanifest","bytes":758,"sha256":"bc98ecb4871a3a3d2cd3263e497d40ac2df4ea96550a0a833f740d9a0dfcb5ec","group":"shell"}]
const scope=self.registration.scope
const prefix='integrated-burn-ai-lite:'+scope+':'
const cacheName=prefix+VERSION
const allowed=new Map(ASSETS.map(asset=>[new URL(asset.path,scope).href,asset]))
const entry=new URL('index.html',scope).href
let preparation

async function verify(response,asset){
 if(!response?.ok)return false
 const bytes=await response.arrayBuffer()
 if(bytes.byteLength!==asset.bytes)return false
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('')===asset.sha256
}

async function ensure(cache,asset){
 const url=new URL(asset.path,scope).href
 const existing=await cache.match(url)
 if(await verify(existing,asset))return
 if(existing)await cache.delete(url)
 const fresh=await fetch(url,{cache:'reload',redirect:'error',credentials:'omit'})
 if(!await verify(fresh.clone(),asset))throw Error('Asset integrity check failed')
 await cache.put(url,fresh)
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  for(const asset of ASSETS.filter(item=>item.group==='shell'))await ensure(cache,asset)
 })())
})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Limit cleanup to this exact app scope, and only at activation.
 for(const key of await caches.keys())if(key.startsWith(prefix) && key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('message',event=>{
 if(event.data==='activate-update'){event.waitUntil(self.skipWaiting());return}
 if(event.data!=='prepare-offline' || !event.ports[0])return
 const port=event.ports[0]
 const ports=preparation?.ports??new Set()
 ports.add(port)
 if(!preparation){
  const publish=(state,completed,total)=>{for(const client of ports)client.postMessage({state,completed,total})}
  const done=(async()=>{
   const cache=await caches.open(cacheName)
   for(const [state,group] of [['shell','shell']]){
    const assets=ASSETS.filter(asset=>asset.group===group)
    publish(state,0,assets.length)
    for(const [index,asset] of assets.entries()){
     await ensure(cache,asset)
     publish(state,index+1,assets.length)
    }
   }
   publish('verify',0,ASSETS.length)
   const keys=await cache.keys()
   if(keys.length!==allowed.size || keys.some(key=>!allowed.has(key.url)))throw Error('Unexpected cache entries')
   for(const [index,asset] of ASSETS.entries()){
    if(!await verify(await cache.match(new URL(asset.path,scope).href),asset))throw Error('Cached asset integrity check failed')
    publish('verify',index+1,ASSETS.length)
   }
   publish('ready')
  })().catch(()=>publish('failed')).finally(()=>{preparation=undefined})
  preparation={ports,done}
 }
 event.waitUntil(preparation.done)
})
self.addEventListener('fetch',event=>{
 const {request}=event
 if(request.method!=='GET')return
 const url=request.mode==='navigate' && request.url===scope?entry:request.url
 if(!allowed.has(url))return
 event.respondWith((async()=>await (await caches.open(cacheName)).match(url) || fetch(request))())
})

