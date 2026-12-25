// The building of TanitRLGym in the second world: façade, gates, sign, forecourt details outside; roof, light, floor and the big
// wall inside. The inside has its own light: it does not use sun and sky, so the roof lets no daylight in, and its brightness is
// kept at one level for any exposure of the camera. The robots are in hall-live.js.
import * as T from 'three'
import {Mesher,plainAttributes} from './mesher.js'
import {W,D,H,Z0,Z1,GATE,GATE_B,L,STOP_Z} from './hall-plan.js'
import {AISLE,PX,PZ,CROSS,BLOCK} from './gym-layout.js'
import {Dashboards,goals} from './gym-board.js'
const {sin,cos,abs,min,max,floor,PI}=Math
// The light loops of the stock chunk, without sun, sky and lamps: only the room (environment map) lights the surface
const roomOnly=()=>T.ShaderChunk.lights_fragment_begin.replace(/NUM_(POINT|SPOT|DIR|RECT_AREA|HEMI)_LIGHTS > 0/g,'0 > 0')
// Light of the hall as a picture of the room: bright ceiling lines, light walls, light floor. Radiance in linear units.
function roomEnvironment(){
 const w=128,h=64,d=new Float32Array(w*h*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const az=(i+.5)/w*2*PI,el=((j+.5)/h-.5)*PI
  let v
  if(el>0){const lines=abs(sin(az*7))<.07&&el>.35?1:0;v=.09+lines*7}
  else v=.2+.04*Math.sin(az*3)
  if(el>-.25&&el<.05)v=.34
  const o=4*(j*w+i);d[o]=v;d[o+1]=v*.985;d[o+2]=v*.95;d[o+3]=1
 }
 const t=new T.DataTexture(d,w,h,T.RGBAFormat,T.FloatType);t.mapping=T.EquirectangularReflectionMapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;return t
}
export function hallKit(k){
 if(k.hall)return k.hall
 const gain={value:1},env=roomEnvironment(),mats=new Set()
 // a material that sees only the room: no sun, no sky, no lamps of the street
 const inside=(m,intensity=1)=>{
  m.envMap=env;m.envMapIntensity=intensity;m.fog=false;mats.add(m)
  const previous=m.onBeforeCompile;const key=m.customProgramCacheKey
  m.onBeforeCompile=(s,r)=>{
   previous?.call(m,s,r);s.uniforms.hallGain=gain
   s.fragmentShader='uniform float hallGain;\n'+s.fragmentShader.replace('#include <lights_fragment_begin>',roomOnly()).replace('#include <opaque_fragment>','outgoingLight*=hallGain;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey=()=>'hall-inside'+(key?key.call(m):'')
  return m
 }
 const std=(o,i)=>inside(new T.MeshStandardMaterial(o),i)
 const basic=o=>inside(new T.MeshBasicMaterial(o))
 const hall={gain,env,inside,mats,
  wall:std({vertexColors:true,roughness:.62,metalness:0},1),
  steel:std({vertexColors:true,roughness:.42,metalness:.55},1),
  lamp:basic({vertexColors:true}),
  floor:std({color:'#5a5f62',roughness:.3,metalness:0},1.0)
 }
 // the displays on the walls. Without robots they show the stored training
 hall.displays=new Dashboards({glass:map=>basic({map,color:new T.Color(3.8,3.8,3.8)}),frame:std({color:'#0c0f11',roughness:.4,metalness:.4}),glow:basic({color:new T.Color(.5,5,4)}),scale:.8})
 hall.data={goal:0,...goals[0],state:'idle',shown:'trained',log:[],learn:0,planned:L.st.length,robots:null}
 hall.displays.update(hall.data,{all:true})
 hall.at=new T.Vector3()
 {const xs=[];for(let i=0;i<=L.cols/2;i+=2)for(const s of [-1,1])xs.push(s*(AISLE/2+i*PX+(i?0:-.35)));const u=[...new Set(xs.map(x=>+x.toFixed(3)))].slice(0,24);while(u.length<24)u.push(-999);hall.lines=u}
 // light on the surfaces outside
 const sign=document.createElement('canvas');sign.width=2048;sign.height=256
 const g=sign.getContext('2d');g.fillStyle='#071012';g.fillRect(0,0,2048,256)
 g.fillStyle='#e9fff9';g.font='700 168px "Segoe UI",Arial,sans-serif';g.textBaseline='middle';g.textAlign='left';g.fillText('Tanit',90,138);const wt=g.measureText('Tanit').width
 g.fillStyle='#3ff0c2';g.fillText('RL',90+wt+6,138);const w2=g.measureText('RL').width;g.fillStyle='#e9fff9';g.fillText('Gym',90+wt+w2+14,138)
 g.fillStyle='#8fb7b0';g.font='500 54px "Segoe UI",Arial,sans-serif';g.textAlign='right';g.fillText('Robots learn to drive',2000,198)
 const st=hall.signTexture=new T.CanvasTexture(sign);st.colorSpace=T.SRGBColorSpace;st.anisotropy=8
 hall.sign=new T.MeshBasicMaterial({map:st,color:new T.Color(2.2,2.2,2.2),toneMapped:true})
 hall.led=new T.MeshBasicMaterial({color:new T.Color(5,4.9,4.6)})
 hall.glass=new T.MeshStandardMaterial({color:'#0b141a',roughness:.05,metalness:.6,envMapIntensity:1.4,transparent:true,opacity:.42,depthWrite:false})
 const tc=document.createElement('canvas');tc.width=512;tc.height=1024;const tg=tc.getContext('2d');tg.fillStyle='#071012';tg.fillRect(0,0,512,1024);tg.fillStyle='#3ff0c2';tg.fillRect(0,0,512,26);tg.fillStyle='#e9fff9';tg.font='700 124px "Segoe UI",Arial,sans-serif';tg.textAlign='center';tg.fillText('Tanit',256,250);tg.fillStyle='#3ff0c2';tg.fillText('RL',256,400);tg.fillStyle='#e9fff9';tg.fillText('Gym',256,550);tg.fillStyle='#8fb7b0';tg.font='500 44px "Segoe UI",Arial,sans-serif';tg.fillText('320 robots learn',256,680);tg.fillText('to drive. Visitors',256,740);tg.fillText('welcome.',256,800)
 const tt=new T.CanvasTexture(tc);tt.colorSpace=T.SRGBColorSpace;tt.anisotropy=8;hall.totem=new T.MeshBasicMaterial({map:tt,color:new T.Color(2,2,2)})
 hall.glow=new T.MeshBasicMaterial({color:new T.Color(1.2,1.1,.95)})
 hall.glass.name='gym hall window glass'
 // smooth metal cassettes of the façade
 hall.panel=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.3,envMapIntensity:1});hall.panel.name='gym hall metal panel';k.illuminance.affect(hall.panel,'site-plain')
 // the lobby behind the glass: a wall of wooden slats in warm light, the name, a door and a screen
 {const c=document.createElement('canvas');c.width=2048;c.height=512;const q=c.getContext('2d'),R=(x,y,w,h,f)=>{q.fillStyle=f;q.fillRect(x,y,w,h)}
  R(0,0,2048,512,'#5d4029');for(let x=0,i=0;x<2048;x+=15,i++){const v=(i*37%11)/11;R(x,0,11,512,`rgb(${118+v*26},${82+v*20},${52+v*15})`);R(x+11,0,4,512,'#22160e')}
  for(let x=110;x<2048;x+=228){const w=q.createRadialGradient(x,-30,10,x,120,330);w.addColorStop(0,'rgba(255,226,176,.85)');w.addColorStop(.4,'rgba(255,206,146,.32)');w.addColorStop(1,'rgba(255,190,120,0)');q.globalCompositeOperation='lighter';R(x-330,0,660,512,w);q.globalCompositeOperation='source-over'}
  const low=q.createLinearGradient(0,250,0,512);low.addColorStop(0,'rgba(14,9,6,0)');low.addColorStop(1,'rgba(14,9,6,.72)');R(0,250,2048,262,low)
  q.shadowColor='rgba(255,240,215,.9)';q.shadowBlur=26;q.font='700 116px "Segoe UI",Arial,sans-serif';q.textBaseline='middle';q.fillStyle='#fffaf0';q.fillText('Tanit',560,210);let x=560+q.measureText('Tanit').width+4;q.fillStyle='#8dffe0';q.fillText('RL',x,210);x+=q.measureText('RL').width+6;q.fillStyle='#fffaf0';q.fillText('Gym',x,210);q.shadowBlur=0
  R(90,96,200,416,'#15191c');R(100,106,180,406,'#cfd8d6');R(106,112,168,400,'#6f8a88');R(186,106,6,406,'#15191c')
  R(1470,130,430,232,'#0a0f12');R(1480,140,410,212,'#0f2a2c');q.strokeStyle='#57e0bd';q.lineWidth=7;q.beginPath();for(let i=0;i<=40;i++){const u=i/40,y=170+150*(1-Math.exp(-6*u))+6*Math.sin(i*1.7);i?q.lineTo(1500+u*370,y):q.moveTo(1500,y)}q.stroke()
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;hall.lobby=new T.MeshBasicMaterial({map:t,color:new T.Color(1.35,1.3,1.2)})}
 k.illuminance.affect(hall.glass,'site-plain')
 k.hall=hall
 return hall
}
// -------------------------------------------------------------------------------------- outside
const grey=[[.54,.55,.55],[.50,.51,.52],[.57,.58,.58]],dark=[.045,.05,.055],teal=[.03,.24,.2],steelC=[.16,.17,.18],white=[.72,.72,.70]
// A wall made of vertical panels. Starts at p along t, outward normal n. cuts: [[u0,u1,height]] openings from the ground up.
function wallRun(m,[px,pz],[tx,tz],[nx,nz],len,y0,y1,cuts=[],pw=1.2){
 const at=(u,y,o=0)=>[px+tx*u+nx*o,y,pz+tz*u+nz*o]
 const quad=(u0,u1,a,b,c,o=0)=>m.quad(at(u0,a,o),at(u1,a,o),at(u1,b,o),at(u0,b,o),{color:c})
 for(let i=0,u=0;u<len-1e-6;i++,u+=pw){
  const a=u+.018,b=min(len,u+pw)-.018,c=grey[(i*7+floor(u*.37))%3]
  let from=a
  const parts=[]
  for(const [c0,c1,hc] of cuts){if(b<=c0||a>=c1)continue;if(from<c0)parts.push([from,c0,y0]);parts.push([max(a,c0),min(b,c1),hc]);from=max(from,c1)}
  if(from<b)parts.push([from,b,y0])
  if(!cuts.some(([c0,c1])=>b>c0&&a<c1)&&!parts.length)parts.push([a,b,y0])
  for(const [p,q,low] of parts)for(const [a0,a1] of [[y0,3.62],[3.65,6.36],[6.39,y1]])if(a1>low+.05)quad(p,q,max(a0,low),a1,c,.06)
 }
 // dark wall behind the panels
 let u=0
 for(const [c0,c1,hc] of [...cuts].sort((p,q)=>p[0]-q[0])){if(c0>u)m.quad(at(u,y0,.01),at(c0,y0,.01),at(c0,y1,.01),at(u,y1,.01),{color:dark});m.quad(at(c0,hc,.01),at(c1,hc,.01),at(c1,y1,.01),at(c0,y1,.01),{color:dark});u=c1}
 if(u<len)m.quad(at(u,y0,.01),at(len,y0,.01),at(len,y1,.01),at(u,y1,.01),{color:dark})
}
export function exterior(k,hall){
 const panel=new Mesher(plainAttributes),solid=new Mesher(plainAttributes),metal=new Mesher(plainAttributes),led=new Mesher(plainAttributes),glass=new Mesher({}),glow=new Mesher({})
 const hx=W/2,gA=GATE/2,gH=5.2,top=H+.1
 // façades. The gates are cut out of the south wall.
 const cuts=[[hx-gA,hx+gA,gH],[hx+GATE_B-gA,hx+GATE_B+gA,gH]]
 wallRun(panel,[-hx,Z1],[1,0],[0,1],W,.9,top,cuts)
 wallRun(panel,[hx,Z0],[-1,0],[0,-1],W,.9,top)
 wallRun(panel,[hx,Z1],[0,-1],[1,0],D,.9,top)
 wallRun(panel,[-hx,Z0],[0,1],[-1,0],D,.9,top)
 // plinth and top edge
 for(const [x,z,w,d] of [[0,Z1+.09,W+.2,.2],[0,Z0-.09,W+.2,.2],[hx+.09,(Z0+Z1)/2,.2,D],[-hx-.09,(Z0+Z1)/2,.2,D]])solid.box(x,.45,z,w,.9,d,0,{color:dark})
 for(const [x,z,w,d] of [[0,Z1+.15,W+.5,.45],[0,Z0-.15,W+.5,.45],[hx+.15,(Z0+Z1)/2,.45,D],[-hx-.15,(Z0+Z1)/2,.45,D]])solid.box(x,H+.2,z,w,.6,d,0,{color:steelC})
 // roof, with a parapet, units and skylights
 solid.quad([-hx,H+.5,Z1],[hx,H+.5,Z1],[hx,H+.5,Z0],[-hx,H+.5,Z0],{color:[.36,.37,.37]})
 for(const [x,z,w,d,hh] of [[-16,-26,5,3,1.6],[-8,-26,5,3,1.6],[2,-20,3,6,1.1],[14,-24,6,3,1.8],[18,10,4,4,1.4],[-14,14,6,3,1.6],[8,28,5,2.6,1.2]])metal.box(x,H+.5+hh/2,z,w,hh,d,0,{color:[.3,.31,.32]})
 for(let z=Z0+8;z<Z1-6;z+=11)for(const x of [-10,10])glow.quad([x-3,H+.52,z+2],[x+3,H+.52,z+2],[x+3,H+.52,z-2],[x-3,H+.52,z-2],{})
 // gate frames: steel, a light line and a canopy over each gate
 for(const gx of [0,GATE_B]){
  const a=gx-gA-.25,b=gx+gA+.25
  for(const x of [a,b])metal.box(x,gH/2,Z1+.12,.5,gH,.55,0,{color:steelC})
  metal.box(gx,gH+.3,Z1+.12,GATE+1.1,.6,.55,0,{color:steelC})
  for(const x of [gx-gA,gx+gA])led.box(x,gH/2,Z1+.42,.07,gH,.05,0,{color:[1,1,1]})
  led.box(gx,gH-.04,Z1+.42,GATE,.07,.05,0,{color:[1,1,1]})
  metal.box(gx,gH+.62,Z1+.8,GATE+1.7,.13,1.3,0,{color:[.2,.21,.22]})
  led.box(gx,gH+.54,Z1+1.3,GATE+1.1,.035,.05,0,{color:[1,1,1]})
 }
 // glazed entrance building on the west side of the south wall
 const ex0=-hx+2.5,ex1=-hx+16,ez=Z1+4,eh=5.6
 for(let x=ex0;x<=ex1+.01;x+=(ex1-ex0)/10)metal.box(x,eh/2,ez,.12,eh,.14,0,{color:[.08,.085,.09]})
 for(const y of [.6,eh/2,eh])metal.box((ex0+ex1)/2,y,ez,ex1-ex0,.12,.16,0,{color:[.08,.085,.09]})
 for(const x of [ex0,ex1])metal.box(x,eh/2,(Z1+ez)/2,.14,eh,ez-Z1,0,{color:[.08,.085,.09]})
 metal.box((ex0+ex1)/2,eh+.12,(Z1+ez)/2+.2,ex1-ex0+.6,.26,ez-Z1+.8,0,{color:[.17,.18,.19]})
 glass.quad([ex0,.6,ez],[ex1,.6,ez],[ex1,eh,ez],[ex0,eh,ez],{})
 for(const x of [ex0,ex1])glass.quad(x===ex0?[x,.6,Z1]:[x,.6,ez],x===ex0?[x,.6,ez]:[x,.6,Z1],x===ex0?[x,eh,ez]:[x,eh,Z1],x===ex0?[x,eh,Z1]:[x,eh,ez],{})
 {const lx=(ex0+ex1)/2,lw=ex1-ex0-.6,warm=[1.5,1.15,.75]
  solid.box(lx,.07,(Z1+ez)/2,lw,.1,ez-Z1-.5,0,{color:[.34,.33,.31]})
  solid.box(lx,eh-.25,(Z1+ez)/2,lw,.14,ez-Z1-.5,0,{color:[.55,.55,.55]})
  for(let i=0;i<5;i++)glow.quad([ex0+1.2+i*2.5,eh-.33,Z1+.8],[ex0+2.4+i*2.5,eh-.33,Z1+.8],[ex0+2.4+i*2.5,eh-.33,ez-.8],[ex0+1.2+i*2.5,eh-.33,ez-.8],{})
  solid.box(lx-2.5,.55,Z1+1.9,5.2,1.1,.9,0,{color:[.22,.2,.18]});solid.box(lx-2.5,1.12,Z1+1.9,5.4,.06,1.0,0,{color:[.6,.6,.58]})
  for(const x of [lx+2.6,lx+4.6]){solid.box(x,.28,Z1+2.4,1.5,.5,.7,0,{color:[.08,.1,.12]});solid.box(x,.65,Z1+2.7,1.5,.5,.18,0,{color:[.08,.1,.12]})}
  metal.tube([lx+5.6,.1,Z1+3],[lx+5.6,1.4,Z1+3],.28,.22,{color:[.07,.1,.08]},8)
  hall.lobbyAt=[lx,(.12+eh-.3)/2,Z1+.45,lw,eh-.42]}
 // brand fins on the corners
 for(const x of [-hx+.3,hx-.3])solid.box(x,H/2,Z1+.18,.6,H,.5,0,{color:teal})
 // forecourt details: bollards in front of the gates, a flag mast at each corner
 for(const gx of [0,GATE_B])for(const s of [-1,1])metal.tube([gx+s*(gA+1.7),0,Z1+4],[gx+s*(gA+1.7),.95,Z1+4],.09,.09,{color:[.85,.7,.05]},8)
 for(const x of [hx+4,hx+7])metal.tube([x,0,Z1+6],[x,9,Z1+6],.07,.05,{color:[.8,.8,.8]},8)
 // paved apron along the façade, planters with low planting, benches, bike stands
 {const paving=[.46,.47,.46],hedge=[.05,.16,.05],hedge2=[.09,.21,.06],wood=[.3,.2,.12]
  solid.box(0,.03,Z1+2.2,W+3,.06,4.4,0,{color:paving});solid.box(0,.05,Z1+4.5,W+3,.1,.3,0,{color:[.2,.2,.21]})
  for(const [x0,x1] of [[-hx+.8,-gA-2.8],[gA+2.8,GATE_B-gA-2.8],[GATE_B+gA+2.8,hx-.8]]){
   if(x1<=x0)continue
   solid.box((x0+x1)/2,.22,Z1+1.5,x1-x0,.44,1.3,0,{color:[.32,.33,.33]})
   // bench in front of the planter
   solid.box((x0+x1)/2,.45,Z1+3.1,min(2.2,x1-x0-.6),.07,.5,0,{color:wood});for(const s of [-.9,.9])if(abs(s)<(x1-x0)/2-.3)solid.box((x0+x1)/2+s,.22,Z1+3.1,.08,.44,.4,0,{color:[.05,.05,.06]})
  }
  for(let i=0;i<8;i++){const x=-hx+3+i*.55;metal.tube([x,0,Z1+3.2],[x,.8,Z1+3.2],.02,.02,{color:[.7,.72,.74]},5);metal.tube([x,.8,Z1+3.2],[x,.8,Z1+4],.02,.02,{color:[.7,.72,.74]},5)}
  metal.tube([-hx+3,.55,Z1+3.2],[-hx+3+7*.55,.55,Z1+3.2],.015,.015,{color:[.7,.72,.74]},5)
 }
 // kerbed planting beds across the forecourt
 for(const sx of [-1,1])for(const [z,x0,x1] of [[64,12,48],[76,14,46],[88,12,48],[100,16,44]]){
  const cx=sx*(x0+x1)/2,wd=x1-x0,zc=Z1+z-38.6+1.0
  solid.box(cx,.09,zc,wd,.18,2.4,0,{color:[.55,.55,.54]})
  solid.box(cx,.16,zc,wd-.5,.1,1.9,0,{color:[.11,.08,.05]})
 }
 const g=new T.Group();g.name='gym hall facade'
 const out=[[panel,hall.panel,'facade panel'],[solid,k.metal,'facade'],[metal,k.metal,'steel frame']]
 for(const [m,mat,n] of out){if(m.empty)continue;const o=m.mesh(mat,{x:0,y:0,z:0});o.name='gym hall '+n+' building';g.add(o)}
 const ledM=led.mesh(hall.led,{x:0,y:0,z:0},false);ledM.name='gym hall light line building';g.add(ledM)
 const glM=glass.mesh(hall.glass,{x:0,y:0,z:0},false);glM.name='gym hall window glass building';g.add(glM)
 const gw=glow.mesh(hall.glow,{x:0,y:0,z:0},false);gw.name='gym hall lit window building';g.add(gw)
 {const [x,y,z,w,h]=hall.lobbyAt,o=new T.Mesh(new T.PlaneGeometry(w,h),hall.lobby);o.position.set(x,y,z);o.name='gym hall lit window lobby building';g.add(o)}
 // totem beside the way in, lit from inside
 {const tm=new Mesher(plainAttributes);tm.box(-13,4.2,Z1+36,2.2,8.4,.5,0,{color:dark});tm.box(-13,8.55,Z1+36,2.4,.2,.6,0,{color:[.03,.24,.2]})
  const o=tm.mesh(k.plain,{x:0,y:0,z:0});o.name='gym hall totem pole';g.add(o)
  for(const [z,ry] of [[Z1+36.27,0],[Z1+35.73,PI]]){const p=new T.Mesh(new T.PlaneGeometry(2,4),hall.totem);p.position.set(-13,5.2,z);p.rotation.y=ry;p.name='gym hall totem sign';g.add(p)}}
 // the sign over the gates
 const sg=new T.Mesh(new T.PlaneGeometry(22,2.75),hall.sign);sg.position.set(GATE_B/2+.6,7.72,Z1+.3);sg.name='gym hall sign building';g.add(sg)
 const frame=new Mesher(plainAttributes);frame.box(GATE_B/2+.6,7.72,Z1+.12,22.3,3.0,.2,0,{color:dark})
 const fm=frame.mesh(k.plain,{x:0,y:0,z:0});fm.name='gym hall sign frame building';g.add(fm)
 return g
}
// -------------------------------------------------------------------------------------- inside
export function interior(k,hall){
 const g=new T.Group();g.name='gym hall inside'
 const wall=new Mesher(plainAttributes),steel=new Mesher(plainAttributes),lamp=new Mesher(plainAttributes),hx=W/2,gA=GATE/2
 const lightC=[.27,.28,.29],baseC=[.035,.04,.046],lineC=[.01,.2,.16],topC=[.12,.125,.13]
 // inner skin of the walls; the south wall is open at the gates
 const face=(p0,p1,c,y0=0,y1=H,cuts=[],g0=1,g1=1)=>{
  const [x0,z0]=p0,[x1,z1]=p1,len=Math.hypot(x1-x0,z1-z0),t=[(x1-x0)/len,(z1-z0)/len]
  const at=(u,y)=>[x0+t[0]*u,y,z0+t[1]*u]
  const shade=y=>{const f=g0+(g1-g0)*(y-y0)/(y1-y0);return c.map(v=>v*f)},seg=(u0,u1,a,b)=>wall.quad(at(u0,a),at(u1,a),at(u1,b),at(u0,b),[{color:shade(a)},{color:shade(a)},{color:shade(b)},{color:shade(b)}])
  let u=0
  for(const [c0,c1,hc] of [...cuts,[len,len,0]].sort((p,q)=>p[0]-q[0])){if(c0>u)seg(u,c0,y0,y1);if(c1>c0&&hc<y1)seg(c0,c1,max(hc,y0),y1);u=c1}
 }
 const stripe=(p0,p1,cuts)=>{
  face(p0,p1,baseC,0,1,cuts);face(p0,p1,lineC,1,1.07,cuts);face(p0,p1,lightC,1.07,H-1.2,cuts,.6,1);face(p0,p1,topC,H-1.2,H,cuts,1,.7)
 }
 // inward facing: seen from inside the wall normal points into the hall
 stripe([hx,Z1],[-hx,Z1],[[hx-(GATE_B+gA),hx-(GATE_B-gA),5.2],[hx-gA,hx+gA,5.2]].sort((a,b)=>a[0]-b[0]))
 stripe([-hx,Z1],[-hx,Z0],[])
 stripe([-hx,Z0],[hx,Z0],[])
 stripe([hx,Z0],[hx,Z1],[])
 for(let z=Z0+1.2;z<Z1;z+=1.2)for(const s of [-1,1])steel.box(s*(hx-.012),(H+1.07-1.2)/2,z,.02,H-2.27,.025,0,{color:[.1,.105,.11]})
 for(let x=-hx+1.2;x<hx;x+=1.2)steel.box(x,(H+1.07-1.2)/2,Z0+.012,.025,H-2.27,.02,0,{color:[.1,.105,.11]})
 // roof deck and floor border
 wall.quad([-hx,H,Z0],[hx,H,Z0],[hx,H,Z1],[-hx,H,Z1],{color:[.05,.055,.06]})
 // trusses over the hall, 6.6 m apart, with diagonals and a column at each wall
 const bays=Math.round((Z1-Z0)/6.6)
 for(let b=0;b<=bays;b++){
  const z=Z0+.25+(Z1-Z0-.5)*b/bays,yt=H-.28,yb=H-1.35,n=Math.round(W/1.35)
  steel.box(0,yt,z,W,.16,.16,0,{color:[.17,.18,.19]});steel.box(0,yb,z,W,.14,.14,0,{color:[.17,.18,.19]})
  for(let i=0;i<n;i++){const a=-hx+i*W/n,w=W/n;steel.tube(i%2?[a,yb,z]:[a,yt,z],i%2?[a+w,yt,z]:[a+w,yb,z],.035,.035,{color:[.17,.18,.19]},4)}
  for(const x of [-hx+.18,hx-.18])steel.box(x,H/2,z,.3,H,.26,0,{color:[.17,.18,.19]})
 }
 // cable trays, sprinkler pipes and air ducts under the roof
 for(const x of [-hx+2,hx-2])steel.tube([x,H-2,Z0+.5],[x,H-2,Z1-.5],.42,.42,{color:[.72,.75,.77]},12)
 for(const x of [-W/4,0,W/4])steel.tube([x,H-1.55,Z0+.5],[x,H-1.55,Z1-.5],.045,.045,{color:[.5,.1,.08]},6)
 // lamp lines over the gaps between the rows of places
 const xs=[];for(let i=0;i<=L.cols/2;i+=2)for(const s of [-1,1])xs.push(s*(AISLE/2+i*PX+(i?0:-.35)))
 const yl=H-2.35,seg=2.44
 for(const x of xs)for(let z=L.zMin-1.5;z<L.zMax+3;z+=seg+.16){lamp.box(x,yl,z+seg/2,.3,.04,seg,0,{color:[9,8.7,8.2]});steel.box(x,yl+.05,z+seg/2,.4,.06,seg+.1,0,{color:[.55,.57,.57]});steel.box(x,(yl+H-1.35)/2+.04,z+.3,.008,H-1.35-yl,.008,0,{color:[.5,.52,.54]})}
 // soft halo of every light band on the air and the roof beams
 {const c=document.createElement('canvas');c.width=64;c.height=8;const q=c.getContext('2d'),gr=q.createLinearGradient(0,0,64,0);gr.addColorStop(0,'#000');gr.addColorStop(.5,'#fff');gr.addColorStop(1,'#000');q.fillStyle=gr;q.fillRect(0,0,64,8)
  const tx=new T.CanvasTexture(c),hm=hall.inside(new T.MeshBasicMaterial({map:tx,color:new T.Color(.5,.46,.38),transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  for(const x of xs){const pg=new T.PlaneGeometry(1.0,L.zMax-L.zMin+6);pg.rotateX(PI/2);const o=new T.Mesh(pg,hm);o.position.set(x,yl-.06,(L.zMax+L.zMin)/2+1.5);o.name='gym hall light halo building';o.renderOrder=3;g.add(o)}}
 // lamp lines of the side corridors and wall zones
 for(const x of [-(hx-3.6),hx-3.6])for(let z=L.zMin-9;z<Z1-1;z+=seg+.16)lamp.box(x,H-1.5,z+seg/2,.09,.03,seg,0,{color:[9,8.8,8.2]})
 for(const z of [Z0+6,Z0+12])for(let x=-hx+3;x<hx-3;x+=seg+.16)lamp.box(x+seg/2,H-1.5,z,seg,.03,.09,0,{color:[9,8.8,8.2]})
 // light posts at the cross aisles
 L.rowZ.forEach((z,r)=>{if(r%BLOCK===0)for(const s of [-1,1]){const x=s*(AISLE/2-.42),q=z+1.55;steel.box(x,1.35,q,.1,2.7,.1,0,{color:[.08,.085,.09]});lamp.box(x-s*.056,1.4,q,.012,2.3,.05,0,{color:[7,7.6,7.4]})}})
 // displays: video wall over the stop place, large displays along both sides
 hall.displays.place(g,{x0:-hx,x1:hx,z0:Z0,z1:Z1})
 // stop place under the wall: white bar and a field
 const sz=STOP_Z
 lamp.quad([-1.9,.04,sz-.55],[1.9,.04,sz-.55],[1.9,.04,sz-.8],[-1.9,.04,sz-.8],{color:[1.9,1.9,1.8]})
 const mk=(m,mat,n,shadow=false)=>{if(m.empty)return;const o=m.mesh(mat,{x:0,y:0,z:0},shadow);o.receiveShadow=false;o.name='gym hall '+n+' building';g.add(o)}
 mk(wall,hall.wall,'inner wall');mk(steel,hall.steel,'steel truss');mk(lamp,hall.lamp,'lamp line')
 // floor of the hall with the markings of the places
 const fg=new T.PlaneGeometry(W,D);fg.rotateX(-PI/2);fg.translate(0,.02,(Z0+Z1)/2)
 const fl=hall.floor,hc=L.cols/2,f=v=>v.toFixed(4),r0=L.rowZ[0]+PZ*.5
 const prev=fl.onBeforeCompile
 fl.onBeforeCompile=(s,r)=>{
  prev.call(fl,s,r)
  s.vertexShader=s.vertexShader.replace('void main() {','varying vec3 vW;\nvoid main() {').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;')
  s.uniforms.hallAt={value:hall.at};s.uniforms.hallLines={value:hall.lines}
  s.fragmentShader=`varying vec3 vW;uniform vec3 hallAt;uniform float hallLines[24];
   float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
   float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
   float ln(float d,float w,float e){return 1.-smoothstep(w,w+e,abs(d));}
   `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   {vec2 p=vW.xz;vec2 fw=fwidth(p);float e=max(fw.x,fw.y)*1.2+.002;float gN=n2(p*.6)*.5+n2(p*2.3)*.3+n2(p*9.)*.2;float fine=n2(p*140.)*smoothstep(.02,.0,e);
    diffuseColor.rgb*=(.88+.2*gN+.05*fine)*(.9+.1*cos(p.x*1.8266));diffuseColor.rgb*=1.-.4*max(ln(mod(p.x+3.3,6.6)-3.3,.004,e),ln(mod(p.y+3.3,6.6)-3.3,.004,e))*smoothstep(.12,.0,e);
    float ax=abs(p.x)-${f(AISLE/2)};float zz=${f(r0-.35)}-p.y;float blk=${f(BLOCK*PZ+CROSS)};float inb=mod(zz,blk),r=floor(zz/blk)*${BLOCK}.+floor(inb/${f(PZ)});
    if(ax>-.12&&ax<${f(hc*PX)}+.12&&zz>-.1&&inb<${f(BLOCK*PZ+.05)}&&r<${L.rows}.){
     float ux=mod(ax,${f(PX)}),uz=mod(inb,${f(PZ)});float cx=min(ux,${f(PX)}-ux),cz=min(uz,${f(PZ)}-uz);
     float corner=max(ln(cx,.025,e)*step(cz,.42),ln(cz,.025,e)*step(cx,.32));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.74,.73),corner*.85);}
    float edge=ln(abs(p.x)-${f(AISLE/2-.12)},.04,e)*step(p.y,${f(L.zMax+3)});diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.36,.30),edge*.9);
   }`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   {vec3 V=vW-(cameraPosition-hallAt);vec3 Rf=normalize(vec3(V.x,-V.y,V.z));float t=(${f(H-2.35)}-vW.y)/max(Rf.y,.02);vec3 hit=vW+Rf*t;float cosv=clamp(abs(normalize(V).y),0.,1.);float fr=.04+.96*pow(1.-cosv,5.);
    float blur=.14+t*.07*roughnessFactor;float e2=0.;for(int i=0;i<24;i++){float lx=hallLines[i];if(lx>-99.)e2+=exp(-pow((hit.x-lx)/blur,2.));}
    float inr=smoothstep(${f(L.zMin-3)},${f(L.zMin+4)},hit.z)*(1.-smoothstep(${f(L.zMax)},${f(L.zMax+5)},hit.z))*step(abs(hit.x),${f(W/2)});
    float nz=.55+.45*n2(vW.xz*vec2(2.6,.9)+n2(vW.xz*.4)*3.);vec3 pm=vW+Rf*(.8/max(Rf.y,.02));float ax2=abs(pm.x)-${f(AISLE/2)},zz2=${f(r0-.35)}-pm.z,inb2=mod(zz2,${f(BLOCK*PZ+CROSS)});
    float seat=step(0.,ax2)*step(ax2,${f(hc*PX)})*step(0.,zz2)*step(inb2,${f(BLOCK*PZ)})*smoothstep(.48,.34,abs(mod(ax2,${f(PX)})/${f(PX)}-.5))*smoothstep(.5,.4,abs(mod(inb2,${f(PZ)})/${f(PZ)}-.5));
    totalEmissiveRadiance+=vec3(1.,.97,.9)*e2*(fr*2.6+.075*(1.-cosv))*smoothstep(.12,.75,1.-cosv)*nz*inr*step(0.,Rf.y)*(1.-.78*seat);}`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.28,.52,n2(vW.xz*.6)*.6+n2(vW.xz*2.3)*.4);')
 }
 const fo=new T.Mesh(fg,fl);fo.name='gym hall floor road';g.add(fo)
 return g
}
// The room around the robots: the group of the hall, with the façade and the inside
export function gymHall(p,k){
 const hall=hallKit(k),q=new T.Group();q.position.set(p.x,p.y??0,p.z);q.name='gym hall'
 hall.at.set(p.x,p.y??0,p.z)
 q.add(exterior(k,hall),interior(k,hall))
 q.userData.hall=true
 // chargers in front of the bays are part of the picture
 const m=new Mesher(plainAttributes);for(const [x,z] of p.chargers??[])m.box(x-p.x,.8,z-p.z,.34,1.6,.22,0,{color:white}),m.box(x-p.x,1.2,z-p.z+.12,.28,.5,.02,0,{color:teal})
 if(!m.empty){const o=m.mesh(k.plain,{x:0,y:0,z:0});o.name='gym hall charger pole';q.add(o)}
 return q
}
