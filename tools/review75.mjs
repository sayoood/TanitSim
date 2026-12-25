import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const file=n=>readFile('evidence/'+n)
const load=async n=>JSON.parse(await file(n+'.json'))
const result=await file('crossing75-results.json'),source=JSON.parse(result),probe=await load('probe75')
assert.equal(probe.source,hash(result))
const {rows}=source
const key=(await load('key74-installed')).checks.standing72
const cams=['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
const images=[],latency={}
assert.equal(rows.length,41);assert.equal(probe.rows.length,41)
assert.equal(source.tracker,'arc-ddc-v2')
assert.equal(source.checkpoint,'f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4')
assert.equal(source.engine,'1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd')
const quant=(vals,f)=>[...vals].sort((a,b)=>a-b)[Math.ceil(vals.length*f)-1]
const timing=vals=>({n:vals.length,median:quant(vals,.5),p95:quant(vals,.95),under100:vals.filter(x=>x<100).length})
const samples=[]
for(const [tag,digest] of [['old',source.reference],['new',source.comparison]]){
 const bytes=await file('crossing75-'+tag+'.zip')
 assert.equal(hash(bytes),digest)
 const zip=unzipSync(bytes),m=JSON.parse(new TextDecoder().decode(zip['manifest.json']))
 assert.equal(m.info.build,tag==='old'?'TaniWorld 0.73.0':'TaniWorld 0.74.0')
 assert.equal(m.poses.length,41)
 assert.deepEqual(key.keys,m.keys)
 assert.deepEqual(m.info.rig.map(c=>c.name),cams)
 assert.ok(m.info.rig.every(c=>c.width===960&&c.height===512&&c.fps===10&&c.distortion.model==='brown-conrady'))
 if(samples.length){
  for(const k of ['w','cfg','rig','quality'])assert.deepEqual(m.info[k],samples[0].info[k])
 }
 samples.push(m)
 latency['capture_'+tag]=timing(m.poses.map(r=>r.ms))
 for(const [i,p] of m.poses.entries()){
  const tick=8340+6*i
  assert.deepEqual(p.row,key.rows.find(r=>r.tick===tick))
  assert.equal(p.packet.tick,tick)
  assert.equal(p.packet.t_us,139000000+100000*i)
  assert.equal(p.packet.navigation.command,'straight')
  assert.deepEqual(p.packet,samples[0].poses[i].packet)
  assert.equal(p.packet.ego.vx,p.row.v)
  assert.equal(p.packet.ego.tire_steering_angle||0,-p.row.steer||0)
  assert.equal(rows[i].tick,tick);assert.equal(probe.rows[i].tick,tick)
  images[i]??={}
  images[i][tag]=cams.map(c=>{
   const f=p.views[c],data=zip[f.path]
   assert.equal(hash(data),f.sha)
   return Buffer.from(data).toString('base64')
  })
 }
}
const action=p=>p.controls[1]>0?'Power':p.controls[2]>0?'Brake':'Coast'
const gap=(a,b)=>Math.max(...a.path.map(([x,y],j)=>Math.hypot(x-b.path[j][0],y-b.path[j][1])))
function validate(p){
 assert.equal(p.path.length,20)
 assert.ok(p.path.every(a=>a.length===3&&a.every(Number.isFinite)))
 assert.ok(p.controls.length===3&&p.controls.every(Number.isFinite))
 assert.ok(p.ms>0&&Number.isInteger(p.index)&&Number.isFinite(p.value))
 assert.match(p.sha256,/^[a-f0-9]{64}$/)
}
const modes=['scene','precision','right',...cams]
const pairs=(r,m)=>m==='scene'?[r.native.old,r.native.new]:m==='precision'?[r.native.new,r.graph.new]:
 m==='right'?[r.native.new,r.right]:[r.graph.old,r.only[m]]
for(const [i,r] of rows.entries()){
 const pose=samples[1].poses[i].row
 r.pose=pose
 r.only=probe.rows[i].only;r.right=probe.rows[i].right
 assert.deepEqual(r.different,cams.filter((c,k)=>images[i].old[k]!==images[i].new[k]))
 for(const name of modes)for(const p of pairs(r,name))validate(p)
 for(const mod of ['native','graph']){
  const d=r[mod].delta
  assert.equal(d.index_same,r[mod].old.index===r[mod].new.index)
  assert.ok(Math.abs(d.max_xy_m-gap(r[mod].old,r[mod].new))<1e-8)
 }
}
// Transform the remaining manual rear-axle trace into this tick's forward / left axes.
function axle(r){return [r.x-1.324*Math.sin(r.h),r.z+1.324*Math.cos(r.h)]}
for(const [i,r] of rows.entries()){
 const a=axle(r.pose),s=Math.sin(r.pose.h),c=Math.cos(r.pose.h)
 r.future=[]
 for(let j=i+2;j<rows.length;j+=2){
  const pt=axle(rows[j].pose),dx=pt[0]-a[0],dz=pt[1]-a[1]
  r.future.push([s*dx-c*dz,-c*dx-s*dz])
 }
}
const summary={}
for(const m of modes){
 const t=rows.map(r=>{
  const [a,b]=pairs(r,m)
  return {tick:r.tick,index:a.index===b.index,raw:a.sha256===b.sha256,pedal:action(a)===action(b),
    steer:Math.sign(a.controls[0])===Math.sign(b.controls[0]),steerChange:Math.abs(a.controls[0]-b.controls[0]),
    gap:gap(a,b)}
 })
 const worst=t.reduce((a,b)=>a.gap>=b.gap?a:b)
 summary[m]={index:t.filter(r=>r.index).length,raw:t.filter(r=>r.raw).length,pedal:t.filter(r=>r.pedal).length,
  steer:t.filter(r=>r.steer).length,steerDelta:Math.max(...t.map(r=>r.steerChange)),max:worst.gap,worst:worst.tick,
  median:quant(t.map(r=>r.gap),.5),p95:quant(t.map(r=>r.gap),.95)}
}
const repeats={}
for(const mode of ['native','graph']){
 for(const tag of ['old','new'])latency[mode+'_'+tag]=timing(rows.map(r=>r[mode][tag].ms))
 const repeated=rows.filter(r=>r[mode].repeat)
 assert.equal(repeated.length,5)
 repeats[mode]=repeated.filter(r=>r[mode].repeat.sha256===r[mode].new.sha256).length
}
const manual={}
for(const [name,get] of [['old',r=>r.native.old],['new',r=>r.native.new],['right',r=>r.right]]){
 manual[name]={}
 for(const sec of [1,2]){
  const i=5*sec-1
  const d=rows.filter(r=>r.future.length>i).map(r=>Math.hypot(get(r).path[i][0]-r.future[i][0],get(r).path[i][1]-r.future[i][1]))
  manual[name][sec]={n:d.length,mean:d.reduce((a,b)=>a+b)/d.length,median:quant(d,.5),max:Math.max(...d)}
 }
}
const report={summary,latency,repeats,manual,source:hash(result),probe:hash(await file('probe75.json'))}
console.log(JSON.stringify(report))
await writeFile('evidence/review75.json',JSON.stringify(report,null,2))
const template=await readFile(new URL('./crossing75.html',import.meta.url),'utf8')
const data={rows,summary,cams,images}
await writeFile('evidence/TaniWorld-crossing75.html',template.replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
