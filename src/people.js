// Photographic people: skinned Rocketbox avatars (public/person-*.glb) driven by shared mocap clips
// (public/people-motion-*.glb, metadata in people-clips.js) through the deterministic model in gaits.js.
//   const c=crowd(); const p=c.person(id,appearance)  // at once; avatar and clips stream in lazily
//   p.userData.step(actor,footHeight)                 // pose from the actor state only
//   p.userData.lod(distance)                          // 0 near, 1 far
// Local axes: looks along -Z, origin at the feet, metres. footHeight is a number or a function (actor)=>y, added to the rig.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {contact} from './models.js'
import {bones as BONES,clips as META} from './people-clips.js'
import {plan,bodyFor,HIP} from './gaits.js'
import {cast,byKey,castFor} from './people-cast.js'
export {cast,castFor}
const NB=BONES.length,idx=Object.fromEntries(BONES.map((b,i)=>[b,i]))
const MASKS={
 arms:BONES.filter(b=>/^(clav|arm|fore|hand|thumb|idx|fing)/.test(b)),
 armR:BONES.filter(b=>/^(clav|arm|fore|hand|thumb|idx|fing)R$/.test(b)),
 armL:BONES.filter(b=>/^(clav|arm|fore|hand|thumb|idx|fing)L$/.test(b))
}
const maskIdx=Object.fromEntries(Object.entries(MASKS).map(([k,v])=>[k,v.map(b=>idx[b])]))
const MOTION=['public/people-motion-loco.glb','public/people-motion-pose0.glb','public/people-motion-pose1.glb']
const _q=new T.Quaternion(),_r=new T.Quaternion(),_v=new T.Vector3()
// ---- clip library: Float32Array [frame][bone][xyzw] per clip + pelvis position per frame
function parseMotion(gltf,into){
 for(const a of gltf.animations){
  const tr=Object.fromEntries(a.tracks.map(t=>[t.name,t.values])),n=tr['pelvis.quaternion'].length/4,q=new Float32Array(n*NB*4)
  for(let b=0;b<NB;b++){const v=tr[BONES[b]+'.quaternion'];for(let f=0;f<n;f++)for(let k=0;k<4;k++)q[(f*NB+b)*4+k]=v[f*4+k]}
  into[a.name]={q,p:tr['pelvis.position'],n,meta:META[a.name]}
 }
}
function sample(clip,time,out,pos){
 const m=clip.meta,f=time*m.fps,n=clip.n
 let i0=Math.floor(f),w=f-i0,i1=i0+1
 if(m.loop){i0=((i0%n)+n)%n;i1=i1%n}else{i0=Math.min(Math.max(i0,0),n-1);i1=Math.min(i1,n-1)}
 const q=clip.q,a=i0*NB*4,b=i1*NB*4
 for(let j=0;j<NB*4;j+=4){
  const d=q[a+j]*q[b+j]+q[a+j+1]*q[b+j+1]+q[a+j+2]*q[b+j+2]+q[a+j+3]*q[b+j+3],s=d<0?-w:w,u=1-w
  out[j]=q[a+j]*u+q[b+j]*s;out[j+1]=q[a+j+1]*u+q[b+j+1]*s;out[j+2]=q[a+j+2]*u+q[b+j+2]*s;out[j+3]=q[a+j+3]*u+q[b+j+3]*s
 }
 const p=clip.p;pos[0]=p[i0*3]*(1-w)+p[i1*3]*w;pos[1]=p[i0*3+1]*(1-w)+p[i1*3+1]*w;pos[2]=p[i0*3+2]*(1-w)+p[i1*3+2]*w
}
// Euro NCAP test dummy look from the avatar geometry: no photo texture, regions by height in the rest pose.
const _dm=new Map()
function dummyMaterial(src,hair,height){
 if(hair)return src
 if(!_dm.has(src)){
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:0})
  m.onBeforeCompile=sh=>{
   sh.vertexShader='varying vec3 vRest;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vRest=position;')
   sh.fragmentShader='varying vec3 vRest;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
    float k=1.8/${height.toFixed(4)};float y=vRest.y*k,ax=abs(vRest.x)*k;
    vec3 navy=vec3(.012,.026,.085),black=vec3(.012),grey=vec3(.30,.28,.26);
    vec3 c=black;
    if(y>.85)c=navy;
    if(y>1.5)c=grey;
    if(ax>.56&&y>1.0)c=grey;
    if(y<.07)c=black;
    diffuseColor.rgb=c;`)
  }
  m.customProgramCacheKey=()=>'dummy111'+height.toFixed(3)
  _dm.set(src,m)
 }
 return _dm.get(src)
}
// Skin: the right half of the atlas is the head. Soft wrap light with a red-orange terminator (subsurface look) on the head,
// tinted by the skin colour. Everything else keeps the standard model.
export function skinPatch(sh){
 const chunk=T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',
  `vec3 irradiance = dotNL * directLight.color;
  float wrapN=saturate((dot(geometryNormal,directLight.direction)+.26)/1.26);
  reflectedLight.directDiffuse+=gSkin*(wrapN-dotNL)*directLight.color*vec3(1.,.42,.26)*material.diffuseColor*RECIPROCAL_PI;`)
 sh.fragmentShader=sh.fragmentShader.replace('#include <lights_physical_pars_fragment>','float gSkin=0.;\n'+chunk).replace('#include <map_fragment>','#include <map_fragment>\n gSkin=step(.5,vMapUv.x);')
}
export function skinShade(m){
 const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>key+'-skin112'
 m.onBeforeCompile=(sh,r)=>{prior.call(m,sh,r);skinPatch(sh)}
}
export function crowd(loader=new GLTFLoader()){
 const avatars=new Map(),clips={},stats={instances:0,avatars:0,motionReady:false,posed:0,tris:0}
 let motion=null
 const loadMotion=()=>motion??=Promise.all(MOTION.map(u=>loader.loadAsync(u).then(g=>parseMotion(g,clips)))).then(()=>{stats.motionReady=true})
 function ready(key){
  if(!avatars.has(key))avatars.set(key,Promise.all([loader.loadAsync('public/person-'+key+'.glb'),loadMotion()]).then(([g])=>{
   const t=prepare(g,key);stats.avatars++;return t
  }))
  return avatars.get(key)
 }
 function prepare(g,key){
  const bonesByName={},meshes=[]
  g.scene.updateMatrixWorld(true)
  g.scene.traverse(o=>{if(o.isBone)bonesByName[o.name]=o;if(o.isSkinnedMesh)meshes.push(o)})
  const sk=meshes[0].skeleton,root=bonesByName.pelvis
  const rest=BONES.map(b=>bonesByName[b].quaternion.clone()),hip=root.position.y
  // axes of the head for look-at: the rest orientation of the bone in the rig
  const axis=name=>{const w=new T.Quaternion();bonesByName[name].getWorldQuaternion(w).invert();return {y:new T.Vector3(0,1,0).applyQuaternion(w),x:new T.Vector3(1,0,0).applyQuaternion(w)}}
  const lods=meshes.map(m=>{
   const mat=m.material,hair=/hair$/.test(m.name)
   mat.roughness=1;mat.metalness=0;mat.metalnessMap=null
   if(hair){mat.alphaTest=.4;mat.alphaToCoverage=true;mat.transparent=false;mat.depthWrite=true;mat.side=T.DoubleSide;mat.blending=T.NormalBlending}
   else if(!mat.userData.skin112){mat.userData.skin112=1;skinShade(mat)}
   if(mat.map)mat.map.anisotropy=8
   m.geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.5)
   return {geometry:m.geometry,material:mat,lod:+m.name.slice(3,4),hair,bind:m.bindMatrix.clone(),name:m.name}
  })
  const skin=lods.find(l=>l.lod===0&&!l.hair),height=(()=>{skin.geometry.computeBoundingBox();return skin.geometry.boundingBox.max.y})()
  stats.tris=Math.max(stats.tris,(skin.geometry.index?.count??skin.geometry.attributes.position.count)/3)
  const parent=BONES.map(b=>{const p=bonesByName[b].parent;return p&&p.isBone?idx[p.name]:-1})
  const restWQ=BONES.map(b=>bonesByName[b].getWorldQuaternion(new T.Quaternion())),restWP=BONES.map(b=>bonesByName[b].getWorldPosition(new T.Vector3()))
  return {key,bonesByName,root,rest,hip,height,sk,lods,parent,restWQ,restWP,axes:{head:axis('head'),neck:axis('neck'),spine1:axis('spine1')},entry:byKey.get(key)}
 }
 function build(tpl,group,rig,opts){
  const root=tpl.root.clone(true),bones=[];root.traverse(o=>{if(o.isBone)bones.push(o)})
  const byName=Object.fromEntries(bones.map(b=>[b.name,b])),list=BONES.map(b=>byName[b])
  const skeleton=new T.Skeleton(tpl.sk.bones.map(b=>byName[b.name]),tpl.sk.boneInverses)
  const parts=tpl.lods.map(l=>{
   const m=new T.SkinnedMesh(l.geometry,l.material);m.name=l.name
   if(opts.dummy){m.material=dummyMaterial(l.material,l.hair,tpl.height);if(l.hair)m.visible=false}
   m.castShadow=!l.hair;m.receiveShadow=true;m.userData.hair=l.hair;m.userData.lod=l.lod;m.userData.person=true
   m.bind(skeleton,l.bind);m.frustumCulled=true;rig.add(m);return m
  })
  const holder=new T.Group();holder.add(root);rig.add(holder)
  return {root,list,parts,skeleton,hair:null}
 }
 function person(id,appearance,opts={}){
  const entry=typeof appearance==='string'?byKey.get(appearance):appearance&&appearance.key?appearance:castFor(id,0,'eu')
  const key=entry?.key??'male-adult-05',group=new T.Group(),rig=new T.Group()
  group.add(rig);group.name='person-'+key;group.visible=true
  const sex=entry?.sex??'m',style=entry?.style??'neutral'
  const shade=contact(group,0,0,.95,.95);shade.material=shade.material.clone();shade.material.opacity=.4
  // one mesh: the body patch plus a small dark blob under each foot (positions follow the foot bones, fade when the foot lifts)
  const pg=new T.BufferGeometry(),pp=new Float32Array(36),pu=new Float32Array(24),pi=[]
  for(let q=0;q<3;q++){const o=q*4;pi.push(o,o+1,o+2,o,o+2,o+3);pu.set([0,0,1,0,1,1,0,1],q*8)}
  pg.setAttribute('position',new T.BufferAttribute(pp,3));pg.setAttribute('uv',new T.BufferAttribute(pu,2));pg.setIndex(pi)
  pg.setAttribute('normal',new T.BufferAttribute(new Float32Array(36).map((_,i)=>i%3===1?1:0),3))
  const quad=(q,x,z,hw,hd)=>{const o=q*12,c=[[x-hw,z+hd],[x+hw,z+hd],[x+hw,z-hd],[x-hw,z-hd]];for(let k=0;k<4;k++){pp[o+k*3]=c[k][0];pp[o+k*3+1]=0;pp[o+k*3+2]=c[k][1]}}
  quad(0,0,0,.475,.475);quad(1,0,0,0,0);quad(2,0,0,0,0)
  shade.geometry.dispose();shade.geometry=pg;shade.rotation.x=0;shade.frustumCulled=false
  const _fp=new T.Vector3(),_tp=new T.Vector3()
  const blobs=()=>{
   for(let q=0;q<2;q++){
    const f=inst.list[idx[q?'footR':'footL']],t=inst.list[idx[q?'toeR':'toeL']]
    f.updateWorldMatrix(true,false);t.updateWorldMatrix(true,false)
    f.getWorldPosition(_fp);t.getWorldPosition(_tp);rig.worldToLocal(_fp);rig.worldToLocal(_tp)
    const h=Math.max(0,(_fp.y+_tp.y)/2-.04),k=Math.max(0,Math.min(1,1-(h-.05)/.16))
    quad(1+q,(_fp.x+_tp.x)/2,(_fp.z+_tp.z)/2-.02,.075*k,.15*k)
   }
   pg.attributes.position.needsUpdate=true
  }
  let inst=null,tpl=null,lodNow=0,pending=null
  const outQ=new Float32Array(NB*4),tmpQ=new Float32Array(NB*4),pos=[0,0,0],tp=[0,0,0],bodyPlan={layers:[]}
  group.userData={key,entry,sex,style,id,rig,post:null,get info(){return tpl},get S(){return inst&&inst.S},
   ready:ready(key).then(t=>{tpl=t;inst=build(t,group,rig,opts);inst.body=bodyFor(t.height,sex,style);inst.S=t.hip/HIP;applyLod();if(pending)group.userData.step(...pending)}),
   lod(d){const n=d>24?1:0;lodNow=n;applyLod();return n},
   step(actor,foot=0){
    if(!inst||!stats.motionReady){pending=[actor,foot];return false}
    const g=typeof foot==='function'?foot(actor):foot
    const body=inst.body,pl=plan(actor,{...body,style:actor.style??body.style},bodyPlan),L=pl.layers
    outQ.fill(0);pos[0]=pos[1]=pos[2]=0
    let sw=0
    for(const l of L){if(l.mask)continue;const c=clips[l.clip];if(!c)continue;sample(c,l.time,tmpQ,tp);const w=l.w;sw+=w
     for(let j=0;j<NB*4;j+=4){const d=outQ[j]*tmpQ[j]+outQ[j+1]*tmpQ[j+1]+outQ[j+2]*tmpQ[j+2]+outQ[j+3]*tmpQ[j+3];const s=d<0?-w:w
      outQ[j]+=tmpQ[j]*s;outQ[j+1]+=tmpQ[j+1]*s;outQ[j+2]+=tmpQ[j+2]*s;outQ[j+3]+=tmpQ[j+3]*s}
     pos[0]+=tp[0]*w;pos[1]+=tp[1]*w;pos[2]+=tp[2]*w}
    if(sw>0){const k=1/sw;pos[0]*=k;pos[1]*=k;pos[2]*=k}
    for(const l of L){if(!l.mask)continue;const c=clips[l.clip];if(!c)continue;sample(c,l.time,tmpQ,tp)
     for(const b of maskIdx[l.mask]){const j=b*4,d=outQ[j]*tmpQ[j]+outQ[j+1]*tmpQ[j+1]+outQ[j+2]*tmpQ[j+2]+outQ[j+3]*tmpQ[j+3]
      // normalise the base first so the overlay weight is a true mix
      const n=1/Math.hypot(outQ[j],outQ[j+1],outQ[j+2],outQ[j+3]),s=d<0?-1:1,w=l.w
      for(let k=0;k<4;k++)outQ[j+k]=outQ[j+k]*n*(1-w)+tmpQ[j+k]*s*w}}
    const list=inst.list,rest=tpl.rest
    for(let b=0;b<NB;b++){
     const j=b*4,n=1/Math.hypot(outQ[j],outQ[j+1],outQ[j+2],outQ[j+3])||1
     _q.set(outQ[j]*n,outQ[j+1]*n,outQ[j+2]*n,outQ[j+3]*n)
     list[b].quaternion.copy(rest[b]).multiply(_q)
    }
    const sc=inst.S
        list[0].position.set(pos[0]*sc,pos[1]*sc,pos[2]*sc)
    const h=pl.head,ax=tpl.axes
    if(h.yaw||h.pitch){
     for(const [name,f] of [['neck',.4],['head',.6]]){
      const bn=list[idx[name]],a=ax[name]
      _r.setFromAxisAngle(a.y,h.yaw*f);bn.quaternion.multiply(_r)
      _r.setFromAxisAngle(a.x,-h.pitch*f);bn.quaternion.multiply(_r)
     }
    }
    if(pl.lean){_r.setFromAxisAngle(ax.spine1.x,pl.lean);list[idx.spine1].quaternion.multiply(_r)}
    if(group.userData.post)group.userData.post({list,info:tpl,S:sc,pelvis:list[0],plan:pl})
    rig.position.y=g;if(lodNow===0)blobs();stats.posed++
    return true
   }
  }
  stats.instances++
  group.userData.dispose=()=>{stats.instances--}
  function applyLod(){if(!inst)return;for(const m of inst.parts)m.visible=m.userData.lod===lodNow&&!(opts.dummy&&m.userData.hair)}
  return group
 }
 return {person,ready,preload:keys=>Promise.all(keys.map(ready)),stats,clips,loadMotion}
}
