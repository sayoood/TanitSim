// Project two candidate trajectories onto the original, untouched camera JPEGs.
// Rear-axle coordinates are forward / left. The road surface here is level.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import {cameraTransform,sourceBounds,pixel} from '../src/projection.js'
import {ideal} from '../src/calibrated.js'
import {rearOffset} from '../src/catalog.js'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const read=name=>readFileSync('evidence/'+name)
const json=name=>JSON.parse(read(name+'.json'))
const observed=json('margin107'),models=json('infer107'),summary=json('review107-raw')
const ranks=json('ranking107'),cases=[]
const transforms=cam=>{
 const transform=cameraTransform({x:0,z:0,h:0},cam),[W,H]=sourceBounds(cam),k=cam.K
 return ([forward,left])=>{
  const [x,y,z]=transform(-left,.01,rearOffset({model:'q4'})-forward)
  if(z<.1||Math.abs(x)>W*z||Math.abs(y)>H*z)return null
  const [u,v]=pixel(cam,[x,y,z])
  if(u<0||u>960||v<0||v>512)return null
  const [a,b]=ideal((u-k[0][2])/k[0][0],(v-k[1][2])/k[1][1])
  assert.ok(Math.hypot((a-x/z)*k[0][0],(b-y/z)*k[1][1])<.003)
  return [u,v]
 }
}
for(const [kind,tick,hour] of [['night-new',1212,21.5],['day-new',1278,14.2],['day-new',1422,14.2],['pilot',1044,14.2]]){
 const pilot=kind==='pilot',src=pilot?'orchard107-installed':'drive107-installed-'+kind
 const buf=read(src+'.zip')
 assert.equal(hash(buf),pilot?models.sources[src+'.zip']:summary.find(v=>v.name===kind).digest)
 const zip=unzipSync(buf,{filter:f=>f.name==='manifest.json'||f.name.includes(tick+'-')})
 const run=JSON.parse(new TextDecoder().decode(zip['manifest.json']))
 const obs=run.rows.find(r=>r.tick===tick&&(!pilot||r.hour===hour&&r.current))
 const pair=(pilot?models:observed).rows.find(q=>q.tick===tick&&(pilot?q.kind==='scene'&&q.hour===hour:q.name===kind))
 const native=pilot?pair.native.after:pair.native,graph=pilot?pair.graph.after:pair.graph
 const margin=pilot?ranks.rows.find(r=>r.tick===tick&&r.hour===hour&&r.kind==='scene').review.margin:graph.margin
 assert.notEqual(native.index,graph.index)
 if(!pilot)assert.deepEqual(obs.answer.plan.trajectory,graph.path)
 const views={}
 for(const cam of run.rig.slice(0,2)){
  const name=cam.name,path=pilot?obs.files[name].path:tick+'-'+name+'.jpg'
  const jpg=zip[path],sha=hash(jpg)
  assert.equal(sha,pilot?obs.files[name].sha:obs.sha[name])
  const file='choice107-'+tick+'-'+name+'.jpg'
  writeFileSync('evidence/'+file,jpg)
  const project=transforms(cam)
  // Subdivide each 200 ms segment for perspective and lens distortion.
  const projected=[native,graph].map(({path})=>path.flatMap(([x,y],i)=>{
   const [px,py]=path[i-1]??[0,0]
   return Array.from({length:10},(_,k)=>project([px+(x-px)*(k+1)/10,py+(y-py)*(k+1)/10]))
  }))
  views[name]={file,sha,projected}
 }
 const delta=native.path.map(([x,y],j)=>Math.hypot(x-graph.path[j][0],y-graph.path[j][1]))
 const max=Math.max(...delta)
 assert.ok(Math.abs(max-(pilot?pair.precision:pair.delta).max_xy_m)<1e-8)
 cases.push({pilot,tick,hour,command:obs.navigation.command,speed:obs.ego.vx,margin,views,delta,
  plans:[native,graph].map(({index,path,controls})=>({index,path,controls}))})
}
for(const v of cases)console.log(v.tick,Object.values(v.views).map(w=>w.projected.map(q=>q.filter(Boolean).length)))
writeFileSync('docs/choice107-data.js','const choiceFrames='+JSON.stringify(cases)+'\n')
