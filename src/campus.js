// Oriented Gaussian ellipsoids in the same world and depth buffer as traffic.
// Splat centres, six covariance terms and degree-zero radiance from the GLB.
// A linear counting sort only depends on the camera's optical axis, so pure
// translations, fixed rigs and repeat renders can reuse the same order.
import * as T from 'three'
export const campusStation=452
export async function districtScan(){
 const res=await fetch('public/campus88.glb')
 if(!res.ok)throw Error('Missing 3DGS tile')
 const bytes=await res.arrayBuffer(),head=new DataView(bytes)
 if(head.getUint32(0,true)!==0x46546c67||head.getUint32(8,true)!==bytes.byteLength)throw Error('Incomplete 3DGS tile')
 const size=head.getUint32(12,true),base=28+size
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)))
 const n=json.accessors[0].count
 if(json.asset.extras.type!=='gaussian-covariance-v1'||json.asset.extras.station!==campusStation||
    !Number.isInteger(n)||n<1||n>650000||base+n*40!==bytes.byteLength)throw Error('Unexpected 3DGS layout')
 const read=(i,A)=>new A(bytes,base+json.bufferViews[i].byteOffset,json.bufferViews[i].byteLength/A.BYTES_PER_ELEMENT)
 const p=read(0,Float32Array),color=read(1,Uint8Array),a=read(2,Float32Array),b=read(3,Float32Array),c=read(4,Float32Array)
 const h=Math.ceil(n/1024),data=new Float32Array(1024*h*12)
 for(let i=0,k=0;i<n;i++,k+=12){
  data[k]=p[3*i];data[k+1]=p[3*i+1];data[k+2]=p[3*i+2]
  data[k+3]=color[4*i+3]/255
  data[k+4]=a[3*i];data[k+5]=a[3*i+1];data[k+6]=a[3*i+2]
  data[k+7]=b[2*i];data[k+8]=b[2*i+1];data[k+9]=c[i]
  data[k+10]=color[4*i]*65536+color[4*i+1]*256+color[4*i+2]
 }
 return {n,h,p:p.slice(),data}
}
function texture(data,width,height,fmt,type){
 const t=new T.DataTexture(data,width,height,fmt,type)
 t.needsUpdate=true
 return t
}
const vertex=`
uniform highp usampler2D sequence;
uniform sampler2D samplesGS;
uniform vec2 viewport;
varying vec2 ellipse;
varying vec4 tint;
void main(){
 int i=gl_InstanceID;
 #ifndef DEPTH_PASS
  i=int(texelFetch(sequence,ivec2(i%1024,i/1024),0).r);
 #endif
 ivec2 at=ivec2((i%1024)*3,i/1024);
 vec4 data=texelFetch(samplesGS,at,0);
 vec4 center=modelViewMatrix*vec4(data.xyz,1.);
 vec4 clip=projectionMatrix*center;
 gl_Position=vec4(-2.,-2.,2.,1.);
 if(clip.w<.14||any(greaterThan(abs(clip.xy),vec2(clip.w*1.14+.6))))return;
 vec4 a=texelFetch(samplesGS,at+ivec2(1,0),0);
 vec4 b=texelFetch(samplesGS,at+ivec2(2,0),0);
 mat3 cov=mat3(a.xyz,vec3(a.y,a.w,b.x),vec3(a.z,b.x,b.y));
 vec2 f=.5*viewport*vec2(projectionMatrix[0][0],projectionMatrix[1][1])/clip.w;
 vec3 j=vec3(f.x,0.,f.x*center.x/clip.w)*mat3(modelViewMatrix);
 vec3 k=vec3(0.,f.y,f.y*center.y/clip.w)*mat3(modelViewMatrix);
 float xx=dot(j,cov*j)+.28,xy=dot(j,cov*k),yy=dot(k,cov*k)+.28;
 // Cholesky factor of J * covariance * J^T plus the reconstruction filter.
 float u=sqrt(xx),v=xy/u,w=sqrt(max(.01,yy-v*v));
 float limit=min(2.94,sqrt(2.*log(255.*data.w)));
 ellipse=position.xy*limit;
 vec2 delta=vec2(ellipse.x*u,ellipse.x*v+ellipse.y*w);
 clip.xy+=delta*(2.*clip.w/viewport);
 gl_Position=clip;
 tint=vec4(floor(b.z/65536.),mod(floor(b.z/256.),256.),mod(b.z,256.),255.*data.w)/255.;
}`
const fragment=`
varying vec2 ellipse;
varying vec4 tint;
uniform vec3 lighting;
uniform vec3 hazeColor;
uniform float haze;
uniform float fade,measured;
void main(){
 float a=tint.a*fade*exp(-.5*dot(ellipse,ellipse));
 #ifdef DEPTH_PASS
  if(a<.26)discard;
  float cm=clamp(floor(100./gl_FragCoord.w+.5),1.,65535.);
  gl_FragColor=vec4(floor(cm/256.),mod(cm,256.),0.,0.)/255.;
 #else
  if(a<.006)discard;
  vec3 c=pow(tint.rgb,vec3(2.2))*lighting;
  if(measured>.5){
   // Undo the camera curve that the photographs of the scan already hold.
   vec3 y=min(pow(tint.rgb,vec3(2.2)),vec3(.8));
   c=.69*pow(y,vec3(.65))/(1.-y)*lighting;
  }
  float fog=haze/gl_FragCoord.w;
  gl_FragColor=vec4(mix(hazeColor,c,exp(-fog*fog)),min(a,.992));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 #endif
}`
export function campus(scene,{n,h,p,data}){
 const tex=texture(data,3072,h,T.RGBAFormat,T.FloatType)
 const uniforms={samplesGS:{value:tex},sequence:{value:null},viewport:{value:new T.Vector2()},
  lighting:{value:new T.Vector3(1,1,1)},hazeColor:{value:scene.fog.color},haze:{value:0},fade:{value:1},measured:{value:0}}
 const shader={uniforms,vertexShader:vertex,fragmentShader:fragment}
 const m=new T.ShaderMaterial({...shader,transparent:true,depthWrite:false})
 const depth=new T.ShaderMaterial({...shader,defines:{DEPTH_PASS:1},blending:T.NoBlending})
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 g.setIndex([0,1,2,0,2,3]);g.instanceCount=n
 g.boundingSphere=new T.Sphere(new T.Vector3(0,5,-5),29)
 const o=new T.Mesh(g,m)
 o.userData.gaussianDepth=depth
 o.position.z=-campusStation;o.name='3DGS City · Campus crossing';o.visible=false;o.renderOrder=-5
 scene.add(o)
 const counts=new Uint32Array(32768),bins=new Uint16Array(n)
 const cache=[],vp=new T.Vector4()
 const stats={count:n,sorts:0,passes:0,depth:0,visible:false}
 function order(x,y,z){
  const found=cache.findIndex(c=>Math.abs(x-c.x)+Math.abs(y-c.y)+Math.abs(z-c.z)<.00015)
  if(found>=0){
   const old=cache.splice(found,1)[0];cache.unshift(old)
   return old.tex
  }
  const item=cache.length===5?cache.pop():{tex:texture(new Uint32Array(1024*h),1024,h,T.RedIntegerFormat,T.UnsignedIntType)}
  const out=item.tex.image.data
  counts.fill(0)
  for(let i=0,k=0;i<n;i++,k+=3){
   // eye Z is negative in front, so sort from smallest to largest.
   const b=Math.max(0,Math.min(32767,16384+480*(p[k]*x+p[k+1]*y+p[k+2]*z)))|0
   bins[i]=b;counts[b]++
  }
  for(let i=0,t=0;i<counts.length;i++){const c=counts[i];counts[i]=t;t+=c}
  for(let i=0;i<n;i++)out[counts[bins[i]]++]=i
  stats.sorts++
  item.tex.needsUpdate=true
  cache.unshift(Object.assign(item,{x,y,z}))
  return item.tex
 }
 o.onBeforeRender=(renderer,scene,cam,geo,material)=>{
  renderer.getCurrentViewport(vp);uniforms.viewport.value.set(vp.z,vp.w)
  if(material===depth){stats.depth++;return}
  const a=cam.matrixWorldInverse.elements
  uniforms.sequence.value=order(a[2],a[6],a[10])
  stats.passes++
 }
 return {stats,update(s,w,day,photo=null){
  const e=s.ego
  stats.visible=o.visible=(s.cfg?.cityScan??s.cityScan)===true&&Math.abs(e.z+campusStation)<158&&Math.abs(e.x)<88
  const t=Math.max(0,Math.min(1,(158-Math.abs(e.z+campusStation))/40,(88-Math.abs(e.x))/24))
  uniforms.fade.value=t*t*(3-2*t)
  uniforms.haze.value=scene.fog.density
  const factor=.026+.62*day*(1-.38*w.clouds-.22*w.rain)
  uniforms.lighting.value.set(factor*1.04,factor,factor*.96)
  uniforms.measured.value=photo?1:0
  if(photo){
   // Relative to the clear midday sun of the original photographs.
   const level=(.86*photo.direct+photo.ambient)/6.1*.27+.006
   uniforms.lighting.value.fromArray(photo.balance.map(v=>level/v))
   uniforms.haze.value=.0011+.010*w.fog*w.fog+.0021*w.rain+.003*w.snow
  }
 }}
}
