// Validate saved image/label pairs, including wind, without booting Chrome.
import {readFileSync as file} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {unzipSync} from '../vendor/fflate.js'
import {decodePair} from '../src/raster.js'
import assert from 'node:assert/strict'
const sha=data=>createHash('sha256').update(data).digest('hex')
const prefix='evidence/edge90-'
const read=name=>file(prefix+name)
const results=[]
for(const key of ['base','field']){
 const m=JSON.parse(read(key+'.json'))
 const raw=read(key+'.zip')
 assert.equal(m.archive,sha(raw))
 const z=unzipSync(raw)
 assert.equal(m.stats.length,9)
 assert.equal(m.meta.rig.length,4)
 assert.equal(Object.keys(z).length,108)
 const images=new Map()
 for(const shot of m.stats){
  assert.equal(sha(read(key+'-'+shot.place+'.jpg')),shot.sha256)
  for(const [name,hash] of Object.entries(shot.hashes))assert.equal(sha(z[shot.place+'/'+name]),hash)
  for(const {name,width,height} of m.meta.rig){
   const f=shot.place+'/'+name
   const frame=decodePair(z[f+'-z.png'],z[f+'-id.png'],width,height)
   const {depth,stats}=frame,sky=depth.reduce((n,x)=>n+(x===0),0)
   assert.ok(sky<width*height*.78)
   const row=m.rows.find(r=>r.id===name&&r.place===shot.place)
   assert.equal(row.visible,width*height-sky)
   assert.equal(row.actors,stats.size)
   images.set(f,frame)
  }
 }
 for(const row of m.costs){
  const sorted=[...row.ms].sort((a,b)=>a-b)
  assert.equal(sorted.length,21)
  assert.equal(sorted[10],row.median)
  assert.equal(sorted[19],row.p95)
 }
 const video=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v','-show_streams','-of','json',prefix+key+'.mp4'],{windowsHide:true})).streams[0]
 assert.equal(+video.nb_frames,360)
 assert.equal(+video.duration,15)
 results.push({m,images})
}
const [a,b]=results
assert.deepEqual(a.m.meta.rig,b.m.meta.rig)
assert.equal(a.m.meta.build,'TaniWorld 0.89.1')
assert.equal(b.m.meta.build,'TaniWorld 0.90.0')
function dif(x,y){
 let pixels=0
 assert.equal(x.length,y.length)
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])pixels++
 return pixels
}
let changes=0,ids=0
for(const [f,x] of a.images){
 const y=b.images.get(f)
 changes+=dif(x.depth,y.depth)
 ids+=dif(x.instance,y.instance)
}
function wind(r){
 let depth=0,ids=0
 for(const {name} of r.m.meta.rig){
  const x=r.images.get('wind/'+name),y=r.images.get('calm/'+name)
  depth+=dif(x.depth,y.depth)
  ids+=dif(x.instance,y.instance)
 }
 return {depth,ids}
}
const oldWind=wind(a),newWind=wind(b)
assert.ok(changes>0)
assert.ok(newWind.depth>0)
console.log({changes,ids,oldWind,newWind,...b.m.meta.scenery})
for(const x of results)console.log(x.m.meta.build,x.m.costs.map(c=>[c.a,+c.median.toFixed(2),+c.p95.toFixed(2)]))
