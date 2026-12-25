import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import {beginTrip} from '../src/navigator.js'
import {step,pilot} from '../src/sim.js'
import {tripEnd} from '../src/route-track.js'
import {calibrate,observation,validateControl} from '../src/data.js'
import {calibratedRig} from '../src/calibrated.js'
import {egoSize} from '../src/catalog.js'
import {verifyArc} from '../src/track-check.js'
import {measures} from './cases.mjs'
import {guardedPreview} from './guard109.mjs'
import {paintSteer,curvatureSteer} from './curvature108.mjs'
import {decoder109} from './probes109.mjs'
import assert from 'node:assert/strict'
const digest=b=>createHash('sha256').update(b).digest('hex')
const ref=JSON.parse(readFileSync('evidence/turns103.json'))
const near=(x,y)=>assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<1e-7,x+' != '+y)
function same(a,b){
 if(typeof b==='number')return near(a,b)
 if(!b||typeof b!=='object')return assert.equal(a,b)
 assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort())
 for(const k of Object.keys(b))same(a[k],b[k])
}
const distribution=values=>{
 const a=values.sort((a,b)=>a-b),n=a.length
 assert.ok(a.every(x=>Number.isFinite(x)&&x>=0))
 return {median:(a[(n-1)>>1]+a[n>>1])*.5,p95:a[Math.ceil(.95*n)-1],under100:a.filter(x=>x<100).length}
}
const args=process.argv.slice(2),id=args.includes('--installed')?'installed':'stage'
const jobs=args.filter(x=>!x.startsWith('--'))
assert.ok(jobs.length&&jobs.every(j=>['exit','market','avenue','approach','baseline','entry'].includes(j)))
const decoder=await decoder109()
try{
 for(const job of jobs){
  const summary=[]
  const market=['market','approach','avenue'].includes(job)
  for(const light of ['day','night']){
   const name='drive109-'+job+'-'+id+'-'+light,path='evidence/'+name
   const raw=readFileSync(path+'.zip'),zip=unzipSync(raw)
   const record=readFileSync(path+'.json')
   assert.equal(digest(record),digest(zip['manifest.json']))
   const run=JSON.parse(record)
   const {rows,start,from,to,cfg,rig}=run
   const cams=calibratedRig()
   assert.deepEqual(rig,cams.map(calibrate))
   assert.deepEqual([run.build,run.job,run.hour,from,to,start,run.errors],
     ['TaniWorld 0.108.0',job,light==='day'?14.2:21.5,market?6:2,market?0:12,job==='approach'?330:market||job==='entry'?0:1110,[]])
   assert.deepEqual(cfg,{egoModel:'q4',curbMode:'profile',refeMode:'feedback',...(market?{repeaters:true}:{})})
   assert.equal(Object.keys(zip).length,4*rows.length+1)
   const limit=job==='approach'?310:job==='entry'||(id==='installed'&&job!=='market'&&job!=='avenue')?900:650
   assert.ok(rows.length&&rows.length<=limit&&(rows.length===limit||run.end.status!=='driving'))
   const s=beginTrip(from,to,start?'pilot':'refe',cfg)
   while(s.tick<start)step(s,pilot(s))
   s.trip.driver='refe';s.trip.spec={...s.trip.spec,driver:'refe'}
   const pose=()=>({tick:s.tick,x:s.ego.x,z:s.ego.z,h:s.ego.h,v:s.ego.v,steer:s.ego.steer,
    error:s.ego.route.error,remaining:s.ego.route.remaining,contacts:s.contacts,meters:s.meters,status:s.trip.status})
   same(run.initial,pose());assert.equal(s.contacts,0)
   const guard=guardedPreview(egoSize(s.ego)[2]/2,job!=='baseline')
   const decoded=await decoder.scan(rig[0],1.324,rows.map(r=>zip[r.tick+'-CAM_F0.jpg']),job==='avenue')
   let peak=0,stopped=0,confirmed=0,minRed=Infinity,crossing=null,redAdd=0,wasPositive=true
   const measure=()=>{
    if(!market)return
    const {color,margin,tick,v}=measures(s,{id:'signal'})
    if(margin<0&&wasPositive&&!crossing)crossing={tick,color,v}
    wasPositive=margin>=0
    if(color==='red'&&!crossing){
     minRed=Math.min(minRed,margin)
     if(v<.1&&margin>=0&&margin<8){stopped++;confirmed=Math.max(confirmed,stopped)}
     else stopped=0
    }else stopped=0
   }
   measure()
   for(const [i,r] of rows.entries()){
    const {tick,raw,answer,probe,pedals,states,timing}=r
    assert.equal(tick,s.tick);assert.equal(raw.tick,tick)
    const p=raw.plan
    assert.equal(p.tracker,'arc-ddc-v2')
    assert.equal(p.engine_sha256,ref.engine);assert.equal(p.checkpoint,ref.model)
    assert.equal(p.profile,'trt-graph');assert.equal(p.trajectory.length,20)
    assert.ok(p.trajectory.every(point=>point.length===3&&point.every(Number.isFinite)))
    for(const c of cams)assert.equal(digest(zip[tick+'-'+c.name+'.jpg']),r.sha[c.name])
    same(probe,decoded[i].probe)
    const obs=observation(s,{},cams)
    same(r.ego,obs.ego);assert.equal(p.t_us,obs.t_us);assert.equal(p.wheelbase_m,obs.ego.wheelbase_m)
    const {exitArm,toExit}=s.ego.route
    const nav=exitArm===3&&toExit>3&&toExit<=15?{command:'right',instruction:'Leave the roundabout to the right',one_hot:[0,0,1,0]}:obs.navigation
    assert.deepEqual(nav,r.navigation)
    const arc=verifyArc(p.trajectory,r.ego.vx,p.wheelbase_m,p.tracker)
    for(const k of ['steer','throttle','brake'])near(arc[k],raw[k])
    const check=guard(raw,r.ego,tick,decoded[i].probe,nav.command)
    same(pedals,check)
    const yaw=curvatureSteer(p.trajectory,r.ego,raw.steer,true)
    near(r.yaw,yaw)
    same(answer,{tick,steer:paintSteer(decoded[i].probe.divider??decoded[i].probe.lane,r.ego,yaw),brake:check.brake,throttle:check.throttle})
    assert.ok(answer.brake>=raw.brake&&!(answer.throttle>0&&answer.brake>0))
    if(pedals.applied){
     assert.ok(!pedals.trace.state.active&&!pedals.red&&nav.command==='straight'&&pedals.used<=30&&answer.throttle<=.18&&answer.throttle>raw.throttle&&answer.brake===0)
     if(market){const f=measures(s,{id:'signal'});if(f.margin>=0&&f.color==='red')redAdd++}
    }
    const u=validateControl(answer,tick)
    assert.ok(timing.totalMs>=timing.jointMs+timing.captureMs&&timing.jointMs>=p.inference_ms-.01)
    assert.ok(states.length&&states.length<=6)
    for(const f of states){
     assert.equal(s.trip.status,'driving')
     step(s,u);same(f,pose());measure()
     peak=Math.max(peak,s.ego.route.error)
    }
    if(s.trip.status==='driving')assert.equal(states.length,6)
   }
   same(run.end,tripEnd(s))
   const counts={}
   for(const r of rows)counts[r.pedals.reason]=(counts[r.pedals.reason]??0)+1
   const out={name,hash:digest(raw),count:rows.length,seconds:(s.tick-start)/60,peak,end:tripEnd(s),reasons:counts,
    proposals:rows.filter(r=>r.pedals.proposed).length,added:rows.filter(r=>r.pedals.applied).length,
    lane:rows.filter(r=>Math.abs(r.answer.steer-r.yaw)>1e-7).length,
    cameraBrake:rows.filter(r=>r.pedals.trace.state.active).length,
    timings:Object.fromEntries(['inference','totalMs','captureMs','probeMs','jointMs'].map(k=>[k,distribution(rows.map(r=>k==='inference'?r.raw.plan.inference_ms:r.timing[k]))]))}
   if(market)out.market={stoppedSeconds:confirmed/60,closestRed:Number.isFinite(minRed)?minRed:null,crossing,redAdd}
   console.log(name,out.end.status,out.count,out.peak,out.added,out.market??'',out.timings.inference)
   summary.push(out)
  }
  writeFileSync('evidence/review109-'+job+'-'+id+'.json',JSON.stringify(summary,null,2))
 }
}finally{await decoder.close()}
