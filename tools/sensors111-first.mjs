import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writePCD} from '../src/lidar-files.js'
import {writeFile,mkdir} from 'node:fs/promises'
const out=process.env.SENSORS_OUT??'sensors-first'
await mkdir(out,{recursive:true})
const zone=+(process.argv[2]??0),ticks=+(process.argv[3]??420),weatherArg=JSON.parse(process.argv[4]??'{"hour":12.6}')
const L=await launch()
const {page}=L
await page.evaluate(POSE_JS)
console.log(await page.evaluate(([zone,ticks,weather])=>window.sensorPose({zone,ticks,weather}),[zone,ticks,weatherArg]))
const res=await page.evaluate(async()=>{
 const {makeLidar}=await import('./src/lidar.js')
 const v=lab.view,s=window.pose,w=window.wx
 const lid=makeLidar(v,{timing:true})
 for(const c of lid.defaults(s.ego.model||'concept'))lid.add({...c})
 v.update(s,w)
 const t0=performance.now()
 const clouds=await lid.scan(s,w)
 const t1=performance.now()
 const times=[]
 for(let i=0;i<5;i++){v.update(s,w);const a=performance.now();await lid.scan(s,w);times.push(performance.now()-a)}
 const out={}
 for(const [id,c] of Object.entries(clouds)){
  out[id]={n:c.n,xyz:b64(c.xyz),intensity:b64(c.intensity),ring:b64(c.ring),time:b64(c.time),ret:b64(c.ret),label:b64(c.label)}
 }
 return {out,first:t1-t0,times,stats:{...lid.stats},gl:v.renderer.getContext().getError()}
})
console.log('first scan ms',res.first,'times',res.times.map(x=>x.toFixed(1)).join(' '),res.stats,'gl',res.gl)
const dec=s=>Buffer.from(s,'base64')
for(const [id,c] of Object.entries(res.out)){
 console.log(id,c.n)
 const xyz=new Float32Array(dec(c.xyz).buffer.slice(0)),inten=new Uint8Array(dec(c.intensity)),ring=new Uint16Array(dec(c.ring).buffer.slice(0)),time=new Float32Array(dec(c.time).buffer.slice(0)),ret=new Uint8Array(dec(c.ret)),label=new Uint16Array(dec(c.label).buffer.slice(0))
 await writeFile(out+'/'+id+'.pcd',writePCD({n:c.n,xyz,intensity:inten,ring,time,ret,label}))
}
await page.screenshot({path:out+'/page.png'})
await L.close()
