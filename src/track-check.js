import {wheelbase} from './catalog.js'

// Cross-check the offline file against the original clock, the reference
// tracker and any logged FP32 output. A proof row records digests, not the
// raw tensors. It cannot authenticate an independently supplied artifact.
export function verifyArc(path,v,base,tracker='arc-ddc-v1'){
 if(!['arc-ddc-v1','arc-ddc-v2'].includes(tracker))throw Error('Unknown feedback controller')
 let x=0,y=0,total=0
 const clip=(x,l,h)=>Math.max(l,Math.min(x,h))
 const at=clip(3.5+.5*v,3.5,12)
 for(const [a,b] of path){
  const dx=a-x,dy=b-y,len=Math.hypot(dx,dy)
  if(total+len>=at){const f=(at-total)/len;x+=f*dx;y+=f*dy;break}
  total+=len;x=a;y=b
 }
 const dist=Math.hypot(x,y),u=clip((dist-1.5)/2,0,1)
 const steer=x<=0||dist<=1.5?0:u*u*(3-2*u)*clip(-Math.atan2(2*base*y,x*x+y*y)/.57,-.78,.78)
 const dx=path[2][0]-path[0][0],dy=path[2][1]-path[0][1]
 const chord=Math.min(32,Math.hypot(dx,dy)/.4)
 const legacy=tracker==='arc-ddc-v1'
 const speed=legacy?(dx>0?chord:0):Math.min(chord,2*Math.max(0,dx-.002)/.4),error=speed-v
 const w=clip((speed-.025)/.05,0,1)
 const resistance=legacy?+(speed>.05):w*w*(3-2*w)
 const force=error*(error>0?2.25:1.9)+resistance*(.13+.00115*v*Math.abs(v))
 return {steer,throttle:clip(force/4.3,0,1),brake:clip(-force/9.5,0,1)}
}
export function verifyTracker(frame,row){
 const fail=()=>{throw Error('Inconsistent comparison at tick '+row.tick)}
 const speed=frame.ego?.v
 if(!Number.isFinite(speed)||row.plans.some(p=>p.plan.tracker!==row.plans[0].plan.tracker))fail()
 for(const p of row.plans){
  const t=p.plan.trajectory,[x,y]=t[5]
  const error=Math.min(32,Math.max(0,t[4][0]))-speed
  const norm=Math.max(3,Math.fround(Math.fround(x*x)+Math.fround(y*y)))
  // NumPy versions differ in promotion of Python scalars with float32.
  const base=wheelbase(frame.ego)
  if((p.plan.wheelbase_m??2.8)!==base)fail()
  if(p.plan.tracker!=null&&!['arc-ddc-v1','arc-ddc-v2'].includes(p.plan.tracker))fail()
  if((p.plan.tracker!=null)!==!!frame.ego.junctionsOnly)fail()
  if(p.plan.tracker!=null){
   if(!Number.isFinite(p.plan.ddc)||p.plan.ddc<0||p.plan.ddc>1)fail()
   for(const [k,v] of Object.entries(verifyArc(t,speed,base,p.plan.tracker)))if(!Number.isFinite(p[k])||Math.abs(v-p[k])>1e-7)fail()
   continue
  }
  const steer=Math.max(-.78,Math.min(.78,-Math.atan2(2*base*y,norm)/.57))
  if(Math.abs(steer-p.steer)>1e-7||
    Math.min(1,Math.max(0,error*.55))!==p.throttle||
    Math.min(1,Math.max(0,-error*.35))!==p.brake)fail()
 }
 return row
}
