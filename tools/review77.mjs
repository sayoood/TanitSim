// Independent replay using the simulator and native JS math, without Python or a GPU.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {assess,measures,digest,scenarios} from './cases.mjs'
import {step} from '../src/sim.js'
import {tripPoint} from '../src/route-track.js'
import {rearOffset,wheelbase} from '../src/catalog.js'
import {beginTrip} from '../src/navigator.js'
import {unpack} from '../src/data.js'
import {verifyArc} from '../src/track-check.js'
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y)
function point(path,dist){
 let x=0,y=0
 for(const [a,b] of path){
  const len=Math.hypot(a-x,b-y)
  if(dist<=len)return [x+(a-x)*dist/len,y+(b-y)*dist/len]
  x=a;y=b;dist-=len
 }
}
function control(path,v,base,preview){
 const act=verifyArc(path,v,base,'arc-ddc-v2')
 if(!preview||act.brake>0||v>=8)return act
 const x=path.map(p=>p[0])
 if(x[2]-x[0]<=.01||x.slice(3,16).some((t,i)=>t<=x[i+2])||x[15]-x[11]<.8*v)return act
 const a=Math.min(1.25,...[2.4,3.2].map(t=>2*(x[Math.round(t*5)-1]/t-v)/t))
 if(a>0)act.throttle=Math.max(act.throttle,Math.min(1,(a+.13+.00115*v*Math.abs(v))/4.3))
 return act
}
function proposal(data,i){
 const f=k=>data[i*66+k], path=Array.from({length:20},(_,k)=>[f(3*k),f(3*k+1),f(3*k+2)])
 const p=Array.from({length:6},(_,k)=>1/(1+Math.exp(-f(k+60))))
 const score=p[0]*p[1]*(5*p[2]+5*p[3]+2*p[4])*p[5]/12
 return {i,path,p,score}
}
function projection(s,nav,detail){
 const {ego:e,trip:t}=s,r=rearOffset(e)
 assert.equal(nav.rear,r)
 const ref=Array.from({length:29},(_,i)=>{
  const p=tripPoint(t,Math.min(t.distance,t.station+i/2))
  const a=p.x-e.x,b=p.z-e.z
  const x=a*Math.sin(e.h)-b*Math.cos(e.h)+r,y=-a*Math.cos(e.h)-b*Math.sin(e.h)
  near(nav.routeAhead[i][0],x);near(nav.routeAhead[i][1],y)
  return [x,y]
 })
 const L=Math.min(12,Math.max(3.5,3.5+.5*e.v)),at=2*(L-r),lo=Math.floor(at),f=at-lo
 const target=ref[lo].map((x,i)=>x*(1-f)+ref[lo+1][i]*f)
 target.forEach((v,i)=>near(v,detail.reference[i]))
 return {target,L}
}
function select(s,all,top,nav,detail){
 const {target,L}=projection(s,nav,detail)
 if(!point(top.path,L))return top
 let valid=0,best=-Infinity,choice
 for(const a of all){
  const xy=point(a.path,L)
  if(a!==top&&(!xy||xy[0]<=0||a.score<.88*top.score||[.045,.03,1,.10,1,.04].some((d,i)=>a.p[i]<top.p[i]-d)))continue
  valid++
  a.error=Math.hypot(xy[0]-target[0],xy[1]-target[1])
  const rank=a.score-.65*a.error
  if(rank>best){choice=a;best=rank}
 }
 assert.equal(valid,detail.valid)
 near(top.error,detail.before);near(choice.error,detail.after)
 return choice
}
function controls(u,expected){
 for(const key of ['steer','throttle','brake'])near(u[key],expected[key])
}
function validate(s,u,tr,data,mode){
 const {plan:p}=u,{experiment:z}=p,v=s.ego.v,base=wheelbase(s.ego)
 assert.equal(u.tick,s.tick);assert.equal(p.t_us,tr.t_us);assert.equal(p.t_us,Math.round(s.tick*1e6/60))
 assert.equal(p.wheelbase_m,base);assert.equal(tr.ego.wheelbase_m,base);near(v,tr.ego.vx)
 near(tr.ego.vy,0);near(tr.ego.ax,s.ego.acc);near(tr.ego.ay,-s.ego.yaw*v)
 near(tr.ego.tire_steering_angle,-s.ego.steer);near(tr.ego.yaw_rate,-s.ego.yaw)
 assert.deepEqual(tr.navigation.one_hot,['left','straight','right','unknown'].map(k=>+(k===tr.navigation.command)))
 assert.equal(p.cameraBrake,undefined)
 assert.equal(p.dtype,'mixed-fp16-fp32');assert.equal(p.graph,true)
 assert.equal(p.tracker,'arc-ddc-v2');assert.equal(p.profile,'trt-graph');assert.equal(p.backend,'TensorRT')
 assert.equal(digest(data),tr.sha)
 const floats=new Float32Array(data.buffer,data.byteOffset,64*66)
 assert.ok(floats.every(Number.isFinite))
 const all=Array.from({length:64},(_,i)=>proposal(floats,i)),top=all[tr.winner]
 assert.ok(Math.max(...all.map(x=>x.score))-top.score<5e-7)
 const prior=control(top.path,v,base,false)
 if(mode!=='direct'){
  assert.equal(z.name,mode);assert.equal(z.baseIndex,top.i);controls(z.raw,prior)
 }else assert.equal(z,undefined)
 const guided=['guided','corridor'].includes(mode)
 const chosen=guided?select(s,all,top,tr.navigation,z.selection):top
 if(!guided&&mode!=='guard'&&mode!=='slew')assert.equal(tr.navigation.routeAhead,undefined)
 assert.deepEqual(chosen.path,p.trajectory);assert.equal(p.index,chosen.i)
 near(chosen.score,p.predicted_score,5e-7);near(chosen.p[5],p.ddc,5e-7)
 const act=control(chosen.path,v,base,mode!=='direct')
 if(prior.brake>0){act.brake=Math.max(act.brake,prior.brake);act.throttle=0}
 const requested=act.steer
 if(mode==='edge'||mode.startsWith('tracks')){
  assert.deepEqual(Object.keys(tr.navigation).sort(),['command','instruction','one_hot'])
  const q=z.edge
  near(z.requested,act.steer)
  if(q!==null){
   for(const k of ['offset','slope','votes','support'])assert.ok(Number.isFinite(q[k]))
   assert.ok(q.votes>=0&&q.votes<=1.00001&&Number.isInteger(q.support)&&q.support<=25)
   assert.equal(q.source,mode.startsWith('tracks')?'paired-ruts':undefined)
   assert.ok(z.gate===undefined||z.gate===2)
   if(q.votes>=.4&&q.support>=17&&q.offset>(z.gate===2?1:.8)&&q.offset<2.85&&Math.abs(q.slope)<=.22){
    const y=q.offset-1.68,x=7.5+rearOffset(s.ego)
    const goal=Math.atan(2*base*y/(x*x+y*y))/.57
    const adjusted=Math.min(goal+.014,Math.max(goal-.014,act.steer))
    const prev=s.ego.steer/.57,step=Math.min(.085,.16*base/(.57*Math.max(1,v*v)))
    act.steer=Math.min(.5,Math.max(-.5,Math.min(prev+step,Math.max(prev-step,adjusted))))
   }
  }
 }
 if(mode==='curve'){
  const centre=Math.min(16,9+.55*v)
  let sum=0,w=0
  for(const [x,y] of chosen.path){
   const d=Math.hypot(x,y)
   if(x<=0||d<3.5)continue
   const g=Math.exp(-.08*(d-centre)**2)
   sum+=2*g*y/(x*x+y*y);w+=g
  }
  const cap=Math.min(.5,Math.atan(3.2*base/Math.max(1,v*v))/.57)
  if(w>=.1)act.steer=Math.min(cap,Math.max(-cap,-Math.atan(base*sum/w)/.57))
 }
 if(mode==='heading'){
  const steering=chosen.path.slice(4).filter(([x,y])=>x>0&&Math.hypot(x,y)>=3.5).slice(0,7)
   .map(([x,y,h])=>-Math.atan(2*base*Math.sin(h/2)/Math.hypot(x,y))/.57).sort((a,b)=>a-b)
  const n=steering.length
  if(n>=3){
   const mid=(steering[n>>1]+steering[(n-1)>>1])/2
   const bound=Math.min(.5,Math.atan(3.2*base/Math.max(1,v*v))/.57)
   act.steer=Math.min(bound,Math.max(-bound,mid))
  }
 }
 if(mode==='guard'||mode==='slew'){
  const {target:[x,y]}=projection(s,tr.navigation,z.selection)
  const miss=y+(x*x+y*y)*Math.tan(.57*requested)/(2*base)
  const center=Math.min(.78,Math.max(-.78,-Math.atan2(2*base*y,x*x+y*y)/.57))
  near(z.selection.requested,requested);near(z.selection.miss,miss);near(z.selection.center,center)
  if(mode==='slew'){
   const d=Math.min(.075,1.1*.1*base/(.57*Math.max(1,v*v)))
   const desired=Math.min(center+.012,Math.max(center-.012,requested))
   const prior=s.ego.steer/.57
   act.steer=Math.min(.78,Math.max(-.78,Math.min(prior+d,Math.max(prior-d,desired))))
  }else if(Math.abs(miss)>.18&&x>0)act.steer=center
 }
 if(mode==='corridor'){
  const [a,b]=z.selection.reference,center=Math.min(.78,Math.max(-.78,-Math.atan2(2*base*b,a*a+b*b)/.57))
  near(center,z.selection.center);near(requested,z.selection.requested)
  act.steer=Math.min(center+.012,Math.max(center-.012,requested))
 }
 controls(u,act)
 return {...(['edge','tracks','tracks2','tracks3'].includes(mode)?{measurement:z.edge,gate:z.gate??1}:{}),requested,index:chosen.i,top:top.i,priorBrake:prior.brake,steer:u.steer,throttle:u.throttle,brake:u.brake,
   latency:u.latencyMs,inference:p.inference_ms,score:chosen.score,topScore:top.score}
}

async function inspect(name){
 assert.match(name,/^[a-z0-9-]+$/)
 const base='evidence/'+name
 const {c,experiment='direct',info,files,errors,build}=JSON.parse(await readFile(base+'.json'))
 assert.deepEqual(c,scenarios.find(s=>s.id===c.id));assert.deepEqual(errors,[])
 const trace=(await readFile(base+'-trace.jsonl','utf8')).trim().split(/\r?\n/).map(x=>JSON.parse(x))
 const raw=await readFile(base+'-raw.bin'),bytes=64*66*4
 assert.equal(trace.length,info.decisions);assert.equal(raw.length,trace.length*bytes)
 const rows=[],frames=[],front=[]
 let s,u,states=0,images=0,cfg,engine,terminal
 function advance(t){
  while(s.tick<t){
   assert.ok(u&&s.tick-u.tick<6)
   step(s,u);rows.push(measures(s,c))
  }
 }
 for(const [part,file] of files.entries()){
  assert.equal(file.path,base+'-'+(part+1)+'.zip')
  const zip=await readFile(file.path);assert.equal(digest(zip),file.sha256)
  const {meta:m,files:jpg}=await unpack(new Blob([zip]))
  assert.equal(m.part,part+1);assert.equal(m.build,build)
  assert.equal(m.route.from,c.from);assert.equal(m.route.to,c.to)
  assert.equal(m.variants.ego,'q4');assert.equal(m.syncTicks,6);assert.ok(!m.signalAssist)
  assert.equal(m.unmarked===true,c.id==='unmarked')
  assert.equal(m.cameraReadPolicy,'batch-if-available')
  assert.equal(m.engine,'trt-graph');assert.equal(m.config.refeMode,'feedback')
  if(!s){
   cfg=m.config
   s=beginTrip(c.from,c.to,'refe',cfg)
   rows.push(measures(s,c))
  }
  assert.deepEqual(cfg,m.config)
  assert.equal(m.samples,m.frames.filter(f=>f.tick%6===0).length*4);assert.equal(file.count,m.samples)
  for(const f of m.frames){
   if(info.weather)assert.deepEqual(f.weather,info.weather)
   assert.equal(f.tick,states++*3);advance(f.tick)
   const r=rows.at(-1)
   for(const k of ['x','z','v','h','steer'])near(f.ego[k],s.ego[k])
   assert.equal(r.nav,f.nav.command)
   if(f.tick%6){assert.ok(!f.result);continue}
   const i=frames.length,tr=trace[i]
   assert.equal(f.tick,i*6)
   // Recording keeps the final sensor sample on impact. The simulator
   // terminates before issuing a further driving request at that tick.
   if(!tr){
    assert.equal(info.status,'impact');assert.equal(s.trip.status,'impact')
    assert.equal(f.tick,info.tick);assert.equal(part,files.length-1)
    assert.equal(f,m.frames.at(-1));assert.ok(!f.result)
    const impact=s.impacts.at(-1)
    assert.equal(impact.tick,f.tick)
    for(const k of ['tick','event','actor'])assert.equal(f.impacts.at(-1)[k],impact[k])
    for(const k of ['x','z','v','h'])near(f.impacts.at(-1)[k],impact[k],1e-9)
    const jpeg={}
    for(const id of ['CAM_F0','CAM_L0','CAM_R0','CAM_B0']){
     const data=jpg[f.paths[id]]
     assert.equal(data[0],255);assert.equal(data[1],216)
     assert.equal(data.at(-2),255);assert.equal(data.at(-1),217)
     jpeg[id]=digest(data)
     if(id==='CAM_F0')await writeFile(base+'-impact.jpg',data)
    }
    const actor=f.cars.find(a=>a.id===impact.actor)
    if(actor){
     const other=s.cars.find(a=>a.id===impact.actor)
     for(const k of ['x','z','v','h'])near(actor[k],other[k])
    }
    terminal={impact,jpeg,actor}
    continue
   }
   assert.equal(tr.navigation.command,r.nav)
   u=f.result
   const audit=validate(s,u,tr,raw.subarray(i*bytes,(i+1)*bytes),experiment)
   const {engine_sha256,checkpoint,device,dtype,version}=u.plan
   const identity={engine_sha256,checkpoint,device,dtype,version}
   engine??=identity;assert.deepEqual(identity,engine)
   const hashes=['CAM_F0','CAM_L0','CAM_R0','CAM_B0'].map(id=>{
    const data=jpg[f.paths[id]]
    assert.equal(data[0],255);assert.equal(data[1],216);images++
    if(id==='CAM_F0')front.push(data)
    return digest(data)
   })
   assert.deepEqual(hashes,tr.jpeg)
   frames.push({tick:r.tick,v:r.v,m:r.m,error:r.error,nav:r.nav,edge:r.edge,divider:r.divider,...audit})
  }
 }
 advance(info.tick)
 assert.equal(info.decisions,frames.length);assert.equal(info.replay,states)
 assert.equal(info.contacts,s.contacts);assert.equal(info.clamps,s.emergencyClamps)
 assert.equal(info.status,s.trip.status);near(info.metres,s.meters)
 const stream=Buffer.concat(front),q=(k,p)=>frames.map(f=>f[k]).sort((a,b)=>a-b)[Math.ceil(frames.length*p)-1]
 const result=assess(c,rows,{unmarked:c.id==='unmarked',event:s.event,states,images,terminal,decisions:frames.length,
  changed:frames.filter(f=>f.top!==f.index).length,assists:experiment==='curve'?0:frames.filter(f=>Math.abs(f.requested-f.steer)>1e-7).length,
  ...(experiment==='curve'?{fitChanges:frames.filter(f=>Math.abs(f.requested-f.steer)>1e-7).length}:{}),
  priorBrakes:frames.filter(f=>f.priorBrake>0).length,
  inference50:q('inference',.5),inference95:q('inference',.95),request50:q('latency',.5),request95:q('latency',.95),
  under100:frames.filter(f=>f.latency<100).length,wall_s:info.wall_s,rtf:info.tick/(60*info.wall_s),
  firstBreach:rows.find(r=>r.edge<0||r.divider<0)?.tick??null})
 await writeFile(name+'.mjpg',stream)
 await writeFile(base+'-review.json',JSON.stringify({name,build,experiment,engine,seed:cfg.seed,
  frontSHA256:digest(stream),traceSHA256:digest(await readFile(base+'-trace.jsonl')),rawSHA256:digest(raw),result,frames},null,1))
 console.log(name,result)
}
for(const name of process.argv.slice(2))await inspect(name)
