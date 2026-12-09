const VERSION = "8b454ef6c58b02e06489"
const ASSETS = [{"path":"anatomy.html","bytes":9926,"sha256":"e76554a757e596bc7fcf6bf2d239d201c4b3abfa3bb38daff5b13fb39b5e2fac","group":"shell"},{"path":"assets/anatomy-CV3Yaxvw.js","bytes":37068,"sha256":"17ad164e70b90736d5ebe0bea47bd0ba5ef7a1fccc0a3016f0977ac1c61faa79","group":"shell"},{"path":"assets/anatomy-CdIhmpCm.css","bytes":12212,"sha256":"2657b311ff5cd28d33614e121bf237f5adfb55743ec2081336fd68fa6b4edf1e","group":"shell"},{"path":"assets/anatomy-case-D_J3Dj1K.js","bytes":19566,"sha256":"d4ff456fc5fa6c10631d7a8c733db91d74242d9783527156ed94c2528f537694","group":"shell"},{"path":"assets/case-CaM9mmw0.js","bytes":53435,"sha256":"ef07f2a3cdfb38f8ba5d5e24fb4b7367b5c7298ea6c5ebd705266b2ebe6fbb89","group":"shell"},{"path":"assets/case-iWmvAi_C.css","bytes":10604,"sha256":"609b8539ec3c1293f29b0a1531c55779e1a501b50cdd2a557385a11ad6b7daf7","group":"shell"},{"path":"assets/segmentation-worker-B0V6SvMq.js","bytes":5337,"sha256":"ad648da66a27363b5c7d6b29fa91f7b1c7a804ee05bd319fc237d576171535d0","group":"shell"},{"path":"icons/app-192.png","bytes":5489,"sha256":"87e1137cb32a9e68edba1b6505f2c37b60f83c0e2fb6838abcba35a7635e9d45","group":"shell"},{"path":"icons/app-512.png","bytes":13482,"sha256":"e9d0748abb9459a1b19dfaabd90a323094a9a94eadeca128d97b45be05b74042","group":"shell"},{"path":"icons/apple-touch-180.png","bytes":5129,"sha256":"2f6d3c4168b795bc905ae5d4c4d8cfb11db3e84a844c5c007387157801bcd1bc","group":"shell"},{"path":"icons/maskable-512.png","bytes":11378,"sha256":"6ef9fb8c08ce980dcb0e1ad11b5b2f2720f8a32bca18f34ebc8ef71886fc4418","group":"shell"},{"path":"index.html","bytes":13790,"sha256":"a651ca9c7e5ced8d3e2784a1107b252c353c393e1a47b88f25ba8229c16328b3","group":"shell"},{"path":"manifest.webmanifest","bytes":760,"sha256":"e2b0f653978de89e1129134f9885eb30806b97f37941881ab586c23f9e7da710","group":"shell"}]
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

