import * as T from 'three'
import {profile,bounds,resolution as gridSize} from './glass-profile.js'
import {contactShader} from './tandem.js'
import {amplitude,bladeState} from './wipers.js'

// Coordinates are metres on the source windshield before body scaling.
// Bend the rubber, arm and their shadow together as the blade rotates.
const mount=`
 uniform vec2 bladeTurn;
 uniform sampler2D paneGrid;
 uniform vec4 paneBounds;
 attribute float rubber;
 uniform vec3 paneScale,paneOffset;
 float paneY(float x,float z){
  return 1.14401+z*(.01581+z*(-.25628+z*(-.1314-z*.02554)))+
   x*(-.00002+z*(-.00285+z*(-.00743-.00374*z))+x*(-.019202+z*(.10367+.06704*z)+x*(-.00078-.00155*z-.03387*x)));
 }
`
const sweep=`
 vec3 centre=position/paneScale-paneOffset;
 vec2 pivot=vec2(-.68154,-1.42722);
 vec2 stretch=vec2(1.,1.03);
 vec2 shift=(centre.xz-pivot)*stretch;
 vec2 moved=mat2(bladeTurn.x,bladeTurn.y,-bladeTurn.y,bladeTurn.x)*shift/stretch+pivot;
 vec2 mapUV=(moved-paneBounds.xy)/paneBounds.zw;
 float correction=(texture2D(paneGrid,mapUV).r*255.-128.)*.00008;
 centre.y+=paneY(moved.x,moved.y)-paneY(centre.x,centre.z)+rubber+correction;
 centre.xz=moved;
 transformed=(centre+paneOffset)*paneScale;
`
export function wiper(o,state){
 o.frustumCulled=false
 const points=geo=>{
  const p=geo.attributes.position
  return Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).divide(state.scale).sub(state.offset).toArray())
 }
 const {grid,adjustment}=profile(points(state.geo),state.geo.index.array,points(o.geometry))
 const lut=new T.DataTexture(grid,gridSize,gridSize,T.RedFormat)
 lut.minFilter=lut.magFilter=T.LinearFilter;lut.needsUpdate=true
 o.geometry.setAttribute('rubber',new T.BufferAttribute(adjustment,1))
 const turn={value:new T.Vector2(1,0)}
 const hook=shader=>{
  shader.uniforms.paneGrid={value:lut}
  shader.uniforms.paneBounds={value:new T.Vector4(...bounds)}
  shader.uniforms.paneScale={value:state.scale}
  shader.uniforms.paneOffset={value:state.offset}
  shader.uniforms.bladeTurn=turn
  shader.vertexShader=mount+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+sweep).replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   objectNormal.xz=mat2(bladeTurn.x,bladeTurn.y,-bladeTurn.y,bladeTurn.x)*objectNormal.xz;
  `)
 }
 o.material.onBeforeCompile=hook
 o.material.customProgramCacheKey=()=> 'wiper-v2'
 o.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 o.customDepthMaterial.onBeforeCompile=hook
 o.customDepthMaterial.customProgramCacheKey=()=> 'wiper-v2'
 state.turn=turn
}

const vertexShader=`
 uniform vec3 paneScale,paneOffset;
 varying vec2 pane;
 varying vec3 incidence;
 void main(){
  vec4 view=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*view;
  #ifdef TANDEM
   pane=vec2((uv.x-.5)*1.68,uv.y);
  #else
   pane=(position/paneScale-paneOffset).xz;
  #endif
  incidence=-view.xyz;
 }
`
const fragmentShader=`
 varying vec2 pane;
 varying vec3 incidence;
 uniform sampler2D roadway;
 uniform vec2 resolution;
 uniform float wet,clock,drift,drive,day,angleMax;
 uniform vec4 stroke;
 uniform float fineDetail;
 const float pi=3.14159265359;
 vec3 hash3(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.xxy+v.yzz)*v.zyx);
 }
 // Invert the crank motion analytically for the most recent passage.
 // The return stroke passes the same point in reverse.
 float passed(float a){
  if(a<0.||a>angleMax)return 120.;
  float t=acos(clamp(1.-2.*a/angleMax,-1.,1.))/(2.*pi);
  if(stroke.x>=1.-t)return (stroke.x+t-1.)*stroke.y;
  if(stroke.x>=t&&stroke.y>.001)return (stroke.x-t)*stroke.y;
  return stroke.z+t*stroke.w;
 }
 // Two overlapping strips mounted on a single arm. In its resting
 // frame the two rubber edges are almost parallel, offset from the pivot.
 float age(vec2 point){
  #ifdef TANDEM
   float wiped=120.;
   ${contactShader}
   return wiped;
  #else
  vec2 q=(point+vec2(.68154,1.42722))*vec2(1.,1.03);
  float r=length(q);
  if(r<.237||r>1.259)return 120.;
  float phi=atan(q.y,q.x)+.175;
  float t=120.;
  if(r<.853)t=passed(phi-asin(.095/r));
  if(r>.641)t=min(t,passed(phi-asin(.177/r)));
  return t;
  #endif
 }
 // A stationary pinning site repeatedly nucleates and sheds beads.
 // Rebuild using absolute time and the age since each local wipe.
 vec4 bead(vec2 pos,float size,float seed,float detail){
  vec2 grid=pos*vec2(1.,.616)/size+seed;
  vec2 cell=floor(grid);
  vec3 h=hash3(cell);
  float duration=mix(.89,3.8,h.y);
  float cycle=clock/duration+h.x;
  vec3 r=hash3(cell+floor(cycle)*vec2(7.43,19.01));
  vec2 local=fract(grid)-.5-(r.xy-.5)*.443;
  float life=fract(cycle);
  float heat=smoothstep(.0,.11,life)*(1.-smoothstep(.76,1.,life));
  float rad=(.068+.202*r.z)*heat;
  vec2 centre=pos-local*size/vec2(1.,.616);
  float elapsed=age(centre);
  float deposit=1.-smoothstep(elapsed-.052,elapsed+.005,life*duration);
  float filled=smoothstep(h.z-.081,h.z+.014,wet*(.66+.22*drive)+.025);
  local.x+=.028*sin(local.y*16.+h.x*5.);
  local.y*=1.-.33*local.y-.081*sin(local.x*14.+r.y);
  local.x*=1.+local.y*.38;
  float d=length(local);
  float edge=max(.019,.31*fwidth(grid.x)+.129*fwidth(grid.y));
  float alpha=(1.-smoothstep(rad-edge,rad+edge,d))*filled*deposit*detail*min(1.,rad*11.);
  vec2 normal=local/max(.038,rad);
  return vec4(normal,alpha,clamp(d/max(rad,.002),0.,1.));
 }
 vec4 runoff(vec2 pos){
  // Sparse sliding drops and the slender trails that follow them.
  vec2 cell=pos*vec2(14.,1.45);
  vec3 rand=hash3(vec2(floor(cell.x),12.65));
  cell.y+=rand.y*2.;
  float rate=mix(.21,.57,rand.x);
  float cycle=rand.z+clock*rate+drive*.08;
  cell.y+=cycle;
  vec2 uv=fract(cell)-.5;
  float x=.32*sin(floor(cell.y)*17.+rand.y*29.);
  uv.x-=x+.053*sin(14.*pos.y+rand.x*80.)+.013*sin(81.*pos.y)+drift*uv.y;
  vec2 v=uv*vec2(13.2,45.);
  float d=length(v);
  float track=smoothstep(-.012,.03,uv.y)*(1.-smoothstep(.055,.327,uv.y));
  float tail=track*(1.-smoothstep(.004,.016,abs(uv.x)));
  float mask=(1.-smoothstep(.65,1.15,d))+.57*tail;
  float a=age(pos);
  float show=smoothstep(rand.z*.85,rand.z*.85+.19,wet-.17)*smoothstep(.01,.22,a);
  return vec4(clamp(v,vec2(-1.),vec2(1.)),mask*show,min(1.,d));
 }
 vec3 sceneAt(vec2 uv){return texture2D(roadway,clamp(uv,vec2(.001),vec2(.999))).rgb;}
 void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec3 original=sceneAt(uv);
  vec3 ray=normalize(incidence);
  float elapsed=age(pane);
  vec4 drop=bead(pane,.019,73.,1.);
  vec4 dust=bead(pane,.0083,467.,.63);
  if(dust.z>drop.z)drop=dust;
  if(fineDetail>.5){
   vec4 moving=runoff(pane);
   if(moving.z>drop.z)drop=moving;
  }
  #ifdef TANDEM
   float ring=length(pane-vec2(pane.x<.108?-.606:.092,-.024));
  #else
   float ring=length((pane+vec2(.68154,1.42722))*vec2(1.,1.03));
  #endif
  float wipe=exp(-elapsed*3.23);
  float film=wet*wipe*(.62+.21*sin(ring*570.)+.16*sin(ring*226.));
  vec3 color=original;
  if(drop.z>.002){
   vec2 slope=drop.xy;
   float f=clamp(dot(slope,slope),.0,1.);
   vec3 norm=normalize(vec3(slope,1.11-.48*f));
   // Approximate refraction of a water-air interface, sampling only
   // rays for which the current rendered image supplies incident light.
   vec3 bent=refract(vec3(0.,0.,-1.),norm,.75);
   vec2 delta=bent.xy*vec2(.16,.23);
   vec2 soft=vec2(.0017,.0034)*(1.+drop.w);
   vec3 refr=(sceneAt(uv+delta)+sceneAt(uv+delta+soft)+sceneAt(uv+delta-soft))*.333333;
   float spec=pow(max(0.,dot(norm,normalize(vec3(-.25,.78,.62)))),23.);
   float rim=smoothstep(.44,.94,drop.w);
   refr=mix(refr,vec3(.023,.037,.046),rim*(.23+.46*max(.0,slope.y)));
   refr+=vec3(.74,.87,1.)*(spec*(.28+day*.59)+max(.0,-slope.y)*rim*.17);
   color=mix(original,refr,clamp(drop.z*.94,0.,1.));
  }
  vec2 streak=vec2(.001,.002);
  color=mix(color,(sceneAt(uv+streak)+sceneAt(uv-streak))*.5,film*.28);
  color+=vec3(.79,.9,1.)*film*.068*(.48+day*.5);
  float edge=smoothstep(.46,1.03,length(ray.xy));
  gl_FragColor=vec4(color*(1.-.037*edge),1.);
 }
`
export function windshield(renderer,car,pane){
 if(!pane.turn||!pane.geo)throw Error('Missing windshield or blade')
 const u={roadway:{value:null},resolution:{value:new T.Vector2()},paneScale:{value:pane.scale},paneOffset:{value:pane.offset},
  wet:{value:0},clock:{value:0},day:{value:1},drive:{value:0},drift:{value:0},stroke:{value:new T.Vector4()},angleMax:{value:amplitude},fineDetail:{value:1}}
 const m=new T.ShaderMaterial({defines:pane.tandem?{TANDEM:1}:{},vertexShader,fragmentShader,uniforms:u,side:T.DoubleSide,depthWrite:true,depthTest:true,toneMapped:false,blending:T.NoBlending})
 const glass=new T.Mesh(pane.geo,m)
 glass.matrixAutoUpdate=false;glass.frustumCulled=false
 let tex=null
 function update(sim,w,day){
  const blade=bladeState(sim)
  pane.turn.value.set(Math.cos(blade.angle),Math.sin(blade.angle))
  u.stroke.value.set(blade.phase,blade.duration,blade.since,blade.last)
  u.wet.value=w.rain
  u.clock.value=sim.time
  u.day.value=day
  u.drive.value=Math.min(1,Math.abs(sim.ego.v)/29)
  u.drift.value=Math.min(1.1,w.wind*.044)
 }
 function draw(cam,width,height,quality){
  if(u.wet.value<=.001)return
  if(!tex||tex.image.width!==width||tex.image.height!==height){
   tex?.dispose()
   tex=new T.FramebufferTexture(width,height)
   tex.minFilter=tex.magFilter=T.LinearFilter
   u.roadway.value=tex;u.resolution.value.set(width,height)
  }
  u.fineDetail.value=quality==='Eco'?0:1
  renderer.copyFramebufferToTexture(tex)
  glass.matrix.copy(car.matrixWorld);glass.matrixWorldNeedsUpdate=true
  const clear=renderer.autoClear
  renderer.autoClear=false
  try{renderer.render(glass,cam)}finally{renderer.autoClear=clear}
 }
 function release(){tex?.dispose();tex=null;u.roadway.value=null}
 return {update,draw,release}
}
