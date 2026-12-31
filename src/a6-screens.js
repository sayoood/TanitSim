import * as T from 'three'
import {contextRoads,planRoute,origins,destinations} from './navigator.js'
import {navigation,at,crosses} from './sim.js'
import {paintParkingDisplay} from './garage-ui.js'
import {texture} from './models.js'
import {sat,sin,cos,PI,abs} from './a6-shapes.js'

// Pixels are drawn on the curved in-world display, independent of the HUD. Layout after the real car: one black panel, in it two pictures
// with soft corners (instruments, centre display), and a bar for the climate below the centre display.
export function instruments(){
 const panel=texture(()=>{},2048,496),g=panel.image.getContext('2d')
 panel.generateMipmaps=false;panel.minFilter=T.LinearFilter
 const main='#f1f5f7',muted='#98a5ae',soft='#c3cdd4',mint='#5ff0d0',MAP=[1092,72,768,308],CX=1590,CY=280
 const text=(x,y,s,k=24,c=main,where='left',bold=500)=>{
  g.font=bold+' '+k+'px "Segoe UI", Arial';g.fillStyle=c;g.textAlign=where;g.fillText(s,x,y)
 }
 const rect=(x,y,w,h,c,r=0)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
 const stroke=(pts,c,k=2)=>{g.beginPath();for(const [x,y] of pts)g.lineTo(x,y);g.strokeStyle=c;g.lineWidth=k;g.stroke()}
 const circle=(x,y,r,c,width=3,begin=0,end=2*PI)=>{
  g.beginPath();g.arc(x,y,r,begin,end);g.strokeStyle=c;g.lineWidth=width;g.stroke()
 }
  const streets=contextRoads()
 let planned=null
 function map(sim){
  const e=sim.ego
  if(e.route&&origins.includes(sim.zone)&&destinations.includes(e.route.to)&&sim.zone!==e.route.to){
   if(planned?.from!==sim.zone||planned.to!==e.route.to)planned=planRoute(sim.zone,e.route.to)
  }else planned=null
  g.save();g.beginPath();g.roundRect(...MAP,18);g.clip()
  rect(...MAP,'#131b22')
  g.translate(CX,CY);g.rotate(-e.h)
  const a=1.42
  g.translate(-e.x*a,-e.z*a)
  const refX=Math.floor(e.x/34),refZ=Math.floor(e.z/47)
  for(let i=refX-10;i<=refX+10;i++)for(let j=refZ-7;j<=refZ+7;j++){
   const k=abs(i*31+j*19)%7
   rect(i*34*a+5,j*47*a+5,34*a-10,47*a-10,k===3?'#17403a':'#1f2a33',3)
   if(k!==3)rect(i*34*a+10,j*47*a+10,34*a-21,47*a-22,'#2b3842',2)
  }
  for(const s of crosses){
   const q=at(s);stroke([[-170, a*q.z],[164,a*q.z]],'#4d5c68',9)
  }
  for(const street of streets){
   const list=street.map(p=>[p.x*a,p.z*a])
   stroke(list,'#6b7a86',19);stroke(list,'#3a4752',13)
  }
  if(planned){
   const path=planned.path.map(p=>[p.x*a,p.z*a])
   stroke(path,'#5ff0d0',7)
   const end=path.at(-1);circle(end[0],end[1],8,'#ff746f',6)
  }
  g.restore()
  g.fillStyle='#5ff0d030';g.beginPath();g.arc(CX,CY,38,0,2*PI);g.fill()
  g.fillStyle='#ffffff';g.beginPath();g.moveTo(CX,CY-24);g.lineTo(CX+17,CY+17);g.lineTo(CX,CY+9);g.lineTo(CX-17,CY+17);g.closePath();g.fill()
 }
 let previous=''
 const material=new T.MeshBasicMaterial({map:panel,toneMapped:false,side:T.DoubleSide})
 function update(sim,w,blink){
  const e=sim.ego,k=Math.round(abs(e.v)*3.6),nav=navigation(e.s,e,sim)
  const flash=blink?e.indicator||0:0
  const p=e.parking
  const key=[p?.index,p?.level,p?.parked,p?.clearance.toFixed(1),p?.distance.toFixed(1),sim.zone,e.route?.to,e.route?.status,k,flash,e.gear,Math.round(sim.tick/9),w.clock??w.hour,e.s.toFixed(0),nav.command,e.braking>.04].join('/')
  if(previous===key)return
  previous=key
  rect(0,0,2048,496,'#050608')
  const bg=g.createLinearGradient(0,96,0,410);bg.addColorStop(0,'#2b323a');bg.addColorStop(.55,'#1a1f25');bg.addColorStop(1,'#0d1013')
  rect(196,88,716,276,bg,26)
  const now=w.clock??w.hour,stamp=String(Math.floor(now)).padStart(2,'0')+':'+String(Math.floor(now*60)%60).padStart(2,'0')
  const metric=m=>m<1?Math.round(m*100)+' cm':m.toFixed(1)+' m'
  // ---- instruments: trip on the left, round dial, traffic sign and next road on the right
  rect(216,124,204,164,'#ffffff12',16);rect(690,124,204,164,'#ffffff12',16)
  text(234,154,p?'Level P'+p.level:'Trip',19,muted)
  const rows=p?[['Clearance',metric(p.clearance),p.clearance<.3?'#ff8b67':main],['Grade',(Math.tan(p.grade)*100).toFixed(1)+' %',main]]:[['Distance',(sim.meters/1000).toFixed(2)+' km',main],['Time',Math.floor(sim.time/60)+' min',main]]
  rows.push(['Drive',e.braking>.04?'Brake':p?(e.v*e.gear<-.01?'Rollback':e.throttle>.01?'Power':'Coast'):'Auto',mint])
  for(const [i,[a,b,c]] of rows.entries()){text(234,194+i*38,a,20,soft);text(404,194+i*38,b,22,c,'right',600)}
  const DX=555,DY=222,from=.75*PI,range=1.5*PI,power=sat(e.throttle)
  const face=g.createRadialGradient(DX,DY-20,20,DX,DY,124);face.addColorStop(0,'#1c2228');face.addColorStop(1,'#0a0d10');g.fillStyle=face;g.beginPath();g.arc(DX,DY,124,0,2*PI);g.fill()
  circle(DX,DY,124,'#59636c',2);circle(DX,DY,106,'#323b43',13,from,from+range)
  const limit=nav.limit||50,share=sat(k/160)
  if(share>.002)circle(DX,DY,106,k>limit+3?'#ff9b5c':mint,13,from,from+range*share)
  for(let i=0;i<=8;i++){const a=from+range*i/8;stroke([[DX+cos(a)*92,DY+sin(a)*92],[DX+cos(a)*(i%2?87:82),DY+sin(a)*(i%2?87:82)]],'#c9d3da',i%2?2:3);if(i%2===0&&i)text(DX+cos(a)*67,DY+sin(a)*67+6,String(i*20),16,muted,'center',600)}
  {const a=from+range*sat(limit/160);stroke([[DX+cos(a)*97,DY+sin(a)*97],[DX+cos(a)*117,DY+sin(a)*117]],'#ff4d55',5)}
  text(DX,DY+27,String(k),84,main,'center',600);text(DX,DY+58,'km/h',19,muted,'center')
  for(const side of [-1,1])if(flash===side||flash===2)text(DX+side*150,118,side>0?'➜':'⬅',38,'#5bf8b0','center')
  circle(792,190,33,'#ef3e4a',8);text(792,200,String(limit),29,main,'center',700)
  g.save();g.beginPath();g.rect(698,236,190,44);g.clip();text(792,266,nav.next||'Navigation',20,main,'center');g.restore()
  // power and brake, gear
  text(300,334,'Power',18,muted,'right');rect(314,325,150,6,'#3a444c',3);if(power>.01)rect(314,325,150*power,6,mint,3)
  text(690,334,'Brake',18,muted);rect(748,325,130,6,'#3a444c',3);if(e.braking>.01)rect(748,325,130*sat(e.braking),6,'#ff8b67',3)
  for(const [i,q] of ['P','R','N','D'].entries()){const on=p?.parked?q==='P':e.gear===-1?q==='R':q==='D';text(498+i*38,408,q,on?30:22,on?main:'#6b7680','center',on?700:500)}
  text(262,408,stamp,24,main);text(846,408,sim.zone===undefined?'':'TaniWorld',20,muted,'right')
  // ---- centre display
  const area=g.createLinearGradient(1000,60,1860,420);area.addColorStop(0,'#222b33');area.addColorStop(1,'#12181d')
  g.save();g.beginPath();g.moveTo(1022,58);g.lineTo(1846,58);g.quadraticCurveTo(1870,58,1874,80);g.lineTo(1868,372);g.quadraticCurveTo(1864,394,1842,394);g.lineTo(1022,394);g.quadraticCurveTo(1000,394,1000,372);g.lineTo(1000,80);g.quadraticCurveTo(1000,58,1022,58);g.closePath();g.clip()
  rect(1000,58,880,340,area);rect(1000,58,78,340,'#0c1013')
  for(const [i,s] of ['⌂','△','♫','▦','⚙'].entries()){if(i===1)rect(1012,130,54,50,'#5ff0d02e',14);text(1039,108+i*62,s,30,i===1?mint:main,'center')}
  if(p){
   const ok='#67ebc6'
   text(1104,108,'Tanit Garage',25,main)
   text(1104,186,p.parked?'Arrived':metric(p.distance),46,p.parked?ok:main,'left',600)
   text(1104,244,p.bay,27,'#ffca73')
   text(1104,300,(e.gear<0?'Reverse':'Drive')+'   P'+p.level,22,muted)
   g.save();g.translate(1352,74);g.beginPath();g.roundRect(0,0,500,304,18);g.clip();g.translate(-14,0);paintParkingDisplay(g,sim);g.restore()
  }else{
   map(sim)
   rect(1108,90,262,190,'#0e1418e8',18)
   text(1130,176,nav.command==='left'?'↰':nav.command==='right'?'↱':'↑',76,mint)
   text(1206,166,Math.round(nav.distance||0)+' m',38,main,'left',600)
   g.save();g.beginPath();g.rect(1126,196,232,70);g.clip();text(1130,222,nav.text,20,main);text(1130,254,nav.next||'',19,muted);g.restore()
   rect(1640,86,196,40,'#0e1418e8',20);text(1662,113,'⌕   TaniWorld',20)
  }
  g.restore()
  // climate
  text(1060,446,'21.0',30,main,'left',600);text(1122,446,'°C',17,muted);text(1268,446,'AUTO',20,mint,'center',600);text(1354,446,'A/C',20,main,'center');stroke([[1238,458],[1298,458]],mint,3)
  text(1500,446,stamp,22,muted,'center');text(1748,446,'21.0',30,main,'left',600);text(1810,446,'°C',17,muted)
  const shine=g.createLinearGradient(0,0,1430,380)
  shine.addColorStop(0,'#c8dcff10');shine.addColorStop(.35,'#b0d1ff04');shine.addColorStop(.6,'#a2bbfd16');shine.addColorStop(.71,'#a2bbfd02');shine.addColorStop(1,'#00000000')
  rect(0,0,2048,496,shine);panel.needsUpdate=true
 }
 return {material,update}
}
