import {shortArm,endX} from './side-streets.js'
import {flash} from './circulation.js'
import {hub,end,tour,armLength,zc} from './round.js'
import {span,boulevard,direction,progress,entryPath,exitPath,turnDistance,laneCentre,quarter,corner} from './promenade.js'
import {at,crosses,navigation,motorway,town,delta,rad} from './sim.js'
const paths={
 mute:'<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m-6 0 6-6"/>',
 volume:'<path d="M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 navigate:'<path d="M5 18V8a3 3 0 0 1 6 0v8a3 3 0 0 0 6 0V6m-4 4 4-4 4 4"/><circle cx="5" cy="19" r="2"/>',
 left:'<path stroke-width="2.5" d="M18 21v-9a4 4 0 0 0-4-4H4m6-6L4 8l6 6"/>',
 right:'<path stroke-width="2.5" d="M6 21v-9a4 4 0 0 1 4-4h10m-6-6 6 6-6 6"/>',
 steering:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2"/><path d="M3 10q8-3 18 0M11 21q0-7-8-9m10 9q0-7 8-9"/>',
 library:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="m10 11 5 3-5 3zM6 3h12"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.7"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 layers:'<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
 help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14m0 3h.01"/>',
 full:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
 drone:'<path d="m5 5 14 14m0-14L5 19"/><rect x="9" y="9" width="6" height="6" rx="2"/>'+[[5,5],[19,5],[5,19],[19,19]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.1"/>').join(''),
 camera:'<path d="M4 6h4l2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="4"/>',
 sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 video:'<rect x="2" y="6" width="13.5" height="13" rx="2.5"/><path d="m16 10 6-3v11l-6-3"/>',
 car:'<path d="M4 10 6 5q.5-1 2-1h8q1.5 0 2 1l2 5 2 2v6H2v-6zm0 0h16M4 18v2h2v-2m12 0v2h2v-2M5 14h2m10 0h2"/>',
 sliders:'<path d="M3 6h3m5 0h10M3 12h11m5 0h2M3 18h5m5 0h8"/><circle cx="8.5" cy="6" r="2.2"/><circle cx="16.5" cy="12" r="2.2"/><circle cx="10.5" cy="18" r="2.2"/>',
 straight:'<path stroke-width="2.5" d="M12 21V3m-6 6 6-6 6 6"/>',
 reset:'<path d="M3 4v6h6M3.3 10a9 9 0 1 1 .6 6"/>',
 pause:'<path stroke-width="3.2" d="M8 5v14m8-14v14"/>',
 play:'<path d="m6 4 13 8-13 8z" fill="currentColor"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 check:'<path d="m4 12 5 5L20 6"/>'
}
import {miniSite} from './site-map.js'
import {symbol} from './matrix-view.js'
import {clockText} from './daytime.js'
export const $=id=>document.getElementById(id)
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[k]+'</svg>'
export const icons=()=>document.querySelectorAll('i[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const pad=n=>String(Math.floor(n)).padStart(2,'0')
export const clock=t=>[t/3600,t/60%60,t%60].map(pad).join(':')
const c=$('mini').getContext('2d')
function mini(sim,replayRoute){
 const e=sim.ego
 if(sim.site){miniSite(c,sim);badge(e);return}
 c.fillStyle='#19232b';c.fillRect(0,0,510,272)
 c.save();c.translate(255,169);c.scale(2.07,2.07);c.rotate(-e.h)
 const path=(points,color,w)=>{
  c.beginPath();for(const p of points)c.lineTo(p.x-e.x,p.z-e.z)
  c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke()
 }
 if(town(e.s)){
  for(const s of crosses){
   const z=at(s).z
   for(const side of [-1,1]){
    for(let i=0;i<5;i++){
     c.fillStyle=i%2?'#25313a':'#28353e'
     c.fillRect(side*20-e.x,z+14+i*18-e.z,side*33,15)
     c.fillRect(side*68-e.x,z+14+i*18-e.z,side*38,15)
    }
   }
   path([{x:-endX,z},{x:z===-60?endX:204,z}],'#48535f',15)
   for(const x of z===-60?[-endX,endX]:[-endX])path([{x,z:z-7},{x,z:z+7}],'#de8f59',2)
  }

 }
 if(Math.abs(delta(548,e.s))<145){
  path([{x:-armLength+end.R,z:zc},{x:-hub.R,z:zc}],'#495863',8)
  path([{x:armLength-end.R,z:zc},{x:hub.R,z:zc}],'#495863',8)
  path([{x:0,z:zc+hub.R},{x:0,z:zc+170}],'#495863',8)
  path([{x:0,z:zc-hub.R},{x:0,z:zc-150}],'#495863',8)
  for(const x of [-armLength,0,armLength]){
   c.beginPath();c.arc(x-e.x,zc-e.z,x?end.R:hub.R,0,Math.PI*2);c.stroke()
  }
 }
 const pts=[],link=e.u!=null||e.enter||e.leaving
 const arm=shortArm(e)
 if(arm!==null&&Math.abs(e.x)>9&&!e.route){
  const dir=Math.sin(e.h)>0?1:-1
  path([{x:0,z:286},{x:0,z:-350}],'#4e5e68',16)
  for(let i=-55;i<=55;i++){
   const x=Math.max(-endX,Math.min(arm===-60?endX:0,e.x+dir*3*i))
   pts.push({x,z:arm+dir*1.86})
  }
 }else if(link){
  const dir=direction(e),u=e.enter?turnDistance(e,true)-quarter+corner:e.leaving?span-corner+turnDistance(e,false,dir):progress(e,dir)
  const road=[]
  for(let i=-165;i<=165;i+=3){
   const t=u+i,z=dir===1?t:span-t
   road.push(boulevard(z))
   pts.push(t<corner?dir>0?entryPath(t-corner+quarter):{x:entryPath(t-corner+quarter).x,z:entryPath(t-corner+quarter).z-278}:t>span-corner?exitPath(t-(span-corner),dir):boulevard(z,dir*laneCentre(z,1)))
  }
  path([{x:0,z:286},{x:0,z:-350}],'#4e5e68',16)
  path(road,'#4e5e68',21)
 }else{
  for(let i=-165;i<=165;i+=3)pts.push(e.spur?tour(e.spur.t+i,e.spur.arm):at(e.s+i,1.85))
  if(!e.spur)path(pts,'#4e5e68',motorway(e.s)||town(e.s)?16:11)
 }
 const trip=sim.trip??replayRoute
 if(trip?.path){
  const route=trip.path,cursor=trip.cursor??Math.max(0,route.findIndex(p=>p.m>=trip.distance-e.route?.remaining)-1)
  path(route.slice(Math.max(0,cursor-180),cursor+1),'#329782',4)
  path(route.slice(cursor,cursor+210),'#5bf0cd',5)
 }else{
  path(pts.slice(0,56),'#329782',4)
  path(pts.slice(55),'#5bf0cd',5)
 }
 for(let a of sim.cars){
  c.fillStyle='#e3edf6';c.beginPath();c.arc(a.x-e.x,a.z-e.z,1.85,0,Math.PI*2);c.fill()
 }
 c.restore()
 badge(e)
}
function badge(e){
 c.beginPath();c.moveTo(255,144);c.lineTo(271,187);c.lineTo(255,181);c.lineTo(239,187);c.closePath()
 c.strokeStyle='#152e31';c.lineWidth=7;c.stroke();c.fillStyle='#69f8d7';c.fill();c.strokeStyle='white';c.lineWidth=2;c.stroke()
 c.save();c.translate(461,44);c.rotate(-e.h)
 c.fillStyle='#0a1116bb';c.beginPath();c.arc(0,0,25,0,Math.PI*2);c.fill()
 c.fillStyle='#fbfbfb';c.font='bold 23px Segoe UI';c.textAlign='center';c.fillText('N',0,8);c.restore()
}
let told=''
// Card for a message of the road: sign, words, and how it arrived.
function roadNews(n){
 const box=$('roadNews');if(!box)return
 const key=n?n.title+n.lane+n.sign+n.radio:'';if(key===told)return
 told=key;box.hidden=!n;if(!n)return
 const g=box.querySelector('canvas').getContext('2d');g.fillStyle='#000';g.fillRect(0,0,64,64);symbol(g,n.sign)
 box.querySelector('strong').textContent=n.title;box.querySelector('span').textContent=n.lane||(n.radio?'Message by radio':'Shown on the sign')
}
export function instruments(sim,weather,replayRoute){
 const e=sim.ego,nav=sim.nav||navigation(e.s,e,sim),v=Math.round(Math.abs(e.v)*3.6)
 const blink=$('blink')
 blink.hidden=!e.indicator
 blink.style.opacity=flash(sim.tick)?1:.38
 blink.textContent=e.indicator===1?'➜':e.indicator===-1?'⬅':'⟵    ⟶'
 $('velocity').textContent=v;$('gear').textContent=e.gear<0?'R':'D';$('limit').textContent=nav.limit
 $('speedBar').style.width=Math.min(100,2+v/1.65)+'%'
 $('speedBar').style.background=v>nav.limit?'#ff8b67':'var(--a)'
 $('odo').textContent=(sim.meters/1000).toFixed(2)+' km'
 $('clock').textContent=clock(sim.time)
 $('hour').textContent=weather.clock!=null?clockText(weather.clock):pad(weather.hour)+':'+pad(Math.round(weather.hour*60)%60)
 $('guidance').textContent=nav.text
 roadNews(nav.news)
 const turn=$('turnIcon'),next=['left','right'].includes(nav.command)?nav.command:'straight'
 if(turn.dataset.icon!==next){turn.dataset.icon=next;turn.innerHTML=icon(next)}
 const summary=$('routeRemaining')
 summary.hidden=!nav.destination
 if(nav.destination)summary.textContent=(nav.remaining>=1000?(nav.remaining/1000).toFixed(2)+' km':Math.round(nav.remaining)+' m')+' · '+nav.destination
 if(!e.parking)mini(sim,replayRoute)
}

