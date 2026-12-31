// SI metres, seconds. X east, Z south. Heading clockwise from north.
import {rideStep,selectRide} from './ride.js'
import {gradeStep} from './grade.js'
import {availableGrip,validFriction} from './grip.js'
import {shortArm,armHit,armGuidance} from './side-streets.js'
import {turnStart,arcLength,turnSpan,rear,turnPose,turnSpeed} from './turnaround.js'
import {restRoll,advanceRoll} from './axles.js'
import {rollingLoss,driveGain} from './progress.js'
import {accelerate,response} from './road-response.js'
import {cases,populate,advanceEncounter,moveMeeting,managePassage,followingPose,meetingPath,eventLimit,objectHit} from './encounters.js'
import {startIncidents,director} from './incidents.js'
import {crew,moveCrew} from './site-crew.js'
import {movePhase} from './footfall.js'
import {cornerHeight} from './corner.js'
import {marketPatch,tireAtCorner,onCornerTile} from './market-contact.js'
import {routeNav,tripPoint,tripSpeed,trackTrip} from './route-track.js'
import {blockActor,intervene} from './interventions.js'
import {activeA6,planPassing,motorwayPath,initializePassing,passPose,acceptPass} from './overtake.js'
import {span,boulevard,along,localize,direction,progress,guidance,entryPath,exitPath,turnDistance,quarter,corner,laneCentre,halfWidth,divider,inArc} from './promenade.js'
import {curbHit} from './contact.js'
import {outerBounds,mainPose,mainExit,northSeam,toMain,toHub,midpoint,tour,bounds as circleBounds,spurProjection,instructions as circleInstructions,zc} from './round.js'
import {itinerary,moveOrbit,sideCars,indication} from './circulation.js'
import {bridgeFleet,firstRail,railStep,railLast,beamLength,medianHalf} from './spans.js'
import {variant,dimensions,egoSize,rearOffset,isAudi,wheelbase} from './catalog.js'
import {garageZone,createGarage,parkingNav,stepGarage,parkingPilot} from './garage.js'
import {siteZones,createSite,stepSite,sitePilot,siteNav,siteAim} from './site.js'
import {wayOut} from './way-out.js'
import {startLoop,stepLoop,nearBay} from './loop-physics.js'
import {parkPilot} from './kerb-park.js'
import {tumble} from './traffic.js'
export const DT=1/60, clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
export const rad=d=>d*Math.PI/180, wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const {sin,cos,hypot,atan2,PI,min,max,sqrt}=Math
export function random(seed=412){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const pts=[[0,0,0]]
function line(x,z){
 const [a,b,s]=pts.at(-1), d=hypot(x-a,z-b)
 if(d>1e-6)pts.push([x,z,s+d])
}
function bend(x1,z1,x2,z2,x3,z3,n=100){
 const [x0,z0]=pts.at(-1)
 for(let i=1;i<=n;i++){
  const t=i/n,u=1-t
  line(u**3*x0+3*t*u*u*x1+3*t*t*u*x2+t**3*x3,u**3*z0+3*t*u*u*z1+3*t*t*u*z2+t**3*z3)
 }
}
line(0,-498)
bend(0,-522,16,-519,16,-546)
bend(16,-570,0,-570,0,-592)
line(0,-730)
bend(0,-1030,260,-1040,480,-1040)
bend(860,-1040,1020,-895,1020,-592)
line(1020,-290)
const rural=pts.at(-1)[2]
bend(1020,-10,775,-115,775,106)
bend(775,320,978,270,920,535)
const lane=pts.at(-1)[2]
bend(858,797,535,558,434,565)
bend(210,580,0,566,0,313)
line(0,0)
export const length=pts.at(-1)[2]; const length2=2*length
// ((s%length)+length)%length, but the slow remainder is only taken when s is outside (-length,length).
export const norm=s=>{const r=(s>=0&&s<length||s<0&&s>-length?s:s%length)+length;return r<length?r:r<length2?r-length:r%length}
export const delta=(to,from)=>norm(to-from+length/2)-length/2
export const zones=[
 {name:'Central Boulevard',s:0,tag:'Urban · Signals'},
 {name:'East Works',s:282,tag:'Construction · Lane closure'},
 {name:'Orchard Circle',s:462,tag:'Roundabout · Yield'},
 {name:'A6 Expressway',s:777,tag:'Motorway · Overpass'},
 {name:'Meadow Valley',s:rural+90,tag:'Rural · Bends'},
 {name:'Stone Lane',s:lane+75,tag:'Narrow · Oncoming traffic'},
 {name:'Market Crossing',s:length-165,tag:'Urban · Pedestrians'},
 {name:'Canal Passage',s:101,tag:'Occluded cyclist · Yield'},
 {name:'Palm Promenade',s:length-92,u:179,tag:'Grand hotels · Transit lane'},
 {name:'Museum Turn',s:length-151,turn:true,tag:'Right turn · Promenade route'},
 {name:'North Gate',s:186,u:span-179,returning:true,tag:'Reverse route · Return to Market'},
 {name:'Cider Lane',s:462,arm:1,tag:'First exit · Les Vergers'},
 {name:'Mill Road',s:462,arm:3,tag:'Third exit · Le Moulin'},
 {name:'Freight Pass',s:1238,tag:'A6 · Overtaking traffic',scenario:true},
 {name:'Les Vignes',s:3014,tag:'Vineyards · Dry-stone walls',scenario:true},
 ...cases(lane+143),
 {name:'3DGS City',s:416,tag:'Campus crossing · Scan',scenario:true},
 {name:'Tanit Garage',s:0,tag:'Parking · Three levels',scenario:true},
 {name:'Street Life',s:length-226,tag:'Random events · Pedestrians, vans, blue lights',scenario:true,incidents:2},
 {name:'Open Motorway',s:820,tag:'Random events · Breakdowns, lost cargo',scenario:true,incidents:2},
 {name:'Wild Meadow',s:rural+40,tag:'Random events · Animals, cyclists',scenario:true,incidents:2},
 ...siteZones.map(z=>({s:0,...z}))
]
function center(s){
 s=norm(s)
 let lo=0,hi=pts.length-1
 while(hi-lo>1){let i=(lo+hi)>>1;if(pts[i][2]<=s)lo=i;else hi=i}
 const [x,z,a]=pts[lo],[u,v,b]=pts[hi],t=(s-a)/(b-a)
 return {x:x+t*(u-x),z:z+t*(v-z)}
}
const fastRoad=motorwayPath(center,rural)
export function at(s,d=0){
 if(norm(s)>496&&norm(s)<604)return mainPose(norm(s),d)
 const a=center(s-1.6),b=center(s+1.6),p=center(s)
 const h=atan2(b.x-a.x,a.z-b.z)
 return {x:p.x+d*cos(h),z:p.z+d*sin(h),h}
}
export function project(p,s){
 for(let i=0;i<4;i++){
  let a=at(s)
  s+=clamp((p.x-a.x)*sin(a.h)-(p.z-a.z)*cos(a.h),-14,14)
 }
 const a=at(s)
 return {s:norm(s),d:(p.x-a.x)*cos(a.h)+(p.z-a.z)*sin(a.h)}
}
export const town=s=>norm(s)<290||norm(s)>length-241
export const motorway=s=>norm(s)>655&&norm(s)<rural
export const narrow=s=>norm(s)>lane&&norm(s)<length-320
export const speedSigns=[[234,30],[655,110],[rural,70],[lane,30],[length-240,50]]
export const limit=s=>{if(s<0||s>=length)s=norm(s);return s<234?50:s<655?30:s<rural?110:s<lane?70:s<length-240?30:50}
export function width(s){
 s=norm(s)
 if(s>length-320)return 3.3+4.3*clamp((s-length+320)/74,0,1)
 if(s>lane)return 3.3
 if(s>rural)return 4.1-.8*clamp((s-lane+60)/60,0,1)
 if(s>655)return 8.6-4.5*clamp((s-rural+100)/100,0,1)
 if(s>545)return 4.1+4.5*clamp((s-northSeam)/(655-northSeam),0,1)
 return 7.6-3.5*clamp((s-385)/65,0,1)
}
const lastRail=railLast(rural)
const railSegments=Array.from({length:1+(lastRail-firstRail)/railStep},(_,i)=>{
 const p=at(firstRail+i*railStep)
 return {...p,r:cos(p.h),t:sin(p.h)}
})
export function medianContact(p,s){
 if(s<firstRail-5||s>lastRail+5)return false
 const i=Math.round((s-firstRail)/railStep),x=cos(p.h),z=sin(p.h)
 const hw=egoSize(p)[0]/2,hl=egoSize(p)[2]/2,b=beamLength/2
 for(let k=max(i-2,0);k<=min(i+2,railSegments.length-1);k++){
  const m=railSegments[k],dx=p.x-m.x,dz=p.z-m.z
  const c=Math.abs(x*m.r+z*m.t),a=Math.abs(z*m.r-x*m.t)
  if(Math.abs(dx*m.r+dz*m.t)<medianHalf+hw*c+hl*a&&
     Math.abs(dx*m.t-dz*m.r)<b+hw*a+hl*c&&
     Math.abs(dx*x+dz*z)<hw+medianHalf*c+b*a&&
     Math.abs(dx*z-dz*x)<hl+medianHalf*a+b*c)return true
 }
 return false
}
export const crosses=[60,186,length-92]
export const phase=(s,t)=> (t+(s===186?3:s===60?0:10))%26
export const signal=(s,t)=>phase(s,t)<13?'green':phase(s,t)<16?'amber':'red'
// sim: with it the guidance also tells what electronic signs and radio messages say. Without it only the way (recordings keep the messages on their own).
export function navigation(s,e,sim){
 if(e?.site)return siteNav(e,sim)
 if(e?.parking)return parkingNav(e.parking)
 return routeNav(e,localNavigation(s,e))
}
function localNavigation(s,e){
 if(e?.spur)return circleInstructions(e)
 if(e&&!e.route&&!e.enter&&!e.leaving){
  const guidance=armGuidance(e)
  if(guidance)return guidance
 }
 if(e&&s>300&&s<523&&Math.cos(e.h)<-.68&&e.x<0)return {next:'Central Boulevard',distance:s-289,command:'straight',text:'Continue toward Centre',limit:limit(s)}
 if(e?.enter)return {next:'Palm Promenade',distance:max(0,e.z-92),command:'right',text:'Turn right at Market',limit:50}
 if(e?.u!=null)return guidance(e)
 if(e?.leaving)return {next:e.leaving===1?'East Works':'Central Boulevard',distance:norm((e.leaving===1?282:0)-s),command:'right',text:'Complete the right turn',limit:50}
 let next=zones.filter(z=>!z.scenario&&!z.u&&!z.turn&&z.s>s+1).sort((a,b)=>a.s-b.s)[0]||zones[0],distance=norm(next.s-s)
 const turn=e?.route?[-12,-8,-4,0,4,8,12].reduce((a,d)=>a+wrap(at(s+65+d).h-at(s+d).h),0)/7:wrap(at(s+65).h-at(s).h)
 let command=e?.junctionsOnly||Math.abs(turn)<.22?'straight':turn>0?'right':'left'
 let text=command==='straight'?'Continue straight':'Bear '+command
 if(s>250&&s<385)text='Keep left at roadworks'
 if(s>400&&s<mainExit-5){text='Take the second exit';command='straight'}
 return {next:next.name,distance,command,text,limit:limit(s)}
}
import {wardrobeFor} from './pedestrians.js'
export const defaults={wardrobe:0,oncoming:'legacy',passing:1,approach:49,truckSpeed:67,courtesy:.24,rearLimit:3.1,curbMode:'profile',density:32,pace:1,walkways:true,walkers:12,shopWalkers:20,gap:1.55,seed:42,sideTraffic:2,bike:1,promenade:24,transit:1,overhead:2,circleCars:8,yieldGap:4.7}
function offset(s,track){
 const w=width(s)
 if(track===1)return min(5.55,1.85+max(0,w-4.1)*1.06,s>240&&s<655?1.85+3.7*clamp((320-s)/68,0,1):5.55)
 if(track===-1)return -min(5.55,1.85+max(0,w-4.1)*1.06)
 return (track===-2?-1:1)*(narrow(s)?1.52:1.85)
}
function lanePose(s,d){
 if(s>498&&s<602&&d<0){const p=at(s,-d);return {x:-p.x,z:p.z,h:-p.h}}
 return at(s,d)
}
// Separating axes for the two participants' horizontal oriented bounds.
// Positions are body centres, angles clockwise from north.
// Split in two so that the cheap distance test is inlined into the callers.
export function overlaps(a,b,margin=0){
 const dx=b.x-a.x,dz=b.z-a.z
 const range=a.kind==='bus'||b.kind==='bus'?12+margin:a.kind==='truck'||b.kind==='truck'?7+margin:6+margin
 if(Math.abs(dx)>range||Math.abs(dz)>range)return false
 return boxesOverlap(a,b,dx,dz,margin)
}
function boxesOverlap(a,b,dx,dz,margin){
 const [aw,,al]=a.kind&&a.kind!=='ego'?dimensions[variant(a.kind,a.id)]:egoSize(a)
 const [bw,,bl]=b.kind&&b.kind!=='ego'?dimensions[variant(b.kind,b.id)]:egoSize(b)
 const ca=cos(a.h),sa=sin(a.h),cb=cos(b.h),sb=sin(b.h)
 const c=Math.abs(ca*cb+sa*sb),s=Math.abs(ca*sb-sa*cb)
 return Math.abs(dx*ca+dz*sa)<.5*(aw+c*bw+s*bl)+margin&&
   Math.abs(dx*sa-dz*ca)<.5*(al+s*bw+c*bl)+margin&&
   Math.abs(dx*cb+dz*sb)<.5*(bw+c*aw+s*al)+margin&&
   Math.abs(dx*sb-dz*cb)<.5*(bl+s*aw+c*al)+margin
}
// First actor of a list that overlaps the probe (not the probe's own owner), as the some/find calls did.
// With a table, entry off+i of tb holds the position of list[i], and far ones are rejected from there.
function hit(list,probe,skip,margin=0,tb=null,off=0){
 // 12 m is the longest reach of overlaps (bus), so a farther actor cannot overlap.
 const x=probe.x,z=probe.z,reach=12+margin
 for(let i=0;i<list.length;i++){
  if(tb&&(Math.abs(tb.x[off+i]-x)>reach||Math.abs(tb.z[off+i]-z)>reach))continue
  const a=list[i]
  if(a!==skip&&Math.abs(a.x-x)<=reach&&Math.abs(a.z-z)<=reach&&overlaps(probe,a,margin))return a
 }
 return null
}
// Position (x, z) and road station and offset (s, d) of every car (entries 0..n-1), of the ego (n) and of every person (n+1...)
// in flat arrays. They hold while the movers of one step run: each mover renews the entry of the actor it has moved.
// Whoever reads the table can skip the far actors without touching their objects.
const table={sim:null,on:false,n:0,x:new Float64Array(0),z:new Float64Array(0),s:new Float64Array(0),d:new Float64Array(0)}
function renew(i,a){table.x[i]=a.x;table.z[i]=a.z;table.s[i]=a.s;table.d[i]=a.d}
function openTable(sim){
 const {cars,people}=sim,n=cars.length,m=n+1+people.length
 if(table.x.length<m){const k=Math.max(m,2*table.x.length);table.x=new Float64Array(k);table.z=new Float64Array(k);table.s=new Float64Array(k);table.d=new Float64Array(k)}
 for(let i=0;i<n;i++)renew(i,cars[i])
 renew(n,sim.ego)
 for(let i=0;i<people.length;i++)renew(n+1+i,people[i])
 table.sim=sim;table.n=n;table.on=true
 return table
}
// The table, if it is open for this simulation and still fits its car list.
const live=sim=>table.on&&table.sim===sim&&table.n===sim.cars.length?table:null
function spawnCar(id,s,track,v){
 s=norm(s)
 const d=offset(s,track),a=lanePose(s,d),dir=track<0?-1:1
 return {id,kind:'car',s,d,x:a.x,z:a.z,h:a.h+(dir<0?PI:0),v,track,dir,brake:false}
}
export function sideSignal(s,t){
 const p=phase(s,t)
 return p>=16.65&&p<21.65?'green':p>=21.65&&p<23.58?'amber':'red'
}
function addSideRoads(cars,config){
 for(const [junction,cross] of crosses.entries())for(const direction of [-1,1]){
  const s=norm(cross-direction*1.864),z=at(s).z
  for(let i=0;i<config.sideTraffic;i++){
   const id=300+20*junction+(direction>0?10:0)+i
   const d=-direction*(20.25+i*22)
   cars.push({id,trackId:id,instance:0,kind:'car',s,d,x:d,z,h:direction*PI/2,cross,dir:direction,v:i?7.3:0,brake:!i})
  }
 }
}
function placeInTurn(c,m,side,z0){
 const {x,z,h}=turnPose(m,side,z0,c.lane,rear(c))
 const dir=m<=turnSpan/2?side:-side
 Object.assign(c,{x,z,h,d:x,s:norm(-z),dir,turnM:m})
 if(c.flow){
  const south=c.cross===crosses[2]
  c.flow=south?dir:-dir
  c.u=south?x:span-x
  c.lateral=south?z-z0:z0-z
 }
 c.indicator=m>turnStart-8&&m<turnStart+arcLength?-1:0
 if(m>=turnSpan-50-rear(c)){delete c.turnM;c.released=false}
}
function moveTurn(sim,c){
 const side=Math.sign(c.x),z0=at(c.cross).z,r=rear(c),m=c.turnM??Math.abs(c.x)-r
 const prior=c.v,wanted=turnSpeed(sim,c,m,side,z0,overlaps)
 let v=accelerate(sim,c,max(0,prior+clamp(wanted-prior,-6.5*DT,2.4*DT)),DT)
 const candidate={...c}
 const {scale}=turnPose(m+.5*v*DT,side,z0,c.lane,r)
 placeInTurn(candidate,m+v*DT/scale,side,z0)
 if(overlaps(candidate,sim.ego)||hit(sim.cars,candidate,c)||hit(sim.people,candidate,null)){
  if(prior>7.21*DT)intervene(sim,c,prior,0,'cross street',blockActor(sim,c,candidate,overlaps))
  v=0
 }else{
  Object.assign(c,candidate)
  if(candidate.turnM==null)delete c.turnM
 }
 c.v=v;c.brake=prior-v>.65*DT||v<.35
}
function moveCrossTraffic(sim,c){
 if(c.turnM!=null||c.dir*c.x>=50&&(!c.flow||c.dir<0)){moveTurn(sim,c);return}
 const dir=c.dir,x=c.x*dir,t=phase(c.cross,sim.time)
 const color=sideSignal(c.cross,sim.time),stop=Math.abs(x+17.62)<1e-6?0:-17.62-x
 let desired=clamp((9.82+.42*(c.id%4))*sim.cfg.pace,4.35,12.4),clearance=Infinity
 let following=false
 for(const a of sim.cars){
  if(a.cross!==c.cross||a.dir!==dir||a===c||a.lane!==c.lane)continue
  const gap=dir*(a.x-c.x)-6.4
  if(gap< -5||gap>48)continue
  if(gap<5.4&&a.v<4.2||a.x*dir< -16.8&&!a.released)following=true
  desired=min(desired,max(0,a.v+gap/sim.cfg.gap*.5))
  clearance=min(clearance,max(0,gap)+a.v*a.v/8.4)
 }
 const ego=sim.ego
 if(c.flow&&ego.u!=null&&absLat(c,ego)<2.33){
  const gap=c.flow*(ego.u-c.u)-6.62
  if(gap> -5&&gap<60){
   const advance=max(0,ego.v*cos(ego.h-c.h))
   clearance=min(clearance,max(0,gap)+advance*advance/8.4)
   desired=min(desired,max(0,advance+.48*gap/sim.cfg.gap))
  }
 }
 // The ego can leave the boulevard on any of the short arms. Follow a
 // slower lead there even when it has no Promenade station. Keep the
 // final overlap test below for crossing, reversing and returning cars.
 const sideArm=shortArm(ego)
 const onArm=sideArm!=null&&Math.abs(delta(c.cross,ego.s))<12&&Math.abs(ego.x)>12.5
 if(onArm){
  const [w,,l]=egoSize(ego),sx=sin(ego.h),cz=cos(ego.h)
  const gap=dir*(ego.x-c.x)-.5*(l*Math.abs(sx)+w*Math.abs(cz))-4.12
  if(Math.abs(ego.z-c.z)<.5*(w*Math.abs(sx)+l*Math.abs(cz))+1.16&&gap> -4&&gap<60){
   const advance=max(0,ego.v*sx*dir)
   clearance=min(clearance,max(0,gap)+advance*advance/8.4)
   const closing=advance<.05&&gap<.065?0:max(0,advance+.92*gap/sim.cfg.gap)
   desired=min(desired,closing)
  }
 }
 // Detect the blocked junction before releasing the transverse queue.
 // Recheck on approach as a manual driver can still enter against red.
 const conflict=x< -8&&x>=-38&&[sim.ego,...sim.cars].some(a=>{
  if(a.cross||a.u!=null&&a.x>11)return false
  if(a===ego&&onArm)return false
  // The outside right turn diverges north of the inside through lane.
  // A parallel car turning out is not a new conflict at the stop line.
  // Keep the swept-body guard active after this release decision.
  if(a===ego&&(a.u!=null||a.leaving)&&dir===-1&&c.lane===0&&
     a.x>0&&a.z<c.z-2.72&&sin(a.h)<.05&&cos(a.h)>-.05)return false
  const ahead=delta(c.cross,a.s)*(a.dir||1)
  // Include both outer side lanes at ±5.564 m plus the through
  // vehicle's projected half-length. Use the actual swept lane after
  // commitment so a through car waiting outside it cannot deadlock us.
  const [aw,,al]=a.kind&&a.kind!=='ego'?dimensions[variant(a.kind,a.id)]:egoSize(a)
  const extent=.5*(Math.abs(cos(a.h))*al+Math.abs(sin(a.h))*aw)
  const sideClear=stop>=0?Math.abs(ahead)<5.564+1.12+extent+.55:
    Math.abs(delta(a.s,c.s))<extent+1.38&&dir*(a.x-c.x)>-3.85
  return sideClear||ahead>=0&&Math.abs(a.v)>.4&&ahead<Math.abs(a.v)*1.46+4.4
 })
 if(stop>=0){
  // Once committed, retain the release decision while traversing the line.
  // Far-side clearance and the headway to the next vehicle are checked first.
  if(t<16.65||t>=23.58||x< -33)c.released=false
  const occupied=sim.people.some(p=>!p.crossing&&Math.abs(p.d)<15&&Math.abs(delta(p.s,c.cross))<8.39)
  if(!c.released&&color==='green'&&t<20.4&&x>= -33&&!following&&!occupied&&!conflict){
   const rate=max(.25,desired)
   const delay=max(0,rate-c.v)**2/(2*2.7*rate)+(sim.cfg.smoothTraffic&&c.v<rate?.31:0)
   const untilClear=(12.7-x)/rate+delay+.55
   const untilLine=(stop+3.01)/rate+delay+.15
   if(untilClear<26-t&&untilLine<23.58-t)c.released=true
  }
  if(!c.released)clearance=min(clearance,max(0,stop))
 }
 if(conflict)clearance=min(clearance,max(0,stop>=0?stop:-10.65-x))
 for(const p of sim.people){
  if(Math.abs(delta(p.s,c.s))<(p.crossing?1.88:2.55)&&dir*p.d>x){
   const stopGap=dir*p.d-x-3.67
   if(stopGap<25&&stopGap>=-1.6)clearance=min(clearance,max(0,stopGap))
  }
 }
 const safe=sqrt((4.36*DT)**2+8.72*clearance)-4.36*DT
 const prior=c.v
 let v=accelerate(sim,c,max(0,c.v+clamp(min(desired,safe)-c.v,-7.2*DT,2.7*DT)),DT)
 let atX=x+v*DT
 if(stop>=0&&clearance<=stop&&atX> -17.62){atX=-17.62;v=0}
 const candidate={...c,x:atX*dir,d:atX*dir}
 if(c.flow){
  const u=c.cross===crosses[2]?candidate.x:span-candidate.x
  placeOnLink(candidate,u)
 }
 if(overlaps(candidate,sim.ego)||hit(sim.cars,candidate,c)||hit(sim.people,candidate,null)){
  v=0
 }else{
  Object.assign(c,candidate)
 }
 if(prior-v>7.21*DT)intervene(sim,c,prior,v,'cross street',blockActor(sim,c,candidate,overlaps))
 c.v=v;c.brake=prior-v>.65*DT||v<.35
}
export const cycleSite=135
function moveBike(sim,b){
 const ego=sim.ego
 const gap=delta(b.s,ego.s)
 if(!b.launched&&gap>11&&gap<29&&ego.v>.8){
  const blocked=sim.cars.some(a=>!a.cross&&a.d>3.76&&delta(a.s,b.s)<3.46&&delta(a.s,b.s)> -3.46-a.v*1.64)
  if(!blocked)b.launched=true
  else b.waitedForGap=true
 }
 if(!b.launched&&gap<=11){b.inhibited=true;return}
 if(!b.launched||b.complete)return
 let clearance=Math.max(0,b.d+10.52)
 for(const a of [ego,...sim.cars]){
  if(a.cross)continue
  const gap=delta(b.s,a.s)*(a.dir||1)
  const lateral=b.d-a.d-2.52
  if(gap< -3.2||lateral<-.01||lateral>9||a.v<.46&&gap>3.1)continue
  const arrival=lateral/max(1.7,b.v)
  const v=max(0,a.v),braking=max(0,-(a.acc||0))
  const predictsStop=braking>.4&&v*v/(2*braking)<gap-3.1
  if(!predictsStop&&gap<3.36+v*(arrival+.82))clearance=min(clearance,max(0,lateral))
 }
 const safe=sqrt((4.1*DT)**2+8.2*clearance)-4.1*DT
 const speed=accelerate(sim,b,max(0,b.v-5.8*DT,min(4.62,b.v+2.19*DT,safe)),DT)
 const d=max(-10.52,b.d-speed*DT)
 const target={...b,...at(b.s,d),h:-PI/2,d}
 const hazard=[ego,...sim.cars].some(a=>overlaps(target,a,.15))||sim.people.some(p=>p!==b&&overlaps(p,target,.102))
 if(hazard){if(b.v>5.81*DT)intervene(sim,b,b.v,0,'pedestrian gap',[ego,...sim.cars].find(a=>overlaps(target,a,.15))??sim.people.find(p=>p!==b&&overlaps(p,target,.102)));b.v=0;return}
 b.v=speed;b.d=d;b.x=target.x;b.z=target.z
 if(d<=-10.519&&b.v<.024){b.v=0;b.complete=true}
}
export function createSim(zone=0,config=defaults){
 if(zones[zone]?.site)return createSite(zone,zones[zone],{...defaults,...config},{v:0,wheelTravel:0,steer:0,acc:0,yaw:0,gear:1,throttle:0,braking:0,...(isAudi(config.egoModel)?{model:config.egoModel}:{})})
 let cfg={...defaults,...config},s=zones[zone].s,d=offset(s,zones[zone].turn?1:0),rng=random(cfg.seed)
 if(zone===20&&cfg.cityScan==null)cfg.cityScan=true
 if(zones[zone].incidents&&cfg.incidents==null)cfg.incidents=zones[zone].incidents
 if(!validFriction(cfg.friction))throw Error("Invalid tire grip configuration")
 if(!cfg.walkers&&config.shopWalkers==null)cfg.shopWalkers=0
 const ego={...at(s,d),s,d,v:0,wheelTravel:0,steer:0,acc:0,yaw:0,gear:1,throttle:0,braking:0}
 if(cfg.refeMode==='feedback')ego.junctionsOnly=true
 if(isAudi(cfg.egoModel)){
  ego.model=cfg.egoModel
  cfg.curbMode='profile'
 }
 if(zone===garageZone)return createGarage(cfg,ego)
 delete cfg.rampPhysics;delete cfg.rampStart;delete cfg.rampPaceKmh
 if(zones[zone].arm)ego.spur={arm:zones[zone].arm,t:toHub(s),d:0}
 if(zones[zone].turn)ego.enter=true
 if(zones[zone].u!=null){
  const u=zones[zone].u,lateral=(zones[zone].returning?-1:1)*laneCentre(u,1)
  Object.assign(ego,boulevard(u,lateral),{u,lateral})
  if(zones[zone].returning)ego.h=wrap(ego.h+PI)
  ego.s=norm(-ego.z);ego.d=ego.x
 }
 const cars=[],people=[]
 if(zone===13&&cfg.density>0){
  // Right-lane driver approaches from behind the starting vehicle.
  // Distances are initial conditions only. No lane change is scripted.
  cars.push({...spawnCar(5200,s+55,1,cfg.truckSpeed/3.6),kind:'truck'})
  if(cfg.density>=2)cars.push({...spawnCar(5203,s-cfg.approach,1,29.3),cruise:30.3})
  if(cfg.density>=3)cars.push({...spawnCar(5201,s+211,1,cfg.truckSpeed/3.6),kind:'truck'})
  if(cfg.density>=4)cars.push({...spawnCar(5204,s+151,0,27.5),cruise:28.2})
 }
 for(let i=0;i<cfg.density;i++){
  const ds=[37,20,19,53,-30,-44,85,96,123,155,-100,205][i]??(i-11)*length/(cfg.density-11)+210
  const p=norm(s+ds)
  let track=[0,-2,1,-1,0,-2,0,-1,1,-2][i]??[0,-2,0,1,-1][i%5]
  if(zone===13&&track>=0&&delta(p,s)>-165&&delta(p,s)<295)continue
  if(width(p)<7.3||p>=265&&p<650)track=track<0?-2:0
  if(Math.abs(delta(p,s))<9||cars.some(a=>Math.abs(delta(a.s,p))<10&&Math.abs(a.d-offset(p,track))<2))continue
  let c=spawnCar(i,p,track,(.65+rng()*.27)*limit(p)/3.6)
  cars.push(c)
 }
 for(let i=0;i<cfg.walkers;i++){
  const crossing=i<crosses.length,base=crosses[i%3]
  let p=crossing?base-9:base-52+rng()*104
  const side=i%2?1:-1,dd=side*(crossing?10:cfg.walkways?12.576+.116*rng():10.93+1.72*rng())
  const actor={id:1000+i,...wardrobeFor(1000+i,cfg),kind:'person',d:dd,base,side,crossing,v:0,stride:rng()*10}
  for(let tries=0;tries<40;tries++){
   // Start sidewalk agents outside each carriageway. Otherwise a walker
   // generated partway across during red can occupy the entire first green.
   if(!crossing&&Math.abs(delta(p,base))<9.3)p=base-side*9.34
   Object.assign(actor,at(p,dd),{s:norm(p),h:crossing?-side*PI/2:side<0?PI:0})
   if(!people.some(other=>overlaps(actor,other,.13))){people.push(actor);break}
   p=base-50+100*rng()
  }
 }
 if(activeA6(zone,cfg)){
  for(const a of cars)fastRoad.initial(a)
  initializePassing(cars,ego,rural)
 }
 sideCars(cars,cfg,ego,overlaps)
 addSideRoads(cars,cfg)
 addPromenade(cars,people,cfg,ego,zone)
 for(const c of cars){
  if(c.cross&&c.kind==='car'&&Math.abs(c.x)>=50&&c.dir*c.x<0&&(!c.flow||c.x<0))
   placeInTurn(c,turnSpan-Math.abs(c.x)-rear(c),Math.sign(c.x),at(c.cross).z)
 }
 shopCrowd(people,cfg)
 if(cfg.workCrew)people.push(...crew(at))
 if(zone===7&&cfg.bike){
  const b={id:1600,kind:'cyclist',...at(cycleSite,10.32),s:cycleSite,d:10.32,h:-PI/2,v:0,launched:false,complete:false}
  if(!people.some(p=>overlaps(p,b)))people.push(b)
  else{
   b.d=9.96;b.x=9.96
   const conflict=people.find(p=>overlaps(p,b))
   if(conflict){conflict.s=norm(conflict.s+5);Object.assign(conflict,at(conflict.s,conflict.d))}
   people.push(b)
  }
 }
 const encounter=populate(zones[zone].type,ego,cars,people,cfg,at,spawnCar)
 footLevels(people)
 // A randomly placed car can spawn within centimetres of a queued
 // junction. Start it at a feasible approach speed for the available gap.
 for(const a of cars){
  if(a.cross||a.orbit!=null)continue
  for(const x of crosses){
   const approach=delta(x,a.s)*a.dir,gap=approach-15.65
   if(gap<0||gap>45)continue
   if(signal(x,0)==='green'&&junctionRoom({people,cars,ego},a,x,approach))continue
   a.v=min(a.v,sqrt(6.2*max(0,gap-.23)))
   if(a.v<.35)a.brake=true
  }
 }
 for(const c of cars)if(c.kind==='car')c.roll=restRoll()
 const result={zone,cfg,ego,cars,people,...encounter,streetEnds:true,railYards:true,courtyards:true,orchardFronts:true,orchardDetails:true,millDetails:true,elevated:bridgeFleet(0,ego,cfg,at),tick:0,time:0,meters:0,contacts:0,impacts:[],event:'',contact:false,lastHit:-600,emergencyClamps:0}
 if(cfg.incidents){
  Object.assign(result,startIncidents(cfg),{objects:result.objects??[]})
  if(zones[zone].incidents){events.prime(result);footLevels(result.people)}
 }
 if(cfg.suspension!=null)selectRide(result,cfg.suspension)
 if(cfg.physics==='rigid'&&!result.garage)startLoop(result,loopMap)
 return result
}
// What the free-body physics needs to know about the first world.
const loopMap={at,project,width,town,motorway,delta,crosses,locate,rails:[firstRail-beamLength/2,lastRail+beamLength/2,medianHalf]}
function locate(e){
 const link=e.u!=null||e.x>7.5&&e.x<12&&(Math.abs(e.z-92)<8||Math.abs(e.z+186)<8),circle=e.z>7.3573472142201-northSeam&&e.z< -492&&Math.abs(e.s-midpoint)<79
 return (circle||e.spur)&&spurProjection(e,e)||(link?linkProjection(e):project(e,e.s))
}
const events=director({at,norm,delta,width,town,motorway,narrow,crosses,midpoint,overlaps,DT,limit,passing:sim=>activeA6(sim.zone,sim.cfg),
 spawn:(id,s,track,v)=>Object.assign(spawnCar(id,s,track,v),{roll:restRoll()})})
export const eventRegion=events.region
// Sample the surface under the centre of each walking or cycling actor.
// Heights survive replay, including the transverse crossing on the side road.
export function footHeight(p,d=p.d,stationS=p.s){
 if(p.site)return .006
 if(p.role==='roadside')return -.03
 if(p.shop!=null)return p.ground??.153
 const x=Math.abs(d)
 if(x>=9.71&&x<14.2)for(const station of crosses){
  const z=Math.abs(delta(station,stationS))
  if(z>=7.5&&z<=10.5)return cornerHeight(x,z)
 }
 if(p.u!=null)return .146
 if(x<9.708)return .018
 if(crosses.some(s=>Math.abs(delta(s,stationS))<7.5))return .027
 if(x<=9.944)return .17
 return crosses.some(s=>Math.abs(delta(s,stationS))<9.1)?.143:.154
}
function footLevels(people){
 for(const p of people)p.ground=footHeight(p)
}
// The walkable strip between tree grates, kerb furniture and the recessed
// planter line. Turn toward a display on reaching the end of a browsing leg.
function frontagePose(p,x){
 const width=p.shop===0?7.5:halfWidth(x)
 const dzdx=p.shop===0?0:p.side*(halfWidth(x+.01)-halfWidth(x-.01))*50
 const z=at(crosses[p.shop]).z+p.side*(width+p.strip)
 return {x,z,d:x,s:norm(-z),ground:p.shop!==0&&x>60.5?.146:.153,h:atan2(p.dir,-dzdx*p.dir)}
}
function shopCrowd(people,cfg){
 const r=random(75171+cfg.seed)
 for(let i=0;i<Math.min(36,cfg.shopWalkers);i++){
  const block=Math.floor(i/6),shop=[2,2,1,1,0,0][i%6]
  const side=[1,-1,-1,1,1,-1][i%6]
  const cell=([0,2,4,1,3,5][block]+(side<0?1:0))%6
  const gap=shop===0?10.671:14.176
  const low=32.148+cell*gap+r()*.744,high=low+gap-2.37
  const id=1300+block*6+(i+block*5)%6
  const p={id,...wardrobeFor(id,cfg),kind:'person',shop,side,strip:2.694+r()*.391,low,high,dir:r()<.5?-1:1,pace:.911+.597*r(),v:0,stride:r()*6,pause:0}
  const x=low+(high-low)*r()
  people.push(Object.assign(p,frontagePose(p,x)))
 }
}
function browse(sim,p){
 const goal=p.dir===1?p.high:p.low
 const room=Math.abs(goal-p.x)
 const next=frontagePose(p,p.x+p.dir*.1)
 const rate=Math.hypot(.1,next.z-p.z)*10
 const v=p.pause?0:Math.min(p.pace,p.v+DT*1.56,Math.sqrt(2.94*room*rate))
 const x=p.x+p.dir*Math.min(room,v*DT/rate),q=frontagePose(p,x)
 let facing=q.h
 if(p.pause>33)facing=p.side===1?PI:0
 q.h=wrap(p.h+clamp(wrap(facing-p.h),-3.1*DT,3.1*DT))
 const test={kind:p.kind,id:p.id,x:q.x,z:q.z,h:q.h} // all that overlaps reads
 const tb=live(sim)
 if(overlaps(test,sim.ego,.177)||hit(sim.cars,test,null,.15,tb,0)||hit(sim.people,test,p,.072,tb,sim.cars.length+1)){
  p.v=0
  return
 }
 const dist=hypot(q.x-p.x,q.z-p.z)
 Object.assign(p,q,{v:dist/DT})
 if(p.pause)p.pause--
 else if(Math.abs(x-goal)<1e-6){
  p.dir*=-1
  p.pause=88+((sim.tick+37*p.id)%184)
 }
}
// The crossing ends with a tangent quarter turn onto the pavement.
// The reservation concerns the zebra only. Continue to animate the walk
// while decelerating on the pavement and approaching the next departure.
const face=(h,goal)=>wrap(h+clamp(wrap(goal-h),-2.45*DT,2.45*DT))
function landing(p,advance){
 const R=1.09,L=R*PI/2+.63+(p.id%3)*.17
 const inward=p.returning,limit=inward?0:L
 const end=p.side*PI+(inward?PI:0)
 const left=Math.abs(p.landing-limit)
 if(p.wait>0){
  p.wait--;p.v=0
  if(p.wait<96)p.h=face(p.h,end)
  return
 }
 const pace=1.26+.075*(p.id%3)
 const speed=min(pace,p.v+1.91*DT,sqrt(3.82*left))
 p.landing+=min(left,advance??speed*DT)*(inward?-1:1)
 const theta=min(p.landing/R,PI/2)
 p.d=p.side*(10+R*sin(theta))
 p.s=norm(p.base-9-R*(1-cos(theta))-max(0,p.landing-R*PI/2))
 p.h=face(p.h,p.side*(PI/2+theta)+(inward?PI:0))
 p.v=speed
 if(Math.abs(p.landing-limit)<1e-6){
  p.v=0
  if(inward){delete p.landing;delete p.returning;delete p.wait}
  else {p.returning=true;p.wait=204+(p.id%3)*38}
 }
}
function zebra(sim,p){
 if(p.landing!=null){landing(p);return}
 const t=phase(p.base,sim.time)
 // Allow 0.32 s for the launch ramp in the protected phase.
 if(!p.moving&&t>=16.18&&t+.32+18.1/2.01<26&&p.d*p.side>9.9){
  const danger=[sim.ego,...sim.cars].some(c=>Math.abs(delta(c.s,p.s))<4+Math.abs(c.v)*.7&&Math.abs(c.d)<8)
  if(!danger)p.moving=true
 }
 const room=10+p.d*p.side
 p.v=p.moving?min(p.v+3.45*DT,2.01+.022*(p.id%3),sqrt(1.26**2+3.82*room)):0
 p.h=face(p.h,-p.side*PI/2)
 p.d-=p.side*p.v*DT
 if(p.d*p.side<=-10){
  const over=-p.side*p.d-10
  p.d=-p.side*10;p.moving=false;p.side*=-1;p.landing=0
  landing(p,over)
 }
}
function promenadeWalk(sim,p){
 const room=51-delta(p.s,p.base)*p.side
 if(room<.001)p.side*=-1
 const goal=p.side<0?PI:0
 p.h=face(p.h,goal)
 const pace=1.05+(p.id%4)*.16
 p.v=Math.abs(wrap(p.h-goal))>.04?0:min(pace,p.v+1.88*DT,sqrt(3.76*max(0,room)))
 for(const base of crosses){
  const dist=p.side*delta(base,p.s)
  if(dist>8.57&&dist<9.09&&(sim.cfg.sideTraffic||sim.cfg.promenade)&&phase(base,sim.time)>16.4-16.34/pace&&phase(base,sim.time)<25.2)p.v=0
 }
 p.s=norm(p.s+p.side*DT*p.v)
}
function moveWalkers(sim){
 const people=sim.people,tb=live(sim),first=sim.cars.length+1
 for(let i=0;i<people.length;i++){
  const p=people[i]
  if(tb&&i)renew(first+i-1,people[i-1]) // the person before has moved
  if(p.fall){tumble(sim,p,DT);continue}
  if(p.kind==='cyclist'){
   const v=p.v,h=p.h
   if(p.ride)events.moveRide(sim,p)
   else moveBike(sim,p)
   response(sim,p,v,h,DT);continue
  }
  const x=p.x,z=p.z,h=p.h
  if(p.role)continue
  if(p.site)moveCrew(p,at,DT)
  else if(p.shop!=null)browse(sim,p)
  else if(p.u!=null)walkLink(sim,p)
  else{
   const q={...p}
   if(q.crossing)zebra(sim,q)
   else promenadeWalk(sim,q)
   const pos=at(q.s,q.d);q.x=pos.x;q.z=pos.z
   const blocked=hit(people,q,p,.018,tb,first)
   if(blocked||overlaps(q,sim.ego)||hit(sim.cars,q,null,0,tb,0)){
    p.v=0
    if(!p.crossing&&blocked&&q.v>0)p.side*=-1
   }else{
    if(p.landing!=null&&q.landing==null){delete p.landing;delete p.wait;delete p.returning}
    Object.assign(p,q)
   }
  }
  movePhase(p,h,hypot(p.x-x,p.z-z),x,z)
 }
}
// The last zebra ends 10.43 m beyond the junction centre. Reserve room
// for the car, its standstill gap, and a margin before entering on green.
// A moving leader is credited at most its shortest plausible stopping
// travel. A driver already across the line must be allowed to clear it.
export function junctionRoom(sim,c,base,approach){
 const dir=c.dir||1
 for(const p of sim.people){
  if(!p.crossing||p.base!==base||!p.moving)continue
  if(p.side*(p.d-c.d)>-1.83)return false
 }
 const lorry=c.kind==='truck'
 const tail=10.43+(lorry?3.16:2.52)+.62
 function blocks(a){
  if(a===c||a.cross||a.orbit!=null||a.u!=null||Math.abs(c.d-a.d)>2.24)return false
  const exit=dir*delta(a.s,base)
  if(exit<=-approach||exit>25)return false
  const speed=max(0,a.v*cos(a.h-c.h))
  const gap=6.4+(lorry?.91:0)+(a.kind==='truck'?.91:0)
  return exit+speed*speed/19<tail+gap
 }
 if(blocks(sim.ego))return false
 for(const a of sim.cars)if(blocks(a))return false
 return true
}
function stopDistance(c,time,sim){
 let nearest=Infinity
 for(const x of crosses){
  const dist=delta(x,c.s)*(c.dir||1)-15.65
  const color=signal(x,time)
  if(dist< -2.88||dist>110)continue
  if(dist>=-1e-6&&dist<62&&!junctionRoom(sim,c,x,dist+15.65)){
   nearest=min(nearest,max(0,dist));continue
  }
  if(color==='green'){
   // A resting queue needs time to launch before amber. Keep it at
   // the waiting line if even full launch cannot clear the bar in green.
   if(c!==sim.ego&&dist>=-1e-6&&dist<.36&&c.v<.46&&phase(x,time)>12.02)
    nearest=min(nearest,max(0,dist))
   continue
  }
  if(color==='amber'){
   const cycle=Math.floor((time+(x===186?3:x===60?0:10))/26)
   const committed=c.amberStation===x&&c.amberCycle===cycle
   if(committed)continue
   const velocity=Math.max(0,c.v)
   if(dist<velocity*.31+velocity*velocity/7.6&&(dist+3)<velocity*(16-phase(x,time))){
    c.amberStation=x;c.amberCycle=cycle
    continue
   }
  }
  nearest=min(nearest,max(0,dist))
 }
 return nearest
}
function target(sim,c,desired){
 let speed=min(desired,eventLimit(sim,c),events.limitFor(sim,c)),dir=c.dir||1
 const remaining=stopDistance(c,sim.time,sim)
 const brakingSpace=max(0,remaining-(c===sim.ego?.42:0))
 speed=min(speed,sqrt(4.6*brakingSpace),brakingSpace*1.35)
 // Cars, then the ego, then people, without building a list for every car.
 const cars=sim.cars,people=sim.people,n=cars.length,all=n+1+people.length,tb=live(sim)
 for(let i=0;i<all;i++){
  if(tb){ // the same test as below, from the table; a raw gap that is far from 0 and from the road length cannot be within 110 m
   const gap=Math.abs(tb.s[i]-c.s)
   if(gap>111&&gap<length-111)continue
   const dd=dir*delta(tb.s[i],c.s);if(dd<=0||dd>110)continue
  }
  const a=i<n?cars[i]:i===n?sim.ego:people[i-n-1]
  if(a.still&&Math.abs(c.d-a.d)>2.05)continue
  if(a===c||a.orbit!=null||a.u!=null&&a.x>13||c===sim.ego&&a.meeting)continue
  if((a.spur||c.spur)&&Math.abs(c.s-midpoint)<92&&Math.abs(a.s-midpoint)<92)continue
  const dist=dir*delta(a.s,c.s),ped=a.kind==='person'
  if(dist<=0||dist>110)continue
  if(a.cross){
   if(a.dir*(a.d-c.d)<3.64&&Math.abs(a.d)<10.3){
    const gap=max(0,dist-6.18)
    speed=min(speed,gap*1.35,sqrt(7.6*gap))
   }
   continue
  }
  if(a.kind==='cyclist'){
   const relative=(a.d-c.d)
   if(a.launched&&!a.complete&&relative> -2.52&&relative<13){
    const gap=max(0,dist-8.73)
    speed=min(speed,gap*.91,sqrt(5.42*gap))
    if(c===sim.ego&&dist<22.6)speed=min(speed,max(0,c.v-1.78))
   }
   continue
  }
  if(Math.abs(c.d-a.d)>(ped?1.65:2.05)&&!(a.pass?.phase==='cross'&&a.dir===dir&&Math.abs(c.d-dir*(1.85+3.7*a.pass.to))<2.1)){
   if(ped||dir!==(a.dir||1))continue
   const ahead=norm(c.s+dir*(max(c.v*4,32)))
   // If the through car will already be clear when the outside lane
   // tapers, let it pass. Anticipating that lane as occupied immediately
   // can brake the ego for a truck still abreast on a full-width road.
   if(activeA6(sim.zone,sim.cfg)&&dir===1&&c.s>rural-300&&c.s<rural&&a.track===1&&c.d<2.6){
    const closing=c.v-a.v
    if(closing>1&&c.s+c.v*(dist+9.4)/closing<rural-88)continue
   }
   const aheadD=activeA6(sim.zone,sim.cfg)&&ahead>690&&ahead<rural?fastRoad.offset:offset
   if(Math.abs(aheadD(ahead,c.track||0)-aheadD(ahead,a.track||0))>2.05)continue
  }
  const leader=ped||a.dir&&a.dir!==dir?0:max(0,a.v)
  const gap=max(0,dist-(ped?3.5:6.4)-(c.kind==='truck'?.91:0)-(a.kind==='truck'?.91:0))
  if(c===sim.ego&&activeA6(sim.zone,sim.cfg)&&motorway(c.s)&&!ped)
   speed=min(speed,max(0,leader+(gap-c.v*min(1.48,sim.cfg.gap))/3.07),sqrt(leader*leader+5.4*gap))
  else speed=min(speed,Math.max(0,leader*.45+gap/sim.cfg.gap*.55),sqrt(leader*leader+6*gap))
  if(gap<.15)speed=0
 }
 return speed
}
// After an impact the driver looks for a way out and returns to the route.
export function pilot(sim){return wayOut(sim,steerBy(sim),sim.ego.body?routeAim(sim):null)}
function steerBy(sim){
 if(sim.site)return sitePilot(sim)
 if(sim.parking&&!(sim.parking.pending&&nearBay(sim)))return parkPilot(sim)
 const c=drive(sim)
 // The free body understeers with speed. A driver turns the wheel further.
 if(sim.ego.body)c.steer=clamp(c.steer*(1+.0009*sim.ego.v**2),-1,1)
 // Slow down while a bay is being approached.
 if(sim.parking?.pending&&sim.parking.gap<85&&sim.ego.v>6.6){c.throttle=0;c.brake=max(c.brake,clamp((sim.ego.v-6.6)*.09,.02,.3))}
 return c
}
const wayPoint=(sim,d)=>{const e=sim.ego,goal=e.s+d;return e.spur?tour(e.spur.t+d,e.spur.arm):e.route?.toEntry!=null?tripPoint(sim.trip,sim.trip.station+d):at(goal,meetingPath(sim,goal)??offset(norm(goal),0))}
// Points on the way ahead, seen from the centre of the car.
function routeAim(sim){
 if(sim.site)return siteAim(sim)
 if(sim.garage||sim.ego.u!=null||sim.ego.enter||sim.ego.leaving)return null
 return d=>{const p=wayPoint(sim,d),q=wayPoint(sim,d+1);return {x:p.x,z:p.z,h:atan2(q.x-p.x,p.z-q.z)}}
}
function drive(sim){
 if(sim.garage)return parkingPilot(sim)
 if(sim.ego.u!=null||sim.ego.enter||sim.ego.leaving)return linkPilot(sim)
 const e=sim.ego,near=Math.abs(e.s-midpoint)<90
 const L=near?clamp(3.21+Math.abs(e.v)*.29,3.3,5.3):clamp(4+Math.abs(e.v)*.52,4,19)
 const goal=e.s+L-rearOffset(e),q=wayPoint(sim,L-rearOffset(e))
 const err=wrap(atan2(q.x-e.x+rearOffset(e)*sin(e.h),e.z+rearOffset(e)*cos(e.h)-q.z)-e.h)
 let v=min(limit(e.s),limit(e.s+max(12,e.v*3)))/3.6*.87
 if(sim.trip){
  // Approach lower limits along a continuous braking envelope.
  v=limit(e.s)*.87/3.6
  for(const [station,kmh] of speedSigns){
   const ahead=norm(station-e.s)
   if(ahead<190)v=min(v,sqrt((kmh*.87/3.6)**2+4.1*max(0,ahead-5)))
  }
 }
 if(!sim.trip&&activeA6(sim.zone,sim.cfg)&&motorway(e.s)){
  v=min(110/3.6*.87,sqrt((70/3.6*.87)**2+4.41*max(0,rural-e.s-16)))
 }
 if(!e.spur)v=min(v,sqrt(3/max(.001,Math.abs(wrap(at(e.s+12).h-at(e.s).h))/12)))
 const rule=near?itinerary(sim,e,v):null
 const u=tripSpeed(sim,target(sim,e,rule?.speed??v))-e.v
 return {reverse:false,steer:clamp(Math.atan(2*wheelbase(e)*sin(err)/L)/.57,-1,1),throttle:clamp(u*.65,0,1),brake:clamp(-u*.32,0,1),indicator:e.route?.toEntry!=null?1:near?indication(e):0,yieldTo:rule?.priority??null}
}
// Predict an opposing lane intrusion at the ego's road station. Traffic
// heading here follows the approach curve, not the current vehicle tangent.
export function opposingRoom(c,e){
 const dist=c.dir*delta(e.s,c.s)
 if(Math.abs(e.v)>=2.8||dist<=0||dist>82||e.u!=null||Math.abs(c.d-e.d)>5.2||c.pass||c.flow)return Infinity
 const lane=lanePose(e.s,offset(e.s,c.track))
 const h=lane.h+(c.dir<0?PI:0)
 const facing=cos(e.h-h)
 // A stationary vehicle can obstruct an opposing lane at any angle.
 // At speed a change of arrival time can introduce a new conflict.
 // Same-direction traffic in the same lane uses target() for following.
 if(c.dir===1&&facing>.8&&Math.abs(c.d-e.d)<=2.05)return Infinity
 const [cw,,cl]=dimensions[variant(c.kind,c.id)]
 const [ew,,el]=egoSize(e)
 const y=sin(e.h-h)
 const side=(e.x-lane.x)*cos(h)+(e.z-lane.z)*sin(h)
 const span=.5*(cw+ew*Math.abs(facing)+el*Math.abs(y))
 // React to a projected crossing only when the near edge is already
 // close. This avoids phantom braking for a bend in the opposing lane.
 if(Math.abs(side)>span+.66)return Infinity
 const closing=max(0,-e.v*facing)
 const horizon=min(1.35,max(0,dist-(cl+el)*.5)/max(.3,c.v+closing))
 const future=side+e.v*y*horizon
 const lateral=side*future<=0?0:min(Math.abs(side),Math.abs(future))
 if(lateral>span+.20)return Infinity
 const length=.5*(cl+el*Math.abs(facing)+ew*Math.abs(y))
 if(dist<=length&&Math.abs(side)>span)return Infinity
 return max(0,dist-length-2.6-min(8,closing*1.35))
}
// First car (then the ego) that is in the way in the lane ahead of c.
function ahead(cars,e,c,dest,next,s,dir,tb){
 for(let i=0;i<=cars.length;i++){
  if(tb&&!(Math.abs(dest-tb.d[i])<2.06))continue
  const a=i<cars.length?cars[i]:e
  if(a!==c&&a.orbit==null&&!a.spur&&Math.abs(dest-a.d)<2.06&&Math.abs(delta(a.s,next))<4.96&&dir*delta(a.s,s)>0)return a
 }
}
function moveDriver(sim,c,e,passing){
 if(!c.pass&&(c.orbit!=null||Math.abs(c.s-midpoint)<84||c.indicator))c.indicator=indication(c)
 if(c.orbit!=null){moveOrbit(sim,c,DT,overlaps,hit);return}
 if(c.flow&&c.x>=61){moveLink(sim,c);return}
 if(c.cross){moveCrossTraffic(sim,c);return}
 const {s,dir}=c
 let speed=min(limit(s),limit(s+dir*max(10,c.v*3)))/3.6*sim.cfg.pace*(.81+.05*(c.id%5))
 if(c.urgent)speed*=c.urgent
 if(c.kind==='truck')speed=min(speed,sim.cfg.truckSpeed/3.6)
 if(c.cruise&&motorway(s))speed=min(c.cruise,limit(s+dir*max(10,c.v*3))/3.6)
 const near=Math.abs(c.s-midpoint)<90,rule=near?itinerary(sim,c,speed):null
 if(near||c.yieldTo!=null)c.yieldTo=rule?.priority??null
 let dv=passing?.get(c)??clamp((target(sim,c,rule?.speed??speed)-c.v)*1.6,-7.2,2.1)
 const intrusion=sim.cfg.oncoming==='anticipate'?opposingRoom(c,e):Infinity
 // A conflict prediction is uncertain. Apply it only to acceleration.
 // Reserve instantaneous guards for actual penetration or a hard stop line.
 if(intrusion<Infinity){
  const cap=sqrt((3.45*DT)**2+2*3.45*intrusion)-3.45*DT
  const weight=clamp((2.8-Math.abs(e.v))/1.6,0,1)
  dv+=weight*(min(dv,max(-7.2,(cap-c.v)/DT))-dv)
 }
 const before=c.v,remaining=min(stopDistance(c,sim.time,sim),rule?.remaining??Infinity)
 const maxSafe=sqrt((3.45*DT)**2+2*3.45*remaining)-3.45*DT
 const requested=max(0,before-7.2*DT,min(maxSafe,before+dv*DT))
 c.v=passing?.has(c)||c.pass?requested:accelerate(sim,c,requested,DT)
 if(c.v*DT>remaining){c.v=max(0,remaining/DT);if(before-c.v>7.21*DT)intervene(sim,c,before,c.v,'stop line')}
 c.brake=before-c.v>.65*DT||c.v<.35
 const pass=passPose(c,DT)
 const interp=passing&&s>688&&s<rural-9?fastRoad.move(c,pass,DT):null
 const next=interp?.s??(near?toMain(toHub(s)+dir*c.v*DT):norm(s+dir*c.v*DT))
 const shared=followingPose(sim,c,next,at)
 const dest=shared?.d??interp?.d??pass?.d??c.d+clamp(offset(next,c.track)+events.moveOver(sim,c,next)-c.d,-1.7*DT,1.7*DT)
 const tb=live(sim),blocked=ahead(sim.cars,e,c,dest,next,s,dir,tb)
 const pose=shared??interp??lanePose(next,dest)
 if(pass&&!interp)pose.h+=pass.angle
 pose.id=c.id;pose.kind=c.kind
 if(blocked||overlaps(pose,e)||hit(sim.cars,pose,c,0,tb,0)||hit(sim.people,pose,null,0,tb,sim.cars.length+1)){
  if(before>7.21*DT){
   const conflict=blockActor(sim,c,pose,overlaps)
   intervene(sim,c,before,0,conflict?'overlap guard':'following gap',conflict??blocked)
  }
  c.v=0;c.brake=true;return
 }
 c.s=next
 if(width(c.s)<5||c.track===1&&c.s>305&&c.s<645)c.track=dir===1?0:-2
 c.d=dest;c.h=pose.h+(dir<0?PI:0);c.x=pose.x;c.z=pose.z
 acceptPass(sim,c,pass)
}
export function step(sim,cmd){
 sim.time=++sim.tick*DT
 const e=sim.ego
 if(sim.site){e.yieldTo=cmd.yieldTo??null;e.indicator=cmd.indicator??0;return stepSite(sim,cmd,DT)}
 const tb=sim.garage?null:openTable(sim)
 if(!sim.garage){moveWalkers(sim);managePassage(sim);openTable(sim)}
 e.yieldTo=cmd.yieldTo??null
 e.indicator=cmd.indicator??0
 if(!sim.garage){
 const passing=activeA6(sim.zone,sim.cfg)?planPassing(sim,rural):null
 for(let ci=0;ci<sim.cars.length;ci++){
  const c=sim.cars[ci]
  if(tb&&ci)renew(ci-1,sim.cars[ci-1]) // the car before has moved
  const v=c.v,h=c.h,x=c.x,z=c.z
  if(c.loose)continue
  if(c.still){c.v=0;continue}
  if(c.meeting){moveMeeting(sim,DT,at,overlaps);if(tb)openTable(sim)} // it can move other cars
  else moveDriver(sim,c,e,passing)
  advanceRoll(c,x,z,h,DT,sim.tick)
  response(sim,c,v,h,DT)
 }
 table.on=false
 advanceEncounter(sim,DT,at,overlaps)
 events.advance(sim)
 footLevels(sim.people)
 }
 if(e.body){
  const x=e.x,z=e.z
  stepLoop(sim,cmd,DT,loopMap)
  if(e.enter&&(e.x>corner+1||e.z<81))e.enter=false
  if(e.u!=null&&e.x<=7.5){e.leaving=e.z<0?1:-1;e.clearNorth=false}
  if(e.leaving&&e.z<(e.leaving===1?-201:77))e.leaving=false
  if(sim.trip)trackTrip(sim)
  sim.elevated=bridgeFleet(sim.time,e,sim.cfg,at)
  return sim
 }
 const priorV=e.v,priorH=e.h,priorSteer=e.steer
 const shift=cmd.reverse===undefined?e.gear:cmd.reverse?-1:1
 if(shift!==e.gear&&Math.abs(e.v)<.001)e.gear=shift
 const changing=shift!==e.gear
 const throttle=changing?0:clamp(cmd.throttle,0,1),brake=changing?1:clamp(cmd.brake,0,1)
 e.steer+=clamp(.57*clamp(cmd.steer,-1,1)-e.steer,-1.55*DT,1.55*DT)
 const onGrade=sim.garage&&sim.cfg.rampPhysics&&e.parking.grade!==0
 if(onGrade){
  const k=Math.tan(e.steer)/wheelbase(e)
  const {speed,scale}=gradeStep(e,throttle,brake,sim.cfg,k,DT)
  e.v=clamp(speed,-8,52);e.acc=(e.v-priorV)/DT;e.throttle=throttle;e.braking=brake
  e.yaw=e.v*k*scale
  if(sim.cfg.friction)e.gripScale=scale
 }else{
  let v=e.v+DT*(e.gear*throttle*driveGain-e.v*Math.abs(e.v)*.00115)
  // Optional rolling-force regularization. Reference physics stays bit
  // compatible and no additional torque is introduced at zero speed.
  const resistance=sim.cfg.rolling==='smooth'?rollingLoss*Math.tanh(4*Math.abs(priorV)):rollingLoss
  v=Math.sign(v)*max(0,Math.abs(v)-DT*(brake*9.5+resistance))
  e.v=clamp(v,-8,52);e.acc=(e.v-priorV)/DT;e.throttle=throttle;e.braking=brake
  e.yaw=e.v*Math.tan(e.steer)/wheelbase(e)
  if(sim.cfg.friction){
   const limited=availableGrip(priorV,e.v,Math.tan(e.steer)/wheelbase(e),sim.cfg.friction,DT)
   e.v=limited.speed;e.acc=(e.v-priorV)/DT;e.yaw=limited.yaw;e.gripScale=limited.scale
  }
 }
 e.h=wrap(e.h+e.yaw*DT)
 // Integrate a no-slip rear axle along a circular arc, then place the
 // body centre half a wheelbase ahead. The model receives rear-axle kinematics.
 const half=e.yaw*DT*.5,mid=priorH+half,travel=e.v*DT*(onGrade?cos(e.parking.grade):1)*(Math.abs(half)<1e-8?1:sin(half)/half)
 const next={x:e.x+sin(mid)*travel+rearOffset(e)*(sin(e.h)-sin(priorH)),z:e.z-cos(mid)*travel-rearOffset(e)*(cos(e.h)-cos(priorH)),h:e.h}
 if(e.model)next.model=e.model
 if(sim.garage)return stepGarage(sim,next,priorV,priorH,DT)
 const link=e.u!=null||next.x>7.5&&next.x<12&&(Math.abs(next.z-92)<8||Math.abs(next.z+186)<8)
 const arm=link||!town(e.s)?null:shortArm(next)
 const circle=next.z>7.3573472142201-northSeam&&next.z< -492&&Math.abs(e.s-midpoint)<79
 const spur=(circle||e.spur)&&spurProjection(next,e)
 const loc=spur||(link?linkProjection(next):project(next,e.s))
 let event=''
 const alpha=e.h-at(loc.s).h,extent=.5*(egoSize(e)[0]*Math.abs(cos(alpha))+egoSize(e)[2]*Math.abs(sin(alpha)))
 const outer=Math.abs(loc.d)+extent
 const apron=next.x>4.5&&next.x<12&&(Math.abs(next.z-92)<12.4||Math.abs(next.z+186)<12.4)
 let curb=null
 if(circle){
  if(sim.cfg.curbMode==='rectangle')event=circleBounds(next,egoSize(e))
  else{
   curb=curbHit(next,e.steer)
   event=curb?.event||outerBounds(next,egoSize(e))
  }
 }
 else if(link||apron){
  const patch=sim.cfg.marketTires===true?marketPatch(next):null
  const part=patch&&tireAtCorner(next,e.steer,patch)
  if(part)curb={event:'Promenade curb',feature:'curb',part}
  event=curb?.event||linkBounds(next,patch)
 }
 else if(arm!=null){
  const hit=armHit(next,arm,e.steer)
  if(hit){event=hit.event;if(hit.part)curb=hit}
 }
 else if(outer>width(loc.s)+(town(loc.s)?1.9:0))event='Road edge'
 if(medianContact(next,loc.s))event='Median barrier'
 if(arm==null&&!apron&&!link&&town(loc.s)&&outer>width(loc.s)&&!crosses.some(x=>Math.abs(delta(x,loc.s))<9))event='Parking lane'
 if(loc.s>298&&loc.s<414&&loc.d+extent>3.68){
  if(loc.d+extent>4.297)for(let s=333;s<405;s+=1.59){
   if(Math.abs(s-loc.s)<3.6&&overlaps(next,{...at(s,4.52),id:8841,kind:'chicane'})){event='Work barrier';break}
  }
  for(let s=302;s<412;s+=3){
   if(Math.abs(s-loc.s)>3.6)continue
   const cone=at(s,3.92+Math.max(0,335-s)*.12)
   cone.h-=.139*Math.sin(s*3)
   if(overlaps(next,{...cone,id:8799,kind:'cone'})){event='Work cone';break}
  }
 }

 let contactActor=null
 if(sim.objects){
  const incident=objectHit(sim,next,overlaps)
  if(incident){event=incident.kind==='chicane'?'Narrowing barrier':'Object contact';contactActor=incident.id}
 }
 for(let a of [...sim.cars,...sim.people]){
  if(overlaps(next,a)){
   event=a.kind==='person'?'Pedestrian contact':a.kind==='cyclist'?'Cyclist contact':'Vehicle contact'
   contactActor=a.trackId??a.id
  }
 }
 if(event){
  if(sim.tick-sim.lastHit>18||event!==sim.lastEvent||contactActor!==sim.lastActor){
   sim.contacts++
   // A contact can start and disappear between the recorder's 20 Hz
   // state samples. Retain the three most recent onsets across ZIP cuts.
   sim.impacts.push({tick:sim.tick,event,actor:contactActor,v:priorV,x:next.x,z:next.z,h:next.h,
    ...(curb&&event===curb.event?{part:curb.part,feature:curb.feature,steer:e.steer}:{})})
   if(sim.impacts.length>3)sim.impacts.shift()
  }
  sim.lastHit=sim.tick;sim.lastEvent=event;sim.lastActor=contactActor
  e.v=0;e.acc=-priorV/DT;e.yaw=0;e.h=priorH
  // Reverting body translation can leave the attempted steering angle
  // inside a curb. Preserve steering away, but never turn into the wall.
  if(circle&&sim.cfg.curbMode!=='rectangle'&&priorSteer!==e.steer&&curbHit(e,e.steer))e.steer=priorSteer
  if(arm!=null&&e.model==='q4'&&priorSteer!==e.steer&&armHit(e,arm,e.steer))e.steer=priorSteer
  if(sim.cfg.marketTires===true&&priorSteer!==e.steer&&tireAtCorner(e,e.steer))e.steer=priorSteer
 }else{
  sim.meters+=Math.abs(e.v)*DT;e.wheelTravel+=e.v*DT
  if(e.enter&&(next.x>corner+1||next.z<81))e.enter=false
  if(e.u!=null&&next.x<=7.5){e.leaving=next.z<0?1:-1;e.clearNorth=false}
  if(e.leaving&&next.z<(e.leaving===1?-201:77))e.leaving=false
  Object.assign(e,next,loc)
 }
 sim.contact=!!event;sim.event=event
 if(e.ride)rideStep(sim,DT)
 if(sim.trip)trackTrip(sim)
 sim.elevated=bridgeFleet(sim.time,e,sim.cfg,at)
 return sim
}


// In the district the world projection is (d=x,s=-z). Track the link station
// and lateral position separately, including on the two junction approaches.
const absLat=(a,b)=>Math.abs(a.lateral-b.lateral)
function placeOnLink(c,u){
 Object.assign(c,along(u,c.flow,c.lane,0,DT))
 c.s=norm(-c.z);c.d=c.x
 c.cross=u<span/2?crosses[2]:crosses[1]
 c.dir=u<span/2?c.flow:-c.flow
}
function addPromenade(cars,people,cfg,e,zone){
 for(const c of cars){
  if(c.cross!==crosses[1]&&c.cross!==crosses[2])continue
  c.flow=c.cross===crosses[2]?c.dir:-c.dir
  c.lane=0
  placeOnLink(c,c.cross===crosses[2]?c.x:span-c.x)
 }
 const r=random(cfg.seed+7927)
 function start(id,flow,lane,u,v,bus=false){
  const c={id,flow,lane,trackId:id,instance:0,v,brake:false,kind:bus?'bus':'car'}
  placeOnLink(c,u)
  if([e,...cars].some(a=>hypot(a.x-c.x,a.z-c.z)<(a===e?12:9)))return
  cars.push(c)
 }
 if(cfg.transit){
  start(700,1,2,225,6.6,true)
  start(701,-1,2,span-211,8.35,true)
 }
 for(let i=0;i<cfg.promenade;i++){
  const flow=(i%2===0?1:-1),lane=i%4<2?1:0
  const p=[210,268,177,223,352,382,431,347][i]??(135+(i-7)*173.8%(span-270)+r()*21)
  start(500+i,flow,lane,p,8.3+r()*3.92)
 }
 // Assign part of the sidewalk population to the pedestrian concourses.
 if(zone===8||zone===9){
  for(const [i,p] of people.entries()){
   if(p.crossing)continue
   const j=i-3,base=[196,205,212,273,281,305,355,393,420][j]??180+r()*(span-360)
   const side=j%4===2||j%4===3?-1:1,dir=i%3?-1:1,lateral=side*(15.44+(i%3)*.84)
   // Leave space for the gallery piers and other walkers in each strip.
   for(let attempt=0;attempt<80;attempt++){
    const u=attempt?169+r()*(span-338):base
    if([253,962].some(s=>Math.abs(u-s)<6.4))continue
    const a={...p,...boulevard(u,lateral),u,lateral,side,dir,base:u}
    a.h+=dir<0?PI:0;a.s=norm(-a.z);a.d=a.x
    if(people.some(b=>b!==p&&overlaps(a,b,.35)))continue
    Object.assign(p,a);break
   }
  }
 }
}
const absAhead=(u,p)=>(u-p.u)*p.dir>=0?Math.abs(u-p.u):Infinity
function walkLink(sim,p){
 const room=min(19-(p.u-p.base)*p.dir,...[253,962].map(s=>absAhead(s,p)-6.25))
 if(room<.001)p.dir*=-1
 const goal=boulevard(p.u,p.lateral).h+(p.dir<0?PI:0)
 const v=Math.abs(wrap(goal-p.h))>.055?0:min(p.v+1.8*DT,1.1+.154*(p.id%4),sqrt(3.6*max(0,room)))
 const u=p.u+p.dir*v*DT/(inArc(p.u)?1+p.lateral/69:1)
 const q={...p,...boulevard(u,p.lateral),u}
 q.h=face(p.h,q.h+(p.dir<0?PI:0))
 if(hit(sim.people,q,p,.03,live(sim),sim.cars.length+1)){if(v>0)p.dir*=-1;p.v=0;return}
 Object.assign(p,q,{v,d:q.x,s:norm(-q.z)})
}
function moveLink(sim,c){
 // A release only applies to the departure intersection, never the next one.
 c.released=false
 const dir=c.flow,old=c.v,bus=c.kind==='bus'
 const base=(bus?10.3:12.45+(c.id%5)*.51)*sim.cfg.pace
 const k=inArc(c.u+dir*27)||inArc(c.u)
 let target=min(k?sqrt(2.07*(69+c.lateral)):17.3,base),gap=Infinity
 if(bus){
  // The curb lanes serve transit only. Buses dwell at three stops and then
  // remain at a terminal clear of the two through lanes.
  const s=dir===1?c.u:span-c.u
  const stops=[274,567,941,span-192]
  const station=c.station??0
  const stop=stops[station]-s
  gap=max(0,stop)
  if(stop<.061&&old<.12){
   c.wait=(c.wait||0)+DT
   if(c.wait>8&&station<3){c.station=station+1;c.wait=0}
  }
 }
 for(const a of [...sim.cars,sim.ego]){
  if(a===c||a.u==null)continue
  const dist=dir*(a.u-c.u)
  if(dist<0||dist>89||absLat(a,c)>2.38)continue
  const clear=max(0,dist-6.64-(bus?3.21:0)-(a.kind==='bus'?3.21:0))
  const v=max(0,a.v*cos(a.h-c.h))
  gap=min(gap,clear+v*v/8.1)
  target=min(target,.52*v+.48*clear/sim.cfg.gap)
 }
 const rate=bus?2.36:3.26
 const safe=min(sqrt((rate*DT)**2+2*rate*gap)-rate*DT,gap*1.35)
 c.v=accelerate(sim,c,max(0,old-7.2*DT,min(safe,old+clamp((target-old)*1.76,-5.2,bus?1.32:2.05)*DT)),DT)
 const moved=along(c.u,dir,c.lane,c.v,DT),q={kind:c.kind,id:c.id,...moved} // q is only a probe for overlaps
 if(overlaps(q,sim.ego)||hit(sim.cars,q,c)){
  if(old>7.21*DT)intervene(sim,c,old,0,'promenade',blockActor(sim,c,q,overlaps))
  c.v=0
 }else{
  Object.assign(c,moved)
  c.s=norm(-c.z);c.d=c.x
  c.cross=c.u<span/2?crosses[2]:crosses[1]
  c.dir=c.u<span/2?c.flow:-c.flow
 }
 c.brake=old-c.v>.65*DT||c.v<.35
}
function linkProjection(next){
 const {x,z}=next
 if(x<=7.5)return {s:norm(-z),d:x,u:null,lateral:null}
 const {u,lateral}=localize(x,z)
 return {s:norm(-z),d:x,u,lateral}
}
function linkBounds(p,patch){
 // Check all four corners against the union of the carriageways to avoid
 // blocking turns at the seams or allowing diagonals through the sidewalk.
 const sx=sin(p.h),cz=cos(p.h)
 const [w,,l]=egoSize(p)
 for(const i of [-w/2,w/2])for(const j of [-l/2,l/2]){
  const x=p.x+i*cz+j*sx,z=p.z+i*sx-j*cz
  if(onCornerTile(x,z,patch)||x<=7.6||x<=9.785&&(Math.abs(z-92)<14.5||Math.abs(z+186)<14.5))continue
  const {u,lateral}=localize(x,z)
  if(Math.abs(lateral)>halfWidth(u))return 'Promenade curb'
  if(divider(u)>.09&&Math.abs(lateral)<divider(u)-.06)return 'Promenade median'
 }
 return ''
}
function linkPilot(sim){
 const e=sim.ego,dir=direction(e),enter=e.enter,exit=e.leaving||!enter&&progress(e,dir)>span-65
 const junction=dir>0?crosses[1]:crosses[2]
 const turning=enter||exit
 const L=turning?clamp(3.21+e.v*.29,3.21,6.5):clamp(5+e.v*.52,5,16)
 const t=turning?turnDistance(e,enter,dir):0
 const u=(e.u||0)+dir*(L-rearOffset(e))
 const q=enter?entryPath(t+L-rearOffset(e)):exit?exitPath(t+L-rearOffset(e),dir):boulevard(u,dir*laneCentre(u,1))
 const err=wrap(atan2(q.x-e.x+rearOffset(e)*sin(e.h),e.z+rearOffset(e)*cos(e.h)-q.z)-e.h)
 let v=11.94
 if(turning){
  v=min(v,sqrt(4.5**2+4.4*max(0,-t-2.7)))
  if(enter&&t<.5)v=min(v,target(sim,e,v))
  if(exit&&e.x>=14.9){
   const color=sideSignal(junction,sim.time)
   const dist=max(0,e.x-18.36)
   if(e.x>17.31&&color!=='green'&&!e.clearNorth)v=min(v,sqrt(4.65*dist),dist*1.38)
   if(color==='green'&&phase(junction,sim.time)<20.17&&e.x<23.4)e.clearNorth=true
   if(color==='red'&&e.x>17.62)e.clearNorth=false
   if(!e.clearNorth&&e.x>17.62)v=min(v,sqrt(4.65*dist),dist*1.38)
  }
  for(const a of [...sim.people,...sim.cars]){
   if(hypot(a.x-e.x,a.z-e.z)>23)continue
   if(a.u!=null&&a.x>12&&Math.abs(a.lateral-dir*5.56)>2.19)continue
   for(let i=2;i<20;i+=1.36){
    const future=(enter?entryPath:exitPath)(t+i,dir)
    if(hypot(a.x-future.x,a.z-future.z)<(a.kind==='person'?1.91:2.43)){
     v=min(v,max(0,(i-3.85)*1.05));break
    }
   }
  }
 }else if(inArc(u+dir*21)||inArc(u))v=10.63
 if(e.u!=null)for(const a of sim.cars){
  if(a.u==null||a.flow!==dir||a.lane!==1)continue
  const ahead=dir*(a.u-e.u)
  if(ahead<0||ahead>75)continue
  const gap=max(0,ahead-6.88)
  v=min(v,.43*a.v+.57*gap/sim.cfg.gap,sqrt(a.v*a.v+5.88*gap))
 }
 const dv=tripSpeed(sim,v)-e.v
 return {reverse:false,indicator:turning?1:0,steer:clamp(Math.atan(2*wheelbase(e)*sin(err)/L)/.57,-1,1),throttle:clamp(dv*.67,0,1),brake:clamp(-dv*.39,0,1)}
}

