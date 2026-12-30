// Small, exact motion model for critical moments: one system drives along its path, others come into the way.
// The same function decides about a contact, fills the recorder, replays a case and tests a new software.
//   path axis s forward, y to the left of the path. The front of the system is at s, its rear at s - length.
const {max,min,abs,sqrt,exp,hypot}=Math
export const G=9.81
// Reaction of the systems and of a careful human driver (performance model of UN R157, Annex 3: 0.4 s, 0.75 s, 0.774 g, 0.6 s ramp)
export const driver={see:.4,delay:.75,dec:.774*G,ramp:.6}
export const taxiBody={w:1.95,l:4.9,mass:2450,see:.25,delay:.12,dec:8.6,ramp:.3}
export const botBody={w:.57,l:.70,mass:35,see:.20,delay:.08,dec:3.2,ramp:.12}
export const humanoidBody={w:.5,l:.35,mass:35,see:.2,delay:.1,dec:1.6,ramp:.2}
/** Chance of death of a pedestrian (Rosén and Sander 2009) and of an injury that needs treatment (logistic, assumption with 50 % at 18 km/h). */
export const deathRisk=kmh=>1/(1+exp(6.9-.090*kmh))
export const injuryRisk=(kmh,mass=2450)=>{const k=kmh*sqrt(min(1,mass/900));return k<1?0:1/(1+exp(3.6-.2*k))}
/**
 * o.v start speed, o.body, o.grip friction 0..1, o.actors [{s,y,vs,vy,r,l?,ay?,start?,seenAt?,visible(t,ego)?,brake?}], o.margin side room kept in the prediction, o.clear seconds to clear a crossing,
 * o.soft wished deceleration when there is time, o.stopAt a planned stop, o.T seconds, o.series: keep the motion at 10 Hz
 */
export function run(o){
 const b=o.body,dt=.02,T=o.T??8,grip=o.grip??1,dec=min(b.dec,G*grip*.92),margin=o.margin??.35,half=b.w/2,soft=o.soft??2.6
 let s=0,v=o.v,a=0,hit=null,minGap=Infinity,ttc=Infinity,hard=0,seen=null,moved=0
 const A=o.actors.map(q=>({...q,s:q.s,y:q.y,vs:q.vs??0,vy:q.vy??0,r:q.r??.25,l:q.l??0,first:null})),series=o.series?[]:null
 for(let i=0,n=Math.round(T/dt);i<=n;i++){
  const t=i*dt
  let want=0
  if(o.stopAt!=null){const left=o.stopAt-s;want=max(want,left>.05?v*v/(2*left)>soft*.8?v*v/(2*left):0:dec)}
  for(const q of A){
   if(q.start!=null&&t<q.start){q.now=false}else{q.now=true
    if(q.ay)q.vy+=q.ay*dt
    if(q.as){q.vs=q.asMin!=null?max(q.asMin,q.vs+q.as*dt):q.vs+q.as*dt}
    q.s+=q.vs*dt;q.y+=q.vy*dt
    if(q.halt!=null&&t>=q.halt){q.vs=q.vs*.86;q.vy=q.vy*.86;if(abs(q.vs)+abs(q.vy)<.05)q.vs=q.vy=0}
    if(q.stopY!=null&&(q.vy<0?q.y<=q.stopY:q.y>=q.stopY)){q.y=q.stopY;q.vy=0}
   }
   const wide=half+q.r,gapS=q.s-(q.l/2||q.r)-s
   const visible=q.visible?q.visible(t,{s,v},q):true
   if(visible&&q.first==null)q.first=t
   if(!visible&&q.lose)q.first=null
   // contact
   if(!hit&&abs(q.y)<wide&&gapS<=0&&q.s+(q.l/2||q.r)>s-b.l){
    const rel=max(0,v-q.vs),side=abs(q.vy)
    hit={t,actor:q.name??'object',v:rel,own:v,side,place:gapS>-.35?'front':'side',i:A.indexOf(q)}
   }
   if(gapS>0&&abs(q.y)<wide+.6){minGap=min(minGap,gapS);const c=v-q.vs;if(c>.05)ttc=min(ttc,gapS/c)}
   else if(gapS<=0&&q.s>s-b.l-1)minGap=min(minGap,max(0,abs(q.y)-wide))
   // the system: what is in the way, or will be there when it arrives
   if(q.first==null||t<q.first+b.see+b.delay||q.ignore||gapS<-.2)continue
   seen??=q.first
   const c=max(.1,v-q.vs),arrive=max(0,gapS)/c,y1=q.y+q.vy*arrive,y0=q.y,keep=wide+margin
   const crosses=(y0>keep&&y1<keep)||(y0<-keep&&y1>-keep)||abs(y0)<=keep||abs(y1)<=keep
   // it has left the way before the system comes
   const gone=q.vy&&((q.vy<0&&y1<-keep)||(q.vy>0&&y1>keep))&&arrive*1.0>.8&&abs(y1)>keep+.5
   // It would reach the side of the system before the system has cleared the crossing point.
   const into=q.vy*q.y<0&&abs(q.y)>wide,tin=into?(abs(q.y)-wide)/abs(q.vy):Infinity,clear=(q.s+(q.l/2||q.r)+b.l-s)/max(.5,v)
   const cut=into&&gapS>0&&tin<clear+(o.clear??.3)&&tin>arrive-1.2&&v*v/(2*max(.05,gapS-.3))<dec
   if((!crosses||gone)&&!cut)continue
   const room=max(.05,gapS-(o.keep??.6)),need=q.vs>.2?max(0,(c*c)/(2*room)+(q.as<0?-q.as*.9:0)):v*v/(2*room)
   // Once it brakes it goes on until the need is gone; close to the obstacle it always stops.
   if(need>(a>.3?.35:o.act??1.2)||(gapS<(o.keep??.6)+.15&&c>.02))want=max(want,need>soft?dec:min(dec,max(.8,need*1.15)))
  }
  want=min(want,dec)
  a+=max(-b.dec/b.ramp*dt*1.5,min(b.dec/b.ramp*dt,want-a));if(a<0)a=0
  hard=max(hard,a)
  if(series&&i%5===0)series.push({t:+t.toFixed(2),s:+s.toFixed(3),v:+v.toFixed(3),a:+(-a).toFixed(2),want:+(-want).toFixed(2),at:A.map(q=>[+q.s.toFixed(2),+q.y.toFixed(2),+q.vs.toFixed(2),+q.vy.toFixed(2),q.first!=null&&t>=q.first?1:0])})
  v=max(0,v-a*dt);s+=v*dt;moved=t
  if(hit&&(t>hit.t+(o.after??1.2)||!series))break
  if(!series&&!hit&&A.every(q=>q.now!==false&&q.s+(q.l/2||q.r)<s-b.l-.5&&q.vs<=v&&!q.as))break
  if(v===0&&!hit&&(o.stopAt==null)&&A.every(q=>abs(q.y)>half+q.r+.4&&q.vy*q.y>=0||q.vs===0&&q.vy===0))break
 }
 return {hit,v:hit?hit.v*3.6:0,gap:hit?0:minGap,ttc:hit?0:ttc,dec:hard,seen,time:moved,series}
}
/** How bad is a result: 0 nothing, 1 is a death. Used to compare what each side has caused. */
export function harm(r,soft=true,mass=2450){
 if(!r.hit)return r.gap<.25?.002:0
 const k=r.hit.place==='side'?hypot(r.hit.v,r.hit.side??0)*3.6*.6:r.v
 return soft?max(.004,.15*injuryRisk(k,mass)+deathRisk(k)*(mass>400?1:.02)):max(.003,min(1,(k/90)**2))
}
