import {campus} from './campus.js'
import {direction} from './daytime.js'
import {localPoint} from './ride.js'
import {beams} from './deck-field.js'
import {parkingWorld} from './garage-world.js'
import {netWorld} from './net-world.js'
import {realStage} from './real-view.js'
import {actorKit,regionOf} from './actors.js'
import {clock as siteClock} from './site-materials.js'
import {ROOM} from './hall-live.js'
import {opsView} from './ops-view.js'
import {jpegSurface,jpegURL,rigPool} from './rig-jpeg.js'
import * as T from 'three'
import {brakeLights} from './road-response.js'
import {poseWheels} from './rolling-wheels.js'
import {trafficKit} from './traffic-view.js'
import {vehicles as carTable} from './catalog.js'
import {crumple} from './crumple.js'
import {jpegPool,canEncodeJPEG} from './sync-jpeg.js'
import {showers} from './precipitation.js'
import {tyreWake} from './spray.js'
import {tyreMarks} from './tyre-marks.js'
import {windshield} from './glass.js'
import {pixelPipeline} from './pixels.js'
import {headlightGlare} from './glare.js'
import {streetGlass} from './street-glass.js'
import {daylight} from './daylight.js'
import {cameraPipeline} from './optics.js'
import {viewLook} from './view-look.js'
import {flash} from './circulation.js'
import {makeSky} from './sky.js'
import {assets,buildWorld} from './world.js'
import {hazardMesh,marchWalker} from './hazard-mesh.js'
import {crewMesh} from './crew-mesh.js'
import {vehicle,truck,walker,cyclist,bus} from './fleet.js'
import {mat,mesh,block,texture} from './models.js'
import {rad,random,clamp,delta,footHeight} from './sim.js'
const {cos,sin,PI}=Math
import {skies} from './skies.js'
import {skipHidden} from './quick-scene.js'
import {skyAssets,photoSky,photoPipeline} from './photo.js'
import {floraAssets} from './arbor.js'
import {treePictures} from './photo-trees.js'
import {parisDecals} from './paris-street.js'
import {patinaPicture} from './patina.js'
import {eventAssets,lightBar} from './event-mesh.js'
import {townUniforms} from './paris.js'
import {surfaceAssets,landAssets,surfaceUniforms,installSurfaces} from './photo-surface.js'
export {skies}
export const droneDefault={lift:8,back:9.55,height:3.58,side:0,tilt:8.7,fov:57}
const qualityProfiles={Eco:[.68,180,0],Balanced:[1,300,2048],Ultra:[1.4,440,4096]}
import {rearOffset,isAudi,egoSize} from './catalog.js'
import {standIns,floorFor} from './real-world.js'
import {horizon} from './unseen.js'
import {widen,blockOutlines,NEAR,FAR} from './sun-shadow.js'
import {setClouds,sunLeft} from './cloud-shadow.js'

import {makeA6} from './a6.js'
import {makeEgo} from './ego.js'
function precipitation(scene){
 const n=4500,verts=new Float32Array(6*n),r=random()
 const geometry=new T.BufferGeometry(),attr=new T.BufferAttribute(verts,3)
 geometry.setAttribute('position',attr)
 const seeds=Array.from({length:n},()=>[r()*36,r()*18,r()*36,r()*5])
 const material=new T.LineBasicMaterial({color:0xe9f3ff,opacity:.5,transparent:true,depthWrite:false})
 const obj=new T.LineSegments(geometry,material)
 obj.frustumCulled=false;scene.add(obj)
 const mod=(a,m)=>a-m*Math.floor(a/m)
 return (e,time,w)=>{
  let snow=w.snow>w.rain,count=Math.floor(n*Math.max(w.snow,w.rain))
  obj.visible=w.roadWeather!==true&&count>0;if(!obj.visible)return
  geometry.setDrawRange(0,count*2)
  material.opacity=snow?.86:(w.hour>=6&&w.hour<18?.235:.125)
  for(let i=0;i<count;i++){
   const [a,b,c,f]=seeds[i]
   const x=e.x+mod(a-e.x+time*w.wind*.64,36)-18
   const y=mod(b-time*(snow?1+f*.23:15+f),18),z=e.z+mod(c-e.z,36)-18
   attr.setXYZ(2*i,x,y,z);attr.setXYZ(2*i+1,x+w.wind*.008,y-(snow?.056:.287),z+.009)
  }
  attr.needsUpdate=true
 }
}
export async function makeView(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 const scene=skipHidden(new T.Scene()),cam=new T.PerspectiveCamera(54,1,.05,1600)
 const [A,measured]=await Promise.all([assets(),Promise.all([skyAssets(),surfaceAssets(),floraAssets(),landAssets(),treePictures(),parisDecals(),patinaPicture()]).then(([sky,surface,flora,land,wood,decals])=>{installSurfaces(surface,land);return {sky,flora,wood,decals}}).catch(err=>{console.warn('Photographic assets unavailable',err.message);return null})])
 if(measured){A.flora=measured.flora;A.treeSet=measured.wood;A.decals=measured.decals}
 A.events=await eventAssets().catch(err=>{console.warn('Animal model unavailable',err.message);return null})
 scene.environment=A.sky
 const drawSky=makeSky(scene,A.sky)
 const photoLab=photoPipeline(renderer),photoDome=measured&&photoLab.supported?photoSky(renderer,scene,measured.sky):null
 let photo=null
 const photographic=(w,e)=>w.photo===true&&quality!=='Eco'&&!!photoDome&&!e.parking
 scene.fog=new T.FogExp2(0xc9d9e7,.004)
 const hemi=new T.HemisphereLight(0xd0e4ff,0xdac6a9,.84)
 const sun=new T.DirectionalLight(0xffeed3,3.8)
 sun.castShadow=true;sun.shadow.bias=-.00015;sun.shadow.normalBias=.055
 Object.assign(sun.shadow.camera,{left:-48,right:48,bottom:-48,top:48,near:1,far:240})
 sun.shadow.camera.updateProjectionMatrix()
 // Everybody on the road, and in the first town the cars that are parked at the kerb (far away as simple models).
 const users=function*(){yield* fleet.values();for(const p of parkedByID.values()){yield p.c;if(p.g)yield p.g}},townOutlines=blockOutlines()
 const suns=widen(sun,scene,function*(){
  // People and robots are too small for the far map; lorries with trailers and things on the road go as they are.
  for(const o of users()){const a=o.userData.actorSize;if(a?.sure&&!a.rig&&(o.visible||asleep.has(o)))yield a.small?{o}:{o,l:a.l,w:a.w,h:a.h}}
  if(ego.visible){const [w,h,l]=egoSize(egoNow);yield {o:ego,l,w,h}}
 },()=>!siteActive?townOutlines(world.blocks):site?site.rough():[]),asleep=new Set();let egoNow={}
 scene.add(hemi,sun,sun.target)
 const always=new Set(scene.children)
 const world=buildWorld(scene,A),garage=parkingWorld(scene,A,renderer)
 const city=A.scan?campus(scene,A.scan):null
 // The first world as one list, so a second world can take its place.
 const legacy=scene.children.filter(o=>!always.has(o)),hiddenLegacy=new Map()
 let site=null,siteLoading=null,siteActive=false,street=null,filmView=false
 const stage=realStage(renderer,scene)
 world.scan=city?.stats
 cam.layers.enable(1)
 const reflected=new T.PerspectiveCamera(),mirror=new T.WebGLRenderTarget(640,360,{type:T.HalfFloatType})
 world.wetUniforms.reflection.value=mirror.texture
 // The photographic mode reads blurred levels of a larger planar pass.
 const wetPlate=new T.WebGLRenderTarget(960,540,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const optics=cameraPipeline(renderer),screenLook=viewLook(renderer)
 // Loads the surfaces of the second world once. Resolves when it can draw.
 // clean models for the sides of cars that the film never saw; until they are loaded the filmed points stay
 let standInsOf=null;const wanted=new Set(),stood=new Map();stage.standing=a=>{const m=stood.get(a.realId);if(m&&(!m.userData.garage||m.userData.stats().loaded))return true;if(a.realId!=null)wanted.add(a.realId);return false}
 /** Middles of the head and tail lamps of the model that stands for a filmed car, in its own metres (front at -z). */
 stage.lampsOf=a=>{const m=stood.get(a.realId),q=m?.userData.spots,by=p=>[p[0]*m.scale.x,p[1]*m.scale.y,p[2]*m.scale.z];return q?{front:q.front.map(by),rear:q.rear.map(by)}:null}
 function loadStandIns(sim){const {id}=sim.world.real;if(standInsOf===id)return;standInsOf=id;wanted.clear();stood.clear();stage.modelsReady=false;traffic.prepare(standIns(sim),regionOf(sim)).then(()=>{if(standInsOf===id)stage.modelsReady=true},()=>{})}
 function prepareSite(sim){
  if(!sim?.site)return Promise.resolve(false)
  // the loading sign stays until every part is there: without its fine structure the road just in front of the car is white. A part that never comes holds nobody for longer than 30 s
  if(sim.world.real){loadStandIns(sim);return stage.prepare(sim).then(()=>Promise.race([stage.whole(),new Promise(r=>setTimeout(r,30000))])).then(()=>{siteKey=sim.world;return true})}
  siteLoading??=netWorld(scene,A,{illuminance:world.illuminance,lightField,trees:world.treeKit}).then(s=>{site=s;return s})
  return siteLoading.then(s=>{s.load(sim.world);world.illuminance.useSite(s.lamps());siteKey=sim.world;return true})
 }
 let siteKey=null
 function showSite(on,sim){
  const film=on&&!!sim.world.real;stage.root.visible=film&&stage.ready
  if(film){
   loadStandIns(sim)
   if(!stage.ready||stage.data.id!==sim.world.real.id)stage.prepare(sim).catch(()=>{})
   if(!siteActive){for(const o of legacy)if(o.visible&&o.parent===scene){hiddenLegacy.set(o,true);o.visible=false}siteActive=true}
   if(site)site.root.visible=false
   for(const p of parkedByID.values()){p.c.visible=false;if(p.g)p.g.visible=false}
   siteKey=null
  }else if(on){
   if(!site)prepareSite(sim)
   else if(siteKey!==sim.world){site.load(sim.world);world.illuminance.useSite(site.lamps());siteKey=sim.world}
   if(!siteActive){for(const o of legacy)if(o.visible&&o.parent===scene){hiddenLegacy.set(o,true);o.visible=false}siteActive=true;if(site)world.illuminance.useSite(site.lamps())}
   if(site)site.root.visible=true
   for(const p of parkedByID.values())if(p.g)p.g.visible=false   // parked in the first town, kilometres away
  }else if(siteActive){
   for(const o of hiddenLegacy.keys())o.visible=true
   hiddenLegacy.clear();siteActive=false;if(site)site.root.visible=false;world.illuminance.useSite(null)
  }
 }
 // Behind houses: whatever a camera cannot see is left out of its picture, not out of the shadows (unseen.js).
 // Three.js lists what it draws first and renders the shadows after that, so everything comes back between the two.
 // Road users have dozens of parts and joints each. Who is neither in the picture nor in the near shadow map sleeps:
 // its parts are not even worked out (asleep). Who is in the picture but not in that map is left out of it (dull).
 const around=horizon(),curtain={on:true,away:[],hidden:0,asked:0,far:true,clouds:true,walls:true},eyeAt=new T.Vector3(),shadowPass=renderer.shadowMap.render,dull=[],ball=new T.Sphere(),seen=new T.Frustum(),both=new T.Matrix4(),lightX=new T.Vector3(),lightY=new T.Vector3(),lightZ=new T.Vector3(),toBall=new T.Vector3()
 const corner=new T.Vector3(),axes=()=>{both.lookAt(sun.position,sun.target.position,sun.up);both.extractBasis(lightX,lightY,lightZ)}
 // Does a space reach into a shadow map of this half width? One metre for the steps of the grid.
 const inMap=half=>b=>{let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let k=0;k<8;k++){corner.set(k&1?b.max.x:b.min.x,k&2?b.max.y:b.min.y,k&4?b.max.z:b.min.z).sub(sun.target.position);const x=corner.dot(lightX),y=corner.dot(lightY);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}return x0<half+1&&x1>-half-1&&y0<half+1&&y1>-half-1}
 const inNear=inMap(NEAR),inFar=inMap(FAR),ground=()=>curtain.on&&siteActive&&!street&&!egoNow.parking?site:null
 suns.state.beforeFar=()=>{axes();ground()?.shade('far',inFar)}
 suns.state.beforeNear=()=>{for(const o of dull)o.visible=false;axes();ground()?.shade('near',inNear)}
 const lift=()=>{for(const o of curtain.away)o.visible=true;curtain.away.length=0}
 renderer.shadowMap.render=function(...a){lift();try{return shadowPass.apply(this,a)}finally{for(const o of dull)o.visible=true;ground()?.shade(null)}}
 /** Upright cylinder around a road user with its lamps, their glow and its contact shadow: [radius, height].
  *  Measured on 23 kinds: a coach reaches 3.5 m past the half diagonal of its box, a box truck 1.6 m, a car 1.3 m. */
 const drum=o=>{const u=o.userData;if(u.drum)return u.drum;const a=u.actorSize;return a?.sure?u.drum=a.rig?[20,4.8]:[Math.hypot(a.l,a.w)/2+Math.max(.9,.35*a.l),a.h+.7]:null}
 function paint(camera){
  // In the garage the headlamps throw shadows too, and filmed streets have their own order.
  if(!curtain.on||street||egoNow.parking)return renderer.render(scene,camera)
  camera.updateMatrixWorld();eyeAt.setFromMatrixPosition(camera.matrixWorld)
  const houses=siteActive?site?.houses:null,walls=!!houses?.length&&around.look(eyeAt.x,eyeAt.y,eyeAt.z,houses),away=curtain.away,later=[]
  seen.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  // Axes of the light, as Three.js sets them: the near map reaches 48 m to all sides, and moves by less than one far texel.
  const shade=renderer.shadowMap.needsUpdate&&sun.castShadow;axes()
  for(const o of users()){
   if(!o.visible)continue;const b=drum(o);if(!b)continue
   ball.center.set(o.position.x,o.position.y+b[1]/2,o.position.z);ball.radius=Math.hypot(b[0],b[1]/2+.3)
   const shown=seen.intersectsSphere(ball)&&!(walls&&around.hides(o.position.x,o.position.z,b[0],o.position.y+b[1]))
   toBall.subVectors(ball.center,sun.target.position);const near=shade&&Math.abs(toBall.dot(lightX))<NEAR+1+ball.radius&&Math.abs(toBall.dot(lightY))<NEAR+1+ball.radius
   if(!shown&&!near){o.visible=false;asleep.add(o)}else if(!shown)later.push(o);else if(!near)dull.push(o)
  }
  scene.updateMatrixWorld()
  for(const o of later){o.visible=false;away.push(o)}
  if(houses)for(const c of site.cells())if(c.room&&!seen.intersectsBox(c.room)){c.built.visible=false;away.push(c.built)}
  if(walls)for(const q of site.small())if(q.o.visible&&around.hides(q.x,q.z,q.r,q.top)){q.o.visible=false;away.push(q.o)}
  curtain.hidden=away.length+asleep.size;curtain.asked=around.count.asked
  // The places of all objects are up to date. Left to Three.js, hidden ones would be worked out again in the next picture.
  scene.matrixWorldAutoUpdate=false
  try{renderer.render(scene,camera)}finally{scene.matrixWorldAutoUpdate=true;lift();for(const o of asleep)o.visible=true;asleep.clear();dull.length=0}
 }
 function draw(w,width,height,target=null){
  const wet=quality==='Eco'||garage.active||street?0:w.rain
  if(wet>0){
   reflected.copy(cam);reflected.layers.set(0)
   reflected.position.y=2*(siteActive?siteClock.sitePlane.value:0)-cam.position.y
   reflected.rotation.set(-cam.rotation.x,cam.rotation.y,-cam.rotation.z,'YXZ')
   if(siteActive)site?.hideGround(false)
   else world.roads.visible=world.ground.visible=false
   world.wetUniforms.wet.value=0
   const plate=photo?wetPlate:mirror
   world.wetUniforms.reflection.value=siteClock.reflection.value=plate.texture
   renderer.setRenderTarget(plate)
   paint(reflected)
   renderer.setRenderTarget(null)
   if(siteActive)site?.hideGround(true)
   else world.roads.visible=world.ground.visible=true
  }
  if(siteActive&&site?.hall){site.hall.expose(photo?photo.exposure:renderer.toneMappingExposure);site.hall.frame(cam)}
  if(siteActive&&site?.ops){site.ops.expose(photo?photo.exposure:renderer.toneMappingExposure);site.ops.frame(cam,renderer,scene,width,height)}
  if(street)stage.before(cam,w,width,height,offscreenPicture)
  renderer.toneMapping=street?T.NoToneMapping:photo?T.CustomToneMapping:T.ACESFilmicToneMapping
  if(photo)photoLab.begin(width,height)
  else if(target)renderer.setRenderTarget(target)
  world.wetUniforms.wet.value=wet
  world.wetUniforms.resolution.value.set(width,height);siteClock.resolution.value.set(width,height)
  paint(cam)
  if(photo){
   // Keep the scene's draw statistics readable after the screen passes.
   renderer.info.autoReset=false
   photoLab.finish(cam,{exposure:photo.exposure,glow:photo.glow,balance:photo.balance,lampHue:photo.lampHue,look:photo.look,sunDir:photo.sunWorld,sunColour:photo.sun.map(v=>v*photo.shine)},target)
   renderer.info.autoReset=true
  }
 }
 let driver=makeEgo(A.hero),ego=driver.car;scene.add(ego)
 let glass=windshield(renderer,ego,driver.pane)
 const models={concept:{driver,glass}}
 function selectDriver(model){
  const key=isAudi(model)?model:'concept'
  if(models[key]?.driver===driver)return
  if(!models[key]){
   const d=makeA6(key==='avant',key==='q4')
   models[key]={driver:d,glass:windshield(renderer,d.car,d.pane)}
   lightField.attach(d.car,true)
  }
  scene.remove(ego);glass.release()
  driver=models[key].driver;glass=models[key].glass;ego=driver.car;scene.add(ego);wear()
 }
 // Sensor housings on the car. build(model) returns one group per sensor.
 let fitted=null,rack=null
 function wear(){
  rack?.removeFromParent();rack=null;if(!fitted)return
  rack=new T.Group();rack.name='sensors';for(const g of fitted(Object.keys(models).find(k=>models[k].driver===driver)))rack.add(g)
  ego.add(rack);seat(rack);lightField.attach(rack,true)
 }
 // Housings sit on the skin: a low box that floats beyond the nose slides back to the bumper, a roof box that floats drops onto the roof.
 function seat(rack){
  ego.updateMatrixWorld(true)
  // glass counts for the roof (a housing must not fall through a glass roof), the cabin never counts
  const skin=[],roof=[],cabin=ego.getObjectByName('A6 interior');ego.traverse(o=>{if(!o.isMesh||!o.visible||o.isInstancedMesh||rack.getObjectById(o.id)||cabin?.getObjectById(o.id)||o.name==='shadow')return;roof.push(o);if(!(o.material.transparent&&o.material.opacity<.9))skin.push(o)})
  const m=ego.matrixWorld,rc=new T.Raycaster(),a=new T.Vector3(),d=new T.Vector3(),inv=m.clone().invert()
  const hit=(p,dir,list=skin)=>{rc.set(a.copy(p).applyMatrix4(m),d.copy(dir).transformDirection(m));const h=rc.intersectObjects(list,false)[0];return h&&ego.worldToLocal(h.point.clone())}
  for(const g of rack.children){
   g.updateMatrixWorld(true)
   const box=new T.Box3().setFromObject(g).applyMatrix4(inv),p=g.position
   if(p.y<.9){const h=hit(new T.Vector3(p.x,p.y,p.z-4),new T.Vector3(0,0,1));if(h&&Math.abs(h.z-.004-box.min.z)>.012)p.z+=h.z-.004-box.min.z}
   else{const h=hit(new T.Vector3(p.x,p.y+2,p.z),new T.Vector3(0,-1,0),roof);if(h&&h.y-box.min.y<-.012&&h.y-box.min.y>-.5)p.y+=h.y-box.min.y+.002}
  }
 }
 const fitSensors=build=>{fitted=build;wear()}
 const headlamps=[]
 for(let side of [-1,1]){
  const bulb=new T.SpotLight(0xfaf5e2,0,78,side<0?.702:.782,.936,1.51)
  bulb.shadow.mapSize.set(512,512);bulb.shadow.normalBias=.021;bulb.shadow.bias=-.00015
  bulb.castShadow=false;scene.add(bulb,bulb.target);headlamps.push([bulb,side])
 }
 const weatherFX=showers(scene),spray=tyreWake(scene),marks=tyreMarks(scene),precip=precipitation(scene),fleet=new Map()
 // The first bus in range used to trigger its LED panel and steel/window
 // shaders while recording. Cover those programs with two tiny test draws.
 const gaitPrimer=[0,1].map(i=>walker(A.fleet,i))
 for(const o of gaitPrimer){
  world.lightWalker(o)
  o.scale.setScalar(.001);o.traverse(child=>{child.frustumCulled=false})
  world.primers.add(o)
 }
 const tiny=new T.PlaneGeometry()
 for(const material of [new T.MeshBasicMaterial({map:A.road,toneMapped:false}),new T.MeshStandardMaterial()]){
  const o=mesh(world.primers,tiny,material,0,-20,0)
  o.frustumCulled=false;o.castShadow=false
 }
 const lightField=daylight(world.walls,world.faces,world.illuminance)
 lightField.attach(scene)
 const gloss=streetGlass(world,A.sky),glare=headlightGlare()
 let quality='',W,H,far
 function resize(q=quality){
  const [scale,range,map]=qualityProfiles[q]
  if(quality!==q){
   quality=q;far=range
   renderer.shadowMap.enabled=map>0
   sun.castShadow=map>0;sun.shadow.mapSize.set(map,map)
   if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  }
  W=Math.max(2,Math.floor(canvas.clientWidth*scale));H=Math.max(2,Math.floor(canvas.clientHeight*scale))
  renderer.setSize(W,H,false)
 }
 resize('Balanced')
 const C=new T.Color(),night=new T.Color(0x16243c),overcast=new T.Color(0x9ca5ae)
 const rideRotation=new T.Quaternion(),offset=new T.Euler(0,0,0,'YXZ')
 const groundParts=new WeakMap()
 // With free-body physics some kerb bays are free and a struck car moves.
 /** Size of a car of the library, as measured when it was made. */
 const bodySize=o=>{const [w,h,l]=o.userData.box;return {l,w,h}}
 const parkedByID=new Map(world.parked.map(p=>[p.id,{...p,x:p.c.position.x,y:p.c.position.y,z:p.c.position.z,r:p.c.rotation.y}]))
 for(const {c} of parkedByID.values())c.userData.actorSize={...bodySize(c),rig:false,sure:true,small:false}
 let kerbMoved=false
 function placeParked(sim){
  if(sim.site)return
  const e=sim.ego
  // Scans replace the static kerb cars near the ego in the photographic image.
  for(const p of parkedByID.values()){
   const near=!!photo&&(p.c.position.x-e.x)**2+(p.c.position.z-e.z)**2<150**2
   if(near&&p.g===undefined){p.g=traffic.make({id:p.id,kind:'car'},'fr',true);if(p.g){p.g.userData.kerb=true;p.g.userData.actorSize={...bodySize(p.g),rig:false,sure:true,small:false};scene.add(p.g)}}
   if(p.g)p.g.visible=near
   p.c.visible=!(p.g&&near)
   if(sim.aug?.parked?.hide?.includes(p.id)){p.c.visible=false;if(p.g)p.g.visible=false}
  }
  const both=(p,f)=>{f(p.c);if(p.g)f(p.g)}
  if(!sim.kerb&&!kerbMoved){for(const p of parkedByID.values())if(p.g?.visible){p.g.position.set(p.x,p.y,p.z);p.g.rotation.set(0,p.r,0);traffic.pose(p.g,null,Math.hypot(p.x-e.x,p.z-e.z))}return}
  const poses=sim.kerb?new Map([...sim.kerb,...sim.cars.filter(c=>c.kerb)].map(c=>[c.id,c])):null
  for(const p of parkedByID.values()){
   const a=poses?.get(p.id)
   if(poses&&!a){both(p,o=>{o.visible=false});continue}
   both(p,o=>{
    if(a&&!(a.still&&!a.loose))o.position.set(a.x,p.y,a.z),o.rotation.set(0,-a.h,0)
    else o.position.set(p.x,p.y,p.z),o.rotation.set(0,p.r,0)
   })
   if(p.g?.visible)traffic.pose(p.g,null,Math.hypot(p.g.position.x-e.x,p.g.position.z-e.z))
   if(a?.damage||p.hurt){p.hurt=!!a?.damage;traffic.damage(p.g?.visible?p.g:p.c,a??{})}
  }
  kerbMoved=!!sim.kerb
 }
 /** Flat contact shadows of the models: off where the ground itself is dark below them (real-street.js). */
 const patches=(o,on)=>{let L=o.userData.patches;if(!L||L.count!==o.children.length){L=o.userData.patches=[];o.traverse(m=>{if(m.userData.contactPatch)L.push(m)});L.count=o.children.length}for(const m of L)m.visible=on}
 function poseBody(e){
  const r=e.ride
  ego.rotation.set((r?.pitch??0)+(e.parking?.grade??0),-e.h,(r?.roll??0)+(e.parking?.bank??0),'YXZ')
  const [x,y,z]=r||e.parking||e.body?localPoint(e,0,.016,0):[e.x,.016,e.z]
  ego.position.set(x,y,z)
  if(e.body)ego.rotation.set(e.body.pitch,-e.h,e.body.roll,'YXZ')
  const ground=part=>{
   if(!groundParts.has(part))groundParts.set(part,{p:part.position.clone(),q:part.quaternion.clone()})
   const {p,q}=groundParts.get(part)
   part.position.copy(p);part.quaternion.copy(q)
   return p
  }
  // Body rolls above the contact patch. Wheel centres follow each unsprung mass.
  rideRotation.setFromEuler(offset.set(r?.pitch??0,0,r?.roll??0)).invert()
  for(const part of ego.children){
   if(!part.userData.contactPatch)continue
   ground(part)
   if(r){
    part.position.y+=(e.parking?.y??0)+.016-y
    part.position.x+=(e.x-x)*cos(e.h)+(e.z-z)*sin(e.h)
    part.position.z+=-(e.x-x)*sin(e.h)+(e.z-z)*cos(e.h)
    part.position.applyQuaternion(rideRotation)
    part.quaternion.premultiply(rideRotation)
   }
  }
  for(const {pivot,front} of driver.axle??[]){
   const p=ground(pivot)
   if(front)pivot.rotation.y=-e.steer
   if(e.body){pivot.position.y+=e.body.wheel[(front?0:2)+(p.x>0?1:0)];continue}
   if(!r)continue
   const dy=r.wheels[(front?0:2)+(p.x>0?1:0)]
   pivot.position.y+=(e.parking?.y??0)+.016-y+dy
   pivot.position.x+=(e.x-x)*cos(e.h)+(e.z-z)*sin(e.h)
   pivot.position.z+=-(e.x-x)*sin(e.h)+(e.z-z)*cos(e.h)
   pivot.position.applyQuaternion(rideRotation)
   pivot.quaternion.premultiply(rideRotation)
  }
 }
 let sim_={},offscreenPicture=false
 function update(sim,w){
  sim_=sim
  // Three r180 builds its main list, advances the upload cache key, then
  // uploads shadow casters. A subsequent camera can reuse that shadow key
  // after wheel matrices have changed. Start a fresh upload epoch for the
  // pose, including when a replay seeks without advancing simulation time.
  renderer.info.render.frame++
  selectDriver(sim.ego.model)
  const e=sim.ego
  if(e.parking)w={...w,snow:0,rain:0,fog:0}
  const elevation=Math.sin((w.hour-6)*PI/12),day=clamp((elevation+.14)*3.1,0,1)
  const dusk=clamp(1.05-Math.abs(elevation)*2.6,0,1)
  const haze=clamp(w.clouds*.76+w.rain*.49+w.snow*.58,0,1)
  // Low clouds scatter more city light than the open countryside.
  const townGlow=sim.site?({de:.85,us:1,cn:1,service:.5,ncap:.35,ring:.3}[e.site?.district]??.12):clamp(1-Math.max(0,Math.abs(e.x)-160,Math.abs(e.z+150)-444)/240,0,1)
  night.set(0x142034).lerp(C.set(0x533918),townGlow*(.62+w.clouds*.36))
  scene.fog.color.set(0xc0d9e3).lerp(C.set(0xffc28c),dusk).lerp(overcast,haze)
    .lerp(C.set(0xc0d3d5),w.snow).lerp(night,1-day)
  scene.fog.density=(.0028+w.fog*.018+w.rain*.003+w.snow*.006)*(300/far)**.45
  scene.backgroundRotation.y=.6+(w.hour-12)*.15+sim.time*w.wind*.00043
  scene.environmentRotation.y=scene.backgroundRotation.y
  scene.environmentIntensity=(.033+day*.326)*(1-haze*.24)
  hemi.intensity=.105+day*(1.055+.893*haze+.18*w.snow)
  sun.intensity=day*(1-haze*.98)*w.sun*(3.21+2.55*clamp(elevation,0,1))
  sun.color.set(0xfff0d7).lerp(C.set(0xff904d),dusk)
  const az=(w.hour-12)*.235+.04+rad(w.azimuth||0),skyY=Math.max(.064,elevation)
  sun.target.position.set(e.x+sin(e.h)*23,e.body?.y??0,e.z-cos(e.h)*23)
  sun.position.copy(sun.target.position).add(new T.Vector3(-sin(az)*68,skyY*106,cos(az)*68))
  const toSun=sun.position.clone().sub(sun.target.position)
  drawSky(w,day,dusk,haze,toSun,townGlow)
  const active=photographic(w,e)&&!sim.world?.real
  // The light of 0.121: far shadows, shadows of clouds, bounced light between houses. Older recordings do not have the switch.
  const land=active&&w.landLight===true;setClouds(w,sim.time,land&&curtain.clouds)
  photo=photoDome?.update(active,w,toSun,townGlow,land?sunLeft(e.x,(e.body?.y??0)+1.4,e.z,toSun.clone().normalize()):1)??null
  drawSky.dome.visible=!photo
  const range=qualityProfiles[quality][1]
  far=photo?Math.round(range*(1.6-.6*townGlow)):range
  scene.environment=photo?photo.environment:A.sky
  surfaceUniforms.photoSurface.value=photo?1:0
  surfaceUniforms.rainClock.value=sim.time;surfaceUniforms.rainFall.value=w.rain;surfaceUniforms.landSnow.value=w.snow
  world.illuminance.photographic(!!photo,w.sodium===true)
  townUniforms.sunWorld.value.copy(toSun).normalize()
  if(photo){
   townUniforms.townPano.value=photo.pano;townUniforms.townWall.value.fromArray(photo.wall);townUniforms.townDay.value=day
   // The measured sky replaces the hemisphere fill, midday reflections and
   // tinted sun. All three now come from the same radiance.
   const night=1-day
   // A daylight-balanced camera under high-pressure sodium stays orange.
   // The sky state is cached between frames, so start from its own balance.
   photo.daylight??=photo.balance
   photo.balance=w.sodium===true?photo.daylight.map((v,i)=>v*(1+night*[.02,-.05,-.30][i])):photo.daylight
   photo.lampHue=[1.42,.78,.13,w.sodium===true?.52*night:0]
   photo.look=[1+.27*photo.crisp,1+.10*photo.crisp]
   photo.glow=.022+.045*night+.05*w.fog+.03*w.rain
   hemi.intensity=0
   sun.intensity=1;sun.color.setRGB(...photo.sun)
   scene.environmentIntensity=1;scene.environmentRotation.y=0
   // Light mist veils the far end of a street, not the next shop front.
   scene.fog.density=(.0024+.0185*Math.max(0,w.fog)**1.65+w.rain*.0017+w.snow*.0030)*(300/far)**.45
   scene.fog.color.setRGB(...photo.hazeAway.map((v,i)=>.6*v+.4*photo.hazeSun[i]))
  }
  // Moonlight: when the sun is well below the horizon its lamp takes the place of the moon.
  if(photo&&w.moon&&photo.elevation<-6&&w.moon.elevation>1.5){
   const m=w.moon,s=Math.min(1,(-6-photo.elevation)/4)*Math.min(1,(m.elevation-1.5)/6),k=.115*s*m.light**1.6*(1-Math.min(1,photo.cover*1.15))*(1-.8*w.fog)
   sun.position.copy(sun.target.position).add(new T.Vector3(...direction(m.elevation,m.azimuth)).multiplyScalar(110));sun.color.setRGB(.70*k,.84*k,1.12*k)
  }
  optics.state.dark=1-day
  lightField.update(w,quality,day,haze)
  showSite(!!sim.site,sim)
  stage.filming=filmView;street=stage.root.visible?stage.update(sim,w,far,cam):null
  if(street){
   drawSky.dome.visible=false;hemi.intensity=0;sun.intensity=(street.sun??0)*street.k*2.6;sun.color.set(street.warm?0xffc58a:0xfff1dc)
   if(street.sunDir){sun.position.copy(sun.target.position).add(new T.Vector3(...street.sunDir).multiplyScalar(110));sun.color.setRGB(...street.sunHue);sun.intensity=street.k}
   scene.environment=stage.light(sim,(w.real?.look??'filmed')+(w.real?.mix??1)+(w.real?.light??0)+(w.real?.sunHigh??'')+(w.real?.sunTurn??'')+(w.real?.f??'')+(w.real?.dusk??'')+(w.real?.part??''),offscreenPicture);scene.environmentIntensity=1;scene.environmentRotation.y=0
   const h=street.fog??stage.splat.uniforms.haze.value;scene.fog.density=h.w*.75;scene.fog.color.setRGB(h.x,h.y,h.z,T.SRGBColorSpace)
   world.illuminance.update(e,w,day,sim.cars,false)
  }else if(sim.site){
   world.treeKit?.update(sim,w,true)
   site?.hall?.setQuality(quality);site?.ops?.setQuality(quality)
   site?.update(sim,w,far,day,!!photo)
   if(land)site?.walls.update(e)
   world.illuminance.update(e,w,day,sim.cars,false)
  }else{
  city?.update(sim,w,day,photo)
  world.update(sim,w,far)
  }
  lightField.streets(land&&curtain.walls&&siteActive&&site&&!street?site.walls:null,e.body?.y??0)
  // After the lamps: this frame's darkness feeds every other material.
  lightField.photo(photo,w,siteActive&&site?8000:far)
  garage.update(e)
  // In the hall of TanitRLGym the light of the room replaces sun and sky, also for the car
  if(sim.site&&!street&&site?.hall){
   const k=site.hall.inside(e)
   if(k>0){const E=photo?photo.exposure:w.exposure;sun.intensity*=1-k;hemi.intensity*=1-k;scene.environment=site.hall.hall.env;scene.environmentRotation.y=0;scene.environmentIntensity=scene.environmentIntensity*(1-k)+k*ROOM*.55/Math.max(.05,E)}
  }
  if(e.parking){
   sun.intensity=0;hemi.intensity=1.38
   scene.environmentIntensity=.48
   scene.environmentRotation.y=0
   scene.fog.density=.003
   scene.fog.color.setHex(0x89969f)
  }
  const rolling=w.rollingWheels===true&&w.coachwork===true
  placeParked(sim)
  for(const {c} of world.parked)poseWheels(c,null,rolling,(c.position.x-e.x)**2+(c.position.z-e.z)**2,sim.time)
  gloss.update(w,day,haze,scene.environmentRotation.y,!!e.parking,photo)
  for(const [bulb,side] of headlamps){
   bulb.castShadow=!!e.parking&&renderer.shadowMap.enabled
   const pair=beams(e.parking,side)
   bulb.intensity=(e.parking ? .33 : street&&stage.dark ? stage.dark : 1-day)*pair.light*(photo?.42:1)
   const lift=e.body?.y??0,dip=e.body?22*Math.tan(e.body.pitch):0
   bulb.position.set(e.x+side*.64*cos(e.h)+2.35*sin(e.h),pair.lamp+lift,e.z+side*.64*sin(e.h)-2.35*cos(e.h))
   // Slight right bias lights the verge while the left unit aims lower.
   const x=side<0?-.44:1.923
   bulb.target.position.set(e.x+x*cos(e.h)+22*sin(e.h),pair.aim+lift+dip,e.z+x*sin(e.h)-22*cos(e.h))
  }
  ego.visible=true;egoNow=e
  driver.update(e,sim.meters,e.parking?1:1-day,flash(sim.tick),sim,w)
  poseBody(e);patches(ego,!(street&&stage.tidy>.5))
  if(e.damage||ego.userData.dentKey)crumple(ego,e.damage?.dents,o=>groundParts.has(o))
  glass.update(sim,w,day)
  for(const obj of fleet.values())obj.visible=false
  // how fine a car or a person is drawn: by the distance to the car or to the eye of the picture, whichever is nearer
  const from=street&&stage.eyeAt.y>-1e5?stage.eyeAt:null,off=a=>{const d=Math.hypot(a.x-e.x,a.z-e.z);return from?Math.min(d,Math.hypot(a.x-from.x,a.z-from.z)):d}
  const reach=stage.reach=Math.min(sim.site?340:190,far)
  for(const a of [...sim.cars,...sim.people,...(sim.objects||[]),...(sim.elevated||[])]){
   if(a.kerb&&parkedByID.has(a.id)&&!sim.site)continue
   if((a.x-e.x)**2+(a.z-e.z)**2>reach**2)continue
   const waits=street&&stage.natural(a)   // drawn from the film; a wanted stand-in is made in the background
   if(street&&(a.sides?.none||waits&&!wanted.has(a.realId)))continue
   const ped=a.kind==='person',alive=!!(photo||street)&&!a.object&&(a.kind==='robot'||a.kind==='rider'||a.kind==='cyclist'||ped||a.target)
   const scan=!!(photo||street)&&(a.kind==='car'||a.kind==='bus'||!!a.rig)&&!a.object
   const key=(alive?'p':scan?'g'+(sim.site?regionOf(sim):'fr'):'')+(sim.site?a.kind+(a.avatar??'')+a.id:a.appearance?a.id+'/'+a.appearance:a.id)+(a.look||a.avatar||a.vehicle||a.model?'|'+[a.kind,a.avatar,a.vehicle,a.model,a.look?.model,a.look?.paint?.join(',')].join():'')
   if(!fleet.has(key)){
    let m=a.ops==='taxi'||a.ops==='bot'?ops.make(a):scan?traffic.make(a,sim.site?regionOf(sim):'fr'):null
    m??=alive?actors.make(a,sim):a.story&&a.object?site.thing(a):a.object?hazardMesh(A,a):a.role&&!a.appearance?marchWalker(A,a):a.site?crewMesh(A.fleet,a.id):ped?walker(A.fleet,a.id,a.appearance):a.kind==='cyclist'?cyclist(A.fleet):a.kind==='bus'?bus(A.fleet,a.id):a.kind==='truck'?truck(A.fleet,a.id,A.verger,a.look?.paint):vehicle(A.fleet,a.id,false,a.look?.model?Math.max(0,carTable.findIndex(v=>v[0]===a.look.model)):undefined,a.look?.paint)
    if(!alive&&!m.userData.garage){if(ped||a.kind==='cyclist')world.lightWalker(m);maps.mark(m,a.id);lightField.attach(m)}
    if(m.userData.garage&&a.look?.paint)m.userData.paint(new T.Color().setRGB(...a.look.paint,T.LinearSRGBColorSpace),a.realId!=null)
    if(m.userData.garage)traffic.pose(m,a,off(a),sim.time)
    // In the first town road users bring no size; cars of the library have one.
    const own=m.userData.garage&&m.userData.box?bodySize(m):null,l=a.l??own?.l,w=a.w??own?.w,h=a.height??own?.h
    m.userData.actorSize={l:l??2,w:w??1,h:h??2,rig:!!a.rig,sure:!a.object&&!a.story&&l>0&&w>0&&h>0,small:!(l>1.4)}
    scene.add(m);fleet.set(key,m)
   }
   if(a.realId!=null)stood.set(a.realId,fleet.get(key))
   if(waits)continue
   const o=fleet.get(key)
   const body=o.children[0]
   if(body?.material?.glareSource)body.material=body.material.glareSource
   const g=street&&stage.eased?.(sim,a);o.userData.deck=a.level;o.visible=true;o.position.set(g?g.x:a.x,(street&&a.realId!=null?floorFor(sim.world,g||a,stage.tidy>.5):a.ground)??(ped&&Math.abs(a.d)>10?.165:.018),g?g.z:a.z);o.rotation.set((g?g.pitch:a.pitch)??0,-(g||a).h,0,'YXZ');if(a.stand&&!a.loose){const s=a.stand2&&street&&stage.tidy>.5?a.stand2:a.stand;o.position.y=s[0];o.rotation.set(s[1],-a.h,s[2],'YXZ')}if(a.sides)fit(o,a);if(a.kind!=='bus')patches(o,!(street&&stage.tidy>.5))
   if(a.duckTo)ops.duck(o,a)
   if(o.userData.ops)ops.pose(o,a,off(a),sim.time,1-day)
   else if(alive)actors.pose(o,a,sim,off(a),1-day)
   else if(a.object)o.userData.update?.(a)
   else if(ped)o.userData.step(a,footHeight)
   else if(a.kind==='cyclist')body.rotation.z=a.lean??0
   else if(a.kind==='car'||a.kind==='bus'||a.kind==='truck'){
    const scanned=o.userData.garage
    if(scanned)traffic.pose(o,a,off(a),sim.time)
    else traffic.damage(o,a)
    if(a.blue&&!o.userData.bar&&!scanned){
     o.userData.bar=lightBar(o.userData.box?.[1]??1.5)
     o.add(o.userData.bar.bar);maps.mark(o.userData.bar.bar,a.id)
    }
    if(o.userData.bar){o.userData.bar.bar.visible=a.blue===true;o.userData.bar.update(sim.tick,day)}
    const turns=o.userData.turns
    if(turns)for(const d of [-1,1])turns[d].visible=(a.indicator===d||a.hazard===true)&&flash(sim.tick,a.id)
    // The lamp groups are searched once per vehicle, not in every picture.
    let lamps=o.userData.lampGroups
    if(!lamps||lamps.first!==o.children[0]||lamps.count!==o.children.length)lamps=o.userData.lampGroups={brake:o.getObjectByName('brake'),running:o.getObjectByName('running'),first:o.children[0],count:o.children.length}
    const running=lamps.running;lamps.brake.visible=brakeLights(a)
    running.visible=day<.88||w.rain>.52||w.fog>.42||(w.roadWeather===true&&w.snow>.18)||!!street&&stage.burning===true
    if(scanned)continue
    if(a.kind==='car')poseWheels(o,a,rolling,(a.x-e.x)**2+(a.z-e.z)**2,sim.time)
    if(a.kind==='car')gloss.apply(o,brakeLights(a),turns[1].visible?1:turns[-1].visible?-1:0,running.visible)
    if(a.kind!=='bus')glare(running,w.lensGlare===true,body)
   }
  }
  suns.set(land&&curtain.far&&!!photo&&!street,qualityProfiles[quality][2])
  renderer.shadowMap.needsUpdate=true
  precip(e,sim.time,street?w.real?.follow?{...w,rain:w.rain??0,snow:w.snow??0}:{rain:0,snow:0}:w)
  // A filmed street brings its own rain and snow with its look.
  weatherFX(e,sim.time,street?{...w,rain:(street.rain??0)*street.k,snow:(street.snow??0)*street.k,wind:w.wind||1.2,roadWeather:true,base:(e.body?.y??0)-1}:w,street?(street.dark?.25:.8):day)
  spray(sim,w,day)
  marks(sim,w,day)
 }
 const setup=(e,x,y,z,yaw,pitch,roll,fov,aspect,inside=false,preview=false)=>{
  cam.near=preview?.23:.05
  cam.position.set(e.x+x*cos(e.h)+z*sin(e.h),y,e.z+x*sin(e.h)-z*cos(e.h))
  cam.rotation.set(rad(pitch),-e.h-rad(yaw),rad(roll),'YXZ')
  if(e.body&&preview&&inside==='drone'){
   // The follow camera keeps the height of the ground behind the car.
   cam.position.y+=e.body.y
   const road=sim_.world?.net?.lanes?.[e.site?.lane]?.road
   // In a tunnel it stays below the ceiling, not on the hill above.
   if(road?.tunnel&&sim_.world.net.projectOn(road,cam.position.x,cam.position.z).s>road.tunnel[0]-7)cam.position.y=Math.min(cam.position.y,e.body.y+4.6)
   else{const under=sim_.world?.land?.height(cam.position.x,cam.position.z)??-1e9;cam.position.y=Math.max(cam.position.y,under+.7)}
  }
  if((e.ride||e.parking||e.body)&&!(preview&&inside==='drone')){
   cam.position.set(...localPoint(e,x,y,-z))
   cam.rotation.set(rad(pitch),-rad(yaw),rad(roll),'YXZ')
   cam.quaternion.premultiply(rideRotation.setFromEuler(e.body?offset.set(e.body.pitch,-e.h,e.body.roll):offset.set((e.ride?.pitch??0)+(e.parking?.grade??0),-e.h,(e.ride?.roll??0)+(e.parking?.bank??0))))
  }
  cam.far=siteActive?9500:1600;cam.aspect=aspect;cam.fov=fov;cam.updateProjectionMatrix()
  driver.inside(inside===true)
 }
 const maps=pixelPipeline(renderer,scene,cam,setup,optics),actors=actorKit({maps,lightField,world}),traffic=trafficKit({maps,lightField}),people=actors.ready,ops=opsView({maps,lightField,world})
 actors.ready=async()=>{await Promise.all([people(),traffic.ready(),ops.ready()])}
 for(const {c,id} of world.parked)maps.mark(c,id)
 function raster(sim,c){
  ego.visible=false
  return maps.render(sim,c)
 }
 /** A model that stands for a filmed vehicle gets its measured size, within reason: seen only from the front, a length means little. */
 function fit(o,a){
  const u=o.userData;if(u.fitted||a.kind==='person'||u.garage&&!u.stats().loaded)return
  const at=o.position.clone(),turn=o.rotation.clone();o.position.set(0,0,0);o.rotation.set(0,0,0);o.updateMatrixWorld(true)
  const s=new T.Box3().setFromObject(o).getSize(new T.Vector3()),k=(want,is)=>is>.3?Math.min(1.12,Math.max(.86,want/is)):1
  u.fitted=true;o.scale.set(k((a.w??1.8)*1.09,s.x),k(a.height??1.5,s.y),a.l>3.4?k(a.l,s.z):1);o.position.copy(at);o.rotation.copy(turn)
 }
 /** Distance (cm along the axis) and number + 1 of every road user that is drawn as a model, for the eye as it stands now: four bytes per dot, rows from below. */
 function standins(sim,width,height){
  const own=new Set(fleet.values()),off=[];for(const o of scene.children)if(o.visible&&!own.has(o)){o.visible=false;off.push(o)}
  try{return maps.render(sim,{width,height,fov:60,placed:true,raw:true})}finally{for(const o of off)o.visible=true}
 }
 let single,offscreen=false
 const jpeg=jpegPool(),staging=rigPool()
 function sensor(sim,w,c,asyncEncode=false,onMeasure=null,qualityJPEG=asyncEncode ? .91 : .92){
  const invalid=optics.issue(c)
  if(invalid)throw Error(invalid)
  if(!single||offscreen!==asyncEncode||single.canvas.width!==c.width||single.canvas.height!==c.height){
   single=jpegSurface(c,asyncEncode)
   if(!single)throw Error('Sensor canvas unavailable')
   offscreen=asyncEncode
  }
  drawSensor(sim,w,c,single,onMeasure)
  return asyncEncode?jpeg.capture(single.canvas,qualityJPEG):jpegURL(single,qualityJPEG)
 }
 function captureRig(sim,w,cams,measurements={},batch=true){
  const meter=c=>value=>{measurements[c.name]=value}
  const serial=c=>sensor(sim,w,c,false,meter(c),.92)
  for(const c of cams){
   const invalid=optics.issue(c)
   if(invalid)throw Error(invalid)
  }
  if(!batch)return Object.fromEntries(cams.map(c=>[c.name,serial(c)]))
  return staging.capture(cams,(c,cc)=>drawSensor(sim,w,c,cc,meter(c)),serial)
 }
 function drawSensor(sim,w,c,cc,onMeasure){
  const aspect=c.width/c.height;offscreenPicture=true
  setup(sim.ego,c.right,c.up,c.forward,c.yaw,c.pitch,c.roll,2*Math.atan(Math.tan(rad(c.fov)/2)/aspect)*180/PI,aspect)
  ego.visible=false
  // Use the display framebuffer for ACES and sRGB conversion, then copy immediately.
  if(canvas.width<c.width||canvas.height<c.height)renderer.setSize(Math.max(canvas.width,c.width),Math.max(canvas.height,c.height),false)
  renderer.setViewport(0,0,c.width,c.height)
  renderer.setScissor(0,0,c.width,c.height)
  renderer.setScissorTest(true)
  renderer.toneMappingExposure=w.exposure*c.exposure
  try{
   if(c.optics)optics.render(sim,w,c,setup,draw,false,onMeasure)
   else draw(w,c.width,c.height)
   cc.drawImage(canvas,0,canvas.height-c.height,c.width,c.height,0,0,c.width,c.height)
  }finally{
   offscreenPicture=false
   renderer.setRenderTarget(null)
   renderer.setScissorTest(false)
   renderer.setViewport(0,0,canvas.width,canvas.height)
  }
 }
 const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x47ffde,toneMapped:false,transparent:true,opacity:.94}))
 line.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(60),3))
 line.frustumCulled=false;line.visible=false;scene.add(line)
 function show(sim,w,view,drone,prediction,preview=null){
  if(canvas.width!==W||canvas.height!==H)renderer.setSize(W,H,false)
  if(view!=='cabin'||w.rain<=.001)glass.release()
  if(preview&&view==='sensor'){
   const k=Math.min(W/preview.width,H/preview.height)
   const width=Math.floor(k*preview.width),height=Math.floor(k*preview.height)
   renderer.clear()
   renderer.setViewport(Math.floor((W-width)/2),Math.floor((H-height)/2),width,height)
   ego.visible=false
   if(preview.optics)optics.render(sim,w,preview,setup,draw,true)
   else{
    const c=preview,aspect=c.width/c.height
    setup(sim.ego,c.right,c.up,c.forward,c.yaw,c.pitch,c.roll,2*Math.atan(Math.tan(rad(c.fov)*.5)/aspect)*180/PI,aspect)
    renderer.toneMappingExposure=w.exposure*c.exposure
    draw(w,width,height)
   }
   renderer.setViewport(0,0,W,H)
   return
  }
  if(view==='film'&&street){
   // The picture of the phone, whole, with bars where the window has another shape.
   const k=Math.min(W/1920,H/1080),a=Math.floor(k*1920),b=Math.floor(k*1080);renderer.setScissorTest(false);renderer.clear();renderer.setViewport(Math.floor((W-a)/2),Math.floor((H-b)/2),a,b);ego.visible=false
   stage.eye(cam,sim,16/9);draw(w,a,b);if((w.real?.glass??true)&&sim.site.real.replay)stage.windscreen();renderer.setViewport(0,0,W,H);line.visible=false;return
  }
  ego.visible=view!=='front'&&view!=='film'
  if(view==='drone'&&sim.ego.parking){
   setup(sim.ego,drone.side,sim.ego.parking.y+drone.height+5.9,-drone.back*.36,drone.yaw??0,-Math.min(89,drone.tilt+61),0,drone.fov,W/H,'drone',true)
  }else if(view==='drone')setup(sim.ego,drone.side,drone.height,-drone.back,drone.yaw??0,-drone.tilt,0,drone.fov,W/H,'drone',true)
  else if(view==='cabin'){
   const [x,y,z,turn,pitch,fov]=driver.views?.[drone.cabinIndex??0]??[0,1.166,.149,0,-2.5,55]
   const road=(drone.cabinIndex??0)===0&&driver.views
   setup(sim.ego,x,y+clamp(drone.lift??8,-4,16)*.01,road?z-.192:z,turn,road?-13.4:pitch,0,road?63:fov,W/H,true)
  }
  else setup(sim.ego,0,1.46,1.25,0,-3,0,61,W/H,false,true)
  renderer.toneMappingExposure=w.exposure
  if(ego.visible)driver.refresh?.()
  if(view==='cabin')driver.rear(sim.ego,renderer,scene,world.wetUniforms,cam)
  const origin=prediction?.origin,path=prediction?.plan?.trajectory
  if(origin&&Array.isArray(path)&&path.length===20&&path.every(p=>Number.isFinite(p?.[0])&&Number.isFinite(p?.[1]))){
   const attr=line.geometry.attributes.position
   path.forEach(([x,y],i)=>attr.setXYZ(i,origin.x+(x-rearOffset(sim.ego))*sin(origin.h)-y*cos(origin.h),.12,origin.z-(x-rearOffset(sim.ego))*cos(origin.h)-y*sin(origin.h)))
   attr.needsUpdate=true;line.visible=true
  }
  if(view==='drone'&&sim.ego.parking){
   const hidden=[]
   // The view from above opens the ceiling, so the floors above must go with
   // everything that stands on them.
   for(const o of fleet.values())if(o.visible&&o.userData.deck>=sim.ego.parking.level){o.visible=false;hidden.push(o)}
   garage.cut(sim.ego,true)
   try{draw(w,W,H)}finally{
    garage.cut(sim.ego,false)
    renderer.shadowMap.needsUpdate=true
    for(const obj of hidden)obj.visible=true
   }
  }else draw(w,W,H)
  if(view==='cabin'&&!sim.ego.parking)glass.draw(cam,W,H,quality)
  if(screenLook.choice.preset!=='off')screenLook.draw(screenLook.choice,cam,W,H,optics.state.dark)
  line.visible=false
 }
 // Prepare programs and textures outside the integration clock. A tiny
 // four-way pass includes the reverse direction hidden from the driver.
 const warmed=new Set()
 function warm(sim,w,rig=[]){
  const withMaps=rig.some(c=>c.maps)
  const key=(withMaps?"maps/":"")+quality+'/'+sim.zone+'/'+(sim.ego.model||'concept')
  if(warmed.has(key))return
  for(const person of gaitPrimer)person.position.set(sim.ego.x,-.7,sim.ego.z)
  if(!warmed.size&&canEncodeJPEG){
   const tile=new OffscreenCanvas(32,16)
   tile.getContext('2d').fillRect(0,0,32,16)
   for(let i=0;i<3;i++)jpeg.capture(tile,.91).catch(()=>{})
  }
  update(sim,w)
  renderer.setViewport(0,0,64,32)
  renderer.setScissor(0,0,64,32);renderer.setScissorTest(true)
  ego.visible=false
  for(const yaw of [0,90,180,270]){
   world.primers.visible=yaw===0
   setup(sim.ego,0,1.52,0,yaw,0,0,66,2)
   draw(w,64,32)
   if(withMaps)raster(sim,{width:64,height:32,fov:108,right:0,up:1.52,forward:0,yaw,pitch:0,roll:0,optics:optics.supported}).catch(err=>console.warn(err.message))
   if(optics.supported){
    optics.render(sim,w,{name:'warm',width:64,height:32,exposure:1,auto:true,fov:108,right:0,up:1.52,forward:0,yaw,pitch:0,roll:0},setup,draw,true)
   }
  }
  world.primers.visible=false
  optics.resetPreview()
  renderer.setScissorTest(false)
  renderer.setViewport(0,0,canvas.width,canvas.height);ego.visible=true
  warmed.add(key)
 }
 return {curtain,set filmView(x){filmView=!!x},stage,screenLook,paintSensor:(sim,w,c,cc)=>drawSensor(sim,w,c,cc),actors,traffic,legacyRoots:legacy,prepareSite,get site(){return site},get gymHall(){return site?.hall},get driver(){return driver},fitSensors,raster,standins,releaseMaps:maps.release,mapBytes:maps.bytes,glossStats:gloss.stats,lightStats:lightField.stats,resize,update,show,sensor,captureRig,releaseRig:staging.clear,renderer,scene,cam,world,warm,resetOptics:optics.reset,resetPreview:optics.resetPreview,sensorIssue:optics.issue,get jpegRetries(){return jpeg.retries},opticsStats:optics.stats,prepareRig:optics.prepare,opticalSupport:optics.supported,draw,setup}
}


