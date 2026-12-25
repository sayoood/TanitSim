import * as T from 'three'
import {sprayPackets,maxPackets,lifeTicks} from './spray-path.js'

// Closed volumes in world space. Integrate an ellipsoid density along the
// view ray. The bounding polyhedron supplies coverage, depth and parallax.
export function noiseField(){
 const bytes=new Uint8Array(32*32*32)
 let x=197361
 for(let i=0;i<bytes.length;i++){
  x^=x<<13;x^=x>>>17;x^=x<<5;bytes[i]=x&255
 }
 const t=new T.Data3DTexture(bytes,32,32,32)
 t.format=T.RedFormat;t.minFilter=t.magFilter=T.LinearFilter
 t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.needsUpdate=true
 return t
}

export function layer(scene,u,flecks,tone='.34,.394,.46',count=maxPackets){
 const base=new T.IcosahedronGeometry(1,flecks?0:1)
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',base.getAttribute('position'))
 const stride=12
 const buffer=new T.InstancedInterleavedBuffer(new Float32Array(count*stride*(flecks?3:1)),stride)
 buffer.setUsage(T.DynamicDrawUsage)
 for(const [i,name] of ['centre','extent','axis'].entries())
  g.setAttribute(name,new T.InterleavedBufferAttribute(buffer,4,i*4))
 const m=new T.ShaderMaterial({
  uniforms:u,transparent:true,side:T.BackSide,depthWrite:false,
  defines:flecks?{DROPS:1}:{},
  vertexShader:`
   attribute vec4 centre,extent,axis;
   uniform vec4 head;
   uniform float daylight;
   varying vec3 localPos,rayOrigin,noiseP;
   varying float opacity,intensity;
   void main(){
    vec3 side=vec3(axis.y,0.,axis.x);
    vec3 rear=vec3(-axis.x,0.,axis.y);
    vec3 v=position*extent.xyz;
    vec3 point=centre.xyz+v.x*side+v.z*rear+vec3(0.,v.y,0.);
    vec3 p=cameraPosition-centre.xyz;
    localPos=position;
    rayOrigin=vec3(dot(p,side),p.y,dot(p,rear))/extent.xyz;
    noiseP=position*axis.z+vec3(centre.w,axis.w,extent.y*4.);
    opacity=extent.w;
    vec2 d=centre.xz-head.xy;
    float z=max(0.,dot(d,head.zw));
    float across=abs(dot(d,vec2(head.w,-head.z)));
    float beam=smoothstep(.35,2.4,z)*(1.-smoothstep(20.,51.,z))*
      (1.-smoothstep(.85+z*.10,2.4+z*.29,across));
    intensity=mix(.025+beam*.66,.85,daylight);
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
   }`,
  fragmentShader:`
   uniform highp sampler3D cloud;
   varying vec3 localPos,rayOrigin,noiseP;
   varying float opacity,intensity;
   void main(){
    vec3 d=localPos-rayOrigin;
    vec3 q=localPos-d*(dot(localPos,d)/max(dot(d,d),1.e-7));
    float edge=max(0.,1.-dot(q,q));
    #ifdef DROPS
     float alpha=opacity*edge;
     vec3 light=vec3(.83,.916,1.)*1.65;
    #else
     float swirl=texture(cloud,noiseP).r;
     float fine=texture(cloud,noiseP*3.1).r;
     float density=max(.0,1.58*swirl+fine*.96-.31);
     float alpha=1.-exp(-opacity*edge*edge*density);
     vec3 light=vec3(${tone});
    #endif
    gl_FragColor=vec4(intensity*light,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const o=new T.Mesh(g,m)
 o.name=flecks?'Tyre droplets':'Tyre mist'
 o.frustumCulled=false;o.visible=false;o.layers.set(1)
 o.renderOrder=flecks?4:3
 scene.add(o)
 let n=0
 function add(x,y,z,seed,rx,ry,rz,a,s,c,k,t){
  if(n>=buffer.count||a<.0005)return
  const p=buffer.array,i=stride*n++
  p[i]=x;p[i+1]=y;p[i+2]=z;p[i+3]=seed
  p[i+4]=rx;p[i+5]=ry;p[i+6]=rz;p[i+7]=a
  p[i+8]=s;p[i+9]=c;p[i+10]=k;p[i+11]=t
 }
 function finish(){
  o.visible=n>0;g.instanceCount=n
  if(n){
   buffer.clearUpdateRanges()
   buffer.addUpdateRange(0,n*stride)
   buffer.needsUpdate=true
  }
  n=0
 }
 return {add,finish}
}

const {exp,min,sin,cos,pow}=Math
export function tyreWake(scene){
 const u={cloud:{value:noiseField()},head:{value:new T.Vector4()},daylight:{value:1}}
 const mist=layer(scene,u,false),drops=layer(scene,u,true)
 let wind=0
 function release(x,z,s,c,side,speed,scale,t,seed,snow){
  // Airborne cloud and larger ballistic groups share the contact point.
  const a=(seed&1023)/1023,b=(seed>>>10&1023)/1023,d=(seed>>>20)/4095
  const p=min(speed/26,1),k=1-exp(-t/.16)
  const drift=wind*.14*(t-.21*(1-exp(-t/.21)))
  const back=.08+(.026*speed+.2*(b-.5))*k
  const lateral=side*(.01+(-.08+.18*p+.46*(d-.5))*k)
  const y=.055+k*(.035+p*.245+.112*a)+.115*t-.085*t*t
  const age=t*60/lifeTicks,fade=min(1,(t+.004)/.07)*pow(1-age,1.65)
  const alpha=.12*scale*(.25+p)*fade*(snow?1.56:1)
  mist.add(x-s*back+c*lateral+drift,y,z+c*back+s*lateral,d,
    .17+k*(.29+.17*p)+.32*t,.094+k*(.11+.18*p)+t*.16,.19+speed*.029+k*.23+t*.22,
    alpha,s,c,.078+t*.048,t*.127)
  if(t>.55)return
  for(let i=0;i<3;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const j=(seed&1023)/1023,r=(seed>>>10&1023)/1023,q=(seed>>>20)/4095
   const tau=(snow?.095:.14)+.13*r
   const travel=tau*(1-exp(-t/tau))
   const h=.035+min(4.5,speed*(.18+.16*j))*travel-9.81*tau*(t-travel)
   if(h<.013)continue
   const trailing=.07+speed*(.05+.43*r)*travel
   const outward=side*(.085+(q-.17)*speed*.18*travel)
   const size=(.006+.009*j)*(snow?1.54:1)
   drops.add(x-s*trailing+c*outward+wind*.18*(t-travel),h,z+c*trailing+s*outward,r,
     size,size*.8,size*(snow?1.1:2.8),scale*.33*(1-t/.55),s,c,0,0)
  }
 }
 return (s,w,day)=>{
  const e=s.ego
  u.daylight.value=day
  u.head.value.set(e.x,e.z,sin(e.h),-cos(e.h))
  wind=w.wind??0
  sprayPackets(s,w,release)
  mist.finish();drops.finish()
 }
}
