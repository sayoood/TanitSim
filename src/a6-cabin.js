import * as T from 'three'
import {mesh,block,texture} from './models.js'
import {PI,cos,sin,abs,pow,sqrt,min,max,sat,mix,spow,physical,light,patch,cord,bezel,solid,tex,batch,trimGrain} from './a6-shapes.js'
import {H} from './garage.js'
import {instruments} from './a6-screens.js'
import {grip,finishLeather,seating} from './a6-trim.js'
import {MINT,fineWheel} from './cabin-dress.js'
import {front,wedge,flatten,finishes,fabric,pad,shell,seat} from './a6-front.js'

const charcoal=physical(0x17181c,.52),piano=physical(0x090c13,.144,.51),satin=physical(0xa6a6ae,.32,.78)
const rim=physical(0x353942,.38,.38),shroud=physical(0x141417,.76),air=physical(0x080809,.82)
const polished=physical(0xd0d2d7,.176,.87),leather=trimGrain(0x36373c),black=trimGrain(0x222428)
const perforated=physical(0x36383e,.56,.025,{vertexColors:true}),outerRim=physical(0x303238,.47,.02)
const silverThread=physical(0x999ca4,.66),accent=light(MINT,.85)
function handWheel(parent){
 const root=new T.Group(),hub=new T.Group()
 root.position.set(-.361,.800,-.312);root.rotation.x=-.30
 hub.name='Steering wheel';root.add(hub);parent.add(root)
 const ring=(a,b,r=0)=>{
  const x=cos(a),y=sin(a)
  const xx=spow(x,.767),yy=spow(y,.721)
  const grip=1+.124*max(0,1-abs(y)*2.22),k=(.0189+r)*grip
  return [(.172+k*cos(b))*xx,(.148+k*cos(b)+.01*max(0,y))*yy,(.0205+r)*sin(b)+.007*abs(x)]
 }
 const split=[0,.58,PI-.58,PI+.58,2*PI-.58,2*PI]
 for(let i=1;i<split.length;i++){
  const a=split[i-1],b=split[i]
  if(i%2)grip(hub,perforated,ring,a,b)
  else {
   const part=patch(hub,outerRim,Math.ceil((b-a)*30),28,(u,v)=>ring(mix(a,b,u),v*2*PI))
   const uv=part.geometry.attributes.uv
   for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*(b-a)*.16,uv.getY(j)*.124)
  }
  if(i%2)for(let seam=0;seam<11;seam++){
   const t=mix(a,b,(seam+.2)/11),q=mix(a,b,(seam+.73)/11)
   cord(hub,rim,[ring(t,2.4,.001),ring((t+q)/2,2.37,.001),ring(q,2.34,.001)],.00058,4,4)
  }
  if(i<split.length-1)cord(hub,air,Array.from({length:16},(_,j)=>ring(b,j/8*PI,.0002)),.0008,22,6,true)
 }
 for(let side of [-1,1]){
  const face=[[.061,-.019],[.158,-.017],[.166,.016],[.144,.022],[.093,.037],[.058,.033]]
  const scale=p=>p.map(([x,y])=>[x*side,y])
  solid(hub,piano,scale(face),.026,.004,0,0,-.013)
  cord(hub,satin,[[side*.069,.042,.016],[side*.114,.03,.016],[side*.16,.018,.014]],.0018)
  const buttons=tex((g,w,h)=>{
   g.fillStyle='#0a0a0e';g.fillRect(0,0,w,h)
   g.font='bold 34px Segoe UI';g.textAlign='center';g.fillStyle='#e3dfea'
   const labels=side<0?['VIEW','▤','‹','OK','›']:['☆','♬','−','◉','+']
   labels.forEach((s,i)=>g.fillText(s,i<2?100+i*180:62+(i-2)*115,i<2?53:119))
   g.fillStyle='#48404d';g.fillRect(25,70,w-50,2)
  },356,148)
  mesh(hub,new T.PlaneGeometry(.062,.0258),buttons,side*.116,.003,.017)
  bezel(hub,rim,side*.116,.004,.018,.018,.003,.001,.003,.001)
  bezel(root,charcoal,side*.126,.011,-.055,.042,.122,.014,.007,.002)
  block(root,shroud,side*.115,-.004,-.128,.205,.02,.025,.007,0,0,side*.193)
  block(root,black,side*.199,.009,-.126,.075,.033,.039,.008,0,0,side*.14)
 }
 const spoke=[[-.062,-.037],[-.045,-.134],[-.029,-.157],[.029,-.157],[.045,-.134],[.062,-.037]]
 solid(hub,black,spoke,.016,.006,0,0,-.01)
 solid(hub,piano,spoke.map(([x,y])=>[x*.907,y+.002]),.007,.003,0,0,.009)
 cord(hub,satin,[[-.055,-.046,.021],[-.043,-.114,.018],[-.028,-.144,.016],[0,-.149,.016],[.028,-.144,.016],[.043,-.114,.018],[.055,-.046,.021]],.0026,34)
 block(hub,light(0xcd2232,.87),-.008,-.137,.021,.011,.006,.003,0,0,0,.28)
 const pad=[[-.092,.014],[-.087,.034],[-.068,.044],[-.041,.051],[.041,.051],[.068,.044],[.087,.034],[.092,.014],[.084,-.014],[.058,-.053],[.035,-.065],[-.035,-.065],[-.058,-.053],[-.084,-.014]]
 solid(hub,piano,pad,.036,.006,0,0,-.014)
 solid(hub,leather,pad.map(([x,y])=>[.926*x,.922*y]),.027,.007,0,0,.004)
 // the symbol of TaniWorld (public/mark.svg)
 const sign=light(0x5defce,.35),at=([x,y])=>[(x-21)*.00115,(19-y)*.00115]
 for(const p of [[[4,3],[41,3],[36.7,10.5],[0,10.5]],[[14,14],[22,14],[12.2,34],[2.8,34]],[[25,14],[33.2,14],[38.7,34],[30.5,34]]])solid(hub,sign,p.map(at),.0024,.0004,0,0,.036)
 const text=tex((g,w,h)=>{g.fillStyle='#212226';g.fillRect(0,0,w,h);g.fillStyle='#121213';g.font='600 25px Arial';g.textAlign='center';g.fillText('A I R B A G',w/2,36)},224,55)
 mesh(hub,new T.PlaneGeometry(.036,.0089),text,0,-.037,.0385)
 bezel(root,charcoal,0,0,-.3,.148,.115,.045,.268,.004)
 batch(hub);batch(root);fineWheel(hub).catch(e=>console.warn('Steering wheel: '+e.message));return hub
}

import {localPoint} from './ride.js'
const mirrorRide=new T.Quaternion(),mirrorAngles=new T.Euler(0,0,0,'YXZ')
function mirror(parent,x,y,z,yaw,side=false){
 const flip=new T.WebGLRenderTarget(side?272:704,side?128:192,{type:T.HalfFloatType,samples:side?0:2})
 flip.texture.wrapS=T.RepeatWrapping;flip.texture.repeat.x=-1
 const face=new T.MeshBasicMaterial({map:flip.texture,color:side?0xc0bfe4:0xd1dadb})
 if(!side)face.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 glass=vec2(1.+vMapUv.x,vMapUv.y);
   vec2 q=2.*glass-1.;
   float edge=smoothstep(.78,1.,max(abs(q.x),abs(q.y)));
   float shade=smoothstep(.07,.17,glass.y+.058*cos(9.*glass.x));
   diffuseColor.rgb*=mix(vec3(.24,.26,.27),vec3(.98,1.,.98),shade)*(1.-.24*edge);
   diffuseColor.rgb+=vec3(.035,.045,.049)*pow(glass.y,5.);
  `)
 }
 const corner=side?wedge(parent,Math.sign(x),face):null,p=corner?.p??new T.Group()
 if(!side){p.position.set(x,y,z);p.rotation.set(.035,yaw,0,'YXZ');parent.add(p)}
 const w=.248,h=.068
 if(!side){
  // Layered injection moulded shell, chamfered bright edge and a glass lip.
  bezel(p,shroud,0,0,-.042,w-.009,h-.002,.022,.028,.007)
  bezel(p,rim,0,0,-.016,w+.008,h+.008,.017,.011,.0024)
  bezel(p,piano,0,0,-.006,w+.006,h+.006,.015,.004,.0015)
  bezel(p,satin,0,0,-.0017,w+.001,h+.001,.012,.001,.00036)
  bezel(p,piano,.006,-.039,-.012,.041,.006,.003,.012,.001)
  bezel(p,light(0x66c7b1,.38),.012,-.038,.0005,.0021,.0011,.00052,.0002,.0002)
 }
 p.name=side?(x<0?'Driver door display':'Passenger door display'):'Rear mirror'
 const display=corner?.q??patch(p,face,40,12,(u,v)=>{
  const a=max(0,abs(v-.5)*h-h*.5+.011)
  return [(.5-u)*(-w+.022-2*sqrt(max(.0,.011**2-a*a))),(v-.5)*h,.00041]
 })
 const camera=new T.PerspectiveCamera(side?29:14.5,flip.width/flip.height,.13,410)
 return {p,face:display,render(r,e,scene){
  const ct=cos(e.h),st=sin(e.h),lateral=side?Math.sign(x)*.97:0,rear=side?.61:-2.36
  camera.position.set(e.x+lateral*ct+rear*st,side?1.09:1.174,e.z+lateral*st-rear*ct)
  camera.rotation.set(side?-.135:-.043,PI-e.h+(side?Math.sign(x)*.231:0),0,'YXZ')
  if(e.ride||e.parking){
   camera.position.set(...localPoint(e,lateral,side?1.09:1.174,-rear))
   camera.rotation.y+=e.h
   camera.quaternion.premultiply(mirrorRide.setFromEuler(mirrorAngles.set((e.ride?.pitch??0)+(e.parking?.grade??0),-e.h,(e.ride?.roll??0)+(e.parking?.bank??0))))
  }
  r.setRenderTarget(flip);r.render(scene,camera)
 }}
}

export function cabin(car){
 const root=new T.Group()
 root.name='A6 interior';car.add(root)
 const soft=new T.Group();root.add(soft)
 const hub=handWheel(root)
 const screen=instruments()
 // body behind the doors and below the dashboard, dark
 patch(soft,black,46,8,(u,v)=>[mix(-.861,.861,u),.20+.50*v,-1.02+.02*v+.125*(u-.5)**2])
 const passenger=tex(()=>{},860,320)
 passenger.map.generateMipmaps=false;passenger.map.minFilter=T.LinearFilter
 const mainUpdate=screen.update
 let last=''
 screen.update=(sim,w,blink)=>{
  mainUpdate(sim,w,blink)
  const p=sim.ego.parking
  const key=[Math.floor(w.hour*60),w.rain,w.snow,w.clouds,sim.zone,p?.bay,p?.level,p?.parked,Math.round((p?.y??0)*20)].join('/')
  if(last===key)return
  last=key
  const g=passenger.map.image.getContext('2d')
  const s=g.createLinearGradient(0,0,850,320);s.addColorStop(0,'#33414f');s.addColorStop(.55,'#1b242e');s.addColorStop(1,'#10161d');g.fillStyle=s;g.fillRect(0,0,860,320)
  const card=(x,y,w,h)=>{g.fillStyle='#ffffff14';g.beginPath();g.roundRect(x,y,w,h,20);g.fill()}
  card(40,34,250,226);card(306,34,514,226)
  for(let i=0;i<60;i++){
   const a=i/30*PI
   g.strokeStyle=i%5?'#8d9aa6':'#eef3f5';g.lineWidth=i%5?1:3
   g.beginPath();g.moveTo(163+sin(a)*87,157-cos(a)*87);g.lineTo(163+sin(a)*(i%5?83:77),157-cos(a)*(i%5?83:77));g.stroke()
  }
  for(const [a,r] of [[w.hour/6*PI,51],[w.hour*2*PI,74]]){
   g.strokeStyle='#eef3f5';g.lineWidth=4
   g.beginPath();g.moveTo(163,157);g.lineTo(163+r*sin(a),157-r*cos(a));g.stroke()
  }
  const dot=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill()}
  dot(163,157,6,'#5ff0d0')
  if(p){
   g.font='600 25px Segoe UI';g.fillStyle='#f8edff'
   g.fillText('Tanit Garage',319,92)
   g.font='600 37px Segoe UI';g.fillStyle='#ffcb84';g.fillText(p.bay,319,160,262)
   g.font='22px Segoe UI';g.fillStyle='#abb4c9'
   g.fillText(p.parked?'Target reached':'Level P'+p.level,319,222)
   for(let i=0;i<3;i++){
    const y=212-64*i
    g.fillStyle=i+1===p.level?'#6de5cc':'#777786';g.fillRect(590,y,55,4)
    g.font='600 22px Segoe UI';g.fillText('P'+(i+1),658,y+8)
   }
   dot(615,205-64*p.y/H,9,'#f8faff')
  }else{
  dot(385,140,38,w.hour<6||w.hour>19?'#b4c3d8':'#ffc665')
  if(w.rain+w.snow+w.clouds>.16)for(const [x,y,r] of [[345,174,14],[363,167,20],[386,172,15]])dot(x,y,r,'#c2ccd4')
  g.font='600 40px Segoe UI';g.fillStyle='#f8edff'
  g.fillText(w.snow>.1?'Snow':w.rain>.1?'Rain':w.clouds>.5?'Cloudy':'Fair',470,142)
  g.font='27px Segoe UI';g.fillStyle='#a9b7c1'
  g.fillText('Outside',470,92);g.fillText('Cloud cover  '+Math.round(w.clouds*100)+' %',470,188)
  }
  g.fillText('A6 e-tron',44,298);g.textAlign='right';g.fillText('Passenger',818,298);g.textAlign='left'
  passenger.map.needsUpdate=true
 }
 front(soft,screen.material,passenger,air)
 const mirrors=[mirror(root,-.041,1.371,-.45,-.267)]
 cord(soft,shroud,[[-.032,1.382,-.487],[-.021,1.391,-.521],[-.015,1.422,-.541],[0,1.45,-.536]],.0125,18,14)
 // Rain sensor shroud sits against the top of the windscreen. The edge
 // of the headliner stays joined to both pillars at the highest seat position.
 patch(soft,leather,50,12,(u,v)=>{
  const x=(u-.5)*1.48
  return [x,1.472-.121*x*x-.027*Math.cos(v*1.52),-.466+.78*v+.112*x*x]
 })
 cord(soft,shroud,Array.from({length:25},(_,j)=>{
  const x=.72*(j/12-1)
  return [x,1.448-.121*x*x,-.47+.112*x*x]
 }),.018,36,10)
 patch(soft,shroud,24,16,(u,v)=>{
  const a=2*u-1
  return [-.004+a*(.039+.062*v),1.409+.061*v+.008*a*a,-.546+.098*v-.021*a*a]
 })
 bezel(soft,shroud,-.006,1.454,-.538,.115,.071,.023,.046,.006)
 bezel(soft,charcoal,-.022,1.411,-.538,.038,.03,.012,.023,.003)
 for(const s of [-1,1]){
  patch(soft,black,16,6,(u,v)=>[s*(.868-.030*sin(v*PI)),.16+.760*v,-.967+2.628*u])
  mirrors.push(mirror(root,s,0,0,0,true))
  // foot of the pillar
  cord(soft,shroud,[[s*.806,.901,-1.122],[s*.794,.945,-1.049],[s*.756,1.05,-.858]],.056,16,12)
  // Soft-cover A pillars and a recessed speaker at the base.
  cord(soft,leather,[[s*.812,.881,-1.106],[s*.778,.998,-.948],[s*.705,1.306,-.428],[s*.665,1.387,-.222],[s*.642,1.455,.24]],.049,20,12)
  cord(soft,air,[[s*.804,.884,-1.134],[s*.739,1.17,-.705],[s*.649,1.391,-.29]],.022,20)
  block(soft,black,s*.38,.314,.317,.538,.156,.618,.061)
  block(soft,seat,s*.38,.71,.608,.541,.727,.178,.072,.149)
  block(soft,black,s*.38,1.139,.65,.26,.226,.139,.058)
  block(soft,satin,s*.38,1.034,.632,.124,.088,.015,.006)
  for(const a of [-1,1]){
   block(soft,black,s*.38+a*.226,.675,.525,.096,.568,.183,.043,.159)
   block(soft,seat,s*.38+a*.223,.39,.286,.091,.115,.548,.045)
  }
 }
 block(soft,air,0,.217,0,1.574,.11,2.968,.023)
 block(soft,shroud,0,.467,-.736,1.592,.429,.169,.028)
 seating(soft,seat,black,satin)
 flatten(soft);batch(soft)
 root.traverse(o=>{
  const m=o.material
  if(m?.emissive&&m.emissive.getHex()===0){
   m.emissive.copy(m.color);m.emissiveIntensity=.28
  }
 })
 // the soft light of the day inside the cabin goes away in the dark; displays get darker too, so that they do not dazzle
 const fills=[],shown=[screen.material,passenger];root.traverse(o=>{const m=o.material;if(m?.emissive&&m!==accent&&m.emissiveIntensity<=.3&&!fills.some(f=>f[0]===m))fills.push([m,m.userData.fill??=m.emissiveIntensity])})
 let night=''
 const dim=dark=>{const k=Math.round(sat(dark)*20)/20,now=k+'/'+hub.children.length;if(now===night)return;night=now;for(const [m,v] of fills)m.emissiveIntensity=v*(1-.72*k);
  // the wheel comes later, from its file
  for(const {material:m} of hub.children)if(m?.emissive&&!m.transparent&&!fills.some(f=>f[0]===m)&&(m.userData.fill??=m.emissiveIntensity)<=.3)m.emissiveIntensity=m.userData.fill*(1-.85*k)
  for(const m of shown)m.color.setScalar(1-.32*k)}
 const ready=finishLeather([[outerRim,12,12],[perforated,12,12],[leather,6.2,3.8],[black,3.6,2.4],...finishes])
 return {root,hub,mirrors,screen,ready,dim}
}
