// Unitree G1 / H1 humanoids (and the Go2 quadruped when its asset exists) for TaniWorld: real Unitree meshes (MuJoCo Menagerie, BSD-3) driven by the
// recorded joint angles of Unitree's own walking policies (robot-motion.js, via robot-walk.js). Nothing here is an invented animation.
//   const rig=robots(loader?)        loader: optional object with loadAsync(url) (default: a GLTFLoader)
//   const g=rig.robot(id,model)      THREE.Group at once, the meshes arrive when the GLB has loaded; model 'g1'|'h1'
//   g.userData.step(actor,footHeight) actor {v,h,stride,robot,mode:'walk'|'stand'|'fall'|'stumble',fallTime?,fallDir?,w?,night?}
//   rig.preload(models?) -> Promise,  rig.stats -> {loaded:[...],instances,triangles}
// Group origin = footprint centre on the ground, the robot looks along -Z (rotation.y = -h is applied by the caller).
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {robotPose,rpyToQuat,soles,cycleLength,dimensions,jointNames,robotSpeeds} from './robot-walk.js'

const FILES={g1:'public/robot-g1.glb',h1:'public/robot-h1.glb'}
// rest pose of the arms (the policies lock them; these are the Menagerie stand pose with a little elbow bend) in rad
const REST={
 g1:{left_shoulder_pitch_joint:.12,right_shoulder_pitch_joint:.12,left_shoulder_roll_joint:.2,right_shoulder_roll_joint:-.2,left_elbow_joint:.95,right_elbow_joint:.95},
 h1:{left_shoulder_pitch_joint:.0,right_shoulder_pitch_joint:.0,left_shoulder_roll_joint:.12,right_shoulder_roll_joint:-.12,left_elbow_joint:.3,right_elbow_joint:.3}
}
const ARM={g1:['left_shoulder_pitch_joint','right_shoulder_pitch_joint','left_elbow_joint','right_elbow_joint','waist_yaw_joint'],
 h1:['left_shoulder_pitch_joint','right_shoulder_pitch_joint','left_elbow_joint','right_elbow_joint',null]}
const LOD_NEAR=16
let blobTexture
function blob(){
 if(blobTexture||typeof document==='undefined')return blobTexture
 const c=document.createElement('canvas');c.width=c.height=64
 const x=c.getContext('2d'),g=x.createRadialGradient(32,32,2,32,32,32)
 g.addColorStop(0,'rgba(0,0,0,.62)');g.addColorStop(.45,'rgba(0,0,0,.3)');g.addColorStop(1,'rgba(0,0,0,0)')
 x.fillStyle=g;x.fillRect(0,0,64,64)
 blobTexture=new T.CanvasTexture(c);blobTexture.colorSpace=T.SRGBColorSpace
 return blobTexture
}
const shadowMaterial=()=>new T.MeshBasicMaterial({map:blob(),transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
// the MuJoCo frame (x forward, y left, z up) to the three frame (-Z forward, Y up)
const mjToThree=(x,y,z)=>[-y,z,-x]
const quatToThree=q=>new T.Quaternion(-q[2],q[3],-q[1],q[0])  // q = [w,x,y,z] in the MuJoCo frame

export function robots(loader){
 const assets={},stats={loaded:[],instances:0,triangles:{}}
 const ld=loader||{loadAsync:u=>new GLTFLoader().loadAsync(u)}
 function load(id){
  const a=assets[id]||(assets[id]={waiting:[]})
  if(a.promise||!FILES[id])return a.promise
  a.promise=ld.loadAsync(FILES[id]).then(gltf=>{
   a.scene=gltf.scene
   let tri={hi:0,lo:0}
   gltf.scene.traverse(o=>{if(o.isMesh){const n=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3;if(o.name.endsWith('.hi')||o.parent?.name.endsWith('__hi'))tri.hi+=n;else tri.lo+=n}})
   stats.triangles[id]=tri;stats.loaded.push(id)
   for(const f of a.waiting)f();a.waiting.length=0
   return gltf
  }).catch(e=>{console.warn('robot asset failed',id,e.message);a.failed=true})
  return a.promise
 }
 function build(id,group,state){
  const src=assets[id].scene,root=src.clone(true),nodes={},joints={}
  root.traverse(o=>{
   nodes[o.name]=o
   if(o.userData?.joint){const j={node:o,rest:o.quaternion.clone(),axis:new T.Vector3(...o.userData.axis)},n=o.userData.joint;joints[n]=joints[n.endsWith('_joint')?n:n+'_joint']=j}  // Menagerie names (H1: left_hip_yaw) and rl_gym names (left_hip_yaw_joint) both work
   if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=true}
  })
  // the LED material is the only one that differs between instances (night glow)
  const led=[]
  root.traverse(o=>{if(o.isMesh&&o.material.name==='led'){o.material=o.material.clone();led.push(o.material)}})
  const hi=[],lo=[]
  root.traverse(o=>{if(o.name.endsWith('__hi'))hi.push(o);else if(o.name.endsWith('__lo'))lo.push(o)})
  lo.forEach(o=>o.visible=false)
  const lod=new T.LOD();lod.autoUpdate=true
  lod.update=function(camera){
   const p=this.getWorldPosition(new T.Vector3()),far=camera.position.distanceTo(p)>LOD_NEAR*(camera.zoom>1?camera.zoom:1)
   if(far===this._far)return
   this._far=far;hi.forEach(o=>o.visible=!far);lo.forEach(o=>o.visible=far)
  }
  group.add(root,lod)
  const pelvis=nodes.pelvis
  state.joints=joints;state.pelvis=pelvis;state.led=led;state.root=root
 }
 function robot(id,model='g1'){
  model=model||id
  const group=new T.Group();group.name='robot-'+model
  const state={ready:false,last:null,phase:0,stride:null,model,night:0}
  stats.instances++
  const dim=dimensions(model),shade=[]
  const sm=shadowMaterial(),body=new T.Mesh(new T.PlaneGeometry(1,1),sm);body.rotation.x=-Math.PI/2;body.scale.set(dim[0]*1.7,dim[2]*2.1,1);body.position.y=.006;body.renderOrder=-1
  body.material.opacity=.7;group.add(body);shade.push(body)
  const feet=[0,1].map(()=>{const m=new T.Mesh(new T.PlaneGeometry(1,1),shadowMaterial());m.rotation.x=-Math.PI/2;m.scale.set(.2,.34,1);m.renderOrder=-1;group.add(m);return m})
  const finish=()=>{build(model,group,state);state.ready=true;if(state.pending)group.userData.step(...state.pending)}
  const a=assets[model]||(load(model),assets[model])
  if(a?.scene)finish();else if(a&&!a.failed)a.waiting.push(finish)
  group.userData.model=model;group.userData.dimensions=dim
  // apply a pose {joints,base,arms} (robot-walk.js) to the nodes; `abs` optionally gives absolute angles by joint name (debug / comparison)
  const apply=(p,footHeight,night,abs)=>{
   const b=p.base,[bx,by,bz]=mjToThree(b.x,b.y,b.z),pel=state.pelvis
   pel.position.set(bx,by+footHeight,bz)
   pel.quaternion.copy(quatToThree(b.q||rpyToQuat(b.yaw,b.pitch,b.roll)))
   const jn=state.jointNames||(state.jointNames=jointNames(model)),J=state.joints,set=(nm,ang)=>{const j=J[nm];if(j)j.node.quaternion.copy(j.rest).multiply(q1.setFromAxisAngle(j.axis,ang))}
   for(let i=0;i<jn.length;i++)set(jn[i],p.joints[i])
   // arms and waist: rest pose + the swing that follows the opposite leg (the policies lock them); limp elbows after a fall
   const rest=REST[model],arm=ARM[model],sw=[p.arms.shL,p.arms.shR,p.arms.elL,p.arms.elR,p.arms.waist],limp=b.limp||0
   for(const nm in rest)set(nm,rest[nm])
   for(let i=0;i<5;i++)if(arm[i])set(arm[i],(rest[arm[i]]||0)+sw[i]+(i>=2&&i<4?limp*.25:0))
   if(abs)for(const nm in abs)set(nm,abs[nm])
   // soft contact shadows: one under the body, one under each foot, fading when the foot lifts
   const so=soles(model,p)
   shade[0].position.set(bx*.6,footHeight+.006,bz*.6);shade[0].material.opacity=b.q?.5:.7
   ;[so.L,so.R].forEach((P,k)=>{
    const c=[0,1].map(a=>P.reduce((s,q)=>s+q[a],0)/P.length),[fx,,fz]=mjToThree(c[0],c[1],0),m=feet[k]
    m.position.set(fx,footHeight+.008,fz);m.rotation.set(-Math.PI/2,0,b.yaw,'ZYX')
    m.material.opacity=Math.max(0,.8-6*Math.max(0,Math.min(...P.map(q=>q[2]))));m.visible=!b.q
   })
   for(const m of state.led)m.emissiveIntensity=.15+2.6*night
  }
  group.userData.step=(actor,ground=0)=>{
   state.pending=[actor,ground]
   if(!state.ready)return
   // the simulator passes its footHeight(actor) function, tests pass a number
   const footHeight=typeof ground==='function'?ground(actor):ground||0
   const act={...actor,robot:model}
   // the phase follows the metres walked: integrated when the speed changes, closed form after a jump or a seek
   if(act.phase===undefined&&(act.mode||'walk')==='walk'){
    const s=(act.stride||0)+(act.turn||0),ds=state.stride===null?NaN:s-state.stride,v=Math.max(act.v||0,0),L=cycleLength(model,v,act.w||0)
    state.phase=ds>=0&&ds<.6?state.phase+ds/L:s/L
    state.stride=s;act.phase=state.phase
   }else state.stride=null
   apply(robotPose(act),footHeight,actor.night??state.night)
  }
  group.userData.setPose=(map,base={},footHeight=0)=>{
   if(!state.ready)return false
   const jn=jointNames(model),joints=jn.map(n=>map[n]||0)
   apply({joints,base:{x:0,y:0,z:0,yaw:0,pitch:0,roll:0,q:null,...base},arms:{shL:0,shR:0,elL:0,elR:0,waist:0}},footHeight,state.night,map)
   return true
  }
  group.userData.setNight=x=>{state.night=x;for(const m of state.led)m.emissiveIntensity=.15+2.6*x}
  group.userData.state=state
  return group
 }
 const q1=new T.Quaternion()
 return {robot,preload:(models=Object.keys(FILES))=>Promise.all(models.map(load)),stats,dimensions,
  speeds:robotSpeeds}
}
