// Photographic road users: scanned people, riders and Unitree robots. The
// view asks for an object per actor and poses it from the simulation state.
import {castFor,byKey} from './people-cast.js'
import {skinPatch} from './people.js'
import {rider,target,people} from './riders.js'
import {robots} from './robots.js'
import {bag,board,vest} from './carry.js'
import {Group} from 'three'
const {sin,cos,atan2,abs}=Math
export const regionOf=sim=>({us:'us',cn:'cn'})[sim.site?.region]??'eu'
// Dyes for the clothes of one avatar. Skin keeps its hue: the shift fades
// out around orange hues of medium saturation.
const dyes=new Map()
function dyed(material,k){
 if(!k||!material.map||/hair|head|face/i.test(material.name))return material
 const key=material.uuid+k;let m=dyes.get(key);if(m)return m
 m=material.clone();dyes.set(key,m)
 const skinned=!!material.userData.skin112
 const turn=[0,.31,.58,.80][k],level=[1,.72,1.18,.9][k]
 m.onBeforeCompile=(shader,r)=>{if(skinned)skinPatch(shader);shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  {
   vec3 c=diffuseColor.rgb;float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),q=hi-lo,sat=q/max(hi,.001);
   float hue=q<.0001?0.:hi==c.r?mod((c.g-c.b)/q,6.):hi==c.g?(c.b-c.r)/q+2.:(c.r-c.g)/q+4.;hue/=6.;
   float skin=smoothstep(.13,.095,abs(hue-.055))*smoothstep(.16,.28,sat)*smoothstep(.015,.05,hi);
   float hue2=fract(hue+${turn.toFixed(3)});vec3 pure=clamp(abs(fract(hue2+vec3(1.,2./3.,1./3.))*6.-3.)-1.,0.,1.);
   vec3 tint=hi*mix(vec3(1.),pure,sat);float l0=dot(c,vec3(.2126,.7152,.0722)),l1=dot(tint,vec3(.2126,.7152,.0722));tint*=mix(1.,l0/max(l1,.001),.7);
   vec3 warm=${['vec3(1.)','vec3(.80,.92,1.25)','vec3(1.22,1.02,.80)','vec3(1.10,.88,.86)'][k]};tint*=mix(warm,vec3(1.),smoothstep(.05,.3,sat));
   // the right half of the atlas is the head: skin, hair and eyes are never dyed
   diffuseColor.rgb=mix(tint*${level.toFixed(2)},c,max(skin,step(.5,vMapUv.x)));
  }`)}
 m.customProgramCacheKey=()=>'dye'+k+(skinned?'s':'')
 return m
}
// Working clothes keep their colour.
const uniform=o=>{const r=o.userData.entry?.roles;return !!r&&!r.includes('ped')}
export function actorKit({maps,lightField,world}){
 const rig=robots(),waiting=new Set(),stats={people:0,robots:0,riders:0}
 // Materials arrive with the file, so lamps and haze are connected then.
 const adopt=(o,id,promise)=>{
  const join=()=>o.traverse(m=>{
   if(!m.isMesh)return
   if(m.userData.person&&!m.userData.dye){m.userData.dye=1;m.material=dyed(m.material,uniform(o)?0:(id*2654435761>>>16)%4)}
   m.userData.rasterId=id+1
   if(m.material?.isMeshStandardMaterial&&m.material.depthWrite)world.illuminance.affect(m.material,'walker')
   lightField.attach({traverse:f=>f(m)})
  })
  join()
  if(promise){const p=promise.then(join,()=>{}).finally(()=>waiting.delete(p));waiting.add(p)}
  return o
 }
 function make(a,sim){
  if(a.kind==='robot'){stats.robots++;const id=a.model==='h1'?'h1':'g1',o=rig.robot(a.id,id);return adopt(o,a.id,rig.preload([id]))}
  if(a.target){stats.riders++;const o=target(a.target);return adopt(o,a.id,o.userData.ready)}
  if(a.kind==='cyclist'||a.kind==='rider'){stats.riders++;const o=rider(a.vehicle??'bicycle',a.id,{region:regionOf(sim)});return adopt(o,a.id,o.userData.ready)}
  stats.people++
  // The people of the hazard scenes and the road crew keep their part.
  if(a.site||a.role&&!a.appearance&&!a.avatar){
   const kid=a.role==='child',o=people.person(a.id,kid?byKey.get('male-child-01'):castFor(a.id,sim.cfg?.seed??0,regionOf(sim),a.site?'worker':'adult'))
   if(kid)bag(o);else if(a.site)vest(o)
   if(!a.placard)return adopt(o,a.id,o.userData.ready)
   const held=new Group();held.add(o);board(o,a.placard,held);held.userData=o.userData
   return adopt(held,a.id,o.userData.ready)
  }
  const o=people.person(a.id,byKey.get(a.avatar)??castFor(a.id,sim.cfg?.seed??0,regionOf(sim),a.job??'ped'))
  return adopt(o,a.id,o.userData.ready)
 }
 const state={}
 // The group already stands on the ground of the actor, so every pose starts at 0.
 function pose(o,a,sim,distance,night){
  const ud=o.userData,f=a.fall
  if(a.kind==='robot'){
   let dir='back'
   if(f){const q=atan2(sin(f.h-(a.h??0)),cos(f.h-(a.h??0)));dir=abs(q)<.8?'front':abs(q)>2.3?'back':q>0?'right':'left'}
   ud.step({v:a.v,h:a.h,stride:a.walked??0,phase:a.phase,robot:a.model==='h1'?'h1':'g1',mode:f?'fall':a.v<.03?'stand':'walk',fallTime:f?.t,fallDir:dir,night},0);return
  }
  if(a.kind==='cyclist'||a.kind==='rider'||a.target){
   const roll=(a.dist??a.s??0)/.34
   ud.step({v:a.v,lean:a.lean??0,steer:a.steer??0,wheel:roll,pedal:a.pedal??roll/2.6,stride:a.stride??0,gait:a.gait,tick:sim.tick,id:a.id},0);ud.lod?.(distance);return
  }
  ud.beat=(a.stride??0)*.5
  Object.assign(state,{id:a.id,v:a.v??0,walk:a.walk,stride:a.stride??0,gait:a.gait,t:sim.time,mode:f?'fall':a.pose??((a.v??0)<.05&&(a.crossing||a.wait>0)?'wait':'walk'),
   fallT:f?.t,dir:f?(cos(f.h-(a.h??0))<0?1:-1):undefined,crossing:a.crossing,crossT:a.crossT,side:a.side,lookYaw:a.lookYaw,carTime:a.carTime,style:a.style})
  ud.step(state,0);ud.lod(distance)
 }
 return {make,pose,stats,get loading(){return waiting.size},async ready(){while(waiting.size)await Promise.all([...waiting])}}
}
