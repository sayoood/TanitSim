import {paintGarage} from './garage-ui.js'
import {Z as garageZ} from './garage.js'
import {contextRoads,planRoute} from './navigator.js'
import {at,crosses,zones,width} from './sim.js'
import {boulevard,halfWidth,divider,span} from './promenade.js'
import {endX,streetEnd} from './side-streets.js'
import {laneGuide} from './lane-guide.js'
import {drawSite,siteBox,siteNames} from './site-map.js'
const $=id=>document.getElementById(id)
const dist=t=>t>=1000?(t/1000).toFixed(2)+' km':Math.round(t)+' m'
export function atlas(redraw){
 const box=$('atlas'),el=$('atlasCanvas'),c=el.getContext('2d')
 const roads=contextRoads()
 for(const s of crosses){const {z}=at(s);roads.push([{x:-endX,z},{x:streetEnd(z),z}])}
 // Match the widening and median instead of a fixed-width stroke.
 const ribbon=(points,half)=>[-1,1].flatMap(side=>{
  const edge=points.map((p,i)=>{
   const d=half(i*5)*side
   return {x:p.x+d*Math.cos(p.h),z:p.z+d*Math.sin(p.h)}
  })
  return side>0?edge.reverse():edge
 })
 const widths=[ribbon(roads[0],width),ribbon(roads[1],halfWidth),ribbon(roads[1],divider)]
 const blocks=[]
 for(const side of [-1,1]){
  for(let u=22;u<span-45;u+=21){
   const b=halfWidth(u)+6
   blocks.push([[u,b],[u+18,b],[u+18,b+17],[u,b+17]].map(([v,d])=>boulevard(v,d*side)))
  }
  for(const z of [-186,-60,92])for(let x=14;x<112;x+=22){
   for(const k of [-1,1])if(k<0||z===-60)blocks.push([12,30,30,12].map((d,i)=>({x:k*(x+(i>1?19:0)),z:z+side*d})))
  }
 }
 const labels=[0,1,2,3,4,5,8,10,14,20].map(id=>{
  const z=zones[id]
  return {...(z.u!=null?boulevard(z.u):at(id===20?443:z.s)),name:z.name}
 })
 let parking=false,zoom=1.65,center=null,drag=null,mode='follow',last,cache,lastLane
 const repaint=()=>{if(last)draw(...last);redraw()}
 function open(value){
  box.hidden=!value;$('openMap').setAttribute('aria-expanded',String(value))
  if(value){mode='follow';repaint()}else redraw()
 }
 const toggle=()=>open(box.hidden)
 $('openMap').onclick=toggle;$('atlasClose').onclick=()=>open(false)
 $('mini').onclick=toggle
 $('atlasFit').onclick=()=>{mode='fit';repaint()}
 $('atlasFollow').onclick=()=>{if(mode!=='follow')zoom=Math.max(1.65,zoom);mode='follow';repaint()}
 function scale(factor,px=0,py=0){
  if(!center)return
  const old=zoom
  zoom=Math.min(parking?100:11,Math.max(parking?2:.075,zoom*factor))
  if(mode==='fit'||px||py)mode='pan'
  center.x+=px*(1/old-1/zoom);center.z+=py*(1/old-1/zoom)
  repaint()
 }
 $('atlasPlus').onclick=()=>scale(1.5)
 $('atlasMinus').onclick=()=>scale(1/1.5)
 el.onwheel=event=>{
  event.preventDefault()
  const b=el.getBoundingClientRect()
  scale(event.deltaY<0?1.22:1/1.22,event.clientX-b.left-b.width/2,event.clientY-b.top-b.height/2)
 }
 el.onpointerdown=e=>{
  el.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,origin:{...center}}
 }
 el.onpointermove=e=>{
  if(!drag)return
  mode='pan'
  center={x:drag.origin.x-(e.clientX-drag.x)/zoom,z:drag.origin.z-(e.clientY-drag.y)/zoom}
  repaint()
 }
 el.onlostpointercapture=el.onpointercancel=el.onpointerup=()=>drag=null
 function previousRoute(spec){
  if(cache?.spec!==spec)cache=spec?{spec,route:planRoute(spec.from,spec.to)}:null
  return cache?.route
 }
 function draw(s,replayRoute){
  last=[s,replayRoute]
  const e=s.ego,lane=s.site?null:laneGuide(e)
  const key=lane?[lane.lanes,lane.current,lane.target,lane.turn,lane.reason].join('-'):''
  if(lastLane!==key){
   lastLane=key
   for(const name of ['lanes','atlasLanes']){
    const row=$(name)
    row.hidden=!lane;row.replaceChildren()
    if(!lane)continue
    for(let i=1;i<=lane.lanes;i++){
     const arrow=document.createElement('b')
     arrow.textContent=lane.turn&&lane.target===i?'↱':'↑'
     arrow.className=(lane.target==null||i===lane.target?'routeLane ':'')+(lane.current===i?'thisLane':'')
     row.append(arrow)
    }
    const label=document.createElement('span');label.textContent=lane.text
    if(name==='atlasLanes'&&lane.text!==lane.reason)label.textContent+=' · '+lane.reason
    row.append(label)
    row.title='Underlined lane shows the car. Teal arrows show the route.'
   }
  }
  if(box.hidden)return
  const route=s.trip??previousRoute(replayRoute)
  const path=route?.path
  const w=el.clientWidth,h=el.clientHeight
  if(!w||!h)return
  const ratio=Math.min(2,window.devicePixelRatio||1)
  if(el.width!==Math.round(w*ratio)||el.height!==Math.round(h*ratio)){
   el.width=Math.round(w*ratio);el.height=Math.round(h*ratio)
  }
  if(parking!==!!e.parking){parking=!!e.parking;zoom=parking?18:1.65;mode='follow'}
  if(mode==='follow')center={x:e.x,z:e.z}
  if(parking){
   if(mode==='fit'){zoom=Math.min((w-55)/44,(h-36)/50);center={x:-1,z:garageZ}}
   c.setTransform(ratio,0,0,ratio,0,0)
   paintGarage(c,w,h,s,center,zoom)
   $('atlasRoute').textContent='P'+e.parking.level+' · '+e.parking.bay+'  /  '+e.parking.distance.toFixed(2)+' m'
   $('atlasFollow').setAttribute('aria-pressed',String(mode==='follow'))
   $('atlasFit').setAttribute('aria-pressed',String(mode==='fit'))
   return
  }
  if(mode==='fit'){
   let x=e.x,z=e.z,X=e.x,Z=e.z
   if(s.site)[x,z,X,Z]=siteBox(s)
   else for(const p of path||roads.flat()){
    x=Math.min(p.x,x);X=Math.max(p.x,X);z=Math.min(p.z,z);Z=Math.max(p.z,Z)
   }
   zoom=Math.min(11,(w-93)/Math.max(X-x,60),(h-92)/Math.max(Z-z,60))
   center={x:(x+X)/2,z:(z+Z)/2}
  }
  const X=p=>(p.x-center.x)*zoom+w*.5,Y=p=>(p.z-center.z)*zoom+h*.5
  c.setTransform(ratio,0,0,ratio,0,0)
  c.fillStyle='#18252c';c.fillRect(0,0,w,h)
  const step=100*zoom*2**Math.round(Math.log2(.77/zoom))
  c.fillStyle='#2e424b'
  for(let i=X({x:0})%step;i<w;i+=step)for(let j=Y({z:0})%step;j<h;j+=step)c.fillRect(i,j,2,2)
  c.lineCap=c.lineJoin='round'
  if(s.site){
   c.save();c.translate(w*.5,h*.5);c.scale(zoom,zoom);drawSite(c,s,center.x,center.z,zoom);c.restore()
   siteNames(c,s,X,Y,zoom)
   c.save();c.translate(X(e),Y(e));c.rotate(e.h);c.beginPath();c.moveTo(0,-13);c.lineTo(9,11);c.lineTo(0,6);c.lineTo(-9,11);c.closePath();c.strokeStyle='#152e31';c.lineWidth=5;c.stroke();c.fillStyle='#69f8d7';c.fill();c.strokeStyle='white';c.lineWidth=1.5;c.stroke();c.restore()
   $('atlasRoute').textContent=zones[s.zone].name+' · '+(s.nav?.next??'')
   $('atlasFollow').setAttribute('aria-pressed',String(mode==='follow'))
   $('atlasFit').setAttribute('aria-pressed',String(mode==='fit'))
   return
  }
  function line(a,color,width,start=0){
   c.beginPath()
   for(let i=start;i<a.length;i++)c.lineTo(X(a[i]),Y(a[i]))
   c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  const dot=(p,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(X(p),Y(p),r,0,Math.PI*2);c.fill()}
  function polygon(poly,color){
   c.fillStyle=color;c.beginPath()
   for(const p of poly)c.lineTo(X(p),Y(p))
   c.closePath();c.fill('evenodd')
  }
  if(zoom>.4)for(const b of blocks)polygon(b,'#283942')
  for(let i=0;i<roads.length;i++)line(roads[i],'#455764',Math.max(4,zoom*(i>=4?15:7)))
  if(zoom>.22){
   polygon(widths[0],'#455764');polygon(widths[1],'#455764');polygon(widths[2],'#223b36')
   c.setLineDash([6,5])
   for(const a of roads)line(a,'#778b96',1)
   c.setLineDash([])
  }
  if(s.cfg?.cityScan||s.cityScan)line([at(436),at(478)],'#b398e8',Math.max(6,zoom*9))
  if(path){
   const cursor=route.cursor??Math.max(0,path.findIndex(p=>p.m>=route.distance-e.route?.remaining)-1)
   line(path,'#10282c',8);line(path,'#347a73',5);line(path,'#55f3d4',5,cursor)
   dot(path[0],6,'#68e4c8');dot(path.at(-1),9,'#ffb26b');dot(path.at(-1),4,'#1b3037')
  }
  c.font='600 12px Segoe UI, sans-serif';c.textBaseline='middle'
  const used=[]
  const endpoints=path?[{...path.at(-1),name:route.spec.destination,end:true},{...path[0],name:route.spec.start,start:true}]:[]
  for(const p of [...endpoints,...labels]){
   if(!p.end&&!p.start&&(endpoints.some(q=>q.name===p.name)||p.name==='3DGS City'&&!(s.cfg?.cityScan||s.cityScan)))continue
   const width=c.measureText(p.name).width,x=X(p)+width+16>w?X(p)-width-10:X(p)+9,y=Y(p)-18
   if(x<0||x+width>w||y<12||y>h-15||used.some(q=>q.x<x+width+9&&q.end>x-9&&Math.abs(q.y-y)<22))continue
   used.push({x,y,end:x+width})
   c.strokeStyle='#132027';c.lineWidth=4;c.strokeText(p.name,x,y)
   c.fillStyle=p.end?'#ffc478':p.start?'#70f3d9':p.name==='3DGS City'?'#dbc6ff':'#e2edf1';c.fillText(p.name,x,y)
  }
  if(zoom>.45)for(const a of s.cars)dot(a,2.4,'#afc2ce')
  c.save();c.translate(X(e),Y(e));c.rotate(e.h)
  c.beginPath();for(const [x,y] of [[0,-13],[9,10],[0,6],[-9,10]])c.lineTo(x,y)
  c.closePath();c.lineWidth=5;c.strokeStyle='#0c2628';c.stroke();c.lineWidth=1.7;c.strokeStyle='white';c.stroke()
  c.fillStyle='#18dab7';c.fill();c.restore()
  const metres=10*2**Math.round(Math.log2(6/zoom))
  c.fillStyle='#c2dae3';c.fillRect(16,h-16,metres*zoom,2);c.fillText(dist(metres),16,h-28)
  c.fillText('N ↑',w-38,19)
  $('atlasRoute').textContent=path?(route.spec.destination+' · '+dist(e.route?.remaining??route.distance)):'Free drive'
  $('atlasFollow').setAttribute('aria-pressed',String(mode==='follow'))
  $('atlasFit').setAttribute('aria-pressed',String(mode==='fit'))
 }
 return {draw,toggle,previousRoute,close:()=>open(false)}
}
