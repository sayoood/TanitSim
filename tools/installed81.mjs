import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
const read=async n=>JSON.parse(await readFile('evidence/'+n+'.json'))
const stage=await read('weather81-match'),live=await read('weather81-installed')
assert.equal(stage.settings.build,live.settings.build)
assert.deepEqual(stage.settings.depth,live.settings.depth)
assert.deepEqual(live.errors,[])
let jpegs=0
for(const x of live.snapshots){
 const ref=stage.snapshots.find(s=>s.i===x.i&&s.sky===x.sky&&x.roadWeather===s.roadWeather)
 assert.deepEqual(x.hash,ref.hash)
 for(const [name,hash] of Object.entries(x.hash)){
  jpegs++
  if(name==='CAM_F0'||name==='CAM_R0'&&x.i===64){
   const key='weather81-installed-'+x.sky+(x.roadWeather?'-new-':'-old-')+x.i+'-'+name
   assert.equal(digest(await readFile('evidence/'+key+'.jpg')),hash)
  }
 }
}
assert.equal(jpegs,144)
const keys=await read('arrows81'),film=await read('crossing81'),movie=await read('crossing81-video')
assert.equal(keys.build,live.settings.build)
assert.equal(keys.build,film.build)
assert.equal(keys.url,film.url)
assert.equal(keys.errors.length+film.errors.length,0)
assert.equal(keys.results.reduce((n,x)=>n+x.rows.length,0),527)
let p=0
for(const r of keys.results){
 let held=new Set()
 for(const s of r.rows){
  if(s.tick>=8340){
   const f=film.frames[p++]
   assert.equal(f.name,r.name)
   assert.deepEqual([...held],f.held)
   for(const [k,v] of Object.entries(s))if(k!=='status')assert.equal(f[k],v)
  }
  for(const key of r.actions[s.tick]||[])if(key.startsWith('+'))held.add(key.slice(1));else held.delete(key.slice(1))
 }
}
assert.equal(p,428)
assert.equal(+movie.info.nb_read_frames,p)
assert.equal(film.sha256,movie.input)
assert.equal(digest(await readFile('evidence/TaniWorld-crossing81.mp4')),movie.sha256)
console.log('Verified',jpegs,'sensor images, depth checks,',p,'drone samples and keyboard video.')
