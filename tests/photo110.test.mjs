import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir,stat} from 'node:fs/promises'
import {once} from 'node:events'
import {serve} from '../server.mjs'
import {skies} from '../src/skies.js'
import {captures,skyMix,lightState,groundAlbedo} from '../src/atmosphere.js'
import {conditions} from '../src/conditions.js'

const root=new URL('../',import.meta.url)
test('110 • the server delivers every asset that the sources load',async()=>{
 const wanted=new Set(captures.map(([n])=>'public/sky-'+n+'.jpg'))
 for(const f of await readdir(new URL('src/',root)))if(f.endsWith('.js')){
  const text=await readFile(new URL('src/'+f,root),'utf8')
  for(const [,name] of text.matchAll(/['"`]((?:\.\/)?public\/[A-Za-z0-9_-]+\.[a-z0-9]+)['"`]/g))wanted.add(name.replace('./',''))
 }
 for(const n of ['foliage.png','foliage-n.jpg','bark.jpg','tarmac.jpg','tarmac-n.jpg','turf.jpg','sky-base.hdr','fox.glb'])wanted.add('public/'+n)
 const arbor=await readFile(new URL('src/arbor.js',root),'utf8')
 for(const [,n] of arbor.matchAll(/'([a-z-]+\.(?:png|jpg|webp))'/g))assert.ok(wanted.has('public/'+n),n)
 const server=serve(0);await once(server,'listening')
 try{
  for(const name of wanted){
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/'+name)
   assert.equal(r.status,200,name);assert.equal((await r.arrayBuffer()).byteLength,(await stat(new URL(name,root))).size,name)
  }
  assert.equal((await fetch('http://127.0.0.1:'+server.address().port+'/Keys.txt')).status,404)
 }finally{server.close()}
})
test('110 • the photographic image is the default and lamps are LED',()=>{assert.equal(skies.photo,true);assert.equal(skies.sodium,false)})
test('110 • light is finite, repeatable and ordered for every kind of weather',()=>{
 for(let seed=1;seed<400;seed++){
  const w={...skies,...conditions(seed).w},a=lightState(w),mix=skyMix(w)
  assert.deepEqual(a,lightState(w))
  assert.ok(Object.values(a).flat().every(Number.isFinite))
  assert.ok(a.exposure>1&&a.exposure<6&&a.sun.every(v=>v>=0)&&a.crisp>=0&&a.crisp<=1)
  assert.ok(mix.length>=1&&mix.length<=4)
  assert.ok(Math.abs(mix.reduce((n,m)=>n+m.weight,0)-1)<1e-9)
 }
 const noon=lightState({...skies,hour:12,clouds:.1}),grey=lightState({...skies,hour:12,clouds:1}),night=lightState({...skies,hour:23})
 assert.ok(noon.direct>3*noon.ambient&&grey.direct<.05*noon.direct&&night.direct===0)
 assert.equal(noon.crisp,1);assert.equal(grey.crisp,0)
 assert.ok(night.sky<noon.sky/10)
 assert.ok(groundAlbedo({...skies,snow:1})[1]>4*groundAlbedo(skies)[1])
})
