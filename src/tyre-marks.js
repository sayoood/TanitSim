// Black marks, ruts, smoke and dust where a tyre slides over the ground.
import * as T from 'three'
import {layer,noiseField} from './spray.js'
import {spec} from './body.js'
const {sin,cos,min,max,abs,hypot,exp,atan2}=Math
const QUADS=7000,WIDTH=.105
const hard={asphalt:1,racing:1,concrete:.8,paving:.55,curb:.6,track:1}
const soft={grass:1,dirt:1,gravel:1,mud:1,sand:1}
export function tyreMarks(scene){
 const pos=new Float32Array(QUADS*12),tint=new Float32Array(QUADS*12),along=new Float32Array(QUADS*8),index=new Uint32Array(QUADS*6)
 for(let i=0;i<QUADS;i++)index.set([0,1,2,2,1,3].map(k=>i*4+k),i*6)
 const g=new T.BufferGeometry(),P=new T.BufferAttribute(pos,3),C=new T.BufferAttribute(tint,3),U=new T.BufferAttribute(along,2)
 for(const a of [P,C,U])a.setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',P);g.setAttribute('tint',C);g.setAttribute('along',U);g.setIndex(new T.BufferAttribute(index,1));g.setDrawRange(0,0)
 // The mark darkens what is below it, so it follows every light and weather.
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6,toneMapped:false,
  blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,
  vertexShader:`attribute vec3 tint;attribute vec2 along;varying vec3 t;varying vec2 q;void main(){t=tint;q=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 t;varying vec2 q;
   float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
   void main(){
    float edge=smoothstep(1.,.72,abs(q.x)),rib=.82+.18*smoothstep(.1,.3,abs(fract(q.x*2.+.5)-.5)*2.);
    float grain=.62+.5*n(vec2(q.x*7.,q.y*26.))*(.6+.4*n(vec2(q.x*2.,q.y*3.)));
    gl_FragColor=vec4(mix(vec3(1.),t,clamp(edge*rib*grain,0.,1.)),1.);
   }`})
 const mesh=new T.Mesh(g,m);mesh.name='Tyre marks';mesh.frustumCulled=false;mesh.layers.set(1);mesh.renderOrder=1;scene.add(mesh)
 const u={cloud:{value:noiseField()},head:{value:new T.Vector4()},daylight:{value:1}}
 const smoke=layer(scene,u,false,'.47,.485,.51',620),dust=layer(scene,u,false,'.36,.29,.205',420)
 let n=0,used=0,time=null,from=Infinity,to=-1,seed=7
 const trails=new Map(),puffs=[]
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function strip(key,x,y,z,dir,power,kind){
  let t=trails.get(key);const now=time
  const nx=cos(dir)*WIDTH,nz=sin(dir)*WIDTH,c=kind==='soft'?[1-.42*power,1-.50*power,1-.62*power]:[1-.74*power,1-.75*power,1-.76*power]
  const edge={x,y,z,nx,nz,c,now,run:0}
  if(!t||now-t.now>.12||hypot(t.x-x,t.z-z)>1.6){edge.c=[1,1,1];trails.set(key,edge);return}
  const d=hypot(t.x-x,t.z-z);if(d<.14){t.now=now;return}
  edge.run=t.run+d
  const i=n*12,k=n*8
  for(const [j,q,s] of [[0,t,-1],[1,t,1],[2,edge,-1],[3,edge,1]]){
   pos[i+j*3]=q.x+s*q.nx;pos[i+j*3+1]=q.y+.012;pos[i+j*3+2]=q.z+s*q.nz
   tint[i+j*3]=q.c[0];tint[i+j*3+1]=q.c[1];tint[i+j*3+2]=q.c[2]
   along[k+j*2]=s;along[k+j*2+1]=q.run
  }
  from=min(from,n);to=max(to,n);n=(n+1)%QUADS;used=min(QUADS,used+1);trails.set(key,edge)
 }
 function puff(kind,x,y,z,vx,vz,power){
  if(puffs.length>520)puffs.shift()
  puffs.push({kind,x:x+(random()-.5)*.25,y:y+.12,z:z+(random()-.5)*.25,vx:vx*.22+(random()-.5)*1.1,vz:vz*.22+(random()-.5)*1.1,vy:.35+random()*.55,t:0,life:(kind==='smoke'?1.5:1.1)+random()*1.1,power,seed:random(),size:.24+random()*.16})
 }
 // One sliding wheel: x and z of its contact, its heading and its velocity.
 function wheel(key,x,y,z,dir,vx,vz,skid,type,dt,wet){
  const v=hypot(vx,vz),h=hard[type],s=soft[type];if(!h&&!s||v<.7)return
  const power=min(1,(s?skid*1.5+.12:skid*1.15)*(h??1))*(wet&&h?.35:1);if(power<.08)return
  // The width of a mark turns with the wheel against the direction of travel.
  const travel=atan2(vx,-vz),cross=abs(sin(travel-dir)),p=min(1,power)
  strip(key,x,y,z,travel,p*(1-.25*cross),s?'soft':'hard')
  const rate=(s?min(16,v*min(1.6,skid)*1.1):min(34,max(0,min(2,skid)-.2)*(5+v*1.3)))*(wet?0:1)*dt
  let many=rate;while(many>0){if(random()<many)puff(s?'dust':'smoke',x,y,z,vx,vz,min(1,.35+power*.65));many-=1}
 }
 const ground=(e,x,z)=>{const s=sin(e.h),c=cos(e.h);return [e.x+x*c-z*s,e.z+x*s+z*c]}
 return (sim,w,day)=>{
  const e=sim.ego,B=e.body,dt=time==null?0:sim.time-time
  if(time==null||dt<0||dt>.6){trails.clear();puffs.length=0;if(time!=null&&dt!==0){n=used=0}}
  time=sim.time
  if(dt>0&&dt<=.6){
   const wet=w.rain>.12||w.snow>.12
   if(B?.skid&&B.v){
    const p=spec(e),yaw=e.yaw??0
    for(let i=0;i<4;i++){
     if(!(B.load?.[i]>0)||!(B.skid[i]>.04)&&!soft[B.ground])continue
     const x=(i%2?1:-1)*p.track/2,z=i<2?-p.a:p.b,[gx,gz]=ground(e,x,z)
     // Velocity of the contact patch: the car's plus its rotation.
     const vx=B.v[0]-yaw*(gz-e.z),vz=B.v[2]+yaw*(gx-e.x)
     const y=(B.wheel?.[i]??0)+B.y+x*sin(B.roll??0)-z*sin(B.pitch??0)
     wheel('e'+i,gx,y,gz,e.h+(i<2?e.steer:0),vx,vz,B.skid[i],B.ground,dt,wet)
    }
   }
   for(const a of sim.cars){
    if(!a.loose||abs(a.x-e.x)>90||abs(a.z-e.z)>90)continue
    const vx=a.vx??0,vz=a.vz??0,v=hypot(vx,vz);if(v<1)continue
    const slide=abs(sin(atan2(vx,-vz)-a.h)),skid=.35+slide,yaw=a.spin??0
    for(let i=0;i<4;i++){const [gx,gz]=ground(a,(i%2?1:-1)*(a.w??1.9)*.42,(i<2?-1:1)*(a.l??4.6)*.29);wheel(a.id+'/'+i,gx,a.ground??0,gz,a.h,vx-yaw*(gz-a.z),vz+yaw*(gx-a.x),skid,'asphalt',dt,wet)}
   }
   const wind=w.wind??0
   for(let i=puffs.length-1;i>=0;i--){const p=puffs[i];p.t+=dt;if(p.t>p.life){puffs.splice(i,1);continue}const k=exp(-dt*1.7);p.vx=p.vx*k+wind*.12*dt;p.vz*=k;p.vy*=exp(-dt*.7);p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt}
  }
  if(to>=0){for(const [a,k] of [[P,12],[C,12],[U,8]]){a.clearUpdateRanges();a.addUpdateRange(from*k,(to-from+1)*k);a.needsUpdate=true}from=Infinity;to=-1}
  mesh.visible=used>0;g.setDrawRange(0,used*6)
  u.daylight.value=day;u.head.value.set(e.x,e.z,sin(e.h),-cos(e.h))
  for(const p of puffs){
   const q=p.t/p.life,r=p.size+(.75+.9*p.seed)*(1-exp(-p.t*1.7))+.42*p.t,a=(p.kind==='smoke'?.17:.15)*p.power*(.45+1.1*p.seed)*min(1,p.t/.09)*(1-q)**1.6
   ;(p.kind==='smoke'?smoke:dust).add(p.x,p.y+r*.35,p.z,p.seed,r,r*.62,r,a,sin(p.seed*6.28),cos(p.seed*6.28),.55+r*.22,p.t*.16)
  }
  smoke.finish();dust.finish()
 }
}
