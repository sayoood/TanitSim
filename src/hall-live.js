// The robots of TanitRLGym in TaniWorld. Nothing is loaded and nothing runs while the car is far away: when the ego comes
// within 180 m the files are read and the physics of the robots starts in two web workers; at 230 m everything is freed.
// The robots are decoration for the picture. They are not part of the physics of the car, and the core never sees them.
import * as T from 'three'
import {L,FLOOR,PLACES} from './hall-plan.js'
import {hallKit} from './hall-world.js'
const {hypot,min,max}=Math,smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// Brightness of the room as seen at the end of the picture: exposure times gain
export const ROOM=1.25
export const QUALITY={Eco:{n:160,near:3.5,mid:12,place:7},Balanced:{n:240,near:4.6,mid:15,place:10},Ultra:{n:320,near:6,mid:19,place:13}}
export const NEAR=180,FAR=230
// Fewer robots keep the places of the building: some places are free, evenly spread.
export function planFor(n){
 const keep=n>=PLACES?()=>true:n>=PLACES*.7?s=>(s.col+s.row*2)%4!==0:s=>(s.col+s.row)%2===0
 const st=L.st.filter(keep).slice(0,n).map((s,i)=>({...s,i}))
 return {...L,st}
}
export function hallLive(k){
 const hall=hallKit(k),root=new T.Group();root.name='gym hall robots'
 const me={root,hall,state:'off',quality:'Balanced',stats:{},active:false,error:null,time:0}
 let at=null,booted=null,gen=0,stations=null,show=null,assets=null,core=null,last=performance.now()
 me.load=(parent,w)=>{
  me.release();at=w?.hall??null
  if(at){root.position.set(at.x,FLOOR,at.z);parent.add(root)}
 }
 me.setQuality=q=>{if(QUALITY[q]&&q!==me.quality){me.quality=q;if(stations)me.release()}}
 const gain=m=>{
  // monitors and signs show their own light: keep their level with the room
  if(m.isShaderMaterial&&m.fragmentShader.includes('gl_FragColor=vec4(c*1.35,1.)')){m.uniforms.hallGain=hall.gain;m.fragmentShader='uniform float hallGain;\n'+m.fragmentShader.replace('gl_FragColor=vec4(c*1.35,1.)','gl_FragColor=vec4(c*1.35*hallGain,1.)')}
 }
 async function boot(id){
  const [{loadEngine,readPolicy},{loadStations,Stations},{Show}]=await Promise.all([import('./gym-core.js'),import('./gym-stations.js'),import('./gym-show.js')])
  const {default:model}=await import('../public/gym-model.js'),Q=QUALITY[me.quality],plan=planFor(Q.n)
  core=await loadEngine('public/');if(id!==gen)return
  assets=await loadStations(model,'public/');if(id!==gen)return
  stations=new Stations(assets,plan,{mirror:false})
  stations.root.traverse(o=>{
   if(o.isMesh){o.castShadow=o.receiveShadow=false;if(o.customDepthMaterial)o.customDepthMaterial=null
    const list=[o.material].flat();for(const m of list){if(m.isMeshStandardMaterial)hall.inside(m);gain(m)}}
  })
  root.add(stations.root)
  show=new Show(plan.st.length,core,stations,{weights:core.goal(0),threads:min(2,Math.ceil(plan.st.length/160)),onError:t=>{me.error=t}})
  await show.start();if(id!==gen){show.stop();return}
  try{const r=await fetch('public/gym-policy-0.bin');if(r.ok)show.policy(readPolicy(await r.arrayBuffer()))}catch(e){me.error=String(e.message??e)}
  show.place(0,0);me.state='on';me.stats.n=plan.st.length;const w=core.goal(0);hall.data={...hall.data,robots:{n:plan.st.length,places:plan.st,info:i=>stations.info(i),film:i=>model.films[i%8].name,top:w[0]+w[1]+w[2]+w[3]+w[9]},policy:show.now}
 }
 // The car is near: start the robots. Far: free them.
 // dark contact shadow of the car on the polished floor
 {const c=document.createElement('canvas');c.width=64;c.height=128;const q=c.getContext('2d'),gr=q.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'rgba(0,0,0,.9)');gr.addColorStop(.55,'rgba(0,0,0,.55)');gr.addColorStop(1,'rgba(0,0,0,0)');q.setTransform(1,0,0,2,0,0);q.fillStyle=gr;q.fillRect(0,0,64,64)
  const sh=new T.Mesh(new T.PlaneGeometry(2.9,6.2).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));sh.name='gym hall car shadow';sh.visible=false;sh.renderOrder=2;root.add(sh);me.shadow=sh}
 me.update=ego=>{
  if(!at)return
  if(me.shadow){const k=me.inside(ego);me.shadow.visible=k>.5;if(k>.5){me.shadow.position.set(ego.x-at.x,.04,ego.z-at.z);me.shadow.rotation.y=-ego.h}}
  const d=hypot(ego.x-at.x,ego.z-at.z)
  if(me.state==='off'&&d<NEAR&&!booted){me.state='loading';const id=++gen;booted=boot(id).catch(e=>{me.error=String(e.message??e);me.state='error';console.warn('Hall robots:',me.error)}).finally(()=>{booted=null})}
  else if(me.state!=='off'&&d>FAR)me.release()
 }
 me.release=()=>{
  if(me.manual&&me.state!=='off')return
  gen++;if(show){show.stop();show=null}
  if(stations){root.remove(stations.root);stations.dispose();stations=null}
  if(assets){for(const f of assets.films){f.video.pause();f.video.removeAttribute('src');f.video.load();f.texture.dispose()}assets.shadow?.dispose();assets=null}
  core=null;hall.data={...hall.data,robots:null};if(me.state!=='error')me.state='off';me.stats={}
 }
 // once per picture: robots at their time, choice of detail for this camera
 me.frame=cam=>{
  if(!stations||!show)return
  const t=performance.now(),dt=min(.1,(t-last)/1000);last=t
  if(!me.manual)stations.U.poseT.value=show.tick(dt)
  stations.select(cam,QUALITY[me.quality])
  if(!me.manual)hall.displays.update(hall.data,{rest:me.quality==='Eco'?3:me.quality==='Balanced'?1.5:1})
 }
 // Exact frames for films: the robots and the monitors at time t after the start
 me.prepare=async()=>{
  me.update({x:at?.x??0,z:at?.z??0});await booted
  if(!show)throw Error('The robots are not loaded')
  show.paused=true;me.manual=true
 }
 me.advance=async dt=>{await show.advance(dt);stations.U.poseT.value=show.time-Math.floor(show.time);await stations.filmsAt(show.time*.02);hall.displays.update(hall.data,{now:show.time*20,all:true})}
 // exposure of this picture: the room keeps its look at any exposure
 me.expose=E=>{hall.gain.value=ROOM/max(.05,E)}
 // 0 outside, 1 in the hall: the light of the sky gives way to the light of the room
 me.inside=e=>{
  if(!at)return 0
  const dx=max(0,at.x0-e.x,e.x-at.x1),dz=max(0,at.z0-e.z,e.z-at.z1);return 1-smooth(0,4,hypot(dx,dz))
 }
 me.setBoard=d=>{hall.data={...hall.data,...d};hall.displays.redraw()}
 return me
}
