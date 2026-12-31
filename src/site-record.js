// Fields of a recording that belong to the free body, to kerb parking and to
// the OpenDRIVE areas. Everything stays plain data.
import {siteZones,attachWorld} from './site.js'
import {signal} from './traffic.js'
import {signRow} from './matrix.js'
import {isFree} from './loop-physics.js'
const finite=a=>Array.isArray(a)&&a.every(Number.isFinite)
const first=25
export const siteOf=zone=>siteZones[zone-first]??null
// Metres [width, height, length] of one actor.
export const boxOf=a=>a.w>0&&a.l>0&&(a.height??a.boxHeight)>0?[a.w,a.height??a.boxHeight,a.l].map(v=>+v.toFixed(3)):null
export function describeWorld(sim){
 const o={}
 if(sim.ego.body)o.bodyConvention='ego.body holds the free rigid body. y is the height of the road under the car in metres, pitch nose up and roll right side up in radians, q the quaternion, v the velocity in m/s east, up, south, w the turn rate in the body frame. wheel lists the travel FL FR RL RR in metres. ground names the surface.'
 if(sim.kerb)o.kerbConvention='Parked cars at the kerb are free bodies. A car that was touched appears in cars with kerb true. Bays that are free for parking have no parked car.'
 if(sim.site){
  const def=siteOf(sim.zone),w=sim.world
  o.site={schema:'tani.site/1',name:def.name,region:def.region,kind:def.site,origin:{x:w.net.origin.x,z:w.net.origin.z},roads:w.net.roads.length,lanes:w.net.lanes.length}
  o.roadCoordinates='World x east and z south in metres. OpenDRIVE x = world x - origin.x, y = origin.z - world z. ego.site.road and lane name the OpenDRIVE road and the lane index, m is the distance along the lane in driving direction, off the offset to the right of its centre.'
 }
 return o
}
export function worldRow(sim){
 const o={}
 if(sim.site){
  const {kind,name,region,pilot,laps,park,left}=sim.site
  o.site={kind,name,region,left:+left||0,...(pilot?{pilot}:{}),...(laps?.length?{laps:laps.slice()}:{}),...(park?{park:{slot:park.slot,done:!!park.done}}:{})}
  o.lights=lightsNear(sim)
  const signs=signRow(sim);if(signs)o.site.signs=signs
 }
 if(sim.story)o.story={t:sim.story.data.t,name:sim.story.data.model.name,done:!!sim.story.data.done}
 return o
}
// State of the signal heads around the car.
const centre=(net,j)=>{const p=j.arms.map(a=>net.pose(a.road,a.end==='end'?a.road.length:0,0));return {x:p.reduce((n,q)=>n+q.x,0)/p.length,z:p.reduce((n,q)=>n+q.z,0)/p.length}}
export function lightsNear(sim,reach=160){
 const out=[],net=sim.world.net,e=sim.ego
 for(const j of net.junctions){
  if(!j.program)continue
  const a=j.at??=centre(net,j);if(Math.hypot(a.x-e.x,a.z-e.z)>reach)continue
  out.push({junction:String(j.id),x:+a.x.toFixed(2),z:+a.z.toFixed(2),states:(j.arms??[]).map((_,i)=>signal(j,i,sim.time))})
 }
 return out
}
export const parkedNow=(sim,parked)=>sim.site?[]:sim.kerb?parked.filter(p=>!isFree(p.id)):parked
export function checkWorld(meta,f){
 const def=siteOf(meta.zone),b=f.ego?.body
 if(!!def!==!!f.site||def&&(f.site.region!==def.region||f.zone!==meta.zone||meta.site?.region!==def.region))throw Error('Inconsistent OpenDRIVE area')
 if((meta.config?.physics==='rigid'||!!def)!==!!b&&!f.ego?.parking)throw Error('Inconsistent vehicle body')
 if(b&&(![b.y,b.pitch,b.roll].every(Number.isFinite)||!finite(b.v)||b.v.length!==3||!finite(b.w)||b.w.length!==3||!finite(b.q)||b.q.length!==4||!finite(b.wheel)||b.wheel.length!==4||Math.abs(b.y)>400||Math.hypot(...b.v)>150))throw Error('Invalid vehicle body')
 if(def&&(!f.ego.site||!Number.isFinite(f.ego.site.m??0)))throw Error('Missing lane position')
 for(const a of [...f.cars,...f.people,...(f.objects??[])])if(a.box!==undefined&&(!finite(a.box)||a.box.length!==3||a.box.some(v=>v<=0||v>80)))throw Error('Invalid actor box')
}
// Give a stored frame what the renderer needs.
export function reviveFrame(row,meta){
 if(!row||row.revived)return row
 const def=siteOf(meta.zone)
 if(def){Object.defineProperty(row,'cfg',{value:meta.config,enumerable:false,configurable:true});attachWorld(row,def)}
 else if(row.ego?.body){const moved=new Set(row.cars.filter(c=>c.kerb).map(c=>c.id));Object.defineProperty(row,'kerb',{value:(meta.parked??[]).filter(p=>!moved.has(p.id)).map(p=>({...p,still:true})),enumerable:false,configurable:true})}
 Object.defineProperty(row,'revived',{value:true,enumerable:false});return row
}
