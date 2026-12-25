// Recompute the published checks using disk artifacts and Node, outside Chrome.
import {readFileSync as file} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {unpack,validateManifest} from '../src/data.js'
import {decodePair} from '../src/raster.js'
import {createSim,step,pilot} from '../src/sim.js'
const read=name=>file('evidence/'+name)
const json=name=>JSON.parse(read(name))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const pack=file('public/campus88.glb')
assert.equal(sha(pack),'366d53e7872aa26509411b3db891c5b3c772f637b1298f4c5582ddfe3056d397')
const capture=json('campus88.json'),motion=json('motion88.json')
const {meta,files}=await unpack(new Blob([read('campus88.zip')]))
const s=createSim(meta.zone,meta.config)
assert.equal(meta.zone,20);assert.equal(meta.config.cityScan,true);assert.equal(meta.config.suspension,1)
let samples=0
for(const [i,row] of meta.frames.entries()){
 assert.equal(row.tick,i*3)
 while(s.tick<row.tick)step(s,pilot(s))
 assert.equal(row.contacts,0)
 for(const name of ['x','z','v','h'])assert.ok(Math.abs(s.ego[name]-row.ego[name])<1e-8)
 for(const name of ['heave','pitch','roll','heaveRate','rollRate','pitchRate'])assert.ok(Math.abs(s.ego.ride[name]-row.ego.ride[name])<1e-8)
 assert.equal(!!row.paths.front,i%4===0)
 if(!row.paths.front)continue
 const r=row.rasters.front
 assert.equal(files[row.paths.front][0],255)
 decodePair(files[r.depth],files[r.instance],640,360)
 samples++
}
assert.ok(meta.frames[0].ego.s<436&&s.ego.s>478)
assert.equal(samples,70);assert.equal(meta.frames.length,280)
assert.equal(capture.metrics.samples,samples);assert.equal(capture.metrics.labels,140)
assert.ok(capture.metrics.error<1e-6&&capture.metrics.scan.depth>0)
for(const [key,value] of [['cityScan',false],['ego',{...meta.frames[0].ego,ride:null}],['nav',{lanes:{current:97}}]]){
 const row=meta.frames[0],old=row[key]
 row[key]=value
 assert.throws(()=>validateManifest(meta,files),/3DGS|suspension|lane guidance/)
 row[key]=old
}
const delta={}
for(const c of capture.meta.rig){
 const r=['on','off'].map(setting=>{
  const stem='campus88-'+setting+'-'+c.name
  return decodePair(read(stem+'-z.png'),read(stem+'-id.png'),c.width,c.height)
 })
 const n=r[0].depth.reduce((sum,z,i)=>sum+(z!==r[1].depth[i]),0)
 assert.ok(n>1000);assert.deepEqual(r[0].instance,r[1].instance)
 delta[c.name]=n
}
assert.equal(Object.keys(delta).length,4)
for(const {times,n,median,p95,on,passes} of capture.bench){
 assert.equal(n,times.length);assert.equal(n,24)
 times.sort((a,b)=>a-b)
 assert.equal(median,(times[(n-1)>>1]+times[n>>1])*.5);assert.equal(p95,times[Math.ceil(.95*n)-1])
 assert.equal(passes>0,on)
}
assert.equal(motion.trace.length,320)
for(const [i,[t]] of motion.trace.entries())assert.equal(t,i*3+(i>=160?480:0))
for(const i of [1,2,3])assert.equal(motion.peak[i-1],Math.max(...motion.trace.map(row=>Math.abs(row[i]))))
for(const [name,n] of [['campus',280],['motion',320]]){
 const f='evidence/TaniWorld-'+name+'88.mp4'
 const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_streams','-of','json',f],{windowsHide:true})).streams[0]
 assert.equal(+stream.nb_read_frames,n);assert.equal(+stream.duration,n/20)
 console.log(f,stream.width,stream.height,n,sha(file(f)))
}
console.log('Verified 280 poses and',samples,'map pairs. Changed depth pixels',delta)
