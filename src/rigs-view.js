// Draws the articulated lorries of heavies.js: the scanned tractor of the garage and one of five trailers made by tools/rigs120.py.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {contact} from './models.js'
import {RIG} from './heavies.js'
const AXLES=[6.39,7.70,9.01],RADIUS=.525,up=new T.Vector3(1,1,1)
export function rigKit(garage){
 const files=new Map(),loader=new GLTFLoader(),mats={},prints=new Map();let sheet=null
 const std=o=>new T.MeshStandardMaterial({vertexColors:true,...o})
 const body=mats.body=std({roughness:.62,metalness:0}),alu=mats.alu=std({roughness:.36,metalness:.82,color:0xffffff})
 const print=firm=>{
  if(prints.has(firm))return prints.get(firm)
  sheet??=new T.TextureLoader().load('public/trailer-prints.jpg',t=>{for(const m of prints.values()){m.map.image=t.image;m.map.needsUpdate=true}})
  const t=sheet.clone();t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.repeat.set(.998,-(1/6-.002));t.offset.set(.001,(6-firm)/6-.001)
  // The files count v from the top.
  // The curtain is coated cloth: white looks like .7, not like 1.
  const m=std({map:t,roughness:.52,metalness:0,color:new T.Color(.80,.80,.80)});prints.set(firm,m);return m
 }
 const paint=(c,k=c.join())=>mats[k]??=std({roughness:.50,metalness:0,color:new T.Color().setRGB(c[0]/.8,c[1]/.8,c[2]/.8,T.LinearSRGBColorSpace)})
 function load(kind){
  if(!files.has(kind))files.set(kind,loader.loadAsync('public/trailer-'+kind+'.glb').then(g=>{
   const parts={near:{},mid:{},far:{}};g.scene.updateMatrixWorld(true)
   g.scene.traverse(o=>{if(!o.isMesh)return;const [level,...rest]=o.name.split('_');const c=o.geometry.attributes.color;if(c)o.geometry.setAttribute('color',c);(parts[level]??={})[rest.join('_').replace(/\d+$/,'')]=o.geometry})
   return parts
  }))
  return files.get(kind)
 }
 // Lamps of the trailer: the colour of a glass says what it does, its side which indicator it is.
 function lamps(){
  const m=new T.MeshBasicMaterial({vertexColors:true}),state={value:new T.Vector4()};m.userData.state=state;m.userData.lidar='lamp'
  m.onBeforeCompile=s=>{s.uniforms.lampState=state;s.vertexShader='varying float lampX;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlampX=position.x;');s.fragmentShader='varying float lampX;uniform vec4 lampState;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   {bool amber=vColor.g>.15&&vColor.b<.1,red=vColor.r>.5&&vColor.g<.15;float on=red?max(lampState.x*.55,lampState.y*2.6):amber?max(lampState.x*.35,(lampX<0.?lampState.z:lampState.w)*3.):lampState.x*.02;diffuseColor.rgb*=.10+on;}`)}
  m.customProgramCacheKey=()=>'trailer-lamp';return m
 }
 function make(a,region){
  const root=new T.Group(),u=root.userData,rig=a.rig,tug=garage.vehicle(a.id,{key:'scaniaR',region}),bed=new T.Group(),lamp=lamps(),group=n=>{const g=new T.Group();g.name=n;g.visible=false;root.add(g);return g}
  // Switches for the program that sets the lights of all vehicles. pose() hands them on to tractor and trailer.
  const sw={brake:group('brake'),running:group('running'),'-1':group('left'),'1':group('right')};u.turns={'-1':sw[-1],'1':sw[1]}
  tug.userData.paint?.(new T.Color().setRGB(...rig.cab,T.LinearSRGBColorSpace))
  tug.matrixAutoUpdate=bed.matrixAutoUpdate=false;root.add(tug,bed);u.garage=true;u.rig=true;u.box=[RIG.w,RIG.h,RIG.l]
  const shade=contact(bed,0,5.4,4.4,16.5);shade.castShadow=false
  const levels={},axles=[],turn=[];let level='';u.loads=0
  const ready=Promise.all([tug.userData.ready(),load(rig.kind).then(parts=>{
   for(const name of ['near','mid','far']){
    const g=levels[name]=new T.Group();g.visible=false;bed.add(g)
    for(const [k,geo] of Object.entries(parts[name])){
     const axle=k.startsWith('axle_'),mat=k.replace('axle_',''),m=mat==='body'?body:mat==='alu'?alu:mat==='skin'?print(rig.firm??0):mat==='paint'?paint(rig.box??[.3,.3,.3]):lamp
     for(const z of axle?AXLES:[0]){const o=new T.Mesh(geo,m);if(axle){o.position.set(0,RADIUS,z);turn.push(o)}o.castShadow=name!=='far'||!axle;o.receiveShadow=true;g.add(o)}
    }
   }
   u.loads++;level=''
  })])
  u.ready=()=>ready;u.stats=()=>({loaded:u.loads*1e6+garage.stats.loaded});u.siren=()=>{}
  const inv=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ'),p=new T.Vector3()
  const put=(o,s)=>{e.set(s.pitch??0,-s.h,0);o.matrix.compose(p.set(s.x,s.y,s.z),q.setFromEuler(e),up).premultiply(inv);o.matrixWorldNeedsUpdate=true}
  u.pose=(a,distance)=>{
   root.updateMatrix();inv.copy(root.matrix).invert();if(a.tug){put(tug,a.tug);put(bed,a.bed)}
   const next=distance<48?'near':distance<150?'mid':'far';if(next!==level&&levels[next]){for(const k in levels)levels[k].visible=k===next;level=next}
   const l=tug.userData.lod(distance),spin=-((a.dist??a.roll?.[0]??0)/RADIUS);if(distance<90){tug.userData.wheels?.((a.dist??0)/.475,0);for(const o of turn)o.rotation.x=spin}
   const on=n=>sw[n].visible,find=tug.userData.lampGroups??={brake:tug.getObjectByName('brake'),running:tug.getObjectByName('running')}
   if(find.brake)find.brake.visible=on('brake');if(find.running)find.running.visible=on('running');for(const d of [-1,1])if(tug.userData.turns)tug.userData.turns[d].visible=on(d)
   lamp.userData.state.value.set(+on('running'),+on('brake'),+on(-1),+on(1));return l+level
  }
  return root
 }
 return {make,load}
}
