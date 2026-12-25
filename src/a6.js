import * as T from 'three'
import {q4Body} from './q4.js'
import {a6Body} from './a6-body.js'
import {cabin} from './a6-cabin.js'
import {bladeState} from './wipers.js'
import {tandem} from './a6-wipers.js'
import {PI} from './a6-shapes.js'

// All camera poses are car-local right/up/forward metres and degrees.
export const viewsA6=[
 [-.361,1.198,.011,0,-11,53],
 [-.215,1.105,-.075,0,-17.5,57],
 [-.265,1.11931,-.14655,4.83454,-14.57837,44.32286]
]
export function makeA6(avant=false,q4=false){
 const car=new T.Group()
 car.name=q4?'Audi Q4 e-tron · A6 cabin':avant?'Audi A6 Avant e-tron':'Audi A6 Sportback e-tron'
 const {canopy,axle,lamps,pane,scale,dz,wind}=q4?q4Body(car):a6Body(car,avant)
 const {root,hub,mirrors,screen,ready,dim}=cabin(car)
 if(q4){
  root.scale.set(.928,.98,.947)
  root.position.set(0,.085,-.033)
 }
 root.visible=false
 const wet={geo:pane.clone().scale(1,1,scale).translate(0,0,dz),scale:new T.Vector3(1,1,.97),offset:new T.Vector3(0,0,.056),turn:{value:new T.Vector2(1,0)}}
 wet.tandem=true
 const {blade,sweep}=tandem(car,wind,scale,dz)
 let sim,weather,flash,lightPhase
 const api={car,ready,pane:wet,hub,axle,mirrors,lamps,screen,views:q4?viewsA6.map(([x,y,z,...angles])=>[x*.928,.085+y*.98,.033+z*.947,...angles]):viewsA6,
  inside(on){
   root.visible=true;canopy.visible=!on
   if(q4){for(const a of axle)a.pivot.visible=!on;blade.visible=on}
   for(const m of mirrors)m.face.visible=on
  },
  update(e,meters,dark,blink,state,w){
   sim=state;weather=w
   lightPhase=blink;dim(dark)
   flash=blink?(e.indicator||0):0
   lamps.head.emissiveIntensity=.9+4.4*dark
   lamps.rear.emissiveIntensity=.55+dark*1.16
   lamps.stop.emissiveIntensity=e.braking>.04?5.8:.056
   for(const [i,s] of [-1,1].entries()){
    const on=flash===s||flash===2
    lamps.turn[i].color.set(on?0xff9010:0x18161a)
    lamps.turn[i].emissiveIntensity=on?3.4:0
   }
   lamps.sync?.()
   for(const {pivot,spin,front} of axle){
    if(front)pivot.rotation.y=-e.steer
    spin.rotation.x=-(e.wheelTravel??meters)/(q4?.375175:.373)
   }
   hub.rotation.z=Number.isFinite(e.wheel?.angle)?-e.wheel.angle*PI/180:-e.steer*12.7
   sweep(bladeState(state).angle)
  },
  refresh(){if(sim)screen.update(sim,weather,lightPhase)},
  rear(e,r,scene,wet,cam){

   const amount=wet.wet.value,old=r.getRenderTarget(),shadows=r.shadowMap.needsUpdate
   car.visible=false;wet.wet.value=0;r.shadowMap.needsUpdate=false
   try{
    cam.updateMatrixWorld()
    const f=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    for(const mirror of mirrors){
     mirror.face.updateWorldMatrix(true,false)
     if(f.intersectsObject(mirror.face))mirror.render(r,e,scene)
    }
   }finally{
    r.setRenderTarget(old);car.visible=true;wet.wet.value=amount;r.shadowMap.needsUpdate=shadows
   }
  }
 }
 return api
}
