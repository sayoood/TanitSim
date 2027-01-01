import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {contact} from './models.js'
import {byKey,cars,classBoxes,fits,modelFor,finishes,finishOf} from './cars-catalog.js'
import {buildInterior,interiorMaterial,cabinOf} from './car-interior.js'
import {plateTexture,plateSize,plateRegion} from './car-plates.js'
const EV=new Set(['model3','eqe','etrongt'])
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {archLip} from './car-arch.js'
import {buildWheel,wheelSpec,wheelMaterial,wheelHouseGeometry} from './car-wheels.js'
export {finishOf}
// Photoreal garage: detailed car models (Objaverse, CC0/CC-BY) with named material classes, rebuilt here with
// clear-coated paint, glass you look through, structured lamps, spinnable wheels, damage and number plates.
const {PI,sin,cos}=Math
// Linear reflectances and shares of European registrations (same table as fleet.js) plus metal/rough per finish.
// finishes and finishOf live in cars-catalog.js (pure, testable in Node)
const h01c=n=>{const s=sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}
export const KIT={wheels:true,cabin:true,shadow:false,empty:false}
const hash=n=>{const s=sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}

// ---------- shared materials ----------
const lib=new Map()
const once=(k,f)=>{if(!lib.has(k))lib.set(k,f());return lib.get(k)}
const dirtGLSL={
 vertexHead:'varying vec3 vCarLoc;\n',
 vertexBody:'vCarLoc=position;\n',
 fragHead:'varying vec3 vCarLoc;\nfloat cr_h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\nfloat cr_n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(cr_h(i),cr_h(i+vec3(1,0,0)),f.x),mix(cr_h(i+vec3(0,1,0)),cr_h(i+vec3(1,1,0)),f.x),f.y),mix(mix(cr_h(i+vec3(0,0,1)),cr_h(i+vec3(1,0,1)),f.x),mix(cr_h(i+vec3(0,1,1)),cr_h(i+vec3(1,1,1)),f.x),f.y),f.z);}\n'
}
const dentHead='uniform vec4 uDentA[4];uniform vec4 uDentB[4];\nfloat dn_h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\nfloat dn_n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(dn_h(i),dn_h(i+vec3(1,0,0)),f.x),mix(dn_h(i+vec3(0,1,0)),dn_h(i+vec3(1,1,0)),f.x),f.y),mix(mix(dn_h(i+vec3(0,0,1)),dn_h(i+vec3(1,0,1)),f.x),mix(dn_h(i+vec3(0,1,1)),dn_h(i+vec3(1,1,1)),f.x),f.y),f.z);}\n'
// Crumple: smooth compact falloff times low-frequency noise (ridges), pulled slightly toward the centre; normals tilt with the slope.
const dentNormal=`
 for(int i=0;i<4;i++){float r=uDentA[i].w;if(r>0.){vec3 d=position-uDentA[i].xyz;float l=length(d);float q=l/r;if(q<1.){
  float f=1.-q*q;float df=-4.*q*f/r*uDentB[i].w;vec3 g=df*d/max(l,1e-4);float n=dn_n(position*9.+float(i)*7.)-.5;
  float s=clamp(-dot(uDentB[i].xyz,objectNormal)+.15,0.,1.);
  vec3 jit=vec3(dn_n(position*13.+3.),dn_n(position*13.+9.),dn_n(position*13.+17.))-.5;
  objectNormal=normalize(objectNormal+(g-objectNormal*dot(g,objectNormal))*s*1.4+jit*f*f*.9*s*min(uDentB[i].w*6.,1.));}}}
`
const dentPosition=`
 for(int i=0;i<4;i++){float r=uDentA[i].w;if(r>0.){vec3 d=position-uDentA[i].xyz;float l=length(d);float q=l/r;if(q<1.){
  float f=1.-q*q;f*=f;float n=dn_n(position*9.+float(i)*7.);float k=f*(.7+.6*n);
  transformed+=uDentB[i].xyz*uDentB[i].w*k;transformed-=d/max(l,1e-4)*uDentB[i].w*.14*f*n;}}}
`
function patch(m,{dirt=false,dents=null}={}){
 m.userData.patch={dirt,dents}
 m.customProgramCacheKey=()=>'car-'+(dirt?'d':'')+(dents?'x':'')
 m.onBeforeCompile=s=>{
  let v=s.vertexShader,f=s.fragmentShader
  if(dirt){
   v='varying vec3 vCarLoc;\n'+v.replace('#include <begin_vertex>','#include <begin_vertex>\nvCarLoc=position;')
   f=dirtGLSL.fragHead+f.replace('#include <color_fragment>',`#include <color_fragment>
    float cd=smoothstep(.55,.06,vCarLoc.y)*(.35+.65*cr_n(vCarLoc*vec3(14.,9.,14.)))+smoothstep(.2,0.,vCarLoc.y)*.4;
    float splash=smoothstep(.62,.12,cr_n(vCarLoc*vec3(30.,22.,30.)+4.))*smoothstep(.9,.1,vCarLoc.y)*.18;
    cd=clamp(cd*.34+splash,0.,.55);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.062,.05),cd);`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.88,cd*1.6);')
  }
  // Surroundings occlusion: what a car mirrors below the horizon is road and buildings, not bright sky.
  f=f.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
 { vec3 rW=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);float cro=mix(.16,1.,smoothstep(-.06,.34,rW.y));radiance*=cro;
#ifdef USE_CLEARCOAT
 clearcoatRadiance*=cro;
#endif
 }
#endif`)
  if(dents){
   s.uniforms.uDentA=dents.uDentA;s.uniforms.uDentB=dents.uDentB
   v=dentHead+v.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>'+dentNormal).replace('#include <begin_vertex>','#include <begin_vertex>'+dentPosition)
  }
  s.vertexShader=v;s.fragmentShader=f
 }
 return m
}
const nearestFinish=c=>{const l=v=>Math.log(v+.01),d=f=>(l(c.r)-l(f[1]))**2+(l(c.g)-l(f[2]))**2+(l(c.b)-l(f[3]))**2;return finishes.reduce((b,f,i)=>d(f)<d(finishes[b])?i:b,0)}
const rgb=(c,r,g,b)=>c.setRGB(r,g,b,T.LinearSRGBColorSpace)
function paintMat(finish,near,dents){
 const [,r,g,b,metal,rough]=finish
 const m=near?new T.MeshPhysicalMaterial({side:T.DoubleSide,metalness:metal,roughness:rough,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1})
  :new T.MeshStandardMaterial({side:T.DoubleSide,metalness:metal*.8,roughness:rough+.08,envMapIntensity:.95})
 rgb(m.color,r,g,b)
 return patch(m,{dirt:true,dents})
}
// Glass: tinted but not opaque; reflections stay at full strength (blend src=ONE, tint pre-multiplied by opacity).
function glassMat(opacity=.58,tint=0x0a1014,dents){
 const m=new T.MeshPhysicalMaterial({color:tint,roughness:.03,metalness:0,transparent:true,opacity,depthWrite:false,envMapIntensity:1.6,ior:1.52,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
 const p=patch(m,{dents})
 const base=m.onBeforeCompile
 m.onBeforeCompile=s=>{base(s);s.fragmentShader=s.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;','vec3 outgoingLight = totalDiffuse*diffuseColor.a + totalSpecular + totalEmissiveRadiance;')
  // the picture behind the glass already has its fog: the pane only adds its own share
  .replace('#include <fog_fragment>','gl_FragColor.rgb/=max(gl_FragColor.a,.001);\n#include <fog_fragment>\ngl_FragColor.rgb*=max(gl_FragColor.a,.001);')}
 m.customProgramCacheKey=()=>'carglass119'+(dents?'x':'')
 return p
}
const std=(o,dents)=>patch(new T.MeshStandardMaterial({side:T.DoubleSide,...o}),{dents})
function classMat(cls,lod,dents){
 const k=cls+lod+(dents?'x'+dents.id:'')
 if(lib.has(k))return lib.get(k)
 let m
 switch(cls){
  case'glass':m=lod>1?std({color:0x0a0f12,roughness:.05,metalness:.2,envMapIntensity:1.4},dents):glassMat(.42,0x0b1216,dents);break
  case'chrome':m=std({color:0xe6e8ea,roughness:.13,metalness:1,envMapIntensity:1.2},dents);break
  case'trim':m=std({color:0x0b0b0c,roughness:.55,metalness:0,envMapIntensity:.9},dents);break
  case'rubber':m=std({color:0x050505,roughness:.9,metalness:0,envMapIntensity:.5},dents);break
  case'rim':m=std({color:0x8e9296,roughness:.34,metalness:1,envMapIntensity:.85},dents);break
  case'livery':m=std({vertexColors:true,roughness:.4,metalness:.15,envMapIntensity:.9},dents);break
  case'interior':m=std({color:0x1b1b1e,roughness:.78,metalness:0,envMapIntensity:.45},dents);break
  case'lamp_front':m=lod>1?std({color:0x9aa2a6,roughness:.2,metalness:.2},dents):new T.MeshPhysicalMaterial({color:0xcfd6da,roughness:.06,metalness:0,transparent:true,opacity:.62,depthWrite:false,envMapIntensity:1.5,clearcoat:1,clearcoatRoughness:.02});break
  case'lamp_rear':m=lod>1?std({color:0x4a0705,roughness:.25},dents):new T.MeshPhysicalMaterial({color:0xa80f08,roughness:.07,metalness:0,transparent:true,opacity:.8,depthWrite:false,envMapIntensity:1.3,clearcoat:1,clearcoatRoughness:.03});break
  default:m=std({color:0x222222,roughness:.6},dents)
 }
 if(cls==='lamp_front')smokedRear(m,lod)
 m.name=cls;lib.set(k,m);return m
}
// Some scans file the clear cover of the rear light band with the headlamps. It
// looked like white plastic. In the rear half it is dark red glass.
function smokedRear(m,lod){
 const base=m.onBeforeCompile
 m.onBeforeCompile=(s,r)=>{base.call(m,s,r)
  s.vertexShader='varying float vLensZ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLensZ=position.z;')
  s.fragmentShader='varying float vLensZ;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nif(vLensZ>.6)diffuseColor=vec4(.20,.007,.005,max(diffuseColor.a,.80));')}
 m.customProgramCacheKey=()=>'car-lens'+lod
}
// Rear privacy tint: behind the B pillar (z > zp) the glass is much darker. One material per (zp, dents) pair.
const privs=new Map()
function privGlass(zp,dents){
 const k=zp.toFixed(2)+(dents?'x'+dents.id:'')
 if(!privs.has(k)){
  const m=glassMat(.42,0x0b1216,dents),base=m.onBeforeCompile,u={value:zp}
  m.onBeforeCompile=s=>{base(s);s.uniforms.uPrivZ=u
   s.vertexShader='varying float vPz;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPz=position.z;')
   s.fragmentShader='varying float vPz;uniform float uPrivZ;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a=mix(diffuseColor.a,.86,smoothstep(uPrivZ-.05,uPrivZ+.05,vPz));')}
  m.customProgramCacheKey=()=>'carglasspriv'+(dents?'x':'')
  privs.set(k,m)
 }
 return privs.get(k)
}
const paints=new Map()
function paintFor(finishIdx,lod,dents){
 const k=finishIdx+'|'+lod+(dents?'x'+dents.id:'')
 if(!paints.has(k))paints.set(k,paintMat(finishes[finishIdx],lod===0,dents))
 return paints.get(k)
}
// Lamp glow resources.
const glowTex=once('glow',()=>{
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d')
 const gr=g.createRadialGradient(64,64,.5,64,64,64)
 for(const [r,o] of [[0,1],[.07,.8],[.17,.42],[.4,.1],[.7,.03],[1,0]])gr.addColorStop(r,'rgba(255,255,255,'+o+')')
 g.fillStyle=gr;g.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t
})
const halo=(hex,op)=>once('halo'+hex+op,()=>new T.SpriteMaterial({map:glowTex,color:hex,opacity:op,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,transparent:true}))
// the halo of a lamp that shines to the front (-1) or to the rear (1): from beside or behind the lamp there is none
const beam=(hex,op,end)=>once('beam'+hex+op+end,()=>{const m=halo(hex,op).clone();m.onBeforeCompile=s=>{const a='vec2 alignedPosition =';if(!s.vertexShader.includes(a))throw Error('Sprite shader changed');s.vertexShader=s.vertexShader.replace(a,`scale*=smoothstep(.08,.45,dot(normalize(modelMatrix[2].xyz)*${end.toFixed(1)},normalize(cameraPosition-modelMatrix[3].xyz)));`+a)};m.customProgramCacheKey=()=>'beam'+end;return m})
const glowMat=(hex,op)=>once('glowmat'+hex+op,()=>new T.MeshBasicMaterial({color:hex,transparent:true,opacity:op,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}))
const solidGlow=(hex)=>once('solidglow'+hex,()=>new T.MeshBasicMaterial({color:hex,toneMapped:false}))
const brokenMat=once('broken',()=>new T.MeshStandardMaterial({color:0x2a2420,roughness:.55,metalness:.1,transparent:true,opacity:.92,side:T.DoubleSide}))

// ---------- loading ----------
const rexClass=/^(paint|glass|chrome|trim|rubber|rim|lamp_front|lamp_rear|interior|livery_?\d*)(\.\d+)?$/
function splitSides(geometry){
 // Lamp lens meshes hold both sides; split by x so each side can glow and break independently.
 const g=geometry.index?geometry.toNonIndexed():geometry,pos=g.attributes.position,n=pos.count/3,out=[[],[]]
 for(let i=0;i<n;i++)out[(pos.getX(i*3)+pos.getX(i*3+1)+pos.getX(i*3+2))<0?0:1].push(i)
 return out.map(list=>{
  const b=new T.BufferGeometry()
  for(const name of Object.keys(g.attributes)){
   const a=g.attributes[name],s=a.itemSize,arr=new a.array.constructor(list.length*3*s)
   list.forEach((t,j)=>{for(let k=0;k<3;k++)for(let c=0;c<s;c++)arr[(j*3+k)*s+c]=a.array[(t*3+k)*s+c]})
   b.setAttribute(name,new T.BufferAttribute(arr,s,a.normalized))
  }
  b.computeBoundingSphere();b.computeBoundingBox();return b
 })
}
// A model stored with its front to the back: turn it, and its head lamps become tail lamps
function turnRound(scene){
 const done=new Set();scene.traverse(o=>{if(!o.isMesh)return;if(!done.has(o.geometry)){done.add(o.geometry);o.geometry.rotateY(PI)}o.name=o.name.replace(/lamp_(front|rear)/,(_,q)=>'lamp_'+(q==='front'?'rear':'front'))})
}
function extract(scene){
 const d={near:{},wheels:{},far:{},livery:[],mid:{},midWheels:{},midLivery:[]}
 scene.updateMatrixWorld(true)
 scene.traverse(o=>{
  if(!o.isMesh)return
  let wn=null
  for(let p=o;p;p=p.parent)if(/^(mid)?wheel_(FL|FR|RL|RR|F|R)$/.test(p.name)){wn=p;break}
  const g=o.geometry
  if(wn){
   const isMid=wn.name[0]==='m',tag=wn.name.slice(isMid?9:6),set=isMid?d.midWheels:d.wheels
   const w=set[tag]??(set[tag]={parts:[],hub:new T.Vector3().setFromMatrixPosition(wn.matrixWorld)})
   w.parts.push({geometry:g,material:o.material});return
  }
  const nm=o.name.replace(/_\d+$/,'').replace(/\.\d+$/,'')
  if(/^mid_/.test(o.name)){const c=o.name.slice(4).replace(/_\d+$/,'');if(/^livery/.test(c))d.midLivery.push({geometry:g,material:o.material});else d.mid[c]={geometry:g,material:o.material}}
  else if(/^far_/.test(o.name)){d.far[o.name.slice(4).replace(/_\d+$/,'')]={geometry:g,material:o.material}}
  else if(/^livery/.test(nm))d.livery.push({geometry:g,material:o.material})
  else if(rexClass.test(nm))d.near[nm]={geometry:g,material:o.material}
 })
 if(d.near.lamp_front)d.lampF=splitSides(d.near.lamp_front.geometry)
 if(d.near.lamp_rear)d.lampR=splitSides(d.near.lamp_rear.geometry)
 return d
}
const matClass=n=>/rim/i.test(n)?'rim':/rubber|tire|tyre/i.test(n)?'rubber':/chrome/i.test(n)?'chrome':'trim'

// ---------- liveries: paint colour, side decals and a roof bar or taxi sign on any clean model ----------
const liveries={
 'police-de':{paint:[.62,.64,.66],bar:['#1c4fff','#1c4fff'],decal:'police-de'},
 'police-us':{paint:[.014,.014,.016],bar:['#ff1a14','#1c4fff'],decal:'police-us'},
 'taxi-eu':{paint:[.62,.52,.30],sign:true,decal:'taxi-eu'},
 'taxi-us':{paint:[.84,.5,.012],sign:true,decal:'taxi-us'},
 'ambulance':{paint:[.70,.70,.68],bar:['#1c4fff','#1c4fff'],decal:'ambulance'}
}
export const liveryKinds=Object.keys(liveries)
function decalTexture(kind){
 return once('decal'+kind,()=>{
  const cv=document.createElement('canvas');cv.width=1024;cv.height=256;const c=cv.getContext('2d')
  c.textAlign='center';c.textBaseline='middle'
  if(kind==='police-de'){
   c.fillStyle='#1a46c8';c.fillRect(0,150,1024,70);c.fillRect(0,36,1024,16)
   c.fillStyle='#f4f6fa';c.font='bold 62px Arial';c.fillText('POLIZEI',512,186)
  }else if(kind==='police-us'){
   c.fillStyle='#f1f2f4';c.beginPath();c.roundRect(60,10,904,236,26);c.fill()
   c.fillStyle='#14171c';c.font='bold 118px Arial';c.fillText('POLICE',512,110)
   c.font='bold 40px Arial';c.fillText('TO PROTECT AND TO SERVE',512,196)
  }else if(kind==='taxi-eu'){
   c.fillStyle='#14171c';c.font='bold 54px Arial';c.fillText('TAXI  030 202020',512,128)
  }else if(kind==='taxi-us'){
   c.fillStyle='#16181c';for(let i=0;i<32;i++){if(i%2===0){c.fillRect(i*32,150,32,32)}else c.fillRect(i*32,182,32,32)}
   c.font='bold 58px Arial';c.fillText('CITY CAB  212 555 0100',512,70)
  }else if(kind==='ambulance'){
   c.fillStyle='#d62a1c';c.fillRect(0,130,1024,36);c.fillStyle='#f0d21c';c.fillRect(0,166,1024,26)
   c.fillStyle='#c8201a';c.font='bold 74px Arial';c.fillText('AMBULANCE',512,64)
  }
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
 })
}
const signTexture=once('taxisign',()=>{
 const cv=document.createElement('canvas');cv.width=256;cv.height=96;const c=cv.getContext('2d')
 c.fillStyle='#f1ead2';c.fillRect(0,0,256,96);c.fillStyle='#16181c';c.font='bold 64px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('TAXI',128,52)
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;return t
})
const proxyGeo=once('proxyGeo',()=>({lower:new T.BoxGeometry(1,.5,1),cabin:new T.BoxGeometry(.9,.42,.5)}))

export function garage(loader){
 const gl=loader??new GLTFLoader()
 const cache=new Map()
 const stats={loaded:0,requested:0,cars:0,failed:0}
 let dentId=0
 function load(key){
  if(cache.has(key))return cache.get(key)
  stats.requested++
  const e=byKey[key]
  const p=gl.loadAsync('public/'+e.file).then(g=>{
   if(e.turned)turnRound(g.scene)
   const d=extract(g.scene)
   for(const o of Object.values(d.near))if(o.material?.map)o.material.map.anisotropy=8
   for(const o of d.livery)if(o.material?.map)o.material.map.anisotropy=8
   d.ready=true;stats.loaded++;return d
  }).catch(err=>{stats.failed++;console.warn('car '+key,err);return null})
  cache.set(key,p);return p
 }
 const preload=keys=>Promise.all((keys??cars.map(c=>c.key)).map(load))
 function vehicle(id=0,opts={}){
  const region=opts.region??'eu'
  let e=opts.key?byKey[opts.key]:modelFor(id,opts.classIndex??0,region)
  const root=new T.Group(),model=new T.Group()
  root.add(model)
  const box=opts.classIndex!=null&&fits(e,opts.classIndex)?classBoxes[opts.classIndex]:null
  const sc=box?box[2]/e.size[2]:1
  model.scale.setScalar(sc)
  const size=e.size.map(v=>v*sc)
  const u=root.userData
  u.box=box?[...box]:size;u.variant=e.key;u.finishId=id;u.region=region;u.entry=e
  const fin=finishOf(id);const finIdx=finishes.indexOf(fin)
  const st={lod:-1,finIdx,color:e.paint?new T.Color().setRGB(e.paint[0],e.paint[1],e.paint[2],T.LinearSRGBColorSpace):null,parked:!!opts.parked,dents:null,dentUniforms:null,crack:0,broken:new Set(),parts:[],wheelFine:[],wheelCoarse:[],wheels:{},data:null,distance:0,glassOverlay:null,tint:true}
  stats.cars++
  // proxy while the model loads: two boxes in the class colour
  const proxy=new T.Group()
  {
   const pm=paintFor(finIdx,2)
   const a=new T.Mesh(proxyGeo.lower,pm);a.scale.set(size[0]*.84,1,size[2]);a.position.y=.62
   const b=new T.Mesh(proxyGeo.cabin,pm);b.scale.set(size[0]*.8,size[1]*.6,size[2]*.55);b.position.set(0,.62+size[1]*.3+.12,size[2]*.06)
   proxy.add(a,b);for(const m of proxy.children)m.castShadow=true
  }
  model.add(proxy)
  const ao=contact(root,0,0,size[0]*1.8,size[2]*1.42);ao.castShadow=false
  // lamp groups, always present so the simulation can switch them before the asset arrives
  const running=new T.Group();running.name='running';running.visible=false;root.add(running)
  const brake=new T.Group();brake.name='brake';brake.visible=false;root.add(brake)
  const turns={'-1':new T.Group(),'1':new T.Group()}
  for(const s of[-1,1]){turns[s].visible=false;root.add(turns[s])}
  u.turns=turns
  for(const g of[running,brake,turns[-1],turns[1]])g.scale.setScalar(sc)
  const L=e.lamps,sx=v=>v*sc;u.spots={front:L.front.map(p=>p.map(sx)),rear:L.rear.map(p=>p.map(sx))}
  const plates=[]
  const ev=EV.has(e.key),reg=plateRegion(u.region,ev)
  const addPlate=(p,rear)=>{
   const [pw,ph]=plateSize[reg]??plateSize.eu
   const m=new T.Mesh(new T.PlaneGeometry(pw,ph),plateTexture(u.region,id,ev))
   // the catalogue points of a few scans lie inside the car or on the floor: keep the plate on the bumper skin
   const half=e.size[2]/2,pz=rear?(p[2]<half*.8?half-.01:p[2]):(p[2]>-half*.8?-half+.01:p[2]),py=Math.max(.40,Math.min(.85,p[1]))
   m.position.set(sx(p[0]),sx(py),sx(pz)+(rear?.012:-.012));if(!rear)m.rotation.y=PI
   m.castShadow=false;root.add(m);plates.push(m)
  }
  addPlate(e.plate.front,false);addPlate(e.plate.rear,true)
  function lampOverlays(){
   const D=st.data
   const mkGlow=(geo,mat,grp)=>{const m=new T.Mesh(geo,mat);m.castShadow=false;m.renderOrder=3;grp.add(m);return m}
   const sprites=(pts,hex,op,scale,grp,z)=>{for(const p of pts){const sp=new T.Sprite(beam(hex,op,z));sp.position.set(p[0],p[1],p[2]+z*.05);sp.scale.set(scale[0],scale[1],1);grp.add(sp)}}
   if(D.lampF)D.lampF.forEach((g,i)=>{const side=i?'FR':'FL';const m=mkGlow(g,glowMat(0xfff2d8,.78),running);m.userData.lamp=side})
   if(D.lampR){D.lampR.forEach((g,i)=>{const side=i?'RR':'RL';const m=mkGlow(g,glowMat(0xff1a0a,.34),running);m.userData.lamp=side;const b=mkGlow(g,glowMat(0xff2410,.82),brake);b.userData.lamp=side})}
   sprites(L.front,0xfff0d4,.55,[1.5,1.1],running,-1);sprites(L.rear,0xff1608,.4,[.9,.6],running,1);sprites(L.rear,0xff2a14,.55,[1.1,.8],brake,1)
   // indicator lenses (amber) with halo, one group per side
   for(const [p,rearTag] of[...(L.turn??[]).map((p,i)=>[p,i>1])]){
    const side=p[0]<0?-1:1,g=turns[side]
    const m=new T.Mesh(proxyGeo.turn??(proxyGeo.turn=new T.SphereGeometry(1,10,6)),solidGlow(0xffa520))
    m.scale.set(.06,.022,.03);m.position.set(p[0],p[1],p[2]+(rearTag?.01:-.01));m.castShadow=false;g.add(m)
    const sp=new T.Sprite(halo(0xff9a14,.9));sp.position.copy(m.position);sp.position.z+=rearTag?.05:-.05;sp.scale.set(.6,.45,1);g.add(sp)
   }
  }
  function applyMaterials(){
   const lod=st.lod,dn=st.dentUniforms
   for(const part of st.parts){
    const {mesh,cls}=part
    if(cls==='paint'||cls==='farpaint')mesh.material=st.color?paintOverride(lod,dn):paintFor(st.finIdx,lod,dn)
    else if(cls.startsWith('wheel:'))mesh.material=classMat(cls.slice(6),Math.min(lod,1),dn)
    else if(cls.startsWith('far'))mesh.material=classMat(cls.slice(3),2,dn)
    else if(cls.startsWith('livery'))mesh.material=liveryMat(mesh.userData.keep,lod,dn)
    else if(cls==='glass'&&st.privZ!=null&&lod===0)mesh.material=privGlass(st.privZ,dn)
    else mesh.material=mesh.userData.broken?brokenMat:classMat(cls,Math.min(lod,1),dn)
    mesh.userData.ownMaterial=!!dn
   }
  }
  const colorMats=new Map()
  function paintOverride(lod,dn){
   const k=st.color.getHex()+'|'+lod+(st.finish??'')+(dn?'x'+dn.id:''),[,,,,metal,rough]=finishes[st.finish]??[,,,,.5,.3]
   if(!colorMats.has(k)){
    const m=lod===0?new T.MeshPhysicalMaterial({side:T.DoubleSide,metalness:metal,roughness:rough,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1}):new T.MeshStandardMaterial({side:T.DoubleSide,metalness:metal*.8,roughness:rough+.08,envMapIntensity:.95})
    m.color.copy(st.color);patch(m,{dirt:true,dents:dn});colorMats.set(k,m)
   }
   return colorMats.get(k)
  }
  const liveryCache=new Map()
  function liveryMat(src,lod,dn){
   const k=src.uuid+'|'+(lod===0?1:0)+(dn?'x'+dn.id:'')
   if(!liveryCache.has(k)){
    const vc=!!src.vertexColors,m=lod===0?new T.MeshPhysicalMaterial({side:T.DoubleSide,map:src.map,color:src.color,vertexColors:vc,metalness:.1,roughness:.32,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1}):new T.MeshStandardMaterial({side:T.DoubleSide,map:src.map,color:src.color,vertexColors:vc,metalness:.05,roughness:.45})
    patch(m,{dirt:true,dents:dn});liveryCache.set(k,m)
   }
   return liveryCache.get(k)
  }
  // livery: paint, decals, roof gear
  const sirens=[]
  if(opts.livery&&liveries[opts.livery]){
   const lv=liveries[opts.livery],ex=e.side??size[0]*.46/sc
   st.color=new T.Color().setRGB(...lv.paint,T.LinearSRGBColorSpace);u.livery=opts.livery
   const fz=(e.wheels.FL?.hub??e.wheels.F?.hub??[0,0,-e.size[2]*.3])[2],rz=(e.wheels.RL?.hub??e.wheels.R?.hub??[0,0,e.size[2]*.3])[2]
   const z0=fz+.3,z1=rz-.15,span=z1-z0,roofY=e.roof?.[1]??e.size[1],hgt=Math.min(.42,roofY*.3)
   const dm=new T.MeshStandardMaterial({map:decalTexture(lv.decal),transparent:true,roughness:.4,metalness:0,envMapIntensity:.7,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,depthWrite:false})
   for(const side of[-1,1]){
    const d=new T.Mesh(new T.PlaneGeometry(span,hgt),dm)
    d.position.set(side*(ex+.006),roofY*.5,(z0+z1)/2);d.rotation.y=side*PI/2;d.castShadow=false;d.renderOrder=2;model.add(d)
   }
   if(lv.bar){
    const bw=Math.min(1.1,ex*1.05),g=new T.Group();g.position.set(0,roofY+.02,e.roof?.[2]??0)
    const base=new T.Mesh(new T.BoxGeometry(bw,.045,.26),new T.MeshStandardMaterial({color:0x101114,roughness:.5}));g.add(base)
    for(const [i,sd] of[-1,1].entries()){
     const lm=new T.MeshBasicMaterial({color:new T.Color(lv.bar[i]),toneMapped:false})
     const lens=new T.Mesh(new T.BoxGeometry(bw/2-.04,.075,.22),lm);lens.position.set(sd*bw/4,.058,0);lens.castShadow=false;g.add(lens)
     const sp=new T.Sprite(new T.SpriteMaterial({map:glowTex,color:new T.Color(lv.bar[i]),opacity:.9,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,transparent:true}));sp.position.set(sd*bw/4,.12,0);sp.scale.set(1.5,.9,1);sp.visible=false;g.add(sp)
     sirens.push({lm,sp,color:new T.Color(lv.bar[i]),phase:i})
    }
    for(const sr of sirens){sr.lm.color.copy(sr.color).multiplyScalar(.12)}
    model.add(g)
   }
   if(lv.sign){
    const mats=[0,1,2,3,4,5].map(i=>i<2||i>3?new T.MeshStandardMaterial({map:signTexture,roughness:.4,emissive:0x3a3320}):new T.MeshStandardMaterial({color:0xefe7cf,roughness:.5}))
    const sg=new T.Mesh(new T.BoxGeometry(.5,.14,.2),mats);sg.position.set(0,roofY+.08,e.roof?.[2]??0);sg.castShadow=true;model.add(sg)
    const sd=new T.Mesh(new T.PlaneGeometry(span*.55,hgt*.55),new T.MeshStandardMaterial({map:decalTexture(lv.decal),transparent:true,roughness:.4,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,depthWrite:false}))
    for(const side of[-1,1]){const d=sd.clone();d.position.set(side*(ex+.006),roofY*.42,(z0+z1)/2);d.rotation.y=side*PI/2;d.castShadow=false;model.add(d)}
   }
  }
  u.siren=(on=true,t=0)=>{
   for(const sr of sirens){
    const f=on?(Math.floor(t*6+sr.phase)%2===0?1:.08):0
    sr.lm.color.copy(sr.color).multiplyScalar(on?.15+f*6:.12);sr.sp.visible=on&&f>.5
   }
  }
  const near=new T.Group(),mid=new T.Group(),far=new T.Group();near.visible=false;mid.visible=false;far.visible=false
  model.add(near,mid,far)
  // 0.112 wheel kit: tyre, rim design, brake disc and caliper from car-wheels.js replace the scanned wheels of four-wheeled cars
  const kit=tag=>KIT.wheels&&/^(FL|FR|RL|RR)$/.test(tag)&&e.kind!=='scooter'&&e.kind!=='racecar'
  function fitKit(steer,spin,grp,tag,hub,lod){
   if(KIT.empty)return
   const left=hub.x<0,spec=wheelSpec(e,id,tag);spec.left=left
   // near level carries two detail steps: full below 12 m, coarse (the mid level geometry) beyond
   const steps=lod===0?[0,1]:[1]
   for(const step of steps){
    const {spin:sp,fixed}=buildWheel({...spec,lod:step})
    const flip=new T.Group(),flip2=new T.Group();flip.rotation.y=flip2.rotation.y=left?PI:0
    flip.add(sp);flip2.add(fixed);spin.add(flip);steer.add(flip2)
    sp.children[0].castShadow=KIT.shadow&&step===1
    if(lod===0)(step?st.wheelCoarse:st.wheelFine).push(flip,flip2)
    flip.visible=flip2.visible=step===1
   }
   const hg=wheelHouseGeometry(spec.R,spec.w);hg.rotateY(left?PI:0);hg.translate(hub.x,hub.y,hub.z)
   const lip=archLip(e.key,tag,hub,spec.R);if(lip){const lg=lip.toNonIndexed();for(const n of Object.keys(lg.attributes))if(n!=='position'&&n!=='normal')lg.deleteAttribute(n);(lips.get(grp.id)??lips.set(grp.id,{grp,list:[]}).get(grp.id)).list.push(lg)}
   const k=grp.id;(houses.get(k)??houses.set(k,{grp,list:[]}).get(k)).list.push(hg.index?hg.toNonIndexed():hg)
  }
  const houses=new Map(),lips=new Map()
  function build(D){
   st.data=D;model.remove(proxy)
   const add=(grp,geo,cls,cast,keep)=>{const m=new T.Mesh(geo,classMat('trim',2));m.castShadow=cast;m.receiveShadow=cls!=='glass'
    m.userData.keep=keep;grp.add(m);st.parts.push({mesh:m,cls});return m}
   // 0.112 cabin kit: dashboard, seats, door panels, headliner and a driver; scans with a rich interior of their own only get the driver
   const cab=KIT.cabin&&/^(car|van|pickup|suv)$/.test(e.kind)?(D.near.interior&&D.near.interior.geometry.index.count/3>=8000?'driver':'full'):null
   if(cab){
    const ig=buildInterior(e,id,{moving:!st.parked,kit:cab});if(ig){const im=new T.Mesh(ig,interiorMaterial());im.castShadow=false;im.receiveShadow=false;im.name='cabin';near.add(im)}
    if(h01c(id*1.9)<.3){const C=cabinOf(e);st.privZ=C.hipF+.25}
   }
   for(const [cls,o] of Object.entries(D.near)){
    if(cab==='full'&&cls==='interior')continue
    if(cls==='lamp_front'&&D.lampF){D.lampF.forEach(g=>add(near,g,cls,false));continue}
    if(cls==='lamp_rear'&&D.lampR){D.lampR.forEach(g=>add(near,g,cls,false));continue}
    add(near,o.geometry,cls,cls!=='glass'&&cls!=='interior'&&cls!=='lamp_front'&&cls!=='lamp_rear')
   }
   D.livery.forEach(o=>{add(near,o.geometry,'livery',true,o.material)})
   for(const [tag,w] of Object.entries(D.wheels)){
    const steer=new T.Group();steer.position.copy(w.hub);near.add(steer)
    const spin=new T.Group();steer.add(spin)
    if(kit(tag))fitKit(steer,spin,near,tag,w.hub,0)
    else for(const part of w.parts){const m=new T.Mesh(part.geometry,classMat('trim',1));m.castShadow=true;m.receiveShadow=false;m.userData.keep=part.material;spin.add(m);st.parts.push({mesh:m,cls:'wheel:'+matClass(part.material.name)})}
    st.wheels[tag]={steer,spin,r:e.wheels?.[tag]?.r??e.wheelRadius}
   }
   // middle level (25-35k tris): same classes, standard materials, own spinning wheels
   const hasMid=Object.keys(D.mid).length>0
   for(const [cls,o] of Object.entries(D.mid))add(mid,o.geometry,cls,cls!=='glass'&&cls!=='interior'&&cls!=='lamp_front'&&cls!=='lamp_rear')
   D.midLivery.forEach(o=>{add(mid,o.geometry,'livery',true,o.material)})
   st.midWheels={}
   for(const [tag,w] of Object.entries(D.midWheels)){
    const steer=new T.Group();steer.position.copy(w.hub);mid.add(steer)
    const spin=new T.Group();steer.add(spin)
    if(kit(tag))fitKit(steer,spin,mid,tag,w.hub,1)
    else for(const part of w.parts){const m=new T.Mesh(part.geometry,classMat('trim',1));m.castShadow=true;m.receiveShadow=false;m.userData.keep=part.material;spin.add(m);st.parts.push({mesh:m,cls:'wheel:'+matClass(part.material.name)})}
    st.midWheels[tag]={steer,spin}
   }
   for(const {grp,list} of houses.values()){for(const g of list)for(const n of Object.keys(g.attributes))if(n!=='position'&&n!=='normal')g.deleteAttribute(n);const m=new T.Mesh(mergeGeometries(list),wheelMaterial('house'));m.castShadow=false;grp.add(m)}
   houses.clear()
   for(const {grp,list} of lips.values()){const m=new T.Mesh(mergeGeometries(list),classMat('trim',1));m.castShadow=false;grp.add(m)}
   lips.clear()
   st.hasMid=hasMid
   for(const [cls,o] of Object.entries(D.far)){if(cls==='paint'&&o.geometry.attributes.color)add(far,o.geometry,'livery',true,o.material);else add(far,o.geometry,'far'+cls,cls!=='glass')}
   for(const g of [near,mid,far])g.traverse(o=>{if(o.isMesh&&!o.children.length)o.calm=true})   // only groups turn and steer (quick-scene.js)
   lampOverlays()
   u.lod(st.distance)
   if(st.dents)applyDents()
   if(st.crack>0)applyCrack()
   for(const w of st.pendingWheels?[st.pendingWheels]:[])u.wheels(...w)
  }
  load(e.key).then(D=>{if(D)build(D)})
  // ----- contract -----
  u.wheels=(roll=0,steer=0)=>{
   st.pendingWheels=[roll,steer]
   for(const set of[st.wheels,st.midWheels??{}])for(const [tag,w] of Object.entries(set)){
    w.spin.rotation.x=-roll
    if(tag[0]==='F')w.steer.rotation.y=-steer
   }
  }
  /** own: with the finish of the nearest paint of the list (plain white is not metallic), else half metallic. */
  u.paint=(color,own=false)=>{
   st.finish=color!=null&&own?nearestFinish(new T.Color(color)):null
   if(color==null){st.color=null}else{st.color=color.isColor?color.clone():new T.Color(color)}
   applyMaterials()
  }
  u.lod=(distance)=>{
   st.distance=distance
   const lod=distance<22?0:distance<60?1:2
   if(!st.data)return lod
   const fine=distance<7
   if(fine!==st.fine){st.fine=fine;for(const g of st.wheelFine)g.visible=fine;for(const g of st.wheelCoarse)g.visible=!fine}
   if(lod!==st.lod){
    st.lod=lod
    near.visible=lod===0||(lod===1&&!st.hasMid);mid.visible=lod===1&&st.hasMid;far.visible=lod===2
    for(const m of plates)m.visible=lod<2
    ao.visible=lod<2||true
    applyMaterials()
   }
   return lod
  }
  // ----- damage -----
  function dentState(){
   if(!st.dentUniforms){
    st.dentUniforms={id:++dentId,uDentA:{value:[0,1,2,3].map(()=>new T.Vector4())},uDentB:{value:[0,1,2,3].map(()=>new T.Vector4())}}
    // Shadow and depth passes need the same vertex hook.
   }
   return st.dentUniforms
  }
  function applyDents(){
   const D=dentState(),list=(st.dents??[]).slice(0,4)
   for(let i=0;i<4;i++){
    const d=list[i]
    if(d){
     const p=d.p??d.position,n=d.dir??d.direction??[0,0,1],len=Math.hypot(n[0],n[1],n[2])||1
     D.uDentA.value[i].set(p[0]/sc,p[1]/sc,p[2]/sc,(d.radius??.4)/sc)
     D.uDentB.value[i].set(n[0]/len,n[1]/len,n[2]/len,(d.depth??.1)/sc)
    }else D.uDentA.value[i].set(0,0,0,0)
   }
   applyMaterials()
   for(const part of st.parts){
    const mesh=part.mesh
    if(part.cls.startsWith('wheel'))continue
    if(!mesh.customDepthMaterial){
     const dm=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
     dm.onBeforeCompile=s=>{s.uniforms.uDentA=D.uDentA;s.uniforms.uDentB=D.uDentB;s.vertexShader=dentHead+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+dentPosition)}
     dm.customProgramCacheKey=()=>'cardepth'
     mesh.customDepthMaterial=dm
    }
   }
  }
  Object.defineProperty(u,'dents',{get:()=>st.dents,set:v=>{st.dents=v&&v.length?v:null;if(st.data)applyDents();else if(st.dents)dentState()},enumerable:true})
  u.setDents=v=>{u.dents=v}
  // Cracked glass: a polar spider-web overlay in the window's local space around the impact point.
  function applyCrack(){
   const D=st.data
   if(st.glassOverlay){for(const m of st.glassOverlay)m.parent?.remove(m);st.glassOverlay=null}
   if(!D.near.glass||st.crack<=0)return
   const c=st.crackAt??[0,e.size[1]*.8,-e.size[2]*.15]
   const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    uniforms:{uC:{value:new T.Vector3(c[0]/sc,c[1]/sc,c[2]/sc)},uK:{value:st.crack},...(st.dentUniforms?{uDentA:st.dentUniforms.uDentA,uDentB:st.dentUniforms.uDentB}:{uDentA:{value:[0,1,2,3].map(()=>new T.Vector4())},uDentB:{value:[0,1,2,3].map(()=>new T.Vector4())}})},
    vertexShader:dentHead+`varying vec3 vP;void main(){vec3 transformed=position;${dentPosition}vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);}`,
    fragmentShader:`varying vec3 vP;uniform vec3 uC;uniform float uK;
     float h(float n){return fract(sin(n*127.1)*43758.5);}
     void main(){vec3 v=vP-uC;float r=length(v);float R=.25+uK*1.2;if(r>R)discard;
      float a=atan(v.x,v.y+v.z*.35);float rad=0.;
      for(int i=0;i<9;i++){float ang=(float(i)+h(float(i)))*0.6981-3.14159;float da=abs(sin((a-ang)*.5));rad=max(rad,smoothstep(.014+r*.05,0.,da)*(1.-smoothstep(.25,1.,r/R*(.5+h(float(i)+3.)))));}
      float ring=0.;for(int j=1;j<5;j++){float rr=float(j)*R*.2*(.8+.4*h(float(j)));ring=max(ring,smoothstep(.006,0.,abs(r-rr))*smoothstep(.6,.2,r/R)*(.3+.7*h(float(j)+9.)));}
      float c=clamp(rad+ring*.7,0.,1.)*(1.-smoothstep(.4,1.,r/R))*(.5+.5*uK);
      gl_FragColor=vec4(vec3(.82,.88,.92)*c*.9,c);}`})
   st.glassOverlay=[]
   for(const part of st.parts){
    if(part.cls!=='glass')continue
    const m=new T.Mesh(part.mesh.geometry,mat);m.renderOrder=4;m.castShadow=false;part.mesh.parent.add(m);st.glassOverlay.push(m)
   }
  }
  u.crack=(level=1,at)=>{st.crack=Math.max(0,Math.min(1,level));if(at)st.crackAt=at;if(st.data)applyCrack()}
  u.breakLamp=(which=true)=>{
   const sides=which===true?['FL','FR','RL','RR']:Array.isArray(which)?which:[which]
   for(const s of sides)st.broken.add(s)
   if(!st.data)return
   for(const grp of[running,brake])grp.traverse(o=>{if(o.userData.lamp&&st.broken.has(o.userData.lamp))o.visible=false})
   for(const part of st.parts){
    if(part.cls!=='lamp_front'&&part.cls!=='lamp_rear')continue
    const side=(part.cls==='lamp_front'?'F':'R')+(part.mesh.geometry.boundingBox.getCenter(new T.Vector3()).x<0?'L':'R')
    if(st.broken.has(side)){part.mesh.userData.broken=true;part.mesh.material=brokenMat}
   }
   for(const [tag,pts] of[['F',L.front],['R',L.rear]])for(const p of pts)if(st.broken.has(tag+(p[0]<0?'L':'R')))for(const m of[running,brake])m.children.forEach(c=>{if(c.isSprite&&Math.abs(c.position.x-p[0])<.02)c.visible=false})
  }
  u.stats=()=>({near:e.nearTris,mid:e.midTris,far:e.farTris,lod:st.lod,loaded:!!st.data})
  u.ready=()=>load(e.key).then(()=>true)
  return root
 }
 return {vehicle,preload,stats,load}
}
