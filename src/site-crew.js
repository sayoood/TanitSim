// Inspection routes have separate work areas behind the cone taper or barrier.
// Positions, pauses and heading live on the physics clock and travel with replay.
const routes=[[323.7,330.4,6.48,1.04],[343,365,5.55,1.26],[370,391,5.72,1.13]]
export function crew(at){
 return routes.map(([lo,hi,d],i)=>{
  const s=lo+[1.1,10.7,16][i],side=i===1?1:-1
  const p=at(s,d)
  return {...p,h:p.h+(side<0?Math.PI:0),s,d,side,site:true,kind:'person',id:8700+i,stride:i*1.1,v:0,walk:0,inspect:0,ground:.006}
 })
}
export function moveCrew(p,at,dt){
 const [lo,hi,,speed]=routes[p.id-8700]
 const room=p.side>0?hi-p.s:p.s-lo
 if(p.wait>0){
  p.wait=Math.max(0,p.wait-dt)
  p.inspect=Math.sin(Math.PI*p.wait/p.dwell)**2
  if(!p.wait)p.side*=-1
 }else if(room<.001){
  p.v=0;p.wait=p.dwell=1.6+.35*(p.id%3)
 }else{
  const target=at(p.s,p.d).h+(p.side<0?Math.PI:0)
  const err=Math.atan2(Math.sin(target-p.h),Math.cos(target-p.h))
  p.h+=Math.max(-2.2*dt,Math.min(2.2*dt,err))
  p.v=Math.abs(err)>.15?0:Math.min(room/dt,speed,p.v+1.38*dt,Math.sqrt(2.9*room))
  p.s+=p.side*p.v*dt
  const pos=at(p.s,p.d);p.x=pos.x;p.z=pos.z
 }
}
