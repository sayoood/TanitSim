// Grass around the car: a dense lawn close by and a thinner ring behind it.
// Cells fill slices of one instanced mesh, so a drive refills only the
// cells that come into range.
import {mixedAt,MID as BED} from './mixed.js'
import * as T from 'three'
import {noise} from './land.js'
import {solidsNear} from './site.js'
const {sin,cos,abs,floor,hypot,PI,min,max}=Math
const hash=(a,b,c)=>{let n=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)+Math.imul(c|0,1442695041)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
function tuft(blades,wide){
 const p=[],n=[],c=[],ix=[]
 for(let i=0;i<blades;i++){
  const a=i*2.4,r=wide*(.1+.9*((i*7)%blades)/blades),h=.55+.45*((i*5)%blades)/blades,lean=.10+.34*((i*3)%blades)/blades,w=.0055+.0025*(i%3),x=r*cos(a*1.7),z=r*sin(a*1.7),dx=cos(a),dz=sin(a),sx=-dz*w,sz=dx*w,o=p.length/3
  for(const [t,k] of [[0,1],[.5,.85],[1,0]]){
   const y=h*t*(1-.18*lean*t),b=lean*t*t*.8,X=x+dx*b,Z=z+dz*b
   for(const s of k?[-1,1]:[0]){p.push(X+sx*k*s,y,Z+sz*k*s);const m=hypot(dx*.3+sx*s*20,1,dz*.3+sz*s*20);n.push((dx*.3+sx*s*20)/m,1/m,(dz*.3+sz*s*20)/m);c.push(t)}
  }
  ix.push(o,o+1,o+2,o+1,o+3,o+2,o+2,o+3,o+4)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('tip',new T.Float32BufferAttribute(c,1));g.setIndex(ix);g.userData.shared=true;return g
}
export function siteGrass(root,lightField){
 const clock={bladeTime:{value:0},bladeWind:{value:0},bladeSnow:{value:0},bladeEye:{value:new T.Vector3()},bladeSeason:{value:0}}
 function material(near,far){
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,clock)
   shader.vertexShader='attribute float tip; varying float vTip; varying vec3 vTone; uniform float bladeTime,bladeWind; uniform vec3 bladeEye;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vTip=tip;
    {
     vec3 at=instanceMatrix[3].xyz;float d=distance(at.xz,bladeEye.xz),keep=fract(sin(dot(at.xz,vec2(12.98,78.23)))*43758.5),fade=1.-smoothstep(${near.toFixed(1)},${far.toFixed(1)},d+keep*${((far-near)*.6).toFixed(1)});
     transformed*=fade;
     float s=sin(bladeTime*1.7+at.x*.35+at.z*.22)+.5*sin(bladeTime*3.9+at.x*1.3);
     transformed.xz+=vec2(.8,.6)*s*bladeWind*.006*tip*tip;
     vTone=instanceColor;
    }
   `).replace('#include <color_vertex>','')
   shader.fragmentShader='varying float vTip; varying vec3 vTone; uniform float bladeSnow,bladeSeason;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    diffuseColor.rgb=vTone*mix(.62,1.42,vTip);
    if(bladeSeason>1.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.13,.075)*mix(.6,1.3,vTip),.6);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.81,.85),smoothstep(.1,.7,bladeSnow)*vTip);
   `).replace('#include <color_fragment>','').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(mix(vNormal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.55));')
  }
  mat.customProgramCacheKey=()=>'site-grass'+near
  return mat
 }
 // [cell size, tufts per cell, reach in cells, blades, tuft radius, fade]
 const rings=[[4,150,5,7,.075,14,20.5],[8,190,6,11,.17,34,49]].map(([side,per,reach,blades,wide,near,far],r)=>{
  const cells=(2*reach+1)**2,inst=new T.InstancedMesh(tuft(blades,wide),material(near,far),cells*per);inst.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cells*per*3),3)
  inst.frustumCulled=false;inst.receiveShadow=true;inst.castShadow=false;inst.name='grass'+r;inst.userData.rasterSkip=true;lightField.attach(inst)
  return {side,per,reach,cells,inst,r,slots:new Map(),free:[],M:inst.instanceMatrix.array,C:inst.instanceColor.array}
 })
 let world=null
 function clear(g){g.slots.clear();g.free.length=0;for(let i=0;i<g.cells;i++)g.free.push(i);g.M.fill(0);g.inst.instanceMatrix.needsUpdate=true}
 function fill(w,g,slot,i,j){
  const {land,net}=w,{side,per,M,C,r}=g,o=slot*per,x0=i*side,z0=j*side
  M.fill(0,o*16,(o+per)*16)
  const cx=x0+side/2,cz=z0+side/2,lx=cx-net.origin.x,ly=net.origin.z-cz,pad=w.pads?.find(p=>lx>p.x0&&lx<p.x1&&ly>p.y0&&ly<p.y1)?.name
  if(['us','cn'].includes(pad))return
  const near=land.clear(cx,cz)<side*.7+7,boxes=near||pad?solidsNear(w,cx,cz,side).filter(b=>b.kind==='building'||b.w>3):[]
  for(let k=0;k<per;k++){
   const x=x0+side*hash(i,j,k*3+1+r),z=z0+side*hash(i,j,k*3+2+r),u=hash(i,j,k*3+3+r)
   const wild=noise(x*.13,z*.13),bare=w.soil(x,z);if(bare!=='grass'&&(bare!=='dirt'||wild<.5)||u>(bare==='dirt'?.5:.62)+.9*wild)continue
   // Between the wheel strips and ruts of the mixed course grass grows as well, kept low by the cars.
   const bed=near?net.locate(x,z):null,mown=bed?.road?.mixed?mixedAt(bed.s,bed.t-BED):null
   if(land.mouth?.(x,z)||bed&&!(mown&&mown.grass>.72&&mown.wet<.3)||w.floors.some(f=>x>f.x0-.2&&x<f.x1+.2&&z>f.z0-.2&&z<f.z1+.2))continue
   if(boxes.some(b=>{const dx=x-b.x,dz=z-b.z;return abs(dx*cos(b.h)+dz*sin(b.h))<b.w/2+.1&&abs(dx*sin(b.h)-dz*cos(b.h))<b.l/2+.1}))continue
   if(w.trail&&near){const q=abs(net.projectOn(w.trail,x,z).t+2.1);if(q>.40&&q<1.42||q<2.1&&u>.45)continue}
   const h=((pad?.06:.075)+(pad?.05:.27)*wild*wild*wild+.05*u)*(r?1.25:1)*(mown?.55:1),s=.75+.6*u,a=u*40,q=(o+k)*16,y=(mown?bed.y+mown.dy:land.height(x,z))-.015
   M[q]=cos(a)*s;M[q+2]=-sin(a)*s;M[q+5]=h;M[q+8]=sin(a)*s;M[q+10]=cos(a)*s;M[q+12]=x;M[q+13]=y;M[q+14]=z;M[q+15]=1
   const dry=min(1,max(0,(noise(x*.05+9,z*.05)-.42)*2.4+.35*(u-.5))),c=(o+k)*3
   C[c]=.075+.105*dry;C[c+1]=.098+.055*dry;C[c+2]=.032+.030*dry
  }
 }
 return {inst:{removeFromParent(){for(const g of rings)g.inst.removeFromParent()}},clock,update(w,e,cam,weather,time){
  if(world!==w){world=w;for(const g of rings)clear(g)}
  for(const g of rings){
   if(g.inst.parent!==root)root.add(g.inst)
   const ci=floor(e.x/g.side),cj=floor(e.z/g.side);let changed=false
   for(const [k,s] of g.slots)if(abs(s.i-ci)>g.reach||abs(s.j-cj)>g.reach){g.M.fill(0,s.n*g.per*16,(s.n+1)*g.per*16);g.free.push(s.n);g.slots.delete(k);changed=true}
   for(let i=ci-g.reach;i<=ci+g.reach;i++)for(let j=cj-g.reach;j<=cj+g.reach;j++){const k=i+','+j;if(g.slots.has(k))continue;const n=g.free.pop();g.slots.set(k,{n,i,j});fill(w,g,n,i,j);changed=true}
   if(changed){g.inst.instanceMatrix.needsUpdate=true;g.inst.instanceColor.needsUpdate=true}
  }
  clock.bladeTime.value=time;clock.bladeWind.value=weather.wind??3;clock.bladeSnow.value=weather.snow;clock.bladeSeason.value=weather.season==='winter'?2:0;clock.bladeEye.value.set(e.x,0,e.z)
 }}
}
