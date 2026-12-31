// The operation center as a picture: the world with the fleet, cameras in the town and in the hall, weather and time of day.
// The page (ops-main.js) and the film (tools/ops-film.mjs) use the same class.
import {makeView,skies,droneDefault} from './view.js'
import {createSite,stepSite,siteZones} from './site.js'
import {opsLive,adopt} from './ops-live.js'
export {adopt}
import {History,TownMap,ink,levelOf,wordOf} from './ops-board.js'
const {sin,cos,atan2,hypot,PI,max,min,exp}=Math
const wrap=a=>atan2(sin(a),cos(a)),clamp=(v,a,b)=>max(a,min(b,v))
const START={x:-1262,y:1072}
/** Fixed places of the camera in the hall: x east, z south, y up from the floor; h: 0 looks north; tilt and fov in degrees. */
export const places={
 control:{name:'Control room',x:-9.5,y:4.9,z:6.6,h:.40,tilt:-11,fov:62},
 wall:{name:'Video wall',x:0,y:3.4,z:3.2,h:0,tilt:3,fov:64},
 desk:{name:'Operator desk',x:.55,y:1.62,z:-6.55,h:-.10,tilt:-13,fov:60},
 incident:{name:'Incident room',x:24.4,y:2.75,z:-2.0,h:.72,tilt:-13,fov:62},
 scenario:{name:'Scenario room',x:-24.2,y:2.7,z:-3.0,h:-.72,tilt:-13,fov:62},
 lobby:{name:'Entrance',x:0,y:1.9,z:19.2,h:0,tilt:5,fov:62},
 yard:{name:'Yard',x:33,y:5.6,z:64,h:-.62,tilt:-5,fov:52}
}
export const skyFor={clear:{clouds:.22,wind:2},rain:{clouds:.9,rain:.62,wind:6,fog:.16},storm:{clouds:1,rain:.95,wind:15,fog:.3},fog:{clouds:.8,fog:.62,wind:1},snow:{clouds:.85,snow:.7,fog:.22,wind:3,season:'winter'}}
export class OpsScene{
 constructor(canvas){this.canvas=canvas;this.look={...skies,photo:true,hour:13,...skyFor.clear};this.cam={mode:'follow',id:null,yaw:0,tilt:-12,dist:13,fov:55};this.eye=null;this.speed=1;this.hour=null}
 async init(quality='Balanced'){this.view=await makeView(this.canvas);this.view.resize(quality);this.quality=quality;return this}
 async start(config={},o={}){
  const zone=siteZones.findIndex(z=>z.name==='Little Germany'),ego={x:0,z:0,h:0,v:0,steer:0,throttle:0,braking:0,yaw:0,acc:0,gear:1}
  const sim=this.sim=createSite(zone,{...siteZones[zone],from:undefined,quiet:true},{seed:config.seed??1,density:0,walkers:0,shopWalkers:0,start:{x:START.x,z:-9000-START.y,h:PI/2}},ego);sim.ego.ghost=true
  this.live=opsLive(sim,config,{parked:true,start:(o.hour??10)*3600,...o});this.center=this.live.center;this.live.map=new TownMap(sim.world,this.live.town);this.live.history=new History();this.origin=sim.world.net.origin;this.hall={x:sim.world.ops.hall.x,z:sim.world.ops.hall.z,y:sim.world.ops.hall.y}
  this.cam.id??=this.center.systems[0].id;this.eye=null;await this.view.prepareSite(sim);return this
 }
 /** Drive the world for dt seconds in steps of 1/60 s. */
 step(dt){this.rest=(this.rest??0)+dt;const cmd={throttle:0,brake:1,steer:0};let n=0;while(this.rest>=1/60-1e-9&&n<400){this.sim.tick++;this.sim.time=this.sim.tick/60;stepSite(this.sim,cmd,1/60);this.rest-=1/60;n++}if(n>=400)this.rest=0;return n}
 unit(id=this.cam.id){return this.live.mover.units.get(id)}
 /** Wanted camera {x,y,z,h,tilt,fov} and the place it looks at. */
 aim(){
  const c=this.cam,H=this.hall
  if(c.mode==='room'){const p=c.free??places[c.room];return {x:H.x+p.x,y:H.y+p.y,z:H.z+p.z,h:p.h,tilt:p.tilt,fov:c.fov_??p.fov,focus:{x:H.x+p.x,z:H.z+p.z},cut:true}}
  if(c.mode==='free')return {...c.eye,focus:c.focus??{x:c.eye.x+sin(c.eye.h)*18,z:c.eye.z-cos(c.eye.h)*18},cut:true}
  if(c.mode==='map'){const q=c.at??{x:this.origin.x-820,z:this.origin.z-1080};return {x:q.x-sin(c.yaw)*c.high*.85,y:c.high,z:q.z+cos(c.yaw)*c.high*.85,h:c.yaw,tilt:c.tilt??-46,fov:50,focus:q}}
  const b=this.unit()?.body??this.live.mover.units.values().next().value.body,ground=b.ground??0
  if(c.mode==='ride'){const up=b.kind==='car'?1.98:b.model==='bot'?1.1:1.25,f=b.kind==='car'?1.55:.2;return {x:b.x+sin(b.h)*f,y:ground+up,z:b.z-cos(b.h)*f,h:b.h+c.yaw,tilt:c.tilt??-7,fov:78,focus:b,cut:true}}
  if(c.mode==='seat'){return {x:b.x-sin(b.h)*1.05+cos(b.h)*.42,y:ground+1.52,z:b.z+cos(b.h)*1.05+sin(b.h)*.42,h:b.h+c.yaw,tilt:c.tilt??-4,fov:80,focus:b,cut:true}}
  const small=b.kind!=='car',D=c.dist*(small?.42:1),h=b.h+c.yaw,t=clamp(c.tilt,-80,20)*PI/180,y=max(ground+.35,ground+(small?.7:1.1)+sin(-t)*D);return {x:b.x-sin(h)*cos(t)*D,y,z:b.z+cos(h)*cos(t)*D,h,tilt:c.tilt*.82,fov:c.fov,focus:b}
 }
 render(dt=0){
  const a=this.aim(),e=this.eye;if(!e||a.cut||hypot(e.x-a.x,e.z-a.z)>60)this.eye={...a}
  else{const k=1-exp(-dt*4.5),q=1-exp(-dt*3);e.x+=(a.x-e.x)*k;e.y+=(a.y-e.y)*k;e.z+=(a.z-e.z)*k;e.h+=wrap(a.h-e.h)*q;e.tilt+=(a.tilt-e.tilt)*q;e.fov+=(a.fov-e.fov)*q;e.focus=a.focus}
  const w=this.look,c=this.center,want=skyFor[c.weather.kind]??skyFor.clear;for(const k of ['clouds','rain','snow','fog','wind']){const to=want[k]??0;w[k]+=(to-w[k])*(dt?1-exp(-dt*.6):1)}w.season=want.season??skies.season;w.hour=this.hour??(c.t%86400)/3600
  this.draw(this.eye)
 }
 draw(e){
  const s=this.sim,base={...s.ego,body:null,ride:null,parking:null,v:0},focus=Object.create(s,{ego:{value:{...base,x:e.focus.x,z:e.focus.z,h:e.h}}}),eye=Object.create(s,{ego:{value:{...base,x:e.x,z:e.z,h:e.h}}}),W=this.canvas.width,H=this.canvas.height
  this.view.update(focus,this.look);this.view.show(eye,this.look,'sensor',droneDefault,null,{width:W,height:H,fov:2*Math.atan(Math.tan(e.fov*PI/360)*W/H)*180/PI*1,right:0,up:e.y,forward:0,yaw:0,pitch:e.tilt,roll:0,exposure:1})
 }
 /** Place of a world point in the picture (0..1 from the left and from the top), or null behind the camera. */
 project(x,y,z,W=this.canvas.clientWidth,H=this.canvas.clientHeight){
  const e=this.eye,t=Math.tan(e.fov*PI/360),p=e.tilt*PI/180,dx=x-e.x,dz=z-e.z,F=dx*sin(e.h)-dz*cos(e.h),R=dx*cos(e.h)+dz*sin(e.h),Y=y-e.y,far=F*cos(p)+Y*sin(p);if(far<.5)return null
  return {x:.5+R/far/t*H/W/2,y:.5-(Y*cos(p)-F*sin(p))/far/t/2,far}
 }
 /** The ground point under a pixel, for clicks on systems. */
 pick(px,py){
  const W=this.canvas.clientWidth,H=this.canvas.clientHeight,t=Math.tan(this.eye.fov*PI/360);let best=null,d=1e9
  for(const q of this.live.mover.units.values()){const b=q.body,s=this.project(b.x,(b.ground??0)+.8,b.z,W,H);if(!s)continue;const r=min(hypot(s.x*W-px,s.y*H-py),this.pins?hypot(s.x*W-px,s.y*H-27-py):1e9);if(r<max(26,1.6/s.far/t*H/2)&&s.far<d){best=q.s.id;d=s.far}}
  return best
 }
 /** Labels of all systems: colour of the kind, name, and a word when somebody is needed. */
 labels(g,W,H,focus=null){
  g.clearRect(0,0,W,H);const s=H/900,list=[];for(const u of this.live.mover.units.values()){const b=u.body,p=this.project(b.x,(b.ground??0)+(u.kind==='taxi'?2.2:1.4),b.z,W,H);if(p&&p.x>-.02&&p.x<1.02&&p.y>-.02&&p.y<1.05&&p.far<900)list.push([p,u])}
  list.sort((a,b)=>b[0].far-a[0].far);g.textBaseline='middle';const used=[]
  for(const [p,u] of list){const l=levelOf(u.s),x=p.x*W,y=p.y*H,big=u.s.id===focus,rest=u.at==='home'&&!l;if(rest&&!big&&this.cam.mode==='map'&&used.some(q=>hypot(q[0]-x,q[1]-y)<34*s))continue
   used.push([x,y]);const text=u.s.id+(l?'  '+wordOf(u.s):''),f=(big?15:13)*s;g.font=`650 ${f}px system-ui,"Segoe UI",sans-serif`;const w=g.measureText(text).width+26*s,h=(big?25:21)*s,Y=y-h-9*s;g.globalAlpha=rest&&!big?.75:1
   g.strokeStyle=g.fillStyle='rgba(6,16,15,.86)';g.beginPath();g.moveTo(x-5*s,Y+h);g.lineTo(x,y);g.lineTo(x+5*s,Y+h);g.fill();g.beginPath();g.roundRect(x-w/2,Y,w,h,h/2);g.fill();g.lineWidth=1.6*s;g.strokeStyle=l>1?ink.bad:l?ink.warn:big?ink.teal:'rgba(150,200,190,.35)';g.stroke()
   g.fillStyle=ink[u.kind];g.beginPath();g.arc(x-w/2+12*s,Y+h/2,4.6*s,0,7);g.fill();g.fillStyle='#f0f6f4';g.fillText(text,x-w/2+21*s,Y+h/2+.5*s);g.globalAlpha=1}
 }
}
