// Meshes of the street events, build 0.110. Poses come only from recorded
// fields, so a replay and a label map show exactly the live scene.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {mesh,block,mat,contact,texture} from './models.js'

const {PI,sin,cos,abs}=Math
// Fox by PixelMannen, rigged by @tomkranis (Khronos glTF sample assets).
export async function eventAssets(){
 const gltf=await new GLTFLoader().loadAsync('public/fox.glb')
 // The file has no normals. Average the faces around each shared position.
 gltf.scene.traverse(o=>{if(o.isMesh)smooth(o.geometry)})
 return {fox:gltf.scene,clips:Object.fromEntries(gltf.animations.map(a=>[a.name,a]))}
}
function smooth(g){
 const p=g.attributes.position,sums=new Map(),keys=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 const n=g.index?g.index.count:p.count,at=i=>g.index?g.index.getX(i):i,out=new Float32Array(p.count*3)
 for(let i=0;i<p.count;i++){keys[i]=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(2)).join();if(!sums.has(keys[i]))sums.set(keys[i],new T.Vector3())}
 for(let i=0;i<n;i+=3){
  const t=[at(i),at(i+1),at(i+2)];a.fromBufferAttribute(p,t[0]);b.fromBufferAttribute(p,t[1]).sub(a);c.fromBufferAttribute(p,t[2]).sub(a);b.cross(c)
  for(const k of t)sums.get(keys[k]).add(b)
 }
 for(let i=0;i<p.count;i++)a.copy(sums.get(keys[i])).normalize().toArray(out,i*3)
 g.setAttribute('normal',new T.BufferAttribute(out,3))
}
function cloneSkinned(source){
 const copy=source.clone(true),pairs=new Map(),from=[],to=[]
 source.traverse(o=>from.push(o));copy.traverse(o=>to.push(o))
 from.forEach((o,i)=>pairs.set(o,to[i]))
 for(const [i,o] of from.entries())if(o.isSkinnedMesh)to[i].bind(new T.Skeleton(o.skeleton.bones.map(b=>pairs.get(b)),o.skeleton.boneInverses),o.bindMatrix)
 return copy
}
function fox(A){
 if(!A.events){
  const plain=new T.Group(),fur=mat(0x9a5a2e,.95)
  block(plain,fur,0,.36,.05,.18,.20,.62,.08);block(plain,fur,0,.46,-.40,.13,.14,.24,.05)
  for(const x of [-.06,.06])for(const z of [-.2,.28])block(plain,fur,x,.14,z,.04,.28,.05,.015)
  return plain
 }
 const obj=new T.Group(),body=cloneSkinned(A.events.fox),k=.0071
 // The rig looks along +Z in centimetres. Local -Z is forward here.
 body.scale.setScalar(k);body.rotation.y=PI
 body.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;o.material=new T.MeshStandardMaterial({map:o.material.map,roughness:.92,color:0xd8c2ac})}})
 obj.add(body)
 const mixer=new T.AnimationMixer(body),run=mixer.clipAction(A.events.clips.Run),look=mixer.clipAction(A.events.clips.Survey)
 run.play();look.play()
 const shade=contact(obj,0,0,.5,1.2)
 obj.userData.update=a=>{
  // The run clip covers about 1.75 m per cycle at this scale.
  const move=Math.min(1,a.v/1.2),clip=A.events.clips.Run.duration
  run.weight=move;look.weight=1-move
  run.time=(a.spin/1.75%1+1)%1*clip;look.time=(a.s*7.3+abs(a.d))%A.events.clips.Survey.duration
  mixer.update(0);shade.position.y=.017-a.ground
 }
 return obj
}
const board=texture((c,w,h)=>{
 c.fillStyle='#a98256';c.fillRect(0,0,w,h)
 for(let i=0;i<900;i++){c.fillStyle='rgba('+(i%2?'70,48,26':'214,180,136')+','+(.03+.05*((i*37)%10)/10)+')';c.fillRect((i*97)%w,(i*61)%h,34+(i*13)%60,1)}
 c.fillStyle='rgba(222,205,170,.85)';c.fillRect(0,h*.46,w,h*.085)
 c.fillStyle='rgba(60,40,22,.75)';c.font='bold 30px Arial';c.fillText('FRAGILE',26,h*.36);c.strokeStyle='rgba(60,40,22,.7)';c.lineWidth=3
 c.strokeRect(w*.68,h*.62,46,56);c.beginPath();c.moveTo(w*.68+23,h*.62+48);c.lineTo(w*.68+23,h*.62+12);c.lineTo(w*.68+12,h*.62+24);c.moveTo(w*.68+23,h*.62+12);c.lineTo(w*.68+34,h*.62+24);c.stroke()
},256,256)
function carton(a){
 const obj=new T.Group(),card=new T.MeshStandardMaterial({map:board,roughness:.93}),inner=mat(0x6d5236,.95)
 const body=new T.Group();obj.add(body)
 const k=[1,.82,1.08,.7][a.id%4],w=.46*k,h=.36*k,d=.56*k
 mesh(body,new T.BoxGeometry(w,h,d),card,0,h/2,0)
 // Four flaps, more or less open.
 for(const [x,z,ww,dd,tilt] of [[-w/2,0,w*.48,d*.98,1],[w/2,0,w*.48,d*.98,-1]]){
  const flap=new T.Group();flap.position.set(x,h,z);flap.rotation.z=tilt*(1.9-.7*((a.id*3)%5)/5)
  mesh(flap,new T.BoxGeometry(ww,.006,dd),card,tilt*ww/2,0,0);body.add(flap)
 }
 mesh(body,new T.PlaneGeometry(w*.97,d*.97),inner,0,h+.002,0,-PI/2)
 if(a.spin){body.rotation.z=PI/2;body.position.set(h/2,w/2,0)}
 contact(obj,0,0,w*2,d*2)
 return obj
}
function triangle(){
 const obj=new T.Group(),red=new T.MeshStandardMaterial({color:0xd8240f,roughness:.32,emissive:0xff2a10,emissiveIntensity:.10}),leg=mat(0x2a2c2e,.6,.4)
 const L=.47,H=L*.866
 for(let i=0;i<3;i++){
  const a=i*2*PI/3,bar=block(obj,red,0,0,0,L,.052,.012,.004)
  bar.position.set(-sin(a)*H/3*1,.045+H/3-cos(a)*H/3,0);bar.rotation.z=-a
 }
 for(const s of [-1,1]){block(obj,leg,s*.13,.018,0,.02,.012,.30,.003);block(obj,leg,s*.13,.03,0,.02,.03,.02,.003)}
 contact(obj,0,0,.7,.5)
 return obj
}
export function eventMesh(A,a){
 const obj=a.kind==='fox'?fox(A):a.kind==='carton'?carton(a):triangle()
 obj.userData.update??=()=>{}
 return obj
}
// Roof bar and grille lamps of an emergency vehicle. Two double flashes per
// second and side, locked to the 60 Hz clock.
export function lightBar(height){
 const bar=new T.Group(),shell=mat(0x15181c,.35,.2),lens=()=>new T.MeshBasicMaterial({color:0x0a1430})
 block(bar,shell,0,height+.045,-.12,1.16,.05,.25,.02)
 const left=lens(),right=lens()
 for(const [s,m] of [[-1,left],[1,right]]){
  block(bar,m,s*.36,height+.095,-.12,.40,.075,.21,.03)
  block(bar,m,s*.26,.62,-2.28,.13,.045,.05,.01)
 }
 const halo=new T.SpriteMaterial({map:texture((c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,255,255,.45)');g.addColorStop(.4,'rgba(255,255,255,.10)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h)},64,64),color:0x2a5cff,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 const glows=[-1,1].map(s=>{const o=new T.Sprite(halo.clone());o.position.set(s*.36,height+.12,-.12);bar.add(o);return o})
 return {bar,update(tick,day){
  const p=tick%30,on=[p<4||p>7&&p<12,p>14&&p<19||p>22&&p<27]
  for(const [i,m] of [left,right].entries()){
   m.color.setRGB(...(on[i]?[.35,1.5,9]:[.004,.012,.06]))
   glows[i].visible=on[i];glows[i].scale.setScalar(2.4-1.3*day);glows[i].material.opacity=.75-.45*day
  }
 }}
}
