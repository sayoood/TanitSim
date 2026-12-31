// Photographed trees of 0.112. Each tree is one upright sheet with a picture
// of a whole tree, turned towards the eye about its trunk, plus a flat crown
// for views from above. The sheet bulges like a crown, the shader gives it
// the round normals of one, so sun, sky and shadow fall on the photograph.
import * as T from 'three'
import {PHOTO_TREES} from './tree-data.js'
const {floor,PI,sin,cos,sqrt,max,min,hypot}=Math
const hash=n=>{n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);return ((n^n>>>15)>>>0)/4294967296}
const Q=1024,N=16
let shared=null
export const treePictures=()=>shared??=pictures()
async function pictures(){
 const [colour,cover]=await Promise.all(['trees-c.jpg','trees-a.jpg'].map(f=>new T.ImageLoader().loadAsync('public/'+f)))
 const c=document.createElement('canvas');c.width=c.height=Q;const g=c.getContext('2d',{willReadFrequently:true}),A=new Uint8Array(Q*Q*4*N);g.setTransform(1,0,0,-1,0,Q)
 for(let i=0;i<N;i++){
  const x=i%4*Q,y=(i>>2)*Q,o=i*Q*Q*4;g.drawImage(colour,x,y,Q,Q,0,0,Q,Q);A.set(g.getImageData(0,0,Q,Q).data,o)
  g.drawImage(cover,x,y,Q,Q,0,0,Q,Q);const d=g.getImageData(0,0,Q,Q).data;for(let k=0;k<d.length;k+=4)A[o+k+3]=d[k]
 }
 const t=new T.DataArrayTexture(A,Q,Q,N);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 t.onUpdate=()=>{t.image.data=null;t.onUpdate=null};return t
}
// Upright sheet of 8 x 5 cells and the flat crown.
function sheet(X=8,rows=[0,.16,.3,.5,.75,1]){
 const P=[],U=[],K=[],I=[]
 rows.forEach(v=>{for(let i=0;i<=X;i++){P.push(i/X-.5,v,0);U.push(i/X,v);K.push(0)}})
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<X;i++){const a=j*(X+1)+i,b=a+X+1;I.push(a,a+1,b,b,a+1,b+1)}
 const n=K.length;for(const [x,z] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]){P.push(x,0,z);U.push(x+.5,z+.5);K.push(1)}
 I.push(n,n+2,n+1,n+1,n+2,n+3)
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(P.flatMap((_,i)=>i%3?[]:[0,1,0]),3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('crown',new T.Float32BufferAttribute(K,1));g.setIndex(I);return g
}
const head=`
 attribute float crown; attribute vec4 treeI; attribute float treeStem;
 uniform float treeTime,treeWind,treeSeasonP;
 varying vec3 vTreeAt; varying vec4 vTreeQ; varying vec3 vTreeR,vTreeE; varying float vTreeShow;
`
const place=`
 #include <begin_vertex>
 {
  mat4 MT=modelMatrix*instanceMatrix;vec3 bT=MT[3].xyz;float hT=length(MT[1].xyz);
  vec3 tc=cameraPosition-bT;vec2 fT=normalize(tc.xz+vec2(1e-4,0.));
  float elT=atan(tc.y-.55*hT,length(tc.xz));
  float layerT=treeSeasonP>1.5?treeI.y:treeI.x;
  if(crown<.5){
   float x=position.x,y=position.y;
   float bulge=.30*sqrt(max(0.,1.-4.*x*x))*smoothstep(treeStem,treeStem+.14,y)*(1.-smoothstep(.75,1.05,y)*.7);
   transformed=vec3(fT.y*x+fT.x*bulge,y,-fT.x*x+fT.y*bulge);
   float ph=treeTime+bT.x*.31+bT.z*.132,sway=sin(ph)+.32*sin(treeTime*2.613+bT.z*.92);
   transformed.x+=treeWind*sway*y*y*.010;transformed.z+=treeWind*sin(sway+y*3.)*y*y*.006;
   vTreeShow=1.-smoothstep(.80,1.15,elT);
   vTreeAt=vec3(treeI.w>.5?1.-uv.x:uv.x,uv.y,layerT);vTreeQ=vec4(2.*x,y,treeI.z,treeStem);
   vTreeR=vec3(fT.y,0.,-fT.x);vTreeE=vec3(fT.x,0.,fT.y);
  }else{
   float a=treeI.z*6.283,c=cos(a),s=sin(a);bool fir=treeI.x<3.5;
   transformed=vec3(c*position.x-s*position.z,fir?.42:.70,s*position.x+c*position.z)*vec3(.92,1.,.92);
   vTreeShow=treeSeasonP>1.5&&!fir?0.:smoothstep(.62,.98,elT);
   vTreeAt=vec3(uv,fir?15.:14.);vTreeQ=vec4(2.*length(position.xz),2.,treeI.z,0.);
   vTreeR=normalize(vec3(transformed.x,0.,transformed.z)+1e-4);vTreeE=vec3(0.,1.,0.);
  }
 }
`
const gone='\n#include <project_vertex>\nif(vTreeShow<.01)gl_Position=vec4(2.,2.,2.,1.);\n'
// A tree must not stand in the shadow of its own sheets: the lookup moves one
// crown towards the light. Houses and other trees still shade it.
const ownShade=`
 #include <shadowmap_vertex>
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 {
  mat4 MT=modelMatrix*instanceMatrix;vec4 wT=MT*vec4(transformed,1.);
  vec3 deepT=normalize(vec3(directionalShadowMatrix[0][0][2],directionalShadowMatrix[0][1][2],directionalShadowMatrix[0][2][2]));
  wT.xyz-=deepT*(.62*length(MT[0].xyz)+.35*length(MT[1].xyz));
  vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*wT;
 }
 #endif
`
const frag=`
 varying vec3 vTreeAt; varying vec4 vTreeQ; varying vec3 vTreeR,vTreeE; varying float vTreeShow;
 uniform lowp sampler2DArray treeSet; uniform float treeSeasonP,treeSnowP,treeWetP,treeTime,treeWind;
 float treeNoise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
 float treeThin=0.;
 // Between two shapes the shadow thins out in patches of leaves, 10 to 40 cm wide. A pattern by pixels of the shadow map stood on the road as a grid of dashes.
 float treePatch(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(12.9898,78.233)),dot(i+vec2(1.,0.),vec2(12.9898,78.233)),dot(i+vec2(0.,1.),vec2(12.9898,78.233)),dot(i+1.,vec2(12.9898,78.233))))*43758.5453);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
 float treeLeaves(vec2 p){return smoothstep(.14,.86,.55*treePatch(p*43.)+.45*treePatch(p*19.+7.3));}
 // Leaves rustle: the picture itself shimmers by a few centimetres.
 vec2 treeUv(){vec2 u=vTreeAt.xy;float k=treeWind*.0011*smoothstep(vTreeQ.w,vTreeQ.w+.2,vTreeQ.y);return u+k*vec2(sin(treeTime*3.3+u.y*61.+u.x*23.+vTreeQ.z*50.),sin(treeTime*2.7+u.x*71.-u.y*19.));}
 float treeLod(){vec2 a=dFdx(vTreeAt.xy)*1024.,b=dFdy(vTreeAt.xy)*1024.;return max(0.,.5*log2(max(dot(a,a),dot(b,b))));}
`
export async function photoTrees(kit){return woodSet(await treePictures(),kit)}
// kind = null: a world whose trees get lamp light from the lamp field only.
export function woodSet(set,{illuminance,adopt=()=>{},kind='site-plain'}){
 const U={treeSet:{value:set},treeTime:{value:0},treeWind:{value:0},treeSeasonP:{value:0},treeSnowP:{value:0},treeWetP:{value:0}}
 const m=new T.MeshLambertMaterial({side:T.DoubleSide,alphaToCoverage:true,alphaTest:.01});m.userData={lidar:'leaf',sprays:true}
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,U)
  s.vertexShader=head+s.vertexShader.replace('#include <begin_vertex>',place).replace('#include <project_vertex>',gone).replace('#include <shadowmap_vertex>',ownShade)
  s.fragmentShader=frag+s.fragmentShader.replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
   reflectedLight.directDiffuse += treeThin*saturate(.25-dot(geometryNormal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseColor*vec3(1.15,1.35,.45));`)).replace('#include <map_fragment>',`
   if(treeNoise(gl_FragCoord.xy)>vTreeShow)discard;
   vec4 treeC=texture(treeSet,vec3(treeUv(),vTreeAt.z));
   float lodT=treeLod(),cutT=mix(.50,.26,clamp(lodT/4.,0.,1.)),aT=clamp((treeC.a-cutT)/max(fwidth(treeC.a),.001)+.5,0.,1.);
   if(aT<.02)discard;
   bool firT=vTreeAt.z<3.5||vTreeAt.z>14.5,bareT=vTreeAt.z>11.5&&vTreeAt.z<13.5;
   float lumT=dot(treeC.rgb,vec3(.2126,.7152,.0722)),greenT=firT||bareT?0.:smoothstep(.0,.35,(treeC.g-max(treeC.r,treeC.b))/max(.01,treeC.g));
   // Bark of planes and old maples is a little green. It is no leaf.
   {float ratioT=(treeC.g-max(treeC.r,treeC.b))/max(.01,treeC.g);greenT*=1.-smoothstep(.16,.08,abs(vTreeQ.x))*(1.-smoothstep(.16,.36,ratioT))*(1.-smoothstep(vTreeQ.w+.25,vTreeQ.w+.4,vTreeQ.y));}
   if(treeSeasonP>.5&&treeSeasonP<1.5){
    float hueT=fract(vTreeQ.z*7.3+.12*sin(vTreeAt.x*9.)+.1*sin(vTreeAt.y*13.));
    vec3 fallT=mix(mix(vec3(.62,.60,.13),vec3(1.05,.72,.10),smoothstep(.1,.45,hueT)),mix(vec3(1.0,.42,.08),vec3(.55,.27,.11),smoothstep(.75,1.,hueT)),smoothstep(.45,.75,hueT));
    treeC.rgb=mix(treeC.rgb,fallT*lumT*1.9,greenT*.92);
   }
   if(treeSeasonP<-.5)treeC.rgb=mix(treeC.rgb,treeC.rgb*vec3(1.35,1.28,.95),greenT);
   treeC.rgb*=TREE_GAIN*mix(vec3(.88,.93,.96),vec3(1.10,1.05,.98),fract(vTreeQ.z*13.7))*(1.-.28*treeWetP);
   // Snow lies on what the photograph shows lit from above.
   float coatT=treeSnowP*smoothstep(.015,.16,lumT+.03*sin(vTreeAt.y*70.+vTreeAt.x*9.))*(bareT?.30:firT?.62:.6);
   treeC.rgb=mix(treeC.rgb,vec3(.62,.66,.70),coatT);
   treeC.rgb=mix(vec3(dot(treeC.rgb,vec3(.2126,.7152,.0722))),treeC.rgb,firT?.88:mix(.30,.88,greenT));treeThin=(firT?.22:.45*greenT)*(1.-treeSnowP);
   diffuseColor=vec4(treeC.rgb,aT);
  `.replace('TREE_GAIN','.86')).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   {
    vec3 nT;
    if(vTreeQ.y>1.5)nT=normalize(vec3(0.,1.,0.)+vTreeR*.7*vTreeQ.x);
    else{
     float cT=smoothstep(vTreeQ.w,vTreeQ.w+.12,vTreeQ.y),xT=clamp(vTreeQ.x*mix(5.,1.,cT),-1.,1.),upT=mix(0.,(vTreeQ.y-.45)*1.5,cT);
     // The photograph tells which twigs stand out: bright ones face the sky.
     nT=normalize(vTreeR*xT*.80+vTreeE*sqrt(max(.05,1.-xT*xT))+vec3(0.,upT+.35*(lumT/.09-1.)*cT,0.));
    }
    normal=normalize((viewMatrix*vec4(nT,0.)).xyz);
   }
  `)
 }
 m.customProgramCacheKey=()=>'photo-tree';if(kind)illuminance.affect(m,kind);{const k=m.customProgramCacheKey;m.customProgramCacheKey=()=>'photo-tree'+k.call(m)}adopt(m)
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 depth.onBeforeCompile=s=>{
  Object.assign(s.uniforms,U)
  s.vertexShader=head+s.vertexShader.replace('#include <begin_vertex>',place).replace('#include <project_vertex>',gone)
  s.fragmentShader=frag+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nvec4 treeD=texture(treeSet,vec3(treeUv(),vTreeAt.z));if(treeLeaves(vTreeAt.xy+vTreeQ.z*5.)>vTreeShow||treeD.a<mix(.5,.26,clamp(treeLod()/4.,0.,1.)))discard;diffuseColor.rgb=treeD.rgb;') // The lidar reads the colour.
 }
 depth.customProgramCacheKey=()=>'photo-tree-depth'
 const base=sheet(),simple=sheet(2,[0,.4,1]),by=k=>PHOTO_TREES.map((t,i)=>[t,i]).filter(([t])=>t.kind===k).map(([,i])=>i),cast={fir:by('fir'),leaf:by('leaf'),street:by('street'),shrub:by('shrub')},bare=by('bare')
 const stats={trees:0}
 // rows: {x,y,z,w,h,layer,seed}
 function mesh(rows,far=false){
  const from=far?simple:base,g=new T.BufferGeometry();for(const k in from.attributes)g.setAttribute(k,from.attributes[k]);g.setIndex(from.index)
  const A=new Float32Array(rows.length*4),S=new Float32Array(rows.length),inst=new T.InstancedMesh(g,m,rows.length),M=new T.Matrix4()
  rows.forEach((t,i)=>{
   const s=t.seed|0,q=PHOTO_TREES[t.layer];M.makeScale(t.w,t.h,t.w);M.setPosition(t.x,t.y,t.z);inst.setMatrixAt(i,M)
   A.set([t.layer,q.kind==='fir'?t.layer:bare[t.layer%bare.length],hash(s*17+9),hash(s*3+1)>.5?1:0],i*4);S[i]=q.stem
  })
  g.setAttribute('treeI',new T.InstancedBufferAttribute(A,4));g.setAttribute('treeStem',new T.InstancedBufferAttribute(S,1))
  inst.customDepthMaterial=depth;inst.castShadow=inst.receiveShadow=true;inst.name='photo-trees';inst.computeBoundingSphere();inst.boundingSphere.radius+=6;stats.trees+=rows.length;return inst
 }
 const choose=(kind,s)=>{const pool=cast[kind];return pool[floor(hash(s*5+2)*pool.length)%pool.length]}
 // list: {x,y,z,kind,size,seed,layer?}. size scales the real height of the kind.
 function plant(group,list,origin={x:0,z:0}){
  const rows=list.filter(t=>cast[t.kind]||t.layer!=null).map(t=>{
   const s=t.seed|0,layer=t.layer??choose(t.kind,s),q=PHOTO_TREES[layer],h=(t.height??q.H*t.size)*(.92+.16*hash(s*7+3))
   return {x:t.x+origin.x,y:t.y,z:t.z+origin.z,h,w:h*q.aspect*(.9+.16*hash(s*11+5))*(t.narrow??1),layer,seed:s}
  })
  if(!rows.length)return null;const inst=mesh(rows);group.add(inst);return inst
 }
 // The first world collects matrices by shape name: 'photo-fir', '-far' for
 // the simple sheet. Species and turn follow from the place.
 const seedAt=(x,z)=>(Math.round(x*8)*73856093^Math.round(z*8)*19349663)|0
 const width=(kind,x,z)=>{const s=seedAt(x,z);return PHOTO_TREES[choose(kind,s)].aspect*(.9+.16*hash(s*11+5))}
 m.userData.picture=(shape,matrices)=>{
  const [,kind,far]=shape.split('-');return mesh(matrices.map(({elements:e})=>{const s=seedAt(e[12],e[14]);return {x:e[12],y:e[13],z:e[14],w:e[0],h:e[5],layer:choose(kind,s),seed:s}}),!!far)
 }
 const seasons={spring:-1,summer:0,autumn:1,winter:2}
 function update({time=0,wind=0,snow=0,wet=0,season=0}={}){U.treeTime.value=time*(.82+wind*.095);U.treeWind.value=wind;U.treeSnowP.value=snow;U.treeWetP.value=wet;U.treeSeasonP.value=typeof season==='string'?seasons[season]??0:season}
 return {plant,update,stats,material:m,cast,base,width}
}
