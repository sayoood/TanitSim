import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {contact,mesh,block,texture,mat} from './models.js'
import {wiper} from './glass.js'
import {plate} from './fleet.js'
import {dimensions} from './catalog.js'

// Dark-grain trim, inlaid reveal and paired stitches. Local metres of the
// contoured dashboard keep the seams fixed independently of viewpoint.
function trim(material){
 const m=material.clone()
 m.color.set(0x584e45)
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 dash;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndash=position;')
  shader.fragmentShader='varying vec3 dash;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   float x=abs(dash.x);
   float y=dash.y+.08*(x-.57)-.099*smoothstep(.525,.804,x);
   float f=max(fwidth(y),.0004);
   float slot=1.-smoothstep(.004-f,.004+f,abs(y-.809));
   float rim=1.-smoothstep(.00084-f,.00084+f,abs(y-.8139));
   float filament=1.-smoothstep(.00067-f,.00067+f,abs(y-.8088));
   float line=abs(abs(y-.836)-.0025);
   float thread=(1.-smoothstep(.0006-f,.0006+f,line))*smoothstep(.15,.23,abs(fract((x-.08*dash.z)*157.)-.5));
   vec3 tint=mix(vec3(.002,.003,.004),vec3(.11,.13,.14),rim);
   totalEmissiveRadiance+=vec3(.013,.010,.008)+tint*max(slot,rim)+vec3(.016,.14,.118)*filament+thread*vec3(.081,.061,.039);
  `)
 }
 return m
}

// Eric Chadwick's Car Concept, CC BY 4.0. See docs/assets.md.
// Bake world transforms once. Merge by material within each moving assembly.
export function makeEgo(source){
 const car=new T.Group(),steering=new T.Group()
 const groups=new Map(),moving=[],windows=[]
 source.updateMatrixWorld(true)
 // The showroom pose already steers both front hubs. Remove that yaw
 // before fitting extents and deriving the physical steering pivots.
 for(const side of ['L','R']){
  const front=source.getObjectByName('WheelFront'+side)
  const axis=new T.Vector3(1,0,0).transformDirection(front.matrixWorld)
  const correction=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(axis.z,axis.x))
  const parent=front.parent.getWorldQuaternion(new T.Quaternion())
  front.quaternion.premultiply(parent.clone().invert().multiply(correction).multiply(parent))
  front.updateMatrix()
 }
 source.updateMatrixWorld(true)
 const box=new T.Box3().setFromObject(source,true),size=box.getSize(new T.Vector3())
 const [w,h,d]=dimensions.concept,kx=w/size.x,ky=h/size.y,kz=d/size.z
 const centre=box.getCenter(new T.Vector3())
 const basis=new T.Matrix4().makeScale(-kx,ky,-kz).multiply(new T.Matrix4().makeTranslation(-centre.x,-box.min.y,-centre.z))
 const pane={scale:new T.Vector3(kx,ky,kz),offset:new T.Vector3(centre.x,-box.min.y,centre.z)}
 const materials=new Map()
 const panel=texture(()=>{},1024,320),ctx=panel.image.getContext('2d')
 panel.flipY=false
 const lamp={},indicator={value:0}
 function material(original){
  if(materials.has(original))return materials.get(original)
  let m=original.clone()
  switch(m.name){
   case 'Paint 1 Carmine': m.color.set(0x9ca8af);m.metalness=.71;m.roughness=.3;m.clearcoat=.95;m.clearcoatRoughness=.134;break
   case 'Paint 2 Carmine': m.color.set(0x22262b);m.roughness=.37;break
   case 'Interior 3 Carmine':m.color.set(0x3e3634);break
   case 'Signallight':
    m.emissiveIntensity=.054
    m.onBeforeCompile=shader=>{
     shader.uniforms.indicator=indicator
     shader.vertexShader='varying float sideLamp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsideLamp=position.x;')
     shader.fragmentShader='varying float sideLamp;uniform float indicator;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(indicator>1.5||sideLamp*indicator>.01)totalEmissiveRadiance+=vec3(7.7,1.08,.005);
     `)
    }
    break
   case 'Brakelight': lamp.back=m;m.color.set(0x64030e);break
   case 'Headlight':lamp.front=m;break
   case 'Tireside':m.color.set(0x212324);break
   case 'Dashboard':m.emissiveMap=panel;m.emissive.set(0xffffff);m.emissiveIntensity=1.1;break
   case 'Glass':
    m=new T.MeshPhysicalMaterial({color:0x233440,transparent:true,opacity:.58,roughness:.08,metalness:.39,depthWrite:false,envMapIntensity:1.55,clearcoat:1})
    break
  }
  materials.set(original,m)
  return m
 }
 steering.position.set(0,.64*ky,-(.951-centre.z));car.add(steering)
 function wheel(node){
  const key=node.name
  if(!groups.has(key)){
   const turn=new T.Group(),spin=new T.Group()
   const centre=new T.Box3().setFromObject(node,true).getCenter(new T.Vector3()).applyMatrix4(basis)
   turn.position.copy(centre);turn.scale.y=ky/kz;car.add(turn);turn.add(spin)
   const part={turn,spin,front:key.includes('Front')}
   moving.push(part);groups.set(key,part)
  }
  return groups.get(key)
 }
 const parts=new Map()
 source.traverse(o=>{
  if(!o.isMesh)return
  let node=o
  while(node!==source&&!/^Wheel(Front|Rear)[RL]$/.test(node.name))node=node.parent
  let group=car,pivot=car.position
  if(node!==source){
   const {turn,spin}=wheel(node)
   group=o.name.endsWith('BrakePad')?turn:spin;pivot=turn.position
  }else if(/^InteriorSteering(Wheel|Handle|Emblem)/.test(o.name)){
   group=steering;pivot=steering.position
  }
  const geo=o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(basis)
  geo.translate(-pivot.x,-pivot.y,-pivot.z)
  if(node!==source)geo.scale(1,kz/ky,1)
  let m=material(o.material)
  if(o.name==='InteriorDashSides')m=trim(m)
  if(o.name==='BodyWindshield')pane.geo=geo
  if(o.name==='BodyWindshieldWipers'){
   const arm=mesh(group,geo,m.clone())
   arm.name='windshield-blade'
   wiper(arm,pane)
   return
  }
  const key=group.id+':'+m.id+':'+Object.keys(geo.attributes).sort().join()+(geo.index?'i':'')
  if(!parts.has(key))parts.set(key,{group,m,geos:[],glass:o.material.name==='Glass'})
  parts.get(key).geos.push(geo)
 })
 for(const {group,m,geos,glass} of parts.values()){
  const out=mesh(group,geos.length===1?geos[0]:mergeGeometries(geos),m)
  if(glass){out.castShadow=false;windows.push(out)}
 }
 const tag=mesh(car,new T.PlaneGeometry(.361,.105),plate(247),0,.315*ky,2.164,-.28)
 tag.castShadow=false
 contact(car,0,0,3.98,6.12)
 const cam=new T.PerspectiveCamera(22,4,.2,600)
 const target=new T.WebGLRenderTarget(512,128,{type:T.HalfFloatType})
 target.texture.wrapS=T.RepeatWrapping
 target.texture.repeat.x=-1
 const mirror=new T.Group()
 car.add(mirror)
 mirror.rotation.y=-.487;mirror.position.set(.108,1.187,-.348)
 const mount=block(mirror,mat(0x17171a),0,.025,0,.013,.022,.011,.003)
 mount.castShadow=false
 const frame=block(mirror,mat(0x17171a),0,0,0,.101,.030,.008,.003)
 const screen=mesh(mirror,new T.PlaneGeometry(.096,.024),new T.MeshBasicMaterial({map:target.texture}),0,0,.0046)
 frame.castShadow=screen.castShadow=false
 let prev=''
 return {car,pane,inside(active){
  for(const window of windows)window.visible=!active
  mirror.visible=active
 },rear(e,r,scene,wet){
  const amount=wet.wet.value
  car.visible=false;wet.wet.value=0
  cam.position.set(e.x-2.23*Math.sin(e.h),1.103,e.z+2.23*Math.cos(e.h))
  cam.rotation.set(-.065,Math.PI-e.h,0,'YXZ')
  r.setRenderTarget(target);r.render(scene,cam);r.setRenderTarget(null)
  car.visible=true;wet.wet.value=amount
 },update(e,meters,dark,blink){
  indicator.value=blink?(e.indicator||0):0
  lamp.back.emissiveIntensity=e.braking>.04?4.8:.214+dark*.85
  lamp.front.emissiveIntensity=.26+dark*5.2
  for(const {turn,spin,front} of moving){
   if(front)turn.rotation.y=-e.steer
   spin.rotation.x=-(e.wheelTravel??meters)/(.384*ky)
  }
  steering.quaternion.setFromAxisAngle(new T.Vector3(0,.307,.952),Number.isFinite(e.wheel?.angle)?-e.wheel.angle*Math.PI/180:-e.steer*6)
  const k=Math.round(Math.abs(e.v)*3.6),key=k+':'+e.gear+':'+indicator.value+':'+(e.braking>.04)
  if(key===prev)return
  prev=key
  ctx.fillStyle='#061116';ctx.fillRect(0,0,1024,320)
  ctx.fillStyle='#ebf5f8';ctx.textAlign='center';ctx.font='bold 178px Arial';ctx.fillText(String(k),512,207)
  ctx.fillStyle='#9eabb0';ctx.font='50px Arial';ctx.fillText('km/h',512,276)
  ctx.fillStyle='#5de8ce';ctx.font='bold 76px Arial';ctx.fillText(e.gear===1?'D':'R',246,181)
  for(let i=0;i<16;i++){ctx.fillStyle=i<=k/8?'#58dec4':'#193538';ctx.fillRect(730+i*8,221-i*9,102,6)}
  ctx.fillStyle=e.braking>.04?'#e79252':'#6b9193'
  ctx.fillRect(173,218,148,5)
  ctx.fillStyle='#78a4a7'
  ctx.font='bold 30px Arial'
  ctx.fillText(e.braking>.04?'BRAKE':'DRIVE',246,269)
  for(const sign of [-1,1]){
   const active=indicator.value===sign||indicator.value===2
   ctx.save();ctx.translate(512+sign*167,81);ctx.scale(sign,1)
   ctx.fillStyle=active?'#51ff9d':'#1c3135'
   ctx.beginPath();ctx.moveTo(36,0);ctx.lineTo(3,-23);ctx.lineTo(3,-9);ctx.lineTo(-31,-9);ctx.lineTo(-31,9);ctx.lineTo(3,9);ctx.lineTo(3,23);ctx.fill()
   ctx.restore()
  }
  panel.needsUpdate=true
 }}
}
