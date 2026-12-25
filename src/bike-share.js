import * as T from 'three'
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {fenderHeight} from './fender-profile.js'
import {stations,docks} from './dock-layout.js'

// Barcelona reference, frame at 00:33. All members, rims and spokes have depth.
const red=0xc51c28,scarlet=0xe6382e,silver=0x9ca5a5,rubber=0x1d1e20,ivory=0xe0dfd6,metal=0x41494b
export function bicycleParts(measured=true){
 let endCaps=measured
 const parts=[],up=new T.Vector3(0,1,0)
 const add=(g,tint)=>{
  const c=new T.Color(tint),n=g.attributes.position.count,values=new Float32Array(3*n)
  if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i))
  const pos=g.attributes.position
  for(let i=0;i<n;i++){
   const k=.74+.25*Math.min(1,Math.max(0,pos.getY(i)*1.6))
   values[3*i]=k*c.r;values[3*i+1]=k*c.g;values[3*i+2]=k*c.b
  }
  g.setAttribute('color',new T.BufferAttribute(values,3));parts.push(g)
 }
 function tube(t,a,b,r,r2=r,sides=7){
  const u=new T.Vector3(...a),d=new T.Vector3(...b).sub(u)
  const g=new T.CylinderGeometry(r2,r,d.length(),sides,1,!endCaps||Math.max(r,r2)<.006)
  const mid=u.addScaledVector(d,.5)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()))
  add(g.translate(mid.x,mid.y,mid.z),t)
 }
 const box=(t,x,y,z,w,h,d)=>add(new T.BoxGeometry(w,h,d).translate(x,y,z),t)
 const fillet=(t,x,y,z,w,h,d,r)=>add(new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z),t)
 const cap=(t,x,y,z,w,h,d)=>add(new T.SphereGeometry(1,12,7).scale(w,h,d).translate(x,y,z),t)
 const batch=()=>{
  const g=mergeGeometries(parts)
  for(const p of parts)p.dispose()
  parts.length=0;g.computeBoundingBox()
  return g
 }
 const pi=Math.PI
 for(const x of [-.531,.531]){
  const wheel=(r,s,t)=>add(new T.TorusGeometry(r,s,6,36).translate(x,.335,0),t)
  wheel(.306,.029,rubber);wheel(.276,.013,silver)
  tube(metal,[x,.335,-.064],[x,.335,.064],.049,.049,12)
  for(let j=0;j<20;j++){
   const a=j*pi/10
   tube(0x838989,[x,.335,j%2?.031:-.031],[x+.271*Math.cos(a),.335+.271*Math.sin(a),0],.0023,.0023,3)
  }
  add(new T.TorusGeometry(.355,.021,6,24,pi*.89).scale(1,1,2.1).rotateZ(.095*pi).translate(x,.335,0),x>0?scarlet:metal)
 }
 // Low step-through frame, battery, drive guard and paired fork stays.
 for(const d of [-1,1]){
  const z=d*.059
  tube(red,[-.531,.335,z],[-.027,.287,z],.017)
  tube(red,[-.531,.335,z],[-.123,.628,z],.015)
  tube(red,[.531,.335,z],[.422,.775,d*.026],.022,.028)
 }
 tube(red,[-.023,.285,0],[measured?.429:.391,measured?.697:.666,0],.056,.057,10)
 tube(scarlet,[-.025,.29,0],[-.166,.789,0],.049,.029)
 tube(red,[.453,.627,0],[.369,.925,0],.049,.037)
 tube(rubber,[-.481,.345,-.062],[-.025,.302,-.062],.054,.089)
 tube(silver,[-.03,.3,-.086],[-.03,.3,.086],.063)
 if(measured)tube(metal,[-.03,.3,-.092],[-.03,.3,.092],.05,.05,12)
 for(const d of [-1,1]){
  tube(metal,[-.03,.3,d*.086],[d*.104,.3+d*.078,d*.092],.014)
  box(rubber,d*.104,.3+d*.078,d*.14,.076,.025,.113)
  box(0xe4a535,d*.104,.3+d*.078,d*.197,.052,.013,.004)
 }
 // Raised handlebar, levers, basket and marker lenses.
 tube(silver,[.375,.9,0],[.35,1.061,0],.019)
 tube(metal,[.35,1.061,-.19],[.35,1.061,.19],.015)
 for(const d of [-1,1]){
  tube(rubber,[.35,1.061,d*.176],[.26,1.105,d*.319],.023)
  if(measured)tube(metal,[.35,1.061,d*.166],[.36,1.028,d*.166],.013)
  tube(silver,[.36,1.028,d*.166],[.323,1.042,d*.292],.007)
  tube(metal,[.357,1.033,d*.168],[.429,.681,d*.048],.004)
  // Open slats in a pressed steel basket. Dark rubber molding at the lip.
  for(let i=0;i<7;i++)box(i%2?red:scarlet,.454+.044*i,.807,d*.166,.027,.161,.014)
  box(red,.591,.891,d*.17,.353,.029,.022)
  box(rubber,.591,.907,d*.17,.354,.006,.023)
  box(0xe4c579,.544,.836,d*.175,.032,.018,.004)
  tube(red,[.532,.344,d*.056],[.683,.728,d*.13],.009)
 }
 box(red,.583,.727,0,.341,.036,.34)
 fillet(red,.744,.795,0,.036,.185,.351,.015)
 for(const d of [-1,1])for(let i=0;i<3;i++)box(0x58171b,.7625,.789,.093*d+.023*i*d,.003,.085,.011)
 box(0x4f2020,.764,.817,0,.011,.061,.159)
 box(metal,.739,.9,0,.054,.014,.327)
 box(metal,.423,.811,0,.026,.172,.34)
 box(ivory,.771,.817,0,.015,.04,.143)
 cap(silver,.738,.707,0,.047,.044,.058)
 cap(0x363b3e,.772,.707,0,.022,.038,.049)
 cap(ivory,.786,.707,0,.016,.029,.039)
 // Skirt width and thickness are inferred. Its upper edge follows the photo fit.
 for(const d of [-1,1]){
  const sh=new T.Shape()
  if(measured){
   const w=.702,b=.475
   sh.moveTo(-.18,b)
   for(let i=1;i<=32;i++)sh.lineTo(-.18-w*i/32,b+w*fenderHeight(i/32))
   sh.closePath()
   // Thin rolled lip, two inset fixing points and a paired stripe.
   for(const x of [-.786,-.278]){
    tube(metal,[x,.517,d*.079],[x,.517,d*.085],.009)
    box(silver,x,.517,d*.085,.011,.003,.002)
   }
   for(const [color,x,width]of [[red,-.568,.318],[scarlet,-.363,.062]]){
    box(color,x,.546,d*.081,width,.022,.003)
   }
   box(metal,-.54,.495,d*.082,.536,.006,.003)
  }else{
   sh.moveTo(-.867,.382);sh.quadraticCurveTo(-.793,.807,-.436,.687)
   sh.lineTo(-.169,.476);sh.lineTo(-.232,.373);sh.closePath()
   tube(red,[-.742,.463,d*.082],[-.389,.463,d*.082],.015)
  }
  add(new T.ExtrudeGeometry(sh,{depth:.012,bevelEnabled:false,curveSegments:12}).translate(0,0,d*.074-.006),ivory)
 }
 box(rubber,-.859,.473,0,.046,.078,.099)
 box(0xc62421,-.884,.479,0,.012,.057,.089)
 const bike=batch()
 endCaps=false
 tube(silver,[-.136,-.266,0],[-.224,-.016,0],.018)
 cap(rubber,-.224,0,0,.142,.037,.087)
 cap(rubber,-.136,-.004,0,.106,.022,.042)
 const seat=batch()
 box(metal,.582,.004,0,.372,.008,.595)
 for(const d of [-1,1]){
  box(metal,.582,.025,d*.173,.372,.044,.249)
  box(0x202426,.582,.046,d*.069,.361,.048,.025)
  for(const a of [-1,1])tube(silver,[.582+.139*a,.046,.257*d],[.582+.139*a,.056,.257*d],.011,.011,6)
 }
 for(const d of [-1,1]){
  box(metal,.639,.282,d*.157,.144,.528,.124)
  fillet(silver,.643,.523,d*.157,.17,.078,.14,.015)
  fillet(rubber,.627,.571,d*.157,.173,.024,.141,.009)
  box(0x282c2f,.73,.525,d*.157,.009,.038,.108)
  box(0xbdeaba,.736,.525,d*.157,.005,.014,.081)
  box(0x353d40,.639,.144,d*.157,.155,.216,.135)
  box(silver,.71,.37,d*.157,.015,.013,.105)
  box(metal,.622,.416,d*.091,.108,.053,.131)
 }
 return {bike,seat,lock:batch()}
}
export function bikeDocks(scene,illuminance){
 const batches=[],mesh=bicycleParts(),frames=[]
 let previous=true,classic=null
 const size=96,mask=new Uint8Array(size*size*4)
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const u=(x+.5)/size-.5,v=(z+.5)/size-.5
  const p=.45*Math.exp(-15*u*u-24*v*v)+.55*Math.exp(-410*(Math.abs(u)-.207)**2-97*v*v)
  mask[(x+size*z)*4+3]=Math.min(230,Math.round(255*p))
 }
 const ao=new T.DataTexture(mask,size,size)
 ao.magFilter=T.LinearFilter;ao.minFilter=T.LinearFilter;ao.needsUpdate=true
 const shadow=new T.MeshBasicMaterial({map:ao,transparent:true,opacity:.73,depthWrite:false})
 const plane=new T.PlaneGeometry(2.56,1.3).rotateX(-Math.PI/2)
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.18})
 illuminance.affect(material)
 for(const station of stations){
  const group=new T.Group()
  group.name=station.id
  const slots=docks(station)
  for(const [name,geo] of Object.entries(mesh)){
   const active=slots.filter(d=>name==='lock'||d.occupied)
   const obj=new T.InstancedMesh(geo,material,active.length)
   obj.name='City cycle '+name
   if(name==='bike')frames.push(obj)
   obj.castShadow=true;obj.receiveShadow=true
   active.forEach(({x,z,angle,seat},i)=>{
    const m=new T.Matrix4().makeRotationY(angle)
    m.setPosition(x,.155+(name==='seat'?seat:0),z)
    obj.setMatrixAt(i,m)
   })
   group.add(obj)
  }
  const shade=new T.InstancedMesh(plane,shadow,slots.length)
  slots.forEach(({x,z,occupied,angle},i)=>{
   const m=new T.Matrix4()
   if(!occupied)m.makeScale(.43,1,.85)
   m.setPosition(x+(occupied?0:.57*Math.cos(angle)),.166,z)
   shade.setMatrixAt(i,m)
  })
  group.add(shade)
  group.visible=false;scene.add(group);batches.push([station,group])
 }
 return (enabled,e,measured)=>{
  if(enabled&&measured!==previous){
   if(!measured&&!classic){
    const old=bicycleParts(false)
    classic=old.bike;old.seat.dispose();old.lock.dispose()
   }
   for(const frame of frames){
    frame.geometry=measured?mesh.bike:classic
    frame.boundingSphere=null;frame.boundingBox=null
   }
   previous=measured
  }
  for(const [station,group] of batches)group.visible=enabled&&(station.x-e.x)**2+(station.z-e.z)**2<105**2
 }
}
