// Semantic (class) and instance pictures, only when asked. Nothing is created, hooked or drawn until render() is called.
// Same idea as pixels.js: every visible mesh gets, for one extra pass, a material that writes a code instead of colour,
// into a non-multisampled RGBA8 target, so no pixel mixes two classes. Alpha-tested leaves keep their cut-out.
//   R = class id, G = rule index (or group index in debug mode), B,A = instance id high, low (actor id + 1, 65535 = ego car)
import * as T from 'three'
import {classify,actorClass,C,ruleNames} from './semantic-classes.js'
import {variant} from './catalog.js'

const glassName=/glass|window|windshield|windscreen|pane|lens|visor|lamp|light/
const skyName=/(^|[ _-])(sky|clouds?|sun|moon|stars?|aurora)([ _-]|$)|skydome|sky dome|atmosphere|precipitation|rain ?drops?|snow ?flakes?|lensflare|godray|spray|steam|haze/
// OpenDRIVE site ground: one mesh per chunk holds road, kerb, pavement and terrain, told apart per vertex by the
// attribute surf = [lane offset, lane half width, LAYER, kind] (net-world.js, site-materials.js LAYER).
const LAYER=['asphalt','concrete','slabs','paving','cobbles','gravel','dirt','mud','sand','rock','grass','racing','forest','granite','straw','brick']
function surfaceClass(layer,half,kind=0){
 const n=LAYER[layer]
 if(kind===8)return n==='asphalt'||n==='concrete'||n==='cobbles'?C.road:C.terrain // mixed course
 if(n==='asphalt'||n==='racing')return C.road
 if(n==='concrete'||n==='cobbles')return half>0?C.road:C.sidewalk
 if(n==='slabs'||n==='paving'||n==='granite'||n==='brick')return C.sidewalk
 return C.terrain
}
export function makeSemantic(view){
 const {renderer,scene,cam,setup}=view
 let cache=new WeakMap(),codeMat=new WeakMap();const made=new Set(),swap=[],hidden=[],touched=new Set()
 let target=null,groups=null
 const ruleIndex=Object.fromEntries(ruleNames.map((n,i)=>[n,i+1]).concat([['none',0],['actor',250],['ego',251],['v:paint',252],['v:decal',253],['v:wall',254],['v:ground',255]]))
 const box=new T.Box3(),inst=new T.Matrix4(),tmp=new T.Box3(),vec=new T.Vector3()
 // ---- descriptor of one mesh (cached for the life of the mesh)
 function describe(o,m){
  const names=[];for(let p=o;p&&p!==scene;p=p.parent)if(p.name)names.push(p.name)
  if(m.name)names.push(m.name)
  const t=m.map,im=t?.image,tex=t?(t.name||im?.currentSrc?.split('/').pop()||im?.src?.split('/').pop()||(im?.tagName==='CANVAS'?'canvas':'')):''
  const g=o.geometry
  g.boundingBox||g.computeBoundingBox()
  o.updateWorldMatrix(true,false)
  let size,y0,y1,ex,ez
  if(o.isInstancedMesh&&o.count){
   o.getMatrixAt(0,inst);inst.premultiply(o.matrixWorld)
   tmp.copy(g.boundingBox).applyMatrix4(inst);size=tmp.getSize(vec).toArray()
   box.makeEmpty();const step=Math.max(1,Math.floor(o.count/4000))
   for(let i=0;i<o.count;i+=step){o.getMatrixAt(i,inst);inst.premultiply(o.matrixWorld);tmp.copy(g.boundingBox).applyMatrix4(inst);box.union(tmp)}
  }else{box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);size=box.getSize(vec).toArray()}
  y0=box.min.y;y1=box.max.y;ex=box.max.x-box.min.x;ez=box.max.z-box.min.z
  let ori='M'
  const n=g.attributes.normal
  if(n){let s=0;const k=Math.min(n.count,300);for(let i=0;i<k;i++)s+=Math.abs(n.getY(Math.floor(i*n.count/k)));s/=k;ori=s>.8?'H':s<.25?'V':'M'}
  // the shape in the world decides first: a flat object is horizontal whatever its local axes are
  const flat=size[1]<.15*Math.hypot(size[0],size[2])&&size[1]<.6,thin=Math.min(size[0],size[2])<.12*size[1]&&size[1]>.5
  if(flat)ori='H';else if(thin&&ori==='M')ori='V'
  return {names:names.join(' ').toLowerCase(),tex:String(tex).toLowerCase(),col:m.color?m.color.getHex():0xffffff,ori,size,y0,y1,area:[ex,ez],
   transparent:!!m.transparent,alpha:!!m.alphaTest,instanced:!!o.isInstancedMesh,skinned:!!o.isSkinnedMesh,glass:glassName.test((m.name||'')+' '+(o.name||''))||m.type==='MeshPhysicalMaterial'&&m.transparent,
   big:Math.min(ex,ez,y1-y0)>2500||m.side===T.BackSide&&Math.max(ex,ez)>400}
 }
 function actorMap(sim){
  const map=new Map()
  const add=(a,fallback)=>{if(a?.id==null)return;const text=[a.kind,a.variant,a.model,a.appearance,fallback??variant(a.kind,a.id)].filter(Boolean).join(' ');map.set(a.id,text)}
  for(const list of [sim.cars,sim.people,sim.objects,sim.elevated,sim.kerb])for(const a of list??[])try{add(a)}catch{}
  for(const p of view.world?.parked??[])map.set(p.id,'car')
  return map
 }
 const info=(o,m,actors,garage)=>{
  let c=cache.get(o)
  if(c&&c.m===m&&c.actors===actors.size)return c
  const id=o.userData.rasterId
  let d,cls,rule
  d=describe(o,m);d.garage=garage
  if(id){
   const text=actors.get(id-1)
   const part=d.names+' '+d.tex
   cls=text?actorClass(text,part):/person|skin|hair|lod\d/.test(part)?C.person:C.car;rule='actor'
  }else if(o.userData.ego){cls=C.car;rule='ego'}
  else if(o.geometry.attributes.ink){cls=C.laneMarking;rule='v:paint'}
  else if(o.geometry.attributes.spot){cls=C.road;rule='v:decal'}
  else if(o.geometry.attributes.tint||o.geometry.attributes.room){cls=C.building;rule='v:wall'}
  else if(o.geometry.attributes.surf){
   const g=o.geometry
   if(!g.attributes.semClass){
    const a=g.attributes.surf,out=new Float32Array(a.count)
    for(let i=0;i<a.count;i++)out[i]=surfaceClass(Math.round(a.getZ(i)),a.getY(i),Math.round(a.getW(i)))
    g.setAttribute('semClass',new T.BufferAttribute(out,1));touched.add(g)
   }
   cls=C.road;rule='v:ground'
  }
  else({cls,rule}=classify(d))
  c={m,d,cls,rule,actors:actors.size,instance:id?id:0}
  cache.set(o,c);return c
 }
 function codeFor(src,custom,cls,rule,inst,vertex=false){
  const key=custom||src
  let v=codeMat.get(key);if(!v)codeMat.set(key,v=new Map())
  const code=cls+','+rule+','+inst+(vertex?'v':'')
  if(v.has(code))return v.get(code)
  const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:src.side,blending:T.NoBlending,
   alphaTest:src.alphaTest,map:src.alphaTest?src.map:null,alphaMap:src.alphaTest?src.alphaMap:null})
  const hook=custom?.onBeforeCompile,tag=custom?.customProgramCacheKey()||'static'
  d.customProgramCacheKey=()=>tag+(vertex?'-semv':'-sem')
  d.onBeforeCompile=(shader,context)=>{
   if(hook)hook.call(custom,shader,context)
   shader.uniforms.codeA={value:new T.Vector4(cls/255,rule/255,(inst>>8)/255,(inst&255)/255)}
   if(vertex){
    shader.vertexShader='attribute float semClass;\nflat varying float vSem;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSem=semClass;')
    shader.fragmentShader='flat varying float vSem;\nuniform vec4 codeA;\n'+shader.fragmentShader.replace('gl_FragColor = packDepthToRGBA( fragCoordZ );','gl_FragColor=vec4(floor(vSem+.5)/255.,codeA.g,codeA.b,codeA.a);')
   }else shader.fragmentShader='uniform vec4 codeA;\n'+shader.fragmentShader.replace('gl_FragColor = packDepthToRGBA( fragCoordZ );','gl_FragColor=codeA;')
  }
  v.set(code,d);made.add(d);return d
 }
 // ---- one picture. opts: {camera:'view'|c (rig camera), width,height, debug}
 async function render(sim,opts={}){
  const actors=actorMap(sim),dbg=!!opts.debug
  const rig=opts.camera&&opts.camera!=='view'?opts.camera:null
  const W=rig?rig.width:opts.width??renderer.domElement.width,H=rig?rig.height:opts.height??renderer.domElement.height
  if(!target)target=new T.WebGLRenderTarget(W,H,{depthBuffer:true,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
  if(target.width!==W||target.height!==H)target.setSize(W,H)
  const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),color=renderer.getClearColor(new T.Color()),shadows=renderer.shadowMap.needsUpdate
  const saved={aspect:cam.aspect,fov:cam.fov}
  if(rig){setup(sim.ego,rig.right,rig.up,rig.forward,rig.yaw,rig.pitch,rig.roll,2*Math.atan(Math.tan(Math.PI*rig.fov/360)/(W/H))*180/Math.PI,W/H)}
  else if(Math.abs(cam.aspect-W/H)>1e-6){cam.aspect=W/H;cam.updateProjectionMatrix()}
  const ego=view.driver?.car,egoWas=ego?.visible
  if(ego){ego.traverse(o=>{if(o.isMesh)o.userData.ego=true});if(rig)ego.visible=false}
  groups=dbg?new Map():null
  const skipped=[]
  let pending
  const background=scene.background
  try{
   scene.background=null
   scene.updateMatrixWorld(true)
   renderer.shadowMap.needsUpdate=false
   renderer.setClearColor(new T.Color().setRGB(C.sky/255,0,0,T.LinearSRGBColorSpace),1)
   scene.traverseVisible(o=>{
    if(o.isSprite||o.isLine||o.isPoints){hidden.push(o);o.visible=false;return}
    if(!o.isMesh)return
    const m=o.material
    if(Array.isArray(m)){hidden.push(o);o.visible=false;return}
    const c=info(o,m,actors,!!sim.garage)
    const actorPart=!!o.userData.rasterId||o.userData.ego
    // paint and decals of the second world are transparent layers, but they are surface: their cut-out is kept by the paint depth material
    const surface=c.rule==='v:paint'||c.rule==='v:decal'
    const draw=m.visible&&m.colorWrite&&(m.depthWrite||actorPart||surface)&&(!m.transparent||surface||actorPart&&c.d.glass||c.d.glass&&c.cls!==0&&!skyName.test(c.d.names)&&m.opacity>=.05)
    if(!draw||c.d.big||skyName.test(c.d.names)&&!actorPart){if(dbg)skipped.push({names:c.d.names.slice(-50),tex:c.d.tex,type:m.type,transparent:m.transparent,depthWrite:m.depthWrite,visible:m.visible,opacity:m.opacity,big:c.d.big,size:c.d.size.map(x=>+x.toFixed(1)),area:c.d.area.map(x=>+x.toFixed(0)),col:c.d.col.toString(16)});hidden.push(o);o.visible=false;return}
    swap.push(o,m)
    let rule=ruleIndex[c.rule]??0
    if(dbg){const k=c.rule+'|'+c.d.names.slice(-60)+'|'+c.d.tex+'|'+c.d.col.toString(16)+'|'+c.d.ori;let gi=groups.get(k);if(!gi)groups.set(k,gi={i:groups.size+1,k,cls:c.cls,rule:c.rule,d:c.d});rule=Math.min(255,gi.i)}
    o.material=codeFor(m,o.customDepthMaterial,o.userData.ego?C.car:c.cls,rule,o.userData.ego?65535:c.instance,c.rule==='v:ground')
   })
   renderer.setRenderTarget(target);target.viewport.set(0,0,W,H);target.scissor.set(0,0,W,H);target.scissorTest=true
   renderer.clear()
   renderer.render(scene,cam)
   const rgba=new Uint8Array(W*H*4)
   pending=renderer.readRenderTargetPixelsAsync(target,0,0,W,H,rgba).then(()=>rgba)
  }finally{
   scene.background=background
   renderer.setRenderTarget(old);renderer.setClearColor(color,alpha);renderer.shadowMap.needsUpdate=shadows
   for(let i=0;i<swap.length;i+=2)swap[i].material=swap[i+1]
   for(const o of hidden)o.visible=true
   swap.length=0;hidden.length=0
   if(ego&&rig)ego.visible=egoWas
   cam.aspect=saved.aspect;cam.fov=saved.fov;cam.updateProjectionMatrix()
  }
  const rgba=await pending
  // bottom row first in the read-back: flip. Pixels that nothing drew keep the clear colour = sky.
  const label=new Uint8Array(W*H),instance=new Uint16Array(W*H),ruleMap=new Uint8Array(W*H)
  for(let y=0;y<H;y++){
   const s=(H-1-y)*W*4,d=y*W
   for(let x=0;x<W;x++){const i=s+4*x;label[d+x]=rgba[i];ruleMap[d+x]=rgba[i+1];instance[d+x]=rgba[i+1]===0?0:(rgba[i+2]<<8)|rgba[i+3]}
  }
  const counts={};const names=new Map(ruleNames.map((n,i)=>[i+1,n]).concat([[0,'none'],[250,'actor'],[251,'ego'],[252,'v:paint'],[253,'v:decal'],[254,'v:wall'],[255,'v:ground']]))
  if(!dbg)for(let i=0;i<ruleMap.length;i++){const n=names.get(ruleMap[i])??'?';counts[n]=(counts[n]??0)+1}
  const guess=Object.entries(counts).filter(([k])=>k.startsWith('g:')).reduce((a,[,v])=>a+v,0)/label.length
  let none=0;for(let i=0;i<label.length;i++)if(label[i]===0)none++
  return {width:W,height:H,label,instance,rule:ruleMap,stats:{unlabelled:none/label.length,guessed:guess,byRule:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v/label.length]))},groups:dbg?[...groups.values()]:null,skipped:dbg?skipped:null}
 }
 function release(){target?.dispose();target=null;for(const g of touched)g.deleteAttribute('semClass');touched.clear();cache=new WeakMap();for(const d of made)d.dispose();made.clear();codeMat=new WeakMap()}
 return {render,release,describe,get allocated(){return !!target}}
}
