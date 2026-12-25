// Photographic vegetation of TaniWorld 0.111. Trees come from real scans
// (Poly Haven, CC0) that were baked offline (tools/nature-bake) into a
// billboard cloud for the near field and a view-dependent impostor for the
// far field. Both levels share one lighting model, cross-fade by screen-door
// dither and cast their own shadows. Ground plants and rocks are instanced
// meshes with two levels. Nothing here uses the clock or Math.random.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {TREES,PLANTS} from './nature-data.js'
const {sin,cos,floor,min,max,hypot,PI,sqrt}=Math
const hash=n=>{n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);return ((n^n>>>15)>>>0)/4294967296}
// ---------------------------------------------------------------- GLSL parts
const HEAD=`
uniform vec3 natEye; uniform float natTime,natWind,natSnow,natSeason,natWet; uniform vec4 natBand;
float natNoise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 natRotY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
vec3 natOcta(vec2 e){e=e*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);return normalize(n);}
float natVis(vec3 base){float d=distance(natEye,base);return smoothstep(natBand.x,natBand.y,d)*(1.-smoothstep(natBand.z,natBand.w,d));}
`
const MACROS=m=>`#define NAT_SWAY ${m}\n#define NAT_CARD 1\n`
const VHEAD=HEAD+`
attribute vec4 natI;
attribute float natCard;
varying vec2 vNatUv; varying float vNatYaw,vNatVis,vNatSeed,vNatCard; varying vec4 vNatF; varying vec3 vNatT; varying vec2 vNatQ;
float natV=1.;
uniform vec4 natAtlas; uniform vec2 natElev;
`
// Wind: same law as the first world's trees so both worlds sway together.
const SWAY=`
 float natPh=natTime+nb.x*.31+nb.z*.132+natI.y*6.28;
 float natBend=sin(natPh)+.32*sin(natTime*2.613+nb.z*.92);
 float natYY=max(transformed.y,0.);
 transformed.x+=natWind*natBend*natYY*natYY*NAT_SWAY;
 transformed.z+=natWind*sin(natBend+transformed.y*.5)*natYY*natYY*NAT_SWAY*.64;
`
const vNear=`
 #include <begin_vertex>
 {
  vec3 nb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  natV=natVis(nb);vNatVis=natV;vNatYaw=natI.x;vNatSeed=natI.y;vNatUv=uv;
  transformed=natRotY(transformed,natI.x);
  ${SWAY}
  #ifdef NAT_CARD
   vNatCard=natCard;transformed+=natRotY(normal,natI.x)*natWind*.014*sin(natTime*3.1+natCard*57.+natI.y*9.);
  #endif
 }
`
const vFar=`
 #include <begin_vertex>
 {
  vec3 nb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz,tc=cameraPosition-nb;
  vec2 h=normalize(tc.xz+vec2(1e-5,0.));
  natV=natVis(nb);vNatVis=natV;vNatYaw=natI.x;vNatSeed=natI.y;vNatQ=uv;
  transformed=vec3(h.y,0.,-h.x)*position.x+vec3(0.,position.y,0.);
  float a=fract((atan(h.x,h.y)-natI.x)/6.2831853+4.);
  float f=a*natAtlas.z,f0=floor(f);vNatT.x=f-f0;vNatF.x=mod(f0,natAtlas.z);vNatF.y=mod(f0+1.,natAtlas.z);
  float g=a*natAtlas.w,g0=floor(g);vNatT.y=g-g0;vNatF.z=natAtlas.z+mod(g0,natAtlas.w);vNatF.w=natAtlas.z+mod(g0+1.,natAtlas.w);
  vNatT.z=smoothstep(natElev.x,natElev.y,atan(tc.y,length(tc.xz)));
 }
`
const vWood=`
 #include <begin_vertex>
 {
  vec3 nb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  natV=natVis(nb);vNatVis=natV;vNatYaw=natI.x;vNatSeed=natI.y;vNatUv=uv;
  transformed=natRotY(transformed,natI.x);
  ${SWAY}
 }
`
const collapse=`
 #include <project_vertex>
 if(natV<=.002)gl_Position=vec4(2.,2.,2.,1.);
`
// Ground plants and rocks: two levels, dithered in and out by distance.
const vPlant=`
 #include <begin_vertex>
 {
  vec3 nb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  float d=distance(natEye,nb);
  vNatVis=1.-smoothstep(natBand.z,natBand.w,d);vNatIn=smoothstep(natBand.x,natBand.y,d);natV=vNatVis*vNatIn;
  vNatSeed=fract(sin(dot(nb.xz,vec2(12.9898,78.233)))*43758.5453);
  float yy=max(transformed.y,0.),ph=natTime*1.7+nb.x*.9+nb.z*.7;
  transformed.x+=natWind*NAT_PSWAY*sin(ph)*yy*yy;transformed.z+=natWind*NAT_PSWAY*.6*sin(ph*1.3+1.)*yy*yy;
 }
`
const pHead=`varying float vNatVis,vNatIn,vNatSeed; float natV=1.;\n`
const pFrag=`
 uniform float natLeaf,natThinK,natShiny; uniform vec3 natTint; float natThin=0.;
 varying float vNatVis,vNatIn,vNatSeed;
`
const pMap=`
 #include <map_fragment>
 {float nz=natNoise(gl_FragCoord.xy);if(nz>vNatVis||nz<=1.-vNatIn)discard;}
 diffuseColor.rgb*=natTint*mix(.78,1.2,vNatSeed);
 natThin=natThinK*(1.-natSnow);
 if(natLeaf>.5){
  float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));
  if(natSeason>1.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.12,.07)*(l*8.+.3),.8);
  else if(natSeason>.5)diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.28,.2,.03),vec3(.18,.08,.02),fract(vNatSeed*7.3))*(l*9.+.25),smoothstep(.1,.6,vNatSeed));
  else if(natSeason<-.5)diffuseColor.rgb*=vec3(1.1,1.12,.9);
 }
 diffuseColor.rgb*=1.-.28*natWet;
`
const pNormal=`
 #include <normal_fragment_maps>
 {
  float upW=inverseTransformDirection(normal,viewMatrix).y;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.75,.78),natSnow*smoothstep(-.2,.6,upW)*.9);
 }
`
// Frames of the impostor: the ring is chosen per pixel by dither, the two
// neighbouring azimuths are blended, gradients come from the continuous quad
// coordinate so mip selection does not see the jumps between frames.
const farFns=`
 // Filtered alpha of thin branches falls with distance. A lower threshold keeps the crown closed.
 float natFarCut(){vec2 n=vec2(textureSize(natData,0))/natAtlas.xy;float l=log2(max(1.,max(length(dFdx(vNatQ)*n),length(dFdy(vNatQ)*n))));return natCut*mix(1.,.40,clamp(l/3.5,0.,1.));}
 // Interpolated frame numbers are not exact integers.
 vec2 natCellUv(float f){f=floor(f+.5);vec2 c=vec2(mod(f,natAtlas.x),floor(f/natAtlas.x));return (vec2(c.x,natAtlas.y-1.-c.y)+vNatQ)/natAtlas.xy;}
 vec4 natFarData(){
  vec2 gx=dFdx(vNatQ)/natAtlas.xy,gy=dFdy(vNatQ)/natAtlas.xy;
  bool hi=natNoise(gl_FragCoord.yx*1.37+11.)<vNatT.z;
  // One silhouette at a time: two blended outlines would leave a half-open crown.
  vec2 fr=hi?vNatF.zw:vNatF.xy;float tt=smoothstep(.46,.54,hi?vNatT.y:vNatT.x);tt=natNoise(gl_FragCoord.xy*1.13+5.)<tt?1.:0.;
  return mix(textureGrad(natData,natCellUv(fr.x),gx,gy),textureGrad(natData,natCellUv(fr.y),gx,gy),tt);
 }
`
const farColour=`
 vec4 natFarColour(){
  vec2 gx=dFdx(vNatQ)/natAtlas.xy,gy=dFdy(vNatQ)/natAtlas.xy;
  bool hi=natNoise(gl_FragCoord.yx*1.37+11.)<vNatT.z;
  // One silhouette at a time: two blended outlines would leave a half-open crown.
  vec2 fr=hi?vNatF.zw:vNatF.xy;float tt=smoothstep(.46,.54,hi?vNatT.y:vNatT.x);tt=natNoise(gl_FragCoord.xy*1.13+5.)<tt?1.:0.;
  return mix(textureGrad(map,natCellUv(fr.x),gx,gy),textureGrad(map,natCellUv(fr.y),gx,gy),tt);
 }
`
const fDepthNear=`#include <clipping_planes_fragment>
 if(natNoise(gl_FragCoord.xy)>vNatVis||texture2D(natData,vNatUv).a<natCut)discard;`
const fDepthFar=`#include <clipping_planes_fragment>
 if(natNoise(gl_FragCoord.xy)<=1.-vNatVis)discard;
 if(natFarData().a<natFarCut())discard;`
const fDepthWood=`#include <clipping_planes_fragment>
 if(natNoise(gl_FragCoord.xy)>vNatVis)discard;`
// Sun that passes through needles and leaves, yellow-green, away from the light.
const thinPatch=s=>s.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
 reflectedLight.directDiffuse += natThin*saturate(.1-dot(geometryNormal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseColor*vec3(1.2,1.5,.42));`)
const grade=`
 diffuseColor.rgb*=natTint*mix(.84,1.16,fract(vNatSeed*13.7));
 natThin=natThinK*(1.-natSnow);
 if(natLeaf>.5){
  float hs=fract(vNatCard*313.+vNatSeed*7.31);
  if(natSeason>1.5&&hs<.93)discard;
  if(natSeason>.5&&natSeason<1.5){float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));vec3 au=mix(vec3(.26,.19,.025),vec3(.2,.07,.014),fract(hs*5.+vNatSeed))*(l*10.+.25);diffuseColor.rgb=mix(diffuseColor.rgb,au,smoothstep(.1,.5,fract(vNatSeed*3.7)+.3*hs));}
  if(natSeason<-.5)diffuseColor.rgb*=vec3(1.18,1.1,.85);
 }
 diffuseColor.rgb*=1.-.3*natWet;
`
const fragMain=(far)=>`
 #include <map_fragment>
 ${far?'':'if(natNoise(gl_FragCoord.xy)>vNatVis)discard;'}
 vec4 natD=texture2D(natData,${far?'natUv':'vNatUv'});
 if(natD.a<natCut)discard;
 natAO=natD.b;
 ${grade}
`
const farMap=`
 if(natNoise(gl_FragCoord.xy)<=1.-vNatVis)discard;
 diffuseColor*=natFarColour();
`
const normalPatch=far=>`
 #include <normal_fragment_maps>
 {
  vec3 wn=natRotY(natOcta(natD.rg),vNatYaw);
  normal=normalize((viewMatrix*vec4(wn,0.)).xyz)${far?'':'*faceDirection'};
  float coat=natSnow*smoothstep(-.1,.55,wn.y+.2);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.73,.76),coat*.85);
 }
`
const fvars=`varying vec2 vNatUv; varying float vNatYaw,vNatVis,vNatSeed,vNatCard; varying vec4 vNatF; varying vec3 vNatT; varying vec2 vNatQ;
 uniform sampler2D natData; uniform vec4 natAtlas; uniform float natCut,natLeaf,natThinK; uniform vec3 natTint; float natThin=0.,natAO=1.; const vec3 natWoodTint=vec3(.8,.78,.74);
`
const fvarsFar=fvars+farFns
// -------------------------------------------------------------------- loader
const loader=new GLTFLoader(),textures=new T.TextureLoader()
const tex=async(url,srgb,opts={})=>{
 const t=await textures.loadAsync(url);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
 t.anisotropy=opts.aniso??4;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
 t.wrapS=t.wrapT=opts.repeat?T.RepeatWrapping:T.ClampToEdgeWrapping;return t
}
const share=(src,extra)=>{
 const g=new T.BufferGeometry();g.index=src.index
 for(const k in src.attributes)g.setAttribute(k==='_card'?'natCard':k,src.attributes[k])
 for(const k in extra)g.setAttribute(k,extra[k]);g.userData.shared=false;return g
}
export async function nature(kit){
 const {illuminance,adopt,trees=TREES}=kit
 const root=new T.Group();root.name='nature'
 const U={natEye:{value:new T.Vector3(1e6,0,1e6)},natTime:{value:0},natWind:{value:0},natSnow:{value:0},natSeason:{value:0},natWet:{value:0}}
 let v_tris=0
 const stats={trees:0,nearTrees:0,plants:0,nearPlants:0,triangles:0,ms:0}
 const FADE=[46,49.5]
 // one material factory, three kinds: near cards, wood, impostor
 function lit(m,hook,key,depth){
  m.onBeforeCompile=hook;m.customProgramCacheKey=()=>key
  illuminance.affect(m,'site-plain');adopt(m)
  m.customDepthMaterial=depth
 }
 const depthMat=(key,hook)=>{const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});d.defines={[key]:1};d.onBeforeCompile=hook;d.customProgramCacheKey=()=>key;return d}
 const patchPhysical=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>',thinPatch(T.ShaderChunk.lights_lambert_pars_fragment))}
 // ------------------------------------------------------------- tree variants
 const variants=[]
 for(const spec of trees){
  const [c,d,fc,fd]=await Promise.all([tex(`public/nat-${spec.id}-near-c.jpg`,true),tex(`public/nat-${spec.id}-near-d.png`,false),tex(`public/nat-${spec.id}-far-c.jpg`,true),tex(`public/nat-${spec.id}-far-d.png`,false)])
  const [trunkC,trunkN]=await Promise.all([tex(`public/nat-${spec.trunk}-c.jpg`,true,{repeat:1}),tex(`public/nat-${spec.trunk}-n.jpg`,false,{repeat:1})])
  const [barkC,barkN]=await Promise.all([tex(`public/nat-${spec.bark}-c.jpg`,true,{repeat:1}),tex(`public/nat-${spec.bark}-n.jpg`,false,{repeat:1})])
  const glb=await loader.loadAsync(`public/nat-${spec.id}-near.glb`),part=n=>glb.scene.getObjectByName(n).geometry
  const own={natTint:{value:new T.Vector3(...spec.tint)},natLeaf:{value:spec.broad?1:0},natThinK:{value:spec.thin??.8},natCut:{value:spec.cut??.5},natAtlas:{value:new T.Vector4()},natElev:{value:new T.Vector2(.3,.52)}}
  const band=(a,b,c2,d2)=>({natBand:{value:new T.Vector4(a,b,c2,d2)}})
  const nearBand=band(-9,-8,FADE[0],FADE[1]),farBand=band(FADE[0],FADE[1],1e9,1e9+1)
  const uni=(sh,more)=>Object.assign(sh.uniforms,U,own,more)
  // near cards ------------------------------------------------------------
  const cardsMat=new T.MeshLambertMaterial({map:c,side:T.DoubleSide});cardsMat.defines={NAT_NEAR:1}
  const nearHook=wood=>sh=>{
   uni(sh,{...nearBand,natData:{value:d}});patchPhysical(sh)
   sh.vertexShader=MACROS('.0011')+VHEAD+sh.vertexShader.replace('#include <begin_vertex>',vNear).replace('#include <project_vertex>',collapse)
   sh.fragmentShader=HEAD+fvars+sh.fragmentShader.replace('#include <map_fragment>',fragMain(false)).replace('#include <normal_fragment_maps>',normalPatch(false)).replace('#include <aomap_fragment>',`#include <aomap_fragment>
    reflectedLight.indirectDiffuse*=natAO*1.15;reflectedLight.directDiffuse*=mix(.5,1.,natAO);`)
  }
  const depthNear=depthMat('NAT_NEAR_D',sh=>{uni(sh,{...nearBand,natData:{value:d}});sh.vertexShader=MACROS('.0011')+VHEAD+sh.vertexShader.replace('#include <begin_vertex>',vNear).replace('#include <project_vertex>',collapse);sh.fragmentShader=HEAD+fvars+sh.fragmentShader.replace('#include <clipping_planes_fragment>',fDepthNear)});depthNear.defines={NAT_NEAR_D:1}
  lit(cardsMat,nearHook(false),'nat-near',depthNear)
  // wood ------------------------------------------------------------------
  const woodMat=(m,n)=>{
   const w=new T.MeshStandardMaterial({map:m,normalMap:n,roughness:.95,metalness:0});w.defines={NAT_WOOD:1}
   const hook=sh=>{
    uni(sh,{...nearBand,natData:{value:d}})
    sh.vertexShader=MACROS('.0011')+VHEAD+sh.vertexShader.replace('#include <begin_vertex>',vWood).replace('#include <project_vertex>',collapse)
    sh.fragmentShader=HEAD+fvars+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     if(natNoise(gl_FragCoord.xy)>vNatVis)discard;
     diffuseColor.rgb*=natWoodTint*(1.-.35*natWet);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.62,.65),natSnow*.18);`).replace('#include <aomap_fragment>',`#include <aomap_fragment>
     reflectedLight.indirectDiffuse*=.7;`)
   }
   const dw=depthMat('NAT_WOOD_D',sh=>{uni(sh,{...nearBand,natData:{value:d}});sh.vertexShader=MACROS('.0011')+VHEAD+sh.vertexShader.replace('#include <begin_vertex>',vWood).replace('#include <project_vertex>',collapse);sh.fragmentShader=HEAD+fvars+sh.fragmentShader.replace('#include <clipping_planes_fragment>',fDepthWood)});dw.defines={NAT_WOOD_D:1}
   lit(w,hook,'nat-wood',dw);return w
  }
  // impostor --------------------------------------------------------------
  const farMat=new T.MeshLambertMaterial({map:fc,side:T.DoubleSide});farMat.defines={NAT_FAR:1}
  const farHook=sh=>{
   uni(sh,{...farBand,natData:{value:fd}});patchPhysical(sh)
   sh.vertexShader=MACROS('0.')+VHEAD+sh.vertexShader.replace('#include <begin_vertex>',vFar).replace('#include <project_vertex>',collapse)
   sh.fragmentShader=HEAD+fvarsFar+sh.fragmentShader.replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+farColour).replace('#include <map_fragment>',farMap+`
    vec4 natD=natFarData();if(natD.a<natFarCut())discard;natAO=natD.b;${grade}`).replace('#include <normal_fragment_maps>',normalPatch(true)).replace('#include <aomap_fragment>',`#include <aomap_fragment>
    reflectedLight.indirectDiffuse*=natAO*1.15;reflectedLight.directDiffuse*=mix(.5,1.,natAO);`)
  }
  const depthFar=depthMat('NAT_FAR_D',sh=>{uni(sh,{...farBand,natData:{value:fd}});sh.vertexShader=MACROS('0.')+VHEAD+sh.vertexShader.replace('#include <begin_vertex>',vFar).replace('#include <project_vertex>',collapse);sh.fragmentShader=HEAD+fvars+farFns+sh.fragmentShader.replace('#include <clipping_planes_fragment>',fDepthFar)});depthFar.defines={NAT_FAR_D:1}
  lit(farMat,farHook,'nat-far',depthFar)
  const {cell,far}=spec,rows=Math.ceil(far.frames/far.cols)
  own.natAtlas.value.set(far.cols,rows,far.az,far.hi)
  const quad=new T.BufferGeometry();quad.setAttribute('position',new T.Float32BufferAttribute([-cell.w/2,cell.y0,0,cell.w/2,cell.y0,0,-cell.w/2,cell.y1,0,cell.w/2,cell.y1,0],3))
  quad.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1],3));quad.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));quad.setIndex([0,1,2,2,1,3])
  const v={spec,cardsMat,trunkMat:woodMat(trunkC,trunkN),boughMat:woodMat(barkC,barkN),farMat,quad,geo:{cards:part('cards'),trunk:part('trunk'),boughs:part('boughs')},tris:0}
  // pool of the nearest trees
  const CAP=spec.pool??72,natI=new T.InstancedBufferAttribute(new Float32Array(CAP*4),4);natI.setUsage(T.DynamicDrawUsage)
  const pool={}
  for(const [k,mat] of [['cards',cardsMat],['trunk',v.trunkMat],['boughs',v.boughMat]]){
   const g=share(v.geo[k],{natI}),m=new T.InstancedMesh(g,mat,CAP);m.count=0;m.frustumCulled=false;m.castShadow=m.receiveShadow=true;m.name='nat-'+spec.id+'-'+k
   if(pool.cards)m.instanceMatrix=pool.cards.instanceMatrix;else m.instanceMatrix.setUsage(T.DynamicDrawUsage)
   m.customDepthMaterial=mat.customDepthMaterial;root.add(m);pool[k]=m;v.tris+=g.index.count/3
  }
  v.pool=pool;v.natI=natI;v.CAP=CAP;variants.push(v)
 }
 
 // ---------------------------------------------------------- ground plants
 const gltfs=new Map(),kinds=new Map(),plantPools=[]
 for(const def of PLANTS){
  if(!gltfs.has(def.glb))gltfs.set(def.glb,await loader.loadAsync('public/'+def.glb))
  const scene=gltfs.get(def.glb).scene,[a,b,c2,d2]=def.fade,cap=def.cap
  def.vars=[]
  for(const [vi,name] of def.variants.entries()){
   const meshes=[0,1].map(l=>scene.getObjectByName(`${def.kind}__${name}__${l}`));if(!meshes[0]){console.warn('missing plant',def.kind,name);continue}
   const src=meshes[0].material,map=src.map,nmap=src.normalMap
   if(map){map.anisotropy=4;map.colorSpace=T.SRGBColorSpace}
   const leafy=def.alpha
   const mat=leafy?new T.MeshLambertMaterial({map,normalMap:nmap,side:T.DoubleSide,alphaTest:.45}):new T.MeshStandardMaterial({map,normalMap:nmap,roughness:.95,metalness:0})
   mat.defines={NAT_PLANT:leafy?1:2}
   const own={natTint:{value:new T.Vector3(...(def.tint??(leafy?[.78,.84,.7]:[.9,.9,.9])))},natLeaf:{value:def.leaf?1:0},natThinK:{value:leafy?.5:0},natShiny:{value:0}}
   const bandU=l=>({natBand:{value:l===0?new T.Vector4(-9,-8,a,b):new T.Vector4(a,b,c2,d2)}})
   const mats=[0,1].map(l=>{
    const m=l===0?mat:mat.clone();m.defines={NAT_PLANT:leafy?1:2,NAT_L:l}
    m.onBeforeCompile=sh=>{
     Object.assign(sh.uniforms,U,own,bandU(l))
     sh.vertexShader=`#define NAT_PSWAY ${(def.wind*.3).toFixed(3)}\n`+HEAD+pHead+sh.vertexShader.replace('#include <begin_vertex>',vPlant).replace('#include <project_vertex>',collapse)
     sh.fragmentShader=HEAD+pFrag+(leafy?sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>',thinPatch(T.ShaderChunk.lights_lambert_pars_fragment)):sh.fragmentShader).replace('#include <map_fragment>',pMap).replace('#include <normal_fragment_maps>',pNormal)
    }
    m.customProgramCacheKey=()=>'nat-plant';illuminance.affect(m,'site-plain');adopt(m);return m
   })
   const pools=[0,1].map(l=>{
    const g=meshes[l].geometry,im=new T.InstancedMesh(g,mats[l],cap[l]);im.count=0;im.frustumCulled=false;im.castShadow=l===0&&def.kind!=='pebble'&&def.kind!=='dandelion'&&def.kind!=='grass'&&def.kind!=='tuft';im.receiveShadow=true;im.name=`nat-${def.kind}-${vi}-${l}`;im.userData.l=l;mats[l].userData.band=def.fade
    im.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(im);v_tris+=g.index?g.index.count/3:g.attributes.position.count/3;return im
   })
   def.vars.push({pools,dims:def.dims[vi],fade:def.fade})
   plantPools.push(...pools)
  }
  kinds.set(def.kind,def)
 }
 const byKind={fir:variants.filter(v=>!v.spec.broad),leaf:variants.filter(v=>v.spec.broad)}
 byKind.street=byKind.leaf.length?byKind.leaf:byKind.fir
 const registry=new Set(),M=new T.Matrix4(),Q=new T.Quaternion(),P=new T.Vector3(),S=new T.Vector3(),E0=new T.Quaternion()
 // ------------------------------------------------------------------ plant

 // ---------------------------------------------------------------- scatter
 // list: [{kind,x,z,y,h?,size?,seed,tilt?}] kinds as in PLANTS. Rocks and logs sink a little into the ground.
 const plantRegs=new Set(),mm=new T.Matrix4(),qq=new T.Quaternion(),ee=new T.Euler(),sv=new T.Vector3(),pv=new T.Vector3()
 function scatter(group,list,origin={x:0,z:0}){
  const items=[];let cx=0,cz=0
  for(const t of list){
   const def=kinds.get(t.kind==='shrub'?'shrub':t.kind);if(!def||!def.vars.length)continue
   const sd=t.seed|0,vi=floor(hash(sd*5+1)*def.vars.length)%def.vars.length,v=def.vars[vi]
   const sc=(def.scale[0]+(def.scale[1]-def.scale[0])*hash(sd*7+2))*(t.size??1),rock=!def.alpha
   const yaw=t.h!=null?t.h:hash(sd*3+4)*2*PI,tilt=rock?(t.tilt??.1):.05
   const x=t.x+origin.x,z=t.z+origin.z,y=(t.y??0)-(rock?.12*v.dims[2]*sc:0)
   mm.compose(pv.set(x,y,z),qq.setFromEuler(ee.set((hash(sd*11+6)-.5)*2*tilt,yaw,(hash(sd*13+8)-.5)*2*tilt,'YXZ')),sv.setScalar(sc))
   items.push({v,x,y,z,m:Float32Array.from(mm.elements),dist:0});cx+=x;cz+=z
  }
  if(!items.length)return null
  cx/=items.length;cz/=items.length;let r=0;for(const i of items)r=max(r,hypot(i.x-cx,i.z-cz))
  const reg={group,items,cx,cz,r};plantRegs.add(reg);stats.plants+=items.length;lastP=null
  return reg
 }
 let lastP=null
 function refreshPlants(eye){
  const per=new Map();for(const pool of plantPools)per.set(pool,[])
  for(const reg of plantRegs){
   if(!reg.group.parent){plantRegs.delete(reg);continue}
   if(!reg.group.visible)continue
   for(const it of reg.items){
    const dx=it.x-eye.x,dz=it.z-eye.z,d2=dx*dx+dz*dz,f=it.v.fade,M=6
    if(d2<(f[1]+M)**2)per.get(it.v.pools[0]).push([d2,it])
    if(d2>max(0,f[0]-M)**2&&d2<(f[3]+M)**2)per.get(it.v.pools[1]).push([d2,it])
   }
  }
  let n=0
  for(const [pool,rows] of per){
   if(rows.length>pool.instanceMatrix.count)rows.sort((a,b)=>a[0]-b[0])
   const k=min(rows.length,pool.instanceMatrix.count),arr=pool.instanceMatrix.array
   for(let i=0;i<k;i++)arr.set(rows[i][1].m,i*16)
   pool.count=k;pool.instanceMatrix.needsUpdate=true;n+=pool.userData.l===0?k:0
  }
  stats.nearPlants=n
 }
 // list: [{x,z,y,kind:'fir'|'leaf'|'street',size,seed}] in world metres, origin shifts them.
 function plant(group,list,origin={x:0,z:0}){
  const by=new Map(),items=[]
  let cx=0,cz=0
  const small=[]
  for(const t of list){
   if(t.kind==='shrub'||kinds.has(t.kind)){small.push(t);continue}
   const pool=byKind[t.kind]??byKind.leaf;if(!pool.length)continue
   const v=pool[(t.seed|0)%pool.length],h=hash((t.seed|0)*7+3),w=t.size*(v.spec.scale??1)*(.92+.16*h),hh=t.size*(v.spec.scale??1)*(.94+.12*hash((t.seed|0)*11+5))
   const it={v,x:t.x+origin.x,y:t.y,z:t.z+origin.z,w,h:hh,yaw:hash((t.seed|0)*13+1)*2*PI,seed:hash((t.seed|0)*17+9)}
   items.push(it);cx+=it.x;cz+=it.z
   if(!by.has(v))by.set(v,[]);by.get(v).push(it)
  }
  if(small.length)scatter(group,small,origin)
  if(!items.length)return null
  cx/=items.length;cz/=items.length;let r=0;for(const i of items)r=max(r,hypot(i.x-cx,i.z-cz))
  for(const [v,rows] of by){
   const attr=new T.InstancedBufferAttribute(new Float32Array(rows.length*4),4)
   const g=new T.BufferGeometry();g.setAttribute('position',v.quad.attributes.position);g.setAttribute('normal',v.quad.attributes.normal);g.setAttribute('uv',v.quad.attributes.uv);g.setIndex(v.quad.index);g.setAttribute('natI',attr)
   const m=new T.InstancedMesh(g,v.farMat,rows.length)
   rows.forEach((it,i)=>{m.setMatrixAt(i,M.compose(P.set(it.x,it.y,it.z),E0,S.set(it.w,it.h,it.w)));attr.setXYZW(i,it.yaw,it.seed,0,0)})
   m.customDepthMaterial=v.farMat.customDepthMaterial;m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;m.name='nat-far-'+v.spec.id
   group.add(m);stats.trees+=rows.length
  }
  const reg={group,items,cx,cz,r};registry.add(reg);group.userData.nature=reg
  return reg
 }
 // -------------------------------------------------------------- near pools
 let last=null,dirty=true
 function refresh(eye){
  const reach=FADE[1]+6,r2=reach*reach,cand=[]
  for(const reg of registry){
   if(!reg.group.parent){registry.delete(reg);dirty=true;continue}
   if(!reg.group.visible||hypot(reg.cx-eye.x,reg.cz-eye.z)-reg.r>reach)continue
   for(const it of reg.items){const dx=it.x-eye.x,dz=it.z-eye.z,d=dx*dx+dz*dz;if(d<r2)cand.push([d,it])}
  }
  cand.sort((a,b)=>a[0]-b[0])
  const n=new Map(variants.map(v=>[v,0]));stats.nearTrees=0
  for(const [,it] of cand){
   const v=it.v,i=n.get(v);if(i>=v.CAP)continue
   const m=v.pool.cards;m.setMatrixAt(i,M.compose(P.set(it.x,it.y,it.z),E0,S.set(it.w,it.h,it.w)));v.natI.setXYZW(i,it.yaw,it.seed,0,0);n.set(v,i+1);stats.nearTrees++
  }
  for(const v of variants){const c=n.get(v);for(const k in v.pool)v.pool[k].count=c;v.pool.cards.instanceMatrix.needsUpdate=true;v.natI.needsUpdate=true}
 }
 // ------------------------------------------------------------------- update
 const seasons={spring:-1,summer:0,autumn:1,winter:2}
 function update({eye,time=0,wind=0,snow=0,wet=0,season=0,photo=false}={}){
  const t0=performance.now()
  if(eye){U.natEye.value.set(eye.x,eye.y??0,eye.z)}
  U.natTime.value=time*(.82+wind*.095);U.natWind.value=wind;U.natSnow.value=snow;U.natWet.value=wet;U.natSeason.value=typeof season==='string'?seasons[season]??0:season
  if(eye&&(dirty||!last||hypot(eye.x-last.x,eye.z-last.z)>1.2||(registry.size!==last.n))){refresh(eye);last={x:eye.x,z:eye.z,n:registry.size};dirty=false}
  if(eye&&(!lastP||hypot(eye.x-lastP.x,eye.z-lastP.z)>5||lastP.n!==plantRegs.size)){refreshPlants(eye);lastP={x:eye.x,z:eye.z,n:plantRegs.size}}
  stats.ms=performance.now()-t0
 }
 function invalidate(){dirty=true}
 stats.poolTriangles=v_tris
 return {root,plant,scatter,update,stats,invalidate,variants,kinds,U}
}
