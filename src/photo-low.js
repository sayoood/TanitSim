// Photographed undergrowth of 0.112: tall dry grass, meadow clumps, ferns,
// heather, cut branches and stumps. One card per plant turns towards the eye
// and leans back when seen from above. Places follow from the ground alone.
import * as T from 'three'
import {PHOTO_LOW} from './tree-data.js'
import {noise} from './land.js'
import {solidsNear} from './site.js'
const {floor,sin,cos,abs,min,max}=Math,S=512
const hash=(a,b,c)=>{let n=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)+Math.imul(c|0,1442695041)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
export async function photoLow({illuminance,adopt}){
 const image=await new T.ImageLoader().loadAsync('public/trees-low.png'),n=PHOTO_LOW.length,A=new Uint8Array(S*S*4*n),c=document.createElement('canvas');c.width=c.height=S
 const g=c.getContext('2d',{willReadFrequently:true});g.setTransform(1,0,0,-1,0,S)
 for(let i=0;i<n;i++){g.clearRect(0,0,S,S);g.drawImage(image,i%3*S,(i/3|0)*S,S,S,0,0,S,S);A.set(g.getImageData(0,0,S,S).data,i*S*S*4)}
 const set=new T.DataArrayTexture(A,S,S,n);set.colorSpace=T.SRGBColorSpace;set.wrapS=set.wrapT=T.ClampToEdgeWrapping;set.magFilter=T.LinearFilter;set.minFilter=T.LinearMipmapLinearFilter;set.generateMipmaps=true;set.anisotropy=4;set.needsUpdate=true
 const U={lowSet:{value:set},lowTime:{value:0},lowWind:{value:0},lowSnow:{value:0},lowWet:{value:0},lowSeason:{value:0}}
 const vertex=`
  #include <begin_vertex>
  {
   mat4 ML=modelMatrix*instanceMatrix;vec3 bL=ML[3].xyz,tL=cameraPosition-bL;float dL=length(tL);vec2 fL=normalize(tL.xz+vec2(1e-4,0.));
   float leanL=clamp(atan(tL.y,length(tL.xz))*.85-.05,0.,1.25),growL=1.-smoothstep(70.,115.,dL+30.*lowI.y);
   vec3 upL=vec3(-fL.x*sin(leanL),cos(leanL),-fL.y*sin(leanL));
   float swayL=lowI.x<4.?lowWind*.012*uv.y*uv.y*(sin(lowTime*1.9+bL.x*.5+bL.z*.3)+.4*sin(lowTime*4.3+bL.x*2.)):0.;
   transformed=(vec3(fL.y,0.,-fL.x)*(position.x+swayL)+upL*position.y)*growL;
   vLow=vec4(lowI.y>.5?1.-uv.x:uv.x,uv.y,lowI.x,lowI.y);
   vLowN=normalize(vec3(0.,1.,0.)*.85+vec3(fL.x,0.,fL.y)*.45+vec3(fL.y,0.,-fL.x)*(uv.x-.5)*.7);
  }
 `
 const head='attribute vec2 lowI; varying vec4 vLow; varying vec3 vLowN; uniform float lowTime,lowWind;\n',frag='varying vec4 vLow; varying vec3 vLowN; uniform lowp sampler2DArray lowSet; uniform float lowSnow,lowWet,lowSeason;\n'
 const m=new T.MeshLambertMaterial({side:T.DoubleSide,alphaToCoverage:true,alphaTest:.01});m.userData={lidar:'leaf',sprays:true}
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,U);s.vertexShader=head+s.vertexShader.replace('#include <begin_vertex>',vertex)
  s.fragmentShader=frag+s.fragmentShader.replace('#include <map_fragment>',`
   vec4 cL=texture(lowSet,vLow.xyz);vec2 ax=dFdx(vLow.xy)*512.,ay=dFdy(vLow.xy)*512.;float lodL=max(0.,.5*log2(max(dot(ax,ax),dot(ay,ay))));
   float cutL=mix(.45,.14,clamp(lodL/3.5,0.,1.)),aL=clamp((cL.a-cutL)/max(fwidth(cL.a),.001)+.5,0.,1.);if(aL<.02)discard;
   float greenL=smoothstep(0.,.3,(cL.g-max(cL.r,cL.b))/max(.01,cL.g)),lumL=dot(cL.rgb,vec3(.2126,.7152,.0722));
   if(lowSeason>.5)cL.rgb=mix(cL.rgb,vec3(1.25,.86,.42)*lumL*1.15,greenL*(lowSeason>1.5?.85:.55));
   cL.rgb=mix(vec3(lumL),cL.rgb,.80)*(vLow.z<.5?.62:vLow.z<1.5?.50:vLow.z<2.5?.44:vLow.z<3.5?.70:.85);
   cL.rgb*=mix(.42,1.,smoothstep(0.,.5,vLow.y))*mix(vec3(.90,.94,.92),vec3(1.10,1.04,.96),fract(vLow.w*7.7))*(1.-.3*lowWet);
   cL.rgb=mix(cL.rgb,vec3(.64,.67,.71),lowSnow*smoothstep(.02,.2,lumL+.12*vLow.y)*.75);
   diffuseColor=vec4(cL.rgb,aL);
  `).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(vLowN,0.)).xyz);')
 }
 m.customProgramCacheKey=()=>'photo-low';illuminance.affect(m,'site-plain');{const k=m.customProgramCacheKey;m.customProgramCacheKey=()=>'photo-low'+k.call(m)}adopt(m)
 const cut=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});cut.customProgramCacheKey=()=>'photo-low-cut'
 cut.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=head+s.vertexShader.replace('#include <begin_vertex>',vertex);s.fragmentShader=frag+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nvec4 lowD=texture(lowSet,vLow.xyz);if(lowD.a<.4)discard;diffuseColor.rgb=lowD.rgb;')}
 const card=new T.PlaneGeometry(1,1).translate(0,.5,0),at=Object.fromEntries(PHOTO_LOW.map((q,i)=>[q.name,i]))
 function scatter(group,w,x0,z0,side){
  const {land,net}=w,cx=x0+side/2,cz=z0+side/2,open=land.clear(cx,cz);if(open>side*.75+70&&!w.trail)return null
  const lx=cx-net.origin.x,ly=net.origin.z-cz,pad=w.pads?.find(p=>lx>p.x0&&lx<p.x1&&ly>p.y0&&ly<p.y1)?.name;if(pad)return null
  const boxes=solidsNear(w,cx,cz,side*1.1).filter(b=>b.w>1||b.kind==='building'),rows=[],N=Math.round(side*side/4.2)
  for(let k=0;k<N;k++){
   const x=x0+side*hash(cx,cz,k*4+1),z=z0+side*hash(cx,cz,k*4+2),u=hash(cx,cz,k*4+3),v=hash(cx,cz,k*4+4),wild=noise(x*.071+3,z*.071),patch=noise(x*.23,z*.23+7)
   // Plants grow in groups: thick inside a patch, next to nothing between.
   const thick=max(0,noise(x*.055+3,z*.055)-.47)*3.4+max(0,patch-.70)*1.2;if(u>thick*(.45+wild))continue
   const road=land.clear(x,z);if(road<.9||road>75&&!w.trail)continue
   const soil=w.soil(x,z);if(soil==='sand'||soil==='rock'||soil==='mud')continue
   if(w.land.mouth?.(x,z)||road<9&&net.locate(x,z)||w.floors.some(f=>x>f.x0-.4&&x<f.x1+.4&&z>f.z0-.4&&z<f.z1+.4))continue
   if(boxes.some(b=>{const dx=x-b.x,dz=z-b.z,r=b.r??0;return abs(dx*cos(b.h??0)+dz*sin(b.h??0))<(b.w??2*r)/2+.5&&abs(dx*sin(b.h??0)-dz*cos(b.h??0))<(b.l??2*r)/2+.5}))continue
   if(w.trail&&road<30&&abs(net.projectOn(w.trail,x,z).t+2.1)<1.75)continue
   const wood=w.trail&&(soil==='dirt'||noise(x*.021+40,z*.021)>.62)
   const name=wood?v<.34?'fern':v<.60?'heather':v<.80?'drygrass':v<.93?'greengrass':v<.985?'brush':'stump':v<.20+.75*wild?'drygrass':'greengrass'
   const i=at[name],q=PHOTO_LOW[i],h=q.H*(.62+.62*hash(cx,cz,k*4+9))*(road<3?.7:1),y=land.height(x,z);rows.push([x,y-.03*h,z,h*q.aspect,h,i,hash(cx,cz,k*4+11)])
  }
  if(!rows.length)return null
  const g=new T.BufferGeometry();for(const k in card.attributes)g.setAttribute(k,card.attributes[k]);g.setIndex(card.index)
  const I=new Float32Array(rows.length*2),inst=new T.InstancedMesh(g,m,rows.length),M=new T.Matrix4()
  rows.forEach(([x,y,z,wd,h,i,r],k)=>{M.makeScale(wd,h,wd);M.setPosition(x,y,z);inst.setMatrixAt(k,M);I[k*2]=i;I[k*2+1]=r})
  // The card has one scale for width in every direction.
  g.setAttribute('lowI',new T.InstancedBufferAttribute(I,2));inst.customDepthMaterial=cut;inst.castShadow=false;inst.receiveShadow=true;inst.name='photo-low';inst.userData.range=[0,130];inst.computeBoundingSphere();group.add(inst);return inst
 }
 const seasons={spring:-1,summer:0,autumn:1,winter:2}
 return {scatter,material:m,update({time=0,wind=0,snow=0,wet=0,season=0}={}){U.lowTime.value=time;U.lowWind.value=wind;U.lowSnow.value=snow;U.lowWet.value=wet;U.lowSeason.value=typeof season==='string'?seasons[season]??0:season}}
}
