// Distances in metres from the garage datum. The same fixture coordinates
// drive the visible luminaires, irradiance and sealed floor reflections.
import {H,Z} from './garage.js'
export const runs=[-13.5,-2.4,2.4]
export const pitch=6, mounting=3.158
export const lightRows=Array.from({length:9},(_,i)=>(i-4)*pitch)
export function beams(p,side){
 const a=p?.grade??0, level=p?.y??0
 const intensity=side<0?439:528
 return {
  light:intensity,
  lamp:level+.73+2.35*Math.tan(a),
  aim:level+(side<0?-.54:-.19)+22*Math.tan(a)
 }
}
const position=`
 varying vec3 vDeckPoint;
`
const space=`
 #include <project_vertex>
 vec4 localDeck=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 localDeck=instanceMatrix*localDeck;
 #endif
 vDeckPoint=(modelMatrix*localDeck).xyz-vec3(0.,0.,${Z.toFixed(1)});
`
const field=`
 float station(float z){
  return z-clamp(floor(z/${pitch.toFixed(1)}+.5),-4.,4.)*${pitch.toFixed(1)};
 }
 float across(float x){
  return min(abs(x+${(-runs[0]).toFixed(1)}),abs(abs(x)-${runs[2].toFixed(1)}));
 }
 float irradiance(vec2 d,float h){
  d.x=max(0.,d.x-.58);
  float q=h*h/(h*h+dot(d,d));
  return q*q;
 }
`
function bind(m,key,paint,finish=''){
 m.customProgramCacheKey=()=>key
 m.onBeforeCompile=s=>{
  s.vertexShader=position+s.vertexShader.replace('#include <project_vertex>',space)
  s.fragmentShader=position+field+s.fragmentShader.replace('#include <map_fragment>',paint)
    .replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>')
 }
 return m
}
export function lineConcrete(m){
 return bind(m,'cast-deck-100',`
  vec3 p=vDeckPoint;
  float y=mod(p.y+.001,${H.toFixed(2)})-.001;
  vec3 n=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
  vec2 uv=n.y>.6?p.xz:n.x>.6?p.zy:p.xy;
  vec3 castSlab=texture2D(map,uv/vec2(4.4,2.8)).rgb;
  float grit=texture2D(map,uv.yx*.76).g;
  float daylight=irradiance(vec2(across(p.x),station(p.z)),1.54);
  float rim=1.-smoothstep(.0,.32,min(y,abs(y-3.33)));
  float rows=abs(station(p.z));
  float rib=abs(rows-3.);
  float occlusion=1.-.33*exp(-rib*5.);
  float strip=cos(p.x*.62);
  float wall=clamp(1.-abs(abs(p.z)-25.)*2.,0.,1.);
  float wash=wall*exp(-abs(y-2.27)*.62)*(.48+.62*strip*strip);
  float base=.86+1.65*daylight+wash;
  float falloff=mix(base*(1.-rim*.36),(.92+2.95*daylight)*occlusion,n.y);
  vec3 concrete=mix(castSlab,vec3(castSlab.g),.74);
  diffuseColor.rgb*=(concrete*1.52+.22*grit+.18)*falloff;
 `)
}
export function coat(m){
 return bind(m,'coated-deck-100',`
  vec2 p=vDeckPoint.xz;
  float y=mod(vDeckPoint.y+.01,${H.toFixed(2)})-.01;
  float groupLight=irradiance(vec2(across(p.x),station(p.y)),2.35);
  float corners=1.-smoothstep(.0,.22,abs(y));
  diffuseColor.rgb*=(.63+groupLight*1.23)*(1.-corners*.44);
 `)
}
export function sealed(m){
 return bind(m,'sealed-deck-100',`
  vec2 p=vDeckPoint.xz;
  vec3 slab=texture2D(map,p*.126).rgb;
  float mottling=texture2D(map,.356*p.yx).r;
  float dust=texture2D(map,p*.052).g;
  float grain=texture2D(map,1.87*p).g;
  vec2 seam=abs(mod(p+3.,6.)-3.);
  vec2 footprint=max(vec2(.001),fwidth(p));
  vec2 joint=(1.-smoothstep(vec2(.005),.009+footprint,seam))*min(vec2(1.),.018/footprint);
  float groove=1.-.48*max(joint.x,joint.y);
  float lane=min(abs(p.x),min(abs(p.x+13.5),abs(abs(p.x-15.4)-2.37)));
  float tread=abs(lane-.807-.12*sin(p.y*.51)-.28*dust);
  float trail=1.-.21*(1.-smoothstep(.036,.4,tread));
  float lampX=across(p.x);
  float ramp=step(10.49,p.x);
  float pool=.73+1.31*irradiance(vec2(lampX,station(p.y)),3.16);
  pool+=.28*irradiance(vec2(abs(abs(p.x)-6.6),station(p.y)),3.3);
  pool=mix(pool,.97+.44*irradiance(vec2(abs(abs(p.x-15.4)-4.5),station(p.y)),2.4),ramp);
  float edge=min(25.-abs(p.y),22.-abs(p.x+1.));
  float distX=min(abs(p.x+17.9),abs(abs(p.x)-9.86));
  float distZ=min(abs(abs(p.y)-12.24),abs(abs(p.y)-4.08));
  float col=length(max(vec2(0.),vec2(distX,distZ)-.29));
  edge=min(edge,col);
  edge=min(edge,max(abs(abs(p.x-15.4)-4.9)-.2,abs(p.y)-15.));
  edge=min(edge,max(p.x+18.245,abs(p.y)-16.24));
  float shade=.29+.38*smoothstep(.0,.29,edge)+.33*smoothstep(.0,1.24,edge);
  float flecks=clamp(1.+1.78*(grain-.24),.78,1.54);
  float stain=clamp(1.+.42*(mottling-.23)+.55*(slab.g-.23)+.33*(dust-.23),.62,1.33);
  diffuseColor.rgb=vec3(.183,.191,.19)*stain*flecks*groove*trail*pool*shade;
 `,`
  vec3 eye=cameraPosition-vDeckPoint-vec3(0.,0.,${Z.toFixed(1)});
  float above=max(.15,eye.y);
  vec2 hit=p-eye.xz*(${mounting.toFixed(3)}/above);
  float distanceToEye=length(eye);
  float blur=.12+distanceToEye*.033;
  vec2 offset=vec2(max(0.,across(hit.x)-.85),abs(station(hit.y)));
  offset.y*=clamp(above/length(eye),.18,1.);
  float core=dot(offset,offset)/(blur*blur);
  float gleam=.18*exp(-core*.14)+.82*exp(-core);
  float boundary=(1.-smoothstep(24.,25.7,abs(hit.y)))*step(.1,eye.y)*(1.-ramp);
  outgoingLight+=vec3(.86,.95,1.)*gleam*boundary*groove*shade*(.081+.77*mottling)*flecks/(1.+blur*blur*5.);
 `)
}
