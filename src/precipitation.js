import * as T from 'three'
import {random} from './sim.js'

// World-space precipitation, integrated over a short shutter interval.
// The optical pass projects each camera separately at the same clock tick.
export function showers(scene){
 const count=9200,r=random(9823)
 const seeds=new Float32Array(count*4)
 for(let i=0;i<seeds.length;i++)seeds[i]=r()
 const geometry=new T.InstancedBufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
 geometry.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
 geometry.setIndex([0,1,2,2,1,3])
 const u={motion:{value:new T.Vector4()},origin:{value:new T.Vector4()},base:{value:0},sunlight:{value:1}}
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,uniforms:u,
  vertexShader:`
   attribute vec4 seed;
   uniform vec4 motion,origin;
   uniform float sunlight,base;
   varying vec2 shape;
   varying float opacity,frozen;
   void main(){
    float snow=motion.z;
    float t=origin.z;
    float radius=seed.w;
    float speed=mix(5.2+radius*3.6,.69+1.14*radius,snow);
    float drift=(seed.w*.28+.45)*origin.w;
    float wave=sin(seed.z*97.+t*1.53);
    vec3 drop=seed.xyz*vec3(40.,18.,40.)+t*vec3(drift,-speed,0.);
    drop.x+=snow*wave*.42;
    drop.y=mod(drop.y,18.);
    drop.xz=origin.xy+mod(drop.xz-origin.xy+20.,40.)-20.;
    vec3 relative=vec3(drift-motion.x,-speed,-motion.y);
    vec3 p=(viewMatrix*vec4(drop.x,drop.y+base,drop.z,1.)).xyz;
    vec3 v=mat3(viewMatrix)*relative;
    float depth=max(.05,-p.z);
    vec2 dir=v.xy+p.xy*v.z/depth;
    float len=length(dir);
    dir=len>.0001?dir/len:vec2(0.,-1.);
    float size=mix(.00075+.00081*radius,.0027+.0042*radius,snow);
    float width=max(size,depth*.00136);
    float streak=clamp(len*mix(.006,.003,snow),width*1.48,mix(.16,.047,snow));
    p.xy+=width*position.x*vec2(-dir.y,dir.x)+dir*(position.y-.5)*(streak+width);
    shape=vec2(position.x,position.y);
    float fade=smoothstep(.86,2.4,depth)*(1.-smoothstep(12.,20.,depth));
    opacity=fade*min(1.,size/width)*mix(.36,.61,snow)*(.52+.48*radius)*(.45+.55*sunlight);
    opacity*=smoothstep(.0,.075,drop.y);
    frozen=snow;
    gl_Position=projectionMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   varying vec2 shape;
   varying float opacity,frozen;
   uniform float sunlight;
   void main(){
    float edge=length(vec2(shape.x,(shape.y-.5)*mix(1.19,1.97,frozen)));
    gl_FragColor=vec4(vec3(.86,.917,.982)*(.24+.93*sunlight),opacity*(1.-smoothstep(.16,1.,edge)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const mesh=new T.Mesh(geometry,material)
 mesh.frustumCulled=false;mesh.visible=false
 mesh.layers.set(1)
 scene.add(mesh)
 return (e,time,w,day)=>{
  const snow=w.snow>w.rain
  mesh.visible=w.roadWeather===true&&Math.max(w.snow,w.rain)>0
  if(!mesh.visible)return
  geometry.instanceCount=Math.floor(count*Math.max(w.snow,w.rain))
  u.sunlight.value=day;u.base.value=w.base??0
  u.origin.value.set(e.x,e.z,time,w.wind)
  u.motion.value.set(e.v*Math.sin(e.h),-e.v*Math.cos(e.h),+snow,0)
 }
}
