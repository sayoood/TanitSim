import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {contact} from './models.js'
import {PI,light,physical,grid,mix,sin} from './a6-shapes.js'

// Positions are right, up, back. Unlike the Sportback the centres of
// the two Q4 axles are not symmetric about its bounding box centre.
const centers=[[-.7935,.37517521,-1.44],[.7935,.37517521,-1.44],[-.7825,.37517533,1.324],[.7825,.37517533,1.324]]
let template,loading
export async function loadQ4(){
 if(!loading)loading=new GLTFLoader().loadAsync('public/q4-body.glb').then(g=>{
  if(g.scene.children.length!==46)throw Error('Missing Q4 body parts')
  template=g.scene
 }).catch(e=>{loading=null;throw e})
 return loading
}
function glass(color,opacity){
 return new T.MeshPhysicalMaterial({color,opacity,transparent:true,side:T.DoubleSide,
  roughness:.096,metalness:.28,clearcoat:1,clearcoatRoughness:.068,envMapIntensity:1.55,
  forceSinglePass:true,depthWrite:false})
}
export function q4Body(car){
 if(!template)throw Error('Q4 model is not ready')
 const canopy=new T.Group()
 canopy.name='Q4 body · supplied USDZ'
 car.add(canopy)
 const lamps={head:light(0xe5f4ff,2.1),rear:light(0xd10819,.57),stop:light(0xed0712,.056),turn:[light(0x18161a,0),light(0x18161a,0)]}
 const optics=[]
 const paint=new T.MeshPhysicalMaterial({color:0x98938d,metalness:.60,roughness:.242,clearcoat:1,
  clearcoatRoughness:.093,envMapIntensity:1.63,side:T.DoubleSide})
 const mats={Pebble_Stone:paint,BlackChrome:physical(0x222326,.244,.44),
  UnderCarrier:physical(0x141619,.69,.08),WindowsTrims:physical(0x101116,.33,.13),
  lambert1:physical(0x1e2227,.38,.28),ChromeTrims:physical(0xc3c7c9,.199,.83),
  Rims1:physical(0xcdd2d7,.207,.76),Calipers:physical(0x46484c,.412,.45),
  BrakeRotors2:physical(0x23252a,.47,.22),Mirrors:physical(0xabb7c4,.08,.91),
  HeadLightsGlass:glass(0x222631,.24),BrakeLightsGlass:glass(0x7d0612,.37),
  Windows:glass(0x1b2b35,.57),DarkRed:physical(0x660313,.19,.3),
  RedBadge:physical(0xb90a10,.236,.34),Reflectors:physical(0x991017,.24,.31),
  DRLs:lamps.head,HighStop:lamps.stop,RedMain:lamps.rear,Red1:lamps.stop,RearDRL:lamps.rear,
  MirrorDRL:physical(0xceced2,.26,.23)}
 const axle=centers.map(([x,y,z],i)=>{
  const pivot=new T.Group(),spin=new T.Group()
  pivot.position.set(x,y,z)
  pivot.name=(i<2?'Front':'Rear')+(i%2?' right':' left')+' knuckle'
  spin.name=pivot.name.replace('knuckle','wheel')
  pivot.add(spin);car.add(pivot)
  return {pivot,spin,front:i<2}
 })
 for(const source of template.children){
  const o=source.clone(),key=source.material.name
  if(/^(Front|Rear|Mirror)DRL[01]$/.test(key)){
   const side=Number(key.slice(-1)),base=key.startsWith('Front')?lamps.head:key.startsWith('Rear')?lamps.rear:mats.MirrorDRL
   const mat=base.clone()
   mats[key]=mat;optics.push({side,mat,base})
  }
  if(!mats[key]){
   const t=source.material.map
   if(!t||!['Tires','Plate','BrakeRotors1'].includes(key))throw Error('Unexpected Q4 finish '+key)
   t.anisotropy=4
   mats[key]=physical(key==='Tires'?0x999999:0xffffff,key==='Tires'?.83:.44,key==='BrakeRotors1'?.55:.04,{map:t})
  }
  o.material=mats[key];o.material.name='Q4 '+key
  o.castShadow=!o.material.transparent;o.receiveShadow=true
  const group=/^(Wheel|Caliper)([0-3])_/.exec(o.name)
  if(group){
   const {pivot,spin}=axle[+group[2]]
   o.position.copy(pivot.position).multiplyScalar(-1)
   ;(group[1]==='Wheel'?spin:pivot).add(o)
  }else canopy.add(o)
 }
 // Illuminate the actual lens triangles rather than an overlay at the bumper.
 lamps.sync=()=>{
  for(const {side,mat,base} of optics){
   const turn=lamps.turn[side]
   mat.emissive.copy(turn.emissiveIntensity?turn.color:base.emissive)
   mat.emissiveIntensity=turn.emissiveIntensity||base.emissiveIntensity
   mat.color.copy(turn.emissiveIntensity?turn.color:base.color)
  }
 }
 contact(car,0,0,3.54,5.86)
 // The wiper film is an optical proxy for the cabin camera only.
 // Exterior glazing is the imported material named Windows.
 const wind=(u,v)=>{
  const x=2*u-1
  return [x*mix(.822,.647,v),mix(1.02-.022*x*x,1.493-.041*x*x,v)+.031*sin(v*PI),
    mix(-1.377+.18*x*x,-.458,v)-.04*sin(v*PI)]
 }
 const pane=grid(40,20,wind)
 return {canopy,axle,lamps,pane,scale:1,dz:0,wind}
}
