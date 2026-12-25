// Video report of build 0.111. Every frame is one deterministic state of the
// simulator, drawn offline and encoded in Chrome by WebCodecs.
//
//   node tools/film111.mjs --out=folder [--only=id,id] [--lead=id] [--draft] [--tree=.]
//
// Each shot becomes id.h264 and id.wav. film111.py adds the score and joins them.
import {open} from './lab111.mjs'
import {writeFile,readFile,readdir,mkdir,stat} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import path from 'node:path'
// --board=storyboard112 picks another shot list of this folder.
const {storyboard,chapters,sound}=await import('./'+(process.argv.find(a=>a.startsWith('--board='))?.slice(8).replace(/[^a-z0-9]/g,'')??'storyboard111')+'.mjs')

const arg=(k,d)=>{const a=process.argv.find(a=>a==='--'+k||a.startsWith('--'+k+'='));return a?(a.split('=').slice(1).join('=')||true):d}
const draft=arg('draft',false),out=path.resolve(arg('out','film')),only=arg('only','')
const stills=arg('stills','')
const W=draft?1280:2560,H=draft?720:1440,fps=60
await mkdir(out,{recursive:true})
const patch=JSON.parse(arg('patch','{}'))
for(const x of storyboard)if(patch[x.id]){const {wait,...rest}=patch[x.id];Object.assign(x,rest);if(wait)Object.assign(x.wait,wait)}
const list=storyboard.filter(s=>!only||only.split(',').some(o=>s.id===o||o.endsWith('*')&&s.id.startsWith(o.slice(0,-1))))
let session
async function boot(){
 session=await open({tree:arg('tree','.'),width:draft?1280:1920,height:draft?720:1080})
 await session.page.evaluate(page111,{W,H,fps,draft})
}
// ---------------------------------------------------------------- page side
async function page111({W,H,fps,draft}){
 const I=n=>import('./src/'+n+'.js')
 const [S,V,L,A,X,Wi,Im,Cal,Ca,D,Ra,Rv,Cn,Ct,Q,K,Lp,St,Nc,Rl,Li,Su,Bo]=await Promise.all(['sim','view','labels','audio','audio-export','wipers','imprints','calibrated','projection','data','raster','raster-view','conditions','catalog','site','kerb-park','loop-physics','story','ncap','rl-env','lidar','surround','body'].map(I))
 const v=lab.view,rad=Math.PI/180,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ease=t=>{t=clamp(t);return t*t*(3-2*t)},mix=(a,b,t)=>a+(b-a)*t
 lab.setQuality(draft?'Balanced':'Ultra')
 const canvas=new OffscreenCanvas(W,H),g=canvas.getContext('2d',{alpha:false}),last=new OffscreenCanvas(W,H),lg=last.getContext('2d',{alpha:false}),spare=new OffscreenCanvas(W,H),sg=spare.getContext('2d',{alpha:false})
 const u=H/1440,world=document.querySelector('#world'),mint='#65f1d2',white='#f6faf9',grey='#c3d0d4'
 const mark=new Image();mark.src='public/mark.svg';await mark.decode()
 g.imageSmoothingQuality=sg.imageSmoothingQuality='high'
 const font=(px,w=500)=>w+' '+Math.round(px*u)+"px 'Segoe UI Variable Display','Segoe UI',sans-serif"
 const text=(s,x,y,px,{c=white,w=500,align='left',a=1,spacing=0}={})=>{g.save();g.globalAlpha*=a;g.font=font(px,w);g.letterSpacing=spacing*u+'px';g.fillStyle=c;g.textAlign=align;g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=14*u;g.fillText(s,x*u,y*u);const n=g.measureText(s).width/u;g.restore();return n}
 const pill=(s,x,y,{align='left',c=white,px=26}={})=>{g.save();g.font=font(px,600);const w=g.measureText(s).width+44*u,h=48*u,x0=x*u-(align==='right'?w:align==='center'?w/2:0);g.fillStyle='rgba(6,12,16,.72)';g.beginPath();g.roundRect(x0,y*u,w,h,24*u);g.fill();g.fillStyle=c;g.textBaseline='middle';g.fillText(s,x0+22*u,y*u+h/2+1);g.restore()}
 const base={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',curbMode:'profile',physics:'rigid'}
 const api={S,V,Q,K,Lp,St,Nc,Rl,Li,Su,Bo,v,g,W,H,u,text,pill,ease,mix,mint,white,grey,import:I},zoneOf=z=>typeof z==='string'?S.zones.findIndex(q=>q.name===z):z??0
 let lid=null,cloud=null,clouds={},top=null,pip=null,memory={},spot=null,hold=null
 const fn=x=>typeof x==='string'&&/^\s*(?:\(|t\s*=>)/.test(x)?(0,eval)(x):()=>x
 let shot,s,w,smooth,render,k,seconds,focus,captionAt
 const at=(o,t)=>{const r={};for(const key in o)r[key]=Array.isArray(o[key])?mix(o[key][0],o[key][1],(shot.linear?t:ease(t))):o[key];return r}
 const command=()=>{if(shot.command)return fn(shot.command)(s,memory,api);if(s.story)return St.egoCommand(s);const c=S.pilot(s);return s.garage||s.ego.body?c:{...c,reverse:false}}
 const drive=()=>{memory.n=(memory.n??0)+1;S.step(s,command());Wi.wipe?.(s,w);Im.impressions(s,w.snow??0,w.rain??0)}
 function camera(t){
  if(shot.cam==='front')return {right:0,up:1.46,forward:1.25,yaw:0,pitch:-3,roll:0,fov:61}
  if(typeof shot.cam!=='object')return null
  const e=s.ego
  if(shot.cam.stand){
   // A camera on a tripod or a crane. It stands still and may follow somebody.
   const q=at(shot.cam,t),st=Math.sin(e.h),ct=Math.cos(e.h),o=spot.look?spot.look(s,t):null
   const X=spot.x+spot.c*(q.side??0)+spot.s*(q.ahead??0),Z=spot.z+spot.s*(q.side??0)-spot.c*(q.ahead??0),Y=spot.y+(q.height??1.6)
   let h=spot.h+(q.yaw??0)*rad,p=-(q.tilt??0)
   if(o){const dx=o.x-X,dz=o.z-Z;h=Math.atan2(dx,-dz)+(q.yaw??0)*rad;p=Math.atan2((o.y??1)-Y,Math.hypot(dx,dz))/rad-(q.tilt??0)}
   if(spot.hh==null){spot.hh=h;spot.pp=p}else{spot.hh+=Math.atan2(Math.sin(h-spot.hh),Math.cos(h-spot.hh))*.14;spot.pp+=(p-spot.pp)*.14}
   const dx=X-e.x,dz=Z-e.z
   return {right:dx*ct+dz*st,forward:dx*st-dz*ct,up:Y-(e.body?.y??0),yaw:Math.atan2(Math.sin(spot.hh-e.h),Math.cos(spot.hh-e.h))/rad,pitch:spot.pp,roll:0,fov:q.fov??45}
  }
  const c={side:0,height:3.6,back:9.5,yaw:0,tilt:8,fov:50,...at(shot.cam,t)}
  if(e.parking)return {...c,raw:true}
  const d=(smooth??e.h)-e.h,f=-c.back
  const right=c.side*Math.cos(d)+f*Math.sin(d),forward=-c.side*Math.sin(d)+f*Math.cos(d)
  return {right,up:c.height,forward,yaw:c.yaw+d/rad,pitch:-c.tilt,roll:0,fov:c.fov}
 }
 function picture(t,weather,target=g,box=[0,0,W,H],src=null){
  const c=camera(t)
  v.update(s,weather)
  for(const a of memory.walkers??[]){
   // The same actors and poses as in traffic, on straight paths to the camera.
   const e=s.ego,S0=Math.sin(e.h),C0=Math.cos(e.h),q=t*seconds,f=a.from-a.v*q,o=a.object
   a.stride=a.body?a.advance(a.first,a.v,q,a.body):0;a.walked=a.first+a.v*q
   o.position.set(e.x+S0*f+C0*a.side,e.body?.y??0,e.z-C0*f+S0*a.side);o.rotation.set(0,-a.h,0);v.actors.pose(o,a,s,6,0)
  }
  for(const o of memory.riders??[]){const e=s.ego,q=o.userData,S0=Math.sin(e.h),C0=Math.cos(e.h),f=q.b+Math.sin(t*3+q.a)*.5;q.step({v:e.v,pedal:t*seconds*4.2+q.a,wheel:-t*seconds*(e.v||6)/.33,lean:.04*Math.sin(t*9+q.a),steer:.03*Math.sin(t*7+q.b)},0);q.lod?.(4);o.position.set(e.x+S0*f+C0*q.a,e.body?.y??0,e.z-C0*f+S0*q.a);o.rotation.y=-e.h+Math.PI}
  for(const o of memory.row??[])o.userData.lod?.(5)
  if(shot.cam==='front'||shot.cam==='cabin'||c?.raw)v.show(s,weather,shot.cam==='front'?'front':c?.raw?'drone':'cabin',{...V.droneDefault,...(c?.raw?c:{}),cabinIndex:shot.cabin??0,lift:shot.lift??8})
  else v.show(s,weather,'drone',{side:c.right,height:c.up,back:-c.forward,yaw:c.yaw,tilt:-c.pitch,fov:c.fov,lift:0})
  if(src)target.drawImage(world,...src.map((q,i)=>q*(i%2?world.height:world.width)),...box);else target.drawImage(world,...box)
 }
 const projector=t=>{const c=camera(t),f=H/2/Math.tan(c.fov*rad/2),m=Ca.cameraTransform({x:s.ego.x,z:s.ego.z,h:s.ego.h},c);return (x,y,z)=>{const p=m(x,y,z);return p[2]>.3?[W/2+f*p[0]/p[2],H/2+f*p[1]/p[2],p[2]]:null}}
 function bracket(actor,label,t,a=1){
  const p=projector(t),[bw,bh,bl]=sizeOf(actor),y0=actor.ground??0,pts=[]
  for(const i of [-1,1])for(const j of [-1,1])for(const y of [0,bh])pts.push(p(actor.x+Math.cos(actor.h)*bw/2*i+Math.sin(actor.h)*bl/2*j,y0+y,actor.z+Math.sin(actor.h)*bw/2*i-Math.cos(actor.h)*bl/2*j))
  if(pts.some(q=>!q))return
  let [x0,y1,x1,y2]=[Math.min(...pts.map(q=>q[0])),Math.min(...pts.map(q=>q[1])),Math.max(...pts.map(q=>q[0])),Math.max(...pts.map(q=>q[1]))]
  const m=10*u;x0-=m;x1+=m;y1-=m;y2+=m
  if(x1<0||x0>W||x1-x0>W*.7)return
  const n=Math.min(26*u,(x1-x0)*.3,(y2-y1)*.3)
  g.save();g.globalAlpha=a;g.strokeStyle=mint;g.lineWidth=3*u;g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=8*u;g.beginPath()
  for(const [x,y,i,j] of [[x0,y1,1,1],[x1,y1,-1,1],[x0,y2,1,-1],[x1,y2,-1,-1]]){g.moveTo(x+i*n,y);g.lineTo(x,y);g.lineTo(x,y+j*n)}
  g.stroke();g.restore()
  if(label){g.save();g.globalAlpha=a;const ly=(y1>90*u?y1/u-62:y2/u+14);pill(label,(x0+x1)/2/u,ly,{align:'center',c:mint,px:24});g.restore()}
 }
 const sizeOf=o=>o.w>0&&o.l>0&&(o.height??o.boxHeight)>0?[o.w,o.height??o.boxHeight,o.l]:Ct.dimensions[o.appearance??Ct.variant(o.kind,o.id)]??[.6,1.8,.6]
 const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]]
 function boxes(t,a=1){
  const p=projector(t);g.save();g.globalAlpha=a;g.lineWidth=2.4*u
  for(const o of [...s.cars,...s.people,...(s.objects??[])]){
   if((o.x-s.ego.x)**2+(o.z-s.ego.z)**2>75**2)continue
   const [bw,bh,bl]=sizeOf(o),y0=o.ground??0,q=[]
   for(const i of [-1,1])for(const j of [-1,1])for(const y of [0,bh])q.push(p(o.x+Math.cos(o.h)*bw/2*i+Math.sin(o.h)*bl/2*j,y0+y,o.z+Math.sin(o.h)*bw/2*i-Math.cos(o.h)*bl/2*j))
   if(q.some(z=>!z))continue
   g.strokeStyle=o.kind==='person'?'#ffb475':o.kind==='cyclist'?'#ff7fc0':o.object?'#ffe66b':mint
   g.beginPath();for(const [i,j] of edges){g.moveTo(q[i][0],q[i][1]);g.lineTo(q[j][0],q[j][1])}g.stroke()
  }
  g.restore()
 }
 function shade(a,h=.36){const q=g.createLinearGradient(0,H*(1-h),0,H);q.addColorStop(0,'rgba(4,8,10,0)');q.addColorStop(1,'rgba(4,8,10,'+a+')');g.fillStyle=q;g.fillRect(0,H*(1-h),W,H*h)}
 function captions(time){
  const a=ease((time-.25)/.55)*ease((seconds-.25-time)/.45);if(a<=0)return
  g.save();g.globalAlpha=a
  if(shot.big){
   const q=g.createLinearGradient(0,0,W*.72,0);q.addColorStop(0,'rgba(4,8,10,.72)');q.addColorStop(1,'rgba(4,8,10,0)');g.fillStyle=q;g.fillRect(0,0,W,H)
   g.drawImage(mark,150*u,430*u,96*u,96*u);text('TaniWorld',270,502,62,{w:640})
   text(shot.big,146,690,142,{w:620,spacing:-3});if(shot.title)text(shot.title,152,776,44,{c:grey});if(shot.note)text(shot.note,152,838,32,{c:mint})
  }else if(shot.kind==='ui'){
   const n=text(shot.title??'',182,1364,54,{w:600,spacing:-.6});if(shot.note)text(shot.note,182+n+36,1362,32,{c:grey})
  }else if(shot.title){
   shade(.78);if(shot.chapter)text(shot.chapter.toUpperCase(),110,1218,24,{c:mint,w:650,spacing:4})
   text(shot.title,108,1286,58,{w:600,spacing:-.6});if(shot.note)text(shot.note,110,1342,31,{c:grey})
  }
  g.restore()
 }
 function telemetry(){const e=s.ego,kmh=Math.round(Math.abs(e.v)*3.6);g.save();text(String(kmh),2380,1306,92,{w:620,align:'right'});text('km/h',2396,1306,30,{c:grey});if(e.braking>.12||e.acc<-1.2)text('BRAKING',2466,1348,24,{c:'#ff8f7a',w:650,align:'right',spacing:3});g.restore()}
 const clock=h=>{h=(h%24+24)%24;return String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor(h%1*60)).padStart(2,'0')}
 function card(a){
  g.save();g.globalAlpha=a;g.fillStyle='rgba(5,11,14,.80)';g.fillRect(0,0,W,H)
  text(shot.card.kicker.toUpperCase(),200,250,28,{c:mint,w:650,spacing:4});text(shot.card.title,196,350,84,{w:600,spacing:-1.5})
  shot.card.rows.forEach(([value,label],i)=>{const y=500+i*(shot.card.step??132);g.fillStyle='rgba(101,241,210,.22)';g.fillRect(200*u,(y-78)*u,2160*u,1.5*u);text(value,200,y,62,{w:600,c:white});text(label,1010,y-6,36,{c:grey})})
  if(shot.card.foot)text(shot.card.foot,200,1330,32,{c:mint});g.restore()
 }
 let rgba=null
 const layer=async(kind)=>{
  const cw=960,ch=540,c={...D.camera(),width:cw,height:ch,fov:2*Math.atan(Math.tan(61*rad/2)*16/9)/rad,right:0,up:1.46,forward:1.25,yaw:0,pitch:-3,roll:0,maps:true}
  const bytes=async x=>x instanceof Blob?new Uint8Array(await x.arrayBuffer()):x
  const m=await v.raster(s,c),pair=Ra.decodePair(await bytes(m.depth),await bytes(m.instance),cw,ch),img=new ImageData(cw,ch),px=new Uint32Array(img.data.buffer)
  if(kind==='depth'){rgba??=Rv.depthRamp();for(let i=0;i<px.length;i++)px[i]=rgba[pair.depth[i]]}
  else for(let i=0;i<px.length;i++){const n=pair.instance[i];if(!n)px[i]=0xff181009;else{const q=(n*.61803)%1*6,f=o=>Math.round(255*clamp(Math.abs((q+o)%6-3)-1)*.72+58);px[i]=0xff000000|f(2)<<16|f(4)<<8|f(0)}}
  const o=new OffscreenCanvas(cw,ch);o.getContext('2d').putImageData(img,0,0);return o
 }
 window.film={
  memory:()=>memory,policy:{},
  async load(list,from){for(const b of this.ui??[])b.close();this.uiFrom=from;this.ui=await Promise.all(list.map(async b=>createImageBitmap(await (await fetch('data:image/jpeg;base64,'+b)).blob())))},
  async begin(x){
   for(const p of ['drift','race','park'])this.policy[p]??=(await import('./src/policy-'+p+'.js')).default
   for(const o of this.extra??[])o.removeFromParent();this.extra=[]
   shot=x;seconds=x.seconds;k=0;focus=null;memory={};spot=null;clouds={};pip=null
   if(x.image){const b=await createImageBitmap(await (await fetch('data:image/jpeg;base64,'+x.image)).blob());this.picture=b}
   if(x.images)this.pictures=await Promise.all(x.images.map(async i=>createImageBitmap(await (await fetch('data:image/jpeg;base64,'+i)).blob())))
   const cfg={...base,cityScan:!!v.world.scan,...x.cfg}
   if(x.random){const pick=Cn.conditions(x.random);x.weather=pick.w;x.title='Drive '+x.random;x.note=Cn.describe(pick)}
   w={...V.skies,...fn(x.weather??{})(0)}
   const NV=x.trip?await I('navigator'):null
   const start=seed=>{
    let extra={},model=null
    if(x.ncap){
     model=Nc.buildNcap(x.ncap.id,{...Nc.ncapScenario(x.ncap.id).defaults,...x.ncap.params},{});model.ego.controller=x.ncap.controller??'aeb+elk'
     const at=St.egoStart(Q.siteWorld('ring').net,model);extra={story:model,start:{x:at.x,z:at.z,h:at.h},speed:at.speed,quietSite:true}
    }
    const q=NV?NV.beginTrip(zoneOf(x.zone),NV.gymZone,'pilot',{...cfg,...(seed!=null?{seed}:{})}):S.createSim(x.ncap?30:zoneOf(x.zone),{...cfg,...extra,...(seed!=null?{seed}:{})})
    if(model){q.site.quiet=true;q.cars=q.cars.filter(c=>c.slot!=null&&Math.hypot(c.x-q.ego.x,c.z-q.ego.z)>25);q.people=[];St.startStory(q,model,{})}
    if(x.setup)fn(x.setup)(q,memory,api)
    return q
   }
   if(x.wait){
    let tick=0,found
    const q=x.wait
    search:for(const seed of q.seed?[q.seed]:Array.from({length:60},(_,i)=>i+(q.from??1))){
     s=start(seed)
     for(tick=1;tick<(q.limit??3600);tick++){
      S.step(s,{...S.pilot(s),reverse:false})
      const e=s.incidents.active.find(e=>e.type===q.type&&(!q.phase||e.phase===q.phase))
      if(!e)continue
      const gap=S.delta(e.s,s.ego.s),actor=[...s.people,...s.objects,...s.cars].find(o=>o.id===e.ids.at(q.index??-1))
      if(tick>q.lead*60&&actor&&gap>3&&gap<q.gap&&(q.lateral==null||Math.abs(actor.d-s.ego.d)<q.lateral)&&(q.minSpeed==null||s.ego.v>q.minSpeed)){found={seed,tick,id:actor.id};break search}
     }
    }
    if(!found)throw Error('No '+q.type)
    focus=found;s=start(found.seed)
    for(let i=0;i<found.tick-Math.round(q.lead*60);i++)drive()
   }else{s=start(x.seed);const n=x.ticks??0;for(let i=0;i<n;i++)drive()}
   if(x.until){const ok=fn(x.until);let i=0;while(!ok(s,memory,api)&&i++<(x.limit??5400))drive();if(i>=(x.limit??5400))console.warn('until not reached '+x.id)}
   if(typeof x.cam==='object'&&x.cam.stand){const e=s.ego,f=x.cam.stand==='ego'?e:fn(x.cam.stand)(s,memory,api);spot={x:f.x,z:f.z,h:f.h??e.h,y:f.y??e.body?.y??0};spot.s=Math.sin(spot.h);spot.c=Math.cos(spot.h);spot.look=x.cam.look?fn(x.cam.look):null}
   await v.prepareSite?.(s)
   if(x.prep)await fn(x.prep)(s,memory,api)
   if(x.kind==='lidar'||x.kind==='top'){
    lid??=Li.makeLidar(v);cloud??=Li.pointCloudView(v.renderer);lid.set(lid.defaults('q4').map(q=>({...q,enabled:true})))
    top??=Su.makeSurround(v,{model:'q4',camera:{width:640,height:480,fov:190,face:384,far:45,vignette:.35,noise:.4,blur:.5}});top.config.live=false
    Object.assign(cloud.state,{mode:x.colour??'height',size:x.size??2.4,rMax:60})
   }
   if(x.lineup){
    // Vehicles side by side, a little turned.
    const Cr=await I('cars'),gr=this.garage??=Cr.garage(),e=s.ego,S0=Math.sin(e.h),C0=Math.cos(e.h);memory.row=[]
    await gr.preload(x.lineup.map(q=>q[0]))
    for(const [i,[key,id]] of x.lineup.entries()){const c=gr.vehicle(id,{key,region:'de'});await c.userData.ready?.();const a=(i-(x.lineup.length-1)/2)*3.5,f=11+(key==='scaniaR'||key==='coach'?2.5:0);c.position.set(e.x+S0*f+C0*a,e.body?.y??0,e.z-C0*f+S0*a);c.rotation.y=-e.h+Math.PI-.5;v.scene.add(c);v.attach?.(c);this.extra.push(c);memory.row.push(c)}
   }
   if(x.riders){
    // A group of riders around the car, all in motion.
    const Rd=await I('riders'),e=s.ego,list=[['motorcycle',4,-1.7,7],['bicycle',3,1.6,6.2],['scooter',5,-3.4,11],['motorcycle',1,.6,12.5],['bicycle',1,3.2,10.5],['scooter',9,-1.2,16.5]].map(([kind,id,a,b])=>{const o=Rd.rider(kind,id);o.userData.a=a;o.userData.b=b;v.scene.add(o);this.extra.push(o);return o})
    await Promise.all(list.map(o=>o.userData.ready));memory.riders=list
   }
   if(x.walkers){
    // People and robots in rows, walking towards the camera.
    const M=await I('gaits'),{byKey}=await I('people-cast'),e=s.ego,n=x.row??6
    memory.walkers=x.walkers.map((key,i)=>{
     const robot=key==='g1'||key==='h1',row=Math.floor(i/n),c=byKey.get(key),a={id:4000+i*7,kind:robot?'robot':'person',model:robot?key:undefined,avatar:robot?undefined:key,h:e.h+Math.PI,walk:1,side:(x.center??0)+(i%n-(n-1)/2)*(x.gap??1.2)+(row%2?.5:0)*(x.gap??1.2)+.12*Math.sin(i*5.1),from:(x.from??19)+row*(x.depth??2.3)+.5*Math.sin(i*2.7),first:(i*1.37)%2,v:robot?.98:1.28+.05*Math.sin(i*3.3)}
     if(c){a.body=M.bodyFor(c.height,c.sex,c.style);a.advance=M.advance;a.style=c.style}
     a.object=v.actors.make(a,s);v.scene.add(a.object);this.extra.push(a.object);return a
    });await v.actors.ready()
   }
   smooth=s.ego.h;render=X.audioRenderer();this.pcm=[];this.chunks=[]
   this.encoder=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);this.chunks.push(b)},error:e=>{this.error=String(e)}})
   // The hardware encoder takes 1440p only at a declared 30 Hz. Half the bit
   // rate at half the frame rate gives the same size per picture. film111.py
   // plays the stream at 60 Hz.
   const config={codec:'avc1.640034',width:W,height:H,framerate:30,bitrate:draft?7e6:24e6,bitrateMode:'variable',avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'quality'}
   if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('H.264 encoder unavailable')
   this.encoder.configure(config)
   v.warm(s,w);v.update(s,w);picture(0,w,sg);await v.ready?.();await v.actors?.ready?.();await v.traffic?.ready?.();for(let i=0;i<3;i++){picture(0,w,sg);await new Promise(r=>setTimeout(r,250))}
   return {focus,frames:Math.round(seconds*fps),ego:[s.ego.s,s.ego.v]}
  },
  async frames(n){
   const total=Math.round(seconds*fps)
   for(let i=0;i<n&&k<total;i++,k++){
    const t=k/(total-1),time=k/fps,pace=shot.pace??1
    if(shot.weather)w={...V.skies,...fn(shot.weather)(t)}
    for(let j=Math.floor(k*pace);j<Math.floor((k+1)*pace);j++)drive()
    if(shot.frame)await fn(shot.frame)(s,t,api,time)
    if(shot.stills&&!shot.stills.some(q=>Math.round(q*(total-1))===k)){const d=Math.atan2(Math.sin(s.ego.h-smooth),Math.cos(s.ego.h-smooth));smooth+=d*.055*Math.max(1,pace);if(typeof shot.cam==='object'&&shot.cam.stand)camera(t);v.update(s,w);continue}
    let dh=Math.atan2(Math.sin(s.ego.h-smooth),Math.cos(s.ego.h-smooth));smooth+=dh*.055*Math.max(1,pace)
    if(shot.kind==='ui'){const i=Math.min(this.ui.length-1,Math.floor(k/2)-this.uiFrom),img=this.ui[Math.max(0,i)];g.fillStyle='#070d11';g.fillRect(0,0,W,H);
     const bx=shot.title?[180*u,34*u,2200*u,1237.5*u]:[0,0,W,H],q=Math.min(bx[2]/img.width,bx[3]/img.height),iw=img.width*q,ih=img.height*q,x=bx[0]+(bx[2]-iw)/2,y=bx[1]+(bx[3]-ih)/2
     g.save();if(shot.title){g.beginPath();g.roundRect(x,y,iw,ih,16*u);g.clip()}g.drawImage(img,x,y,iw,ih);g.restore()
     if(shot.tag)pill(shot.tag,2500,50,{align:'right'})}
    else if(shot.kind==='rig'){
     if(k%4===0){const cams=Cal.calibratedRig();v.update(s,w);const list=await v.captureRig(s,w,cams);this.rig=await Promise.all(cams.map(async c=>{const x=await list[c.name];const b=typeof x==='string'?await (await fetch(x)).blob():x instanceof Blob?x:new Blob([x]);return [c.name,await createImageBitmap(b)]}))}
     g.fillStyle='#070d11';g.fillRect(0,0,W,H);this.rig.forEach(([name,img],i)=>{const x=i%2,y=i>>1,bw=1210,bh=1210*img.height/img.width;const px=(50+x*1250)*u,py=(40+y*(bh+30))*u;g.drawImage(img,px,py,bw*u,bh*u);pill(name,70+x*1250,60+y*(bh+30),{px:22,c:mint})})
    }else if(shot.kind==='still'){
     // A picture or chart with a slow push.
     const img=this.pictures?this.pictures[Math.min(this.pictures.length-1,Math.floor(t*this.pictures.length*.9999))]:this.picture,z=1+.03*t*(shot.push??1),q=(shot.fill?Math.max:Math.min)(W/img.width,(shot.fill?H:H*.8)/img.height)*z*(shot.fill?1:.93),iw=img.width*q,ih=img.height*q
     g.fillStyle=shot.ground??'#070d11';g.fillRect(0,0,W,H);g.drawImage(img,(W-iw)/2,(shot.fill?(H-ih)/2:H*.43-ih/2),iw,ih)
    }else if(shot.kind==='compare'){
     // Pairs of pictures, older build first. The divider ends on the new one.
     const n=this.pictures.length/2,i=Math.min(n-1,Math.floor(t*n*.9999)),q=t*n-i,z=1+.02*q,x=Math.round(W*(1-ease((q-.24)/.42))),draw=img=>g.drawImage(img,W/2-W*z/2,H/2-H*z/2,W*z,H*z)
     draw(this.pictures[i*2]);if(x<W){g.save();g.beginPath();g.rect(x,0,W-x,H);g.clip();draw(this.pictures[i*2+1]);g.restore()}
     const [a,b]=shot.labels;if(x>300*u)pill(a,60,60);if(x<W-300*u)pill(b,2500,60,{align:'right',c:mint})
     if(x>2&&x<W-2){g.save();g.fillStyle='#fff';g.shadowColor='#000';g.shadowBlur=18*u;g.fillRect(x-2*u,0,4*u,H);g.restore()}
    }else if(shot.kind==='lidar'){
     if(k%6===0||!clouds.done||shot.stills){v.update(s,w);const out=await lid.scan(s,w);clouds=out;clouds.done=true;for(const [id,c] of Object.entries(out))if(c?.n)cloud.setCloud(id,c)}
     const split=ease((t-(shot.cut??.35))/.12),list=Object.values(clouds).filter(c=>c?.n)
     picture(t,w,sg)
     cloud.setEgo?.(s.ego);const R=v.renderer.domElement;cloud.draw({x:0,y:0,width:R.width,height:R.height},{});g.drawImage(world,0,0,W,H)
     const pw=mix(W,820*u,split),ph=pw*H/W,px=mix(0,W-pw-60*u,split),py=mix(0,60*u,split);g.save();if(split>0){g.beginPath();g.roundRect(px,py,pw,ph,18*u*split);g.clip()}g.drawImage(spare,px,py,pw,ph);g.restore()
     if(split<.02&&shot.points!==false)Li.overlayOnCamera(g,list,s.ego,{...D.camera(),width:W,height:H,fov:2*Math.atan(Math.tan(61*rad/2)*16/9)/rad,right:0,up:1.46,forward:1.25,yaw:0,pitch:-3,roll:0},{rMax:60,size:3.2*u,alpha:ease(t*6)*.95})
     const n=list.reduce((a,c)=>a+c.n,0);pill(n.toLocaleString('en')+' points per scan · 10 Hz',110,70,{px:28,c:mint})
    }else if(shot.kind==='top'){
     picture(t,w)
     if(!pip||k%2===0||shot.stills){pip??=new OffscreenCanvas(960,1280);const D2=v.renderer.domElement;v.update(s,w);top.render(s,w,{rect:{x:0,y:0,width:Math.min(960,D2.width),height:Math.min(1280,D2.height)}});pip.getContext('2d').drawImage(D2,0,0,Math.min(960,D2.width),Math.min(1280,D2.height),0,0,960,1280)}
     g.save();const x0=W-60*u-660*u,y0=70*u;g.beginPath();g.roundRect(x0,y0,660*u,880*u,20*u);g.clip();g.drawImage(pip,x0,y0,660*u,880*u);g.restore();g.strokeStyle='rgba(255,255,255,.25)';g.lineWidth=2*u;g.beginPath();g.roundRect(x0,y0,660*u,880*u,20*u);g.stroke()
    }else if(shot.kind==='truth'){
     picture(t,w);const q=t*4,phase=Math.min(3,Math.floor(q)),names=['Camera image','3D boxes of every actor','Depth for every pixel','Actor ID for every pixel']
     if(phase>=2){if(k%2===0||!this.map||this.mapKind!==phase){this.map=await layer(phase===2?'depth':'ids');this.mapKind=phase}g.drawImage(this.map,0,0,W,H)}
     else if(phase===1)boxes(t,ease((q-1)*5))
     pill(names[phase],110,70,{px:30,c:mint})
    }else if(shot.kind==='wipe'){
     const b={...w,...fn(shot.before??{photo:false})(t)};picture(t,b)
     // Hold, sweep, hold. The divider ends on the new picture.
     const e=shot.sweep??[.22,.72],x=Math.round(W*(1-ease((t-e[0])/(e[1]-e[0]))))
     if(x<W){picture(t,w,sg);if(W-x>0)g.drawImage(spare,x,0,W-x,H,x,0,W-x,H)}
     const [p,q]=shot.labels??['Before · 0.108','After · 0.110']
     if(x>300*u)pill(p,60,60);if(x<W-300*u)pill(q,2500,60,{align:'right',c:mint})
     if(x>2&&x<W-2){g.save();g.fillStyle='#fff';g.shadowColor='#000';g.shadowBlur=18*u;g.fillRect(x-2*u,0,4*u,H);g.restore()}
    }else picture(t,w)
    if(shot.focus&&focus){
     const o=[...s.people,...(s.objects??[]),...s.cars].find(o=>o.id===focus.id),a=ease((time-(shot.focusAt??.8))/.4)
     if(o&&a>0)bracket(o,shot.focus,t,a)
    }
    if(shot.clock){text(clock(w.hour),2450,150,84,{w:600,align:'right'})}
    if(shot.meter){const m=fn(shot.meter)(t);text(m,2450,130,46,{w:600,align:'right'})}
    if(shot.hud)fn(shot.hud)(s,t,{...api,memory,time,bracket:(o,n,a)=>bracket(o,n,t,a),clock})
    if(shot.card)card(ease((time-.3)/.6)*ease((seconds-time-.1)/.4))
    else captions(time)
    if(shot.telemetry)telemetry()
    // Dissolve from the previous shot. Its last frame is held.
    const cut=shot.fade??.4;if(cut&&time<cut&&this.held){g.save();g.globalAlpha=1-ease(time/cut);g.drawImage(last,0,0);g.restore()}
    if(shot.fadeIn&&time<shot.fadeIn){g.fillStyle='rgba(0,0,0,'+(1-ease(time/shot.fadeIn))+')';g.fillRect(0,0,W,H)}
    if(shot.fadeOut&&seconds-time<shot.fadeOut){g.fillStyle='rgba(0,0,0,'+(1-ease((seconds-time)/shot.fadeOut))+')';g.fillRect(0,0,W,H)}
    if(shot.stills){const b=await this.still();(this.taken??=[]).push(b);continue}
    const frame=new VideoFrame(canvas,{timestamp:Math.round(k*1e6/30),duration:Math.round(1e6/fps)})
    this.encoder.encode(frame,{keyFrame:k%fps===0});frame.close()
    while(this.encoder.encodeQueueSize>6)await new Promise(r=>setTimeout(r,2))
    if(this.error)throw Error(this.error)
    this.pcm.push(render(A.soundFrame(s,w,shot.cam==='cabin'?'cabin':'front',A.initialMix()),800))
   }
   if(shot.stills){const a=this.taken??[];if(k>=total)this.taken=[];return {stills:k>=total?a:[],done:k>=total,contacts:s.contacts,speed:s.ego.v}}
   if(k>=total){await this.encoder.flush();this.encoder.close();lg.drawImage(canvas,0,0);this.held=true}
   const join=a=>{const n=a.reduce((q,b)=>q+b.byteLength,0),o=new Uint8Array(n);let p=0;for(const b of a){o.set(new Uint8Array(b.buffer,b.byteOffset,b.byteLength),p);p+=b.byteLength}return o}
   const b64=o=>{let r='';for(let i=0;i<o.length;i+=0x8000)r+=String.fromCharCode.apply(null,o.subarray(i,i+0x8000));return btoa(r)}
   const video=b64(join(this.chunks)),audio=b64(join(this.pcm));this.chunks=[];this.pcm=[]
   return {video,audio,done:k>=total,contacts:s.contacts,speed:s.ego.v}
  },
  still(){return canvas.convertToBlob({type:'image/jpeg',quality:.86}).then(b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)}))}
 }
}
// ---------------------------------------------------------------- node side
const names=chapters
const wav=n=>{const b=Buffer.alloc(44);b.write('RIFF');b.writeUInt32LE(36+n,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(192000,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n,40);return b}
await boot()
try{
 for(const x of list)try{
  if(stills)x.stills=stills.split(',').map(Number)
  let pictures=[]
  if(x.kind==='ui'){
   const d=path.join(out,x.ui??'ui-'+x.id);if(!existsSync(d)){console.log('SKIPPED',x.id,'run film111-ui.mjs first');continue}
   pictures=(await readdir(d)).filter(f=>f.endsWith('.jpg')).sort().map(f=>path.join(d,f));x.seconds=Math.min(x.seconds??99,pictures.length/30)
  }
  if(x.file)x.image=await readFile(path.resolve(import.meta.dirname,'..',x.file),'base64')
  if(x.files)x.images=await Promise.all(x.files.map(f=>readFile(path.resolve(import.meta.dirname,'..',f),'base64')))
  const began=Date.now(),info=await session.page.evaluate(x=>film.begin(x),x),video=[],audio=[];let last
  const half=Math.round(info.frames*(x.still??.62));let taken=0
  for(let n=0;;){
   const step=n<half?Math.min(60,half-n):60
   if(pictures.length){const from=Math.floor(n/2);await session.page.evaluate(([l,f])=>film.load(l,f),[await Promise.all(pictures.slice(from,from+32).map(f=>readFile(f,'base64'))),from])}
   last=await session.page.evaluate(n=>film.frames(n),step);n+=step
   if(stills){if(last.done)break;continue}
   video.push(Buffer.from(last.video,'base64'));audio.push(Buffer.from(last.audio,'base64'))
   if(n>=half&&!taken){taken=1;await writeFile(path.join(out,x.id+'.jpg'),Buffer.from((await session.page.evaluate(()=>film.still())).split(',')[1],'base64'))}
   if(last.done)break
  }
  if(stills){for(const [i,b] of last.stills.entries())await writeFile(path.join(out,x.id+'-'+i+'.jpg'),Buffer.from(b.split(',')[1],'base64'));console.log(x.id.padEnd(8),((Date.now()-began)/1000).toFixed(0)+' s','contacts',last.contacts,'v',last.speed.toFixed(1));continue}
  // A lead-in only supplies the picture for the next dissolve.
  if((process.argv.find(q=>q.startsWith('--lead='))?.slice(7).split(',')??[]).includes(x.id)){console.log(x.id.padEnd(18),'lead-in, not written');continue}
  const pcm=Buffer.concat(audio)
  await writeFile(path.join(out,x.id+'.h264'),Buffer.concat(video));await writeFile(path.join(out,x.id+'.wav'),Buffer.concat([wav(pcm.length),pcm]))
  console.log(x.id.padEnd(18),info.frames,'frames',((Date.now()-began)/1000).toFixed(0)+' s',(Buffer.concat(video).length/1e6).toFixed(0)+' MB','contacts',last.contacts,info.focus?JSON.stringify(info.focus):'')
 }catch(e){console.log('FAILED',x.id,String(e).slice(0,500))}
 // The running order for film111.py, with shots that exist.
 const order=[];for(const x of storyboard)if(['.h264','.wav'].every(e=>existsSync(path.join(out,x.id+e)))){const size=(await stat(path.join(out,x.id+'.wav'))).size;order.push({id:x.id,seconds:(size-44)/192000,chapterName:names[x.id[0]],...(sound?{sound:sound[x.id[0]]}:{})})}
 await writeFile(path.join(out,'order.json'),JSON.stringify(order))
 if(session.errors.length)console.log('ERRORS',session.errors.slice(0,5))
}finally{await session.close()}
