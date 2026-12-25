// Studio scene for the vegetation: forest road with real sun, shadows and haze.
import * as T from 'three'
import {nature} from '../src/nature.js'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {streetKit} from '../src/street-kit.js'
const W=1600,H=900
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(W,H);document.body.appendChild(renderer.domElement)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace
const scene=new T.Scene(),cam=new T.PerspectiveCamera(55,W/H,.3,2500)
const sky=new T.Color(0x9fb8d6);scene.background=sky;scene.fog=new T.FogExp2(0xb4c4d6,.0028)
const sun=new T.DirectionalLight(0xfff1dc,3.1);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096)
const hemi=new T.HemisphereLight(0xa9c4ee,0x4a4636,1.15);scene.add(sun,sun.target,hemi)
const ground=new T.Mesh(new T.PlaneGeometry(4000,4000),new T.MeshStandardMaterial({color:0x4b5a34,roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
const road=new T.Mesh(new T.PlaneGeometry(5,4000),new T.MeshStandardMaterial({color:0x6a5a48,roughness:1}));road.rotation.x=-Math.PI/2;road.position.y=.02;road.receiveShadow=true;scene.add(road)
const kit={illuminance:{affect(){}},lightField:{attach(){}},adopt(){}}
const nat=await nature(kit);scene.add(nat.root)
const sk=await streetKit(kit);const lineGroup=new T.Group();scene.add(lineGroup)
const vehG=new T.Group();scene.add(vehG)
window.veh=async(files,gap=2.6,steer=0,spin=0)=>{vehG.clear();let x=-files.length*gap/2+gap/2;for(const f of files){const g=await new GLTFLoader().loadAsync('public/'+f);const o=g.scene;o.position.set(0,0,-6+x);o.rotation.y=0;vehG.add(o);o.traverse(n=>{if(n.isMesh){n.castShadow=n.receiveShadow=true}});const wf=o.getObjectByName('wheel_front'),wr=o.getObjectByName('wheel_rear'),st=o.getObjectByName('steering');if(wf)wf.rotation.x=spin;if(wr)wr.rotation.x=spin;if(st)st.rotation.y=steer;x+=gap}}
window.lineup=(kinds,gap=3.2,z=-9,x0=null,turn=Math.PI)=>{lineGroup.clear();let x=x0??-kinds.length*gap/2;for(const k of kinds){const q=sk.prop(k);if(!q){console.warn('no',k);continue}q.position.set(x,0,z);q.rotation.y=turn;lineGroup.add(q);x+=gap}}
let seed=7;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
const list=[]
for(let z=-60;z>-1600;z-=9)for(let x=-700;x<700;x+=9){
 const px=x+rnd()*9,pz=z+rnd()*9
 if(Math.abs(px)<5.5)continue
 const dense=Math.abs(px)<260||rnd()<.25;if(!dense&&rnd()<.5)continue
 list.push({x:px,z:pz,y:0,kind:rnd()<(window.BL??0)?'leaf':'fir',size:.8+rnd()*.7,seed:Math.floor(rnd()*999)})
}
const group=new T.Group();scene.add(group);nat.plant(group,list)
const under=[];const kinds=['fern','fern','shrub','grass','grass','grass','tuft','tuft','weed','nettle','dandelion','lowshrub','mossrock','mossstone','boulder','pebble','pebble','pebble','stump','log','branches','branches']
for(let i=0;i<9000;i++){const x=(rnd()-.5)*90,z=-rnd()*330;if(Math.abs(x)<3.2)continue;under.push({kind:kinds[Math.floor(rnd()*kinds.length)],x,z,y:0,seed:Math.floor(rnd()*9999)})}
const ground2=new T.Group();scene.add(ground2);nat.scatter(ground2,under)
const views={
 lineup:{p:[0,1.5,0],t:[0,.9,-9],fov:50},
 road:{p:[0,1.7,0],t:[0,6,-120],fov:55},
 roadlow:{p:[1.6,1.3,0],t:[-4,5,-90],fov:62},
 near:{p:[8,2,-20],t:[-14,9,-60],fov:55},
 trunk:{p:[3,1.6,-30],t:[11,6,-42],fov:50},
 drone:{p:[0,60,60],t:[0,0,-240],fov:55},
 fadezone:{p:[0,1.7,0],t:[40,10,-70],fov:60}
}
window.shot=async(name,o={})=>{
 const v=views[name],sunDir=o.sun??[-.55,.62,-.45]
 cam.fov=o.fov??v.fov;cam.aspect=W/H;cam.updateProjectionMatrix();cam.position.set(...(o.p??v.p));cam.lookAt(...(o.t??v.t));cam.updateMatrixWorld()
 const s=new T.Vector3(...sunDir).normalize();sun.target.position.copy(cam.position).addScaledVector(new T.Vector3(0,0,-1),30);sun.position.copy(sun.target.position).addScaledVector(s,200)
 const R=o.shadowR??90;Object.assign(sun.shadow.camera,{left:-R,right:R,top:R,bottom:-R,near:10,far:500});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0004;sun.shadow.normalBias=.15
 vehG.visible=!!o.veh;nat.root.visible=!o.noNear&&!o.clean;group.visible=!o.noFar&&!o.clean;ground2.visible=!o.clean;lineGroup.visible=!o.noLine
 sun.intensity=o.sunI??3.1;scene.fog.density=o.fog??.0028
 nat.update({eye:cam.position,time:o.time??3,wind:o.wind??.6,snow:o.snow??0,wet:o.wet??0,season:o.season??'summer'})
 renderer.info.reset();const t0=performance.now()
 renderer.render(scene,cam);const gl=renderer.getContext();const px=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
 const times=[];for(let i=0;i<8;i++){const t=performance.now();renderer.render(scene,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);times.push(performance.now()-t)}
 times.sort((a,b)=>a-b)
 return {url:renderer.domElement.toDataURL('image/jpeg',.93),ms:times[4],calls:renderer.info.render.calls,tris:renderer.info.render.triangles,near:nat.stats.nearTrees,trees:nat.stats.trees,err:gl.getError()}
}
Object.assign(window,{sk,nat,group,scene,cam,T,list,renderer,plantMore:l=>nat.plant(Object.assign(new T.Group(),{}),l)})
window.ready=true
