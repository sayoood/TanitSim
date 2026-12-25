// Full-screen 2D scenario editor: OpenDRIVE map, OpenSCENARIO 1.x and DSL 2 files,
// Euro NCAP templates, a 2D preview that runs the real story engine, and "Run in 3D".
// No external libraries. Mouse, touch and keyboard.
//   const ed=scenarioEditor({getSim,run(model,{map}),pause,toast,close})
//   ed.open(); ed.close(); ed.element
import {css} from './scenario-ui.css.js'
import {parseXodr,writeXodr,roadMaps,XODR_VERSIONS} from './xodr.js'
import {parseOsc1,writeOsc1,parseOsc2,writeOsc2,emptyModel,validateModel,defaultDims,actionsOf,CATEGORIES,SCHEMA,OSC_VERSIONS} from './osc.js'
import {compile,checkNet,crossSection,planPoint,STEP} from './net.js'
import {Builder,profiles,elevation,hermite} from './net-build.js'
import {ncapScenarios,ncapGroups,ncapScenario,buildNcap,ncapMap,ncapTour,programmeTable} from './ncap.js'
import {lightSim,startStory,stepLight,finishStory,resolvePos,toSim,toOd,DT,egoStart} from './story.js'
const {sin,cos,atan2,hypot,abs,min,max,PI,round,floor,ceil,sqrt,tan}=Math
const wrap=a=>atan2(sin(a),cos(a))
const clamp=(v,l,h)=>max(l,min(h,v))
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const num=v=>Number.isFinite(v)?+v.toFixed(3):0
const COLORS={driving:'#38434d',entry:'#38434d',exit:'#38434d',onRamp:'#38434d',offRamp:'#38434d',connectingRamp:'#38434d',bidirectional:'#38434d',parking:'#2c353d',sidewalk:'#5c6872',shoulder:'#303a42',stop:'#303a42',median:'#4a5058',biking:'#2f5a48',curb:'#6b7075',border:'#303a42',restricted:'#3a3338',bus:'#4a3d38',taxi:'#38434d',HOV:'#38434d'}
const CAT_COLOR={car:'#93adff',van:'#a9b8ff',truck:'#b6a0ff',bus:'#c79bff',bicycle:'#ffd36a',motorcycle:'#ffb35c',pedestrian:'#ff8f6a',child:'#ff7a9a',robot:'#7ee7a8',object:'#c2c9d0',target:'#8ad7ff'}
const EGO_COLOR='#62f1d0'
const LANE_TYPES=['driving','sidewalk','parking','shoulder','biking','median','curb','border','stop','restricted','entry','exit','none']
const MARKS=['none','solid','broken','solid solid','solid broken','broken solid','broken broken','curb','grass','botts dots']
const MATERIALS=['','asphalt','concrete','cobbles','paving','gravel','dirt','grass','sand','racing']
const PROFILES=Object.keys(profiles).filter(k=>!['motorway','track','dirt'].includes(k)).concat(['motorway2','motorway3'])
const ACTIONS=['speed','laneChange','laneOffset','trajectory','follow','gap','stop','appear','disappear','light','teleport','wait']
const CONDS=['time','ttc','distance','relativeDistance','reachPosition','speed','headway','afterEvent','inLane','standStill','collision','traveled','acceleration']
const RULEN=['greater','less','equal','greaterOrEqual','lessOrEqual','notEqual']
const FILEKINDS={xodr:'OpenDRIVE .xodr',osc1:'OpenSCENARIO XML .xosc',osc2:'OpenSCENARIO DSL 2 .osc',json:'Scenario JSON'}
let styled=false
export function scenarioEditor({getSim=()=>null,run=()=>{},pause=()=>{},toast=m=>console.log(m),close=()=>{}}={}){
 if(!styled){const st=document.createElement('style');st.textContent=css;document.head.append(st);styled=true}
 const root=document.createElement('div');root.className='scEd';root.hidden=true;root.tabIndex=-1
 root.innerHTML=`
 <div class="top"><strong>Scenario editor</strong>
  <button data-a="new" title="New scenario on the ring map">New</button><button data-a="open" title="Open .xodr, .xosc, .osc or .json">Open</button>
  <span style="position:relative"><button data-a="menu">Save ▾</button><div class="msg" data-menu style="position:absolute;top:36px;left:0;z-index:5;display:none;gap:3px;background:#161d23;border:1px solid #ffffff22;padding:5px;min-width:190px">
   <select data-fver title="File version for Save: newest is the default, choose an older one for tools that do not read the newest yet"><option value="0">Newest: OpenDRIVE 1.9, OpenSCENARIO 1.4</option><option value="1">OpenDRIVE 1.8, OpenSCENARIO 1.3</option><option value="2">OpenDRIVE 1.7, OpenSCENARIO 1.2</option></select><button data-save="xodr">Map .xodr</button><button data-save="osc1">Scenario .xosc (OpenSCENARIO XML)</button><button data-save="osc2">Scenario .osc (DSL 2)</button><button data-save="json">Scenario .json</button></div></span>
  <span class="sep"></span>
  <span class="tabs"><button data-tab="map" class="on">Map</button><button data-tab="scenario">Scenario</button><button data-tab="source">Source</button></span>
  <span class="sep"></span>
  <button data-a="undo" title="Undo (Ctrl+Z)">Undo</button><button data-a="redo" title="Redo (Ctrl+Y)">Redo</button><button data-a="validate">Check</button>
  <span class="sp"></span>
  <button data-a="play" class="go">Preview</button><button data-a="run3d">Run in 3D</button><button data-a="close" title="Close (Esc)">Close</button>
  <input type="file" data-file hidden accept=".xodr,.xosc,.osc,.xml,.json,.txt"></div>
 <div class="left" data-left></div>
 <div class="center" data-center><canvas class="map" data-map></canvas>
  <div class="floatbar" data-tools></div>
  <div class="zoombar"><button data-z="out" title="Zoom out (-)">−</button><button data-z="fit" title="Fit (F)">Fit</button><button data-z="in" title="Zoom in (+)">+</button><button data-z="layers" title="Layers">Layers</button></div>
  <div class="layers" data-layers hidden></div>
  <div class="hud" data-hud></div><div class="hint" data-hint></div></div>
 <div class="right" data-right></div>
 <div class="bottom"><div class="ctl" data-ctl></div><div class="tl"><canvas data-tl></canvas></div><div class="res" data-res></div></div>`
 const q=s=>root.querySelector(s)
 const els={left:q('[data-left]'),right:q('[data-right]'),map:q('[data-map]'),tools:q('[data-tools]'),hud:q('[data-hud]'),hint:q('[data-hint]'),center:q('[data-center]'),ctl:q('[data-ctl]'),tl:q('[data-tl]'),res:q('[data-res]'),layers:q('[data-layers]'),file:q('[data-file]')}
 const ctx=els.map.getContext('2d'),tctx=els.tl.getContext('2d')
 // ----------------------------------------------------------------- state
 const S={model:null,tool:'select',sel:null,undo:[],redo:[],view:{x:760,z:-9090,s:.5},layers:{lanes:1,marks:1,junction:1,objects:1,signals:0,labels:1,grid:1,entities:1,paths:1},tab:'map',prev:null,t:0,playing:false,speed:1,draw:null,junc:[],srcVer:0,geom:null,geomKey:null,netCache:null,msg:'',srcText:'',srcKind:'xodr',srcMsg:null,dirty:true,filter:'',group:ncapGroups[0],drag:null,problems:[],profile:'street',roadSpeed:50,roadMode:'arc',roadR:40,roadLs:20,junctionSignals:false}
 const ringRef=()=>ncapMap()
 // ----------------------------------------------------------------- map and model access
 const mapSource=()=>S.model.map.kind==='ring'?ringRef().source:S.model.map.source
 const isRing=()=>S.model.map.kind==='ring'
 function netOf(){
  const key=isRing()?'ring':'c'+S.srcVer
  if(S.netCache?.key!==key){
   let net
   try{net=isRing()?ringRef().net:compile(S.model.map.source)}catch(e){S.msg='Map cannot be compiled: '+e.message;net=null}
   S.netCache={key,net};S.geom=null
  }
  return S.netCache.net
 }
 function ensureEditable(){
  if(isRing()){
   S.model.map={kind:'custom',source:JSON.parse(JSON.stringify(ringRef().source)),name:'Copy of the TaniWorld ring'}
   S.srcVer++;S.netCache=null
   toast('The ring map was copied, the copy can be edited')
  }
 }
 const simLike=()=>({world:{net:netOf()},_origin:netOf()?.origin??{x:0,z:0}})
 function poseOfEntity(e,seen=new Set()){
  try{
   const sim=simLike()
   const refs=n=>{if(seen.has(n))return null;seen.add(n);const x=n===S.model.ego.name?S.model.ego:S.model.entities.find(k=>k.name===n);return x?poseOfEntity(x,seen):null}
   const p=resolvePos(sim,e.start,refs)
   return {x:p.x,z:p.z,h:p.h}
  }catch{return null}
 }
 const dimsOf=e=>({...defaultDims(e===S.model.ego?'car':e.category),...(e.dims??{})})
 // ----------------------------------------------------------------- history
 const snap=()=>JSON.stringify(S.model)
 function push(){S.undo.push(snap());if(S.undo.length>80)S.undo.shift();S.redo.length=0}
 function restore(str){S.model=JSON.parse(str);S.srcVer++;S.netCache=null;S.sel=null;changed()}
 function edit(fn,{keep=false}={}){push();fn();changed(keep)}
 let previewTimer=0
 function changed(){
  S.dirty=true;S.prev=null
  clearTimeout(previewTimer);previewTimer=setTimeout(()=>{recompute();render()},220)
  renderPanels();draw()
 }
 // ----------------------------------------------------------------- preview run
 function recompute(){
  const net=netOf()
  S.prev=null
  if(!net)return
  const errs=validateModel(S.model)
  if(errs.length){S.prevError=errs[0];return}
  S.prevError=null
  try{
   const m=JSON.parse(JSON.stringify(S.model))
   const sim=lightSim(m,{net})
   startStory(sim,m)
   const names=[m.ego.name,...m.entities.map(e=>e.name)]
   const tracks=Object.fromEntries(names.map(n=>[n,[]]))
   const maxT=min(m.duration??30,60),N=round(maxT/DT)
   const rec=()=>{
    const d=sim.story.data
    tracks[m.ego.name].push(sim.ego.x,sim.ego.z,sim.ego.h,sim.ego.v??0,0)
    for(const e of m.entities){const r=d.rt[e.name];tracks[e.name].push(r.x,r.z,r.h,r.v??0,r.hidden?1:0)}
   }
   rec()
   for(let i=0;i<N&&!sim.story.data.done;i++){stepLight(sim);if(i%2===1)rec()}
   const result=finishStory(sim),d=sim.story.data
   S.prev={dt:2*DT,tracks:Object.fromEntries(Object.entries(tracks).map(([k,v])=>[k,Float32Array.from(v)])),n:tracks[m.ego.name].length/5,result,events:Object.entries(d.ev).map(([name,e])=>({name,t0:e.t0,t1:e.t1,state:e.state})),coll:d.coll,duration:d.tEnd??maxT,warnings:d.warnings}
  }catch(e){S.prevError=e.message}
 }
 // ----------------------------------------------------------------- geometry cache
 function buildGeom(net){
  const G={types:{},solid:new Path2D(),broken:new Path2D(),yellow:new Path2D(),junc:new Path2D(),objects:new Path2D(),signals:[],labels:[],x0:1e9,z0:1e9,x1:-1e9,z1:-1e9}
  const add=(type,poly)=>{let A=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];A+=a[0]*b[1]-b[0]*a[1]}if(A<0)poly=poly.slice().reverse() // one winding, so overlapping roads do not cancel
  const p=G.types[type]??=new Path2D();p.moveTo(poly[0][0],poly[0][1]);for(let i=1;i<poly.length;i++)p.lineTo(poly[i][0],poly[i][1]);p.closePath()}
  for(const road of net.roads){
   const ds=clamp(road.length/150,1,6),n=max(2,ceil(road.length/ds))
   const samples=[];for(let i=0;i<=n;i++)samples.push(min(road.length,i*road.length/n))
   const first=net.pose(road,0)
   for(const sec of road.sections){
    const ss=samples.filter(s=>s>=sec.s-1e-6&&s<=sec.end+1e-6);if(ss.length<2)continue
    const lanes=[...sec.left,...sec.right]
    for(const l of lanes){
     if(l.type==='none')continue
     const L=[],R=[],O=[]
     for(const s of ss){
      const c=crossSection(road,clamp(s,sec.s+1e-6,sec.end-1e-6)),row=c.rows.find(r=>r.lane===l);if(!row)continue
      const a=net.pose(road,s,row.t0),b=net.pose(road,s,row.t1)
      L.push([a.x,a.z]);R.push([b.x,b.z])
     }
     if(L.length<2)continue
     add(l.type,[...L,...R.reverse()])
     const wanted=l.marks?.[0]
     if(wanted&&wanted.type!=='none'){
      const path=wanted.color==='yellow'?G.yellow:/broken/.test(wanted.type)?G.broken:G.solid
      const edge=[...L.length?R.reverse():[]]
      const pts=R.length?R:edge
      path.moveTo(pts[0][0],pts[0][1]);for(const p of pts)path.lineTo(p[0],p[1])
     }
    }
    // marks of the centre lane
    const cm=sec.centre?.marks?.[0]
    if(cm&&cm.type!=='none'){
     const path=/broken/.test(cm.type)?G.broken:G.solid
     let first2=true
     for(const s of ss){const c=crossSection(road,clamp(s,sec.s+1e-6,sec.end-1e-6)),p=net.pose(road,s,c.t0);if(first2){path.moveTo(p.x,p.z);first2=false}else path.lineTo(p.x,p.z)}
    }
   }
   for(const p of [first,net.pose(road,road.length)]){G.x0=min(G.x0,p.x);G.x1=max(G.x1,p.x);G.z0=min(G.z0,p.z);G.z1=max(G.z1,p.z)}
   const mid=net.pose(road,road.length/2);if(road.junction==='-1'&&road.name)G.labels.push({x:mid.x,z:mid.z,text:road.name,len:road.length})
   for(const o of road.objects??[]){
    const p=net.pose(road,o.s,o.t),h=p.h
    G.objects.moveTo(p.x,p.z)
    const L=o.length||2,W=o.width||.6,fx=sin(h),fz=-cos(h),rx=cos(h),rz=sin(h)
    G.objects.moveTo(p.x-fx*L/2-rx*max(W,1.5)/2,p.z-fz*L/2-rz*max(W,1.5)/2);G.objects.lineTo(p.x-fx*L/2+rx*max(W,1.5)/2,p.z-fz*L/2+rz*max(W,1.5)/2);G.objects.lineTo(p.x+fx*L/2+rx*max(W,1.5)/2,p.z+fz*L/2+rz*max(W,1.5)/2);G.objects.lineTo(p.x+fx*L/2-rx*max(W,1.5)/2,p.z+fz*L/2-rz*max(W,1.5)/2);G.objects.closePath()
   }
   for(const sg of road.signals??[]){const p=net.pose(road,sg.s,sg.t);G.signals.push({x:p.x,z:p.z,dyn:sg.dynamic,name:sg.name})}
  }
  for(const j of net.junctions){const o=j.shape?.outline;if(!o?.length)continue;G.junc.moveTo(o[0].x,o[0].z);for(const p of o)G.junc.lineTo(p.x,p.z);G.junc.closePath()}
  return G
 }
 // ----------------------------------------------------------------- drawing the map
 const toScreen=(x,z)=>[(x-S.view.x)*S.view.s+els.map.width/2/dpr(),(z-S.view.z)*S.view.s+els.map.height/2/dpr()]
 const toWorld=(px,py)=>[(px-els.map.width/2/dpr())/S.view.s+S.view.x,(py-els.map.height/2/dpr())/S.view.s+S.view.z]
 const dpr=()=>min(2,window.devicePixelRatio||1)
 function fit(){
  const net=netOf();if(!net)return
  const pts=[]
  for(const e of [S.model.ego,...S.model.entities]){const p=poseOfEntity(e);if(p)pts.push(p)}
  const w=els.map.clientWidth||800,h=els.map.clientHeight||500
  if(pts.length){
   let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9
   for(const p of pts){x0=min(x0,p.x);x1=max(x1,p.x);z0=min(z0,p.z);z1=max(z1,p.z)}
   const px=max(60,(x1-x0)*.25),pz=max(40,(z1-z0)*.25)
   S.view.x=(x0+x1)/2;S.view.z=(z0+z1)/2
   S.view.s=clamp(min(w/(x1-x0+2*px),h/(z1-z0+2*pz)),.08,12)
  }else{
   if(!S.geom)S.geom=buildGeom(net)
   const G=S.geom;S.view.x=(G.x0+G.x1)/2;S.view.z=(G.z0+G.z1)/2
   S.view.s=clamp(min(w/(G.x1-G.x0+80),h/(G.z1-G.z0+80)),.01,12)
  }
  draw()
 }
 let rafDraw=0
 function draw(){if(rafDraw)return;rafDraw=requestAnimationFrame(()=>{rafDraw=0;paint()})}
 function paint(){
  if(root.hidden)return
  const W=els.map.clientWidth,H=els.map.clientHeight,r=dpr()
  if(els.map.width!==W*r||els.map.height!==H*r){els.map.width=W*r;els.map.height=H*r}
  ctx.setTransform(r,0,0,r,0,0)
  ctx.fillStyle='#0b1015';ctx.fillRect(0,0,W,H)
  const net=netOf()
  const s=S.view.s
  if(S.layers.grid){
   const steps=[1,5,10,50,100,500,1000],st=steps.find(v=>v*s>=44)??1000
   ctx.strokeStyle='#ffffff10';ctx.lineWidth=1;ctx.beginPath()
   const [wx0,wz0]=toWorld(0,0),[wx1,wz1]=toWorld(W,H)
   for(let x=floor(wx0/st)*st;x<=wx1;x+=st){const [px]=toScreen(x,0);ctx.moveTo(round(px)+.5,0);ctx.lineTo(round(px)+.5,H)}
   for(let z=floor(wz0/st)*st;z<=wz1;z+=st){const [,py]=toScreen(0,z);ctx.moveTo(0,round(py)+.5);ctx.lineTo(W,round(py)+.5)}
   ctx.stroke()
   ctx.fillStyle='#ffffff40';ctx.font='10px Segoe UI';ctx.fillText(st+' m',W-48,H-6)
  }
  if(net){
   if(!S.geom)S.geom=buildGeom(net)
   const G=S.geom
   ctx.save();ctx.translate(W/2-S.view.x*s,H/2-S.view.z*s);ctx.scale(s,s)
   if(S.layers.lanes){
    const order=['parking','shoulder','stop','border','median','curb','restricted','biking','sidewalk','bus','driving','entry','exit','onRamp','offRamp','connectingRamp','bidirectional','taxi','HOV']
    for(const t of order){if(G.types[t]){ctx.fillStyle=COLORS[t]??'#38434d';ctx.fill(G.types[t])}}
   }
   if(S.layers.junction){ctx.fillStyle='#38434d';ctx.fill(G.junc)}
   if(S.layers.marks&&s>.25){
    ctx.lineWidth=max(.14,1/s)
    ctx.strokeStyle='#e9eef2';ctx.setLineDash([]);ctx.stroke(G.solid)
    ctx.setLineDash([3,6]);ctx.stroke(G.broken);ctx.setLineDash([])
    ctx.strokeStyle='#f4c542';ctx.stroke(G.yellow)
   }
   if(S.layers.objects&&s>.5){ctx.fillStyle='#e9eef255';ctx.fill(G.objects)}
   ctx.restore()
   if(S.layers.signals&&s>.8){ctx.fillStyle='#ffcf6a';for(const g of G.signals){const [px,py]=toScreen(g.x,g.z);ctx.beginPath();ctx.arc(px,py,g.dyn?3.5:2.5,0,7);ctx.fill()}}
   if(S.layers.labels&&s>.35){
    ctx.fillStyle='#9fb3c0';ctx.font='11px Segoe UI';ctx.textAlign='center'
    let n=0
    for(const l of G.labels){if(l.len*s<90)continue;const [px,py]=toScreen(l.x,l.z);if(px<-60||py<-20||px>W+60||py>H+20)continue;ctx.fillText(l.text,px,py-6);if(++n>60)break}
    ctx.textAlign='left'
   }
   drawSelection(W,H)
  }
  if(S.layers.entities)drawEntities()
  drawDrawing()
  hud()
 }
 function drawSelection(){
  const net=netOf();if(!net||S.sel?.kind!=='road')return
  const road=net.byId.get(String(S.sel.id));if(!road)return
  ctx.strokeStyle='#62f1d0';ctx.lineWidth=2.5;ctx.beginPath()
  for(let s=0;s<=road.length+.01;s+=max(1,road.length/200)){const p=net.pose(road,min(s,road.length)),[px,py]=toScreen(p.x,p.z);s?ctx.lineTo(px,py):ctx.moveTo(px,py)}
  ctx.stroke()
  const hs=handles(road)
  for(const h of hs){ctx.fillStyle=h.kind==='ctrl'?'#ffcf6a':'#62f1d0';ctx.strokeStyle='#07201a';ctx.lineWidth=1.5;const [px,py]=toScreen(h.x,h.z);ctx.beginPath();ctx.arc(px,py,6,0,7);ctx.fill();ctx.stroke()}
 }
 // handles of the selected road: control points (editable roads) or the two ends
 function handles(road){
  const net=netOf(),src=mapSource().roads.find(r=>String(r.id)===String(road.id))
  const o=net.origin,out=[]
  if(src?.edit?.points){src.edit.points.forEach((p,i)=>out.push({kind:'ctrl',i,x:o.x+p[0],z:o.z-p[1]}))}
  else{for(const [end,s] of [['start',0],['end',road.length]]){const p=net.pose(road,s);out.push({kind:'end',end,x:p.x,z:p.z})}}
  return out
 }
 function drawEntities(){
  const m=S.model,W=els.map.clientWidth,s=S.view.s
  const list=[m.ego,...m.entities]
  const t=S.t,P=S.prev
  const at=(e)=>{
   if(P&&S.tab!=='x'&&(S.playing||S.t>0)){
    const tr=P.tracks[e.name];if(tr){const f=clamp(t/P.dt,0,P.n-1),i=floor(f),k=min(P.n-1,i+1),u=f-i
     const A=i*5,B=k*5;return {x:tr[A]+(tr[B]-tr[A])*u,z:tr[A+1]+(tr[B+1]-tr[A+1])*u,h:tr[A+2]+wrap(tr[B+2]-tr[A+2])*u,v:tr[A+3],hidden:tr[A+4]>0}}
   }
   const p=poseOfEntity(e);return p&&{...p,v:e.speed??0}
  }
  // trails
  if(P&&S.layers.paths){
   for(const e of list){
    const tr=P.tracks[e.name];if(!tr)continue
    ctx.strokeStyle=(e===m.ego?EGO_COLOR:CAT_COLOR[e.category]??'#ccc')+'88';ctx.lineWidth=1.5;ctx.beginPath()
    for(let i=0;i<P.n;i++){const [px,py]=toScreen(tr[i*5],tr[i*5+1]);i?ctx.lineTo(px,py):ctx.moveTo(px,py)}
    ctx.stroke()
    ctx.fillStyle=ctx.strokeStyle
    for(let k=0;k<P.n;k+=15){const [px,py]=toScreen(tr[k*5],tr[k*5+1]);ctx.fillRect(px-1.5,py-1.5,3,3)}
   }
   for(const c of P.coll){const [px,py]=toScreen(c.x,c.z);ctx.strokeStyle='#ff5d5d';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(px,py,9,0,7);ctx.moveTo(px-6,py-6);ctx.lineTo(px+6,py+6);ctx.moveTo(px+6,py-6);ctx.lineTo(px-6,py+6);ctx.stroke()}
  }
  for(const e of list){
   const p=at(e);if(!p||p.hidden)continue
   const d=dimsOf(e===m.ego?{category:'car'}:e);if(e===m.ego){d.w=2.2;d.l=4.4}
   const [px,py]=toScreen(p.x,p.z),w=max(6,d.w*s),l=max(9,d.l*s)
   const col=e===m.ego?EGO_COLOR:CAT_COLOR[e.category]??'#ccc'
   ctx.save();ctx.translate(px,py);ctx.rotate(p.h)
   ctx.fillStyle=col+'dd';ctx.strokeStyle=S.sel?.kind==='entity'&&S.sel.id===e.name?'#fff':'#07101399';ctx.lineWidth=S.sel?.kind==='entity'&&S.sel.id===e.name?2.5:1.2
   if(['pedestrian','child','robot'].includes(e.category)){ctx.beginPath();ctx.arc(0,0,max(4,w/2+1),0,7);ctx.fill();ctx.stroke()}
   else{ctx.beginPath();ctx.rect(-w/2,-l/2,w,l);ctx.fill();ctx.stroke();ctx.fillStyle='#0b1015aa';ctx.fillRect(-w/2+1,-l/2+1,w-2,max(2,l*.18))}
   ctx.restore()
   if(S.layers.labels){ctx.fillStyle='#fff';ctx.font='11px Segoe UI';ctx.fillText(e.name,px+8,py-8)}
   if(S.sel?.kind==='entity'&&S.sel.id===e.name&&!S.playing){
    const hx=px+sin(p.h)*(l/2+16),hy=py-cos(p.h)*(l/2+16);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(px+sin(p.h)*l/2,py-cos(p.h)*l/2);ctx.lineTo(hx,hy);ctx.stroke();ctx.beginPath();ctx.arc(hx,hy,5,0,7);ctx.fillStyle='#62f1d0';ctx.fill()
   }
  }
  // trajectories of events
  for(const a of m.acts)for(const ev of a.events)for(const ac of actionsOf(ev))if(ac.type==='trajectory'&&ac.points?.length){
   ctx.strokeStyle='#ffd36a';ctx.setLineDash([5,4]);ctx.lineWidth=1.5;ctx.beginPath()
   const o=netOf().origin
   ac.points.forEach((p,i)=>{const w=p.pos?.world??p;const q=toSim(o,{x:w.x,y:w.y,h:w.h??0}),[px,py]=toScreen(q.x,q.z);i?ctx.lineTo(px,py):ctx.moveTo(px,py)})
   ctx.stroke();ctx.setLineDash([])
   if(ac.points.length<400)ac.points.forEach((p,i)=>{const w=p.pos?.world??p;const q=toSim(o,{x:w.x,y:w.y,h:0}),[px,py]=toScreen(q.x,q.z);ctx.fillStyle='#ffd36a';ctx.fillRect(px-2.5,py-2.5,5,5)})
  }
 }
 function drawDrawing(){
  const D=S.draw
  if(!D)return
  ctx.strokeStyle='#ffcf6a';ctx.lineWidth=2
  if(D.kind==='road'){
   ctx.beginPath();D.pts.forEach((p,i)=>{const [px,py]=toScreen(p[0],p[1]);i?ctx.lineTo(px,py):ctx.moveTo(px,py)});if(D.cursor){const [px,py]=toScreen(D.cursor[0],D.cursor[1]);ctx.setLineDash([4,4]);ctx.lineTo(px,py)}ctx.stroke();ctx.setLineDash([])
   for(const p of D.pts){const [px,py]=toScreen(p[0],p[1]);ctx.fillStyle='#ffcf6a';ctx.beginPath();ctx.arc(px,py,5,0,7);ctx.fill()}
   if(D.fit){ctx.strokeStyle='#62f1d0';ctx.lineWidth=2.5;ctx.beginPath();D.fit.forEach((p,i)=>{const [px,py]=toScreen(p[0],p[1]);i?ctx.lineTo(px,py):ctx.moveTo(px,py)});ctx.stroke()}
  }else if(D.kind==='traj'){
   ctx.beginPath();D.pts.forEach((p,i)=>{const [px,py]=toScreen(p[0],p[1]);i?ctx.lineTo(px,py):ctx.moveTo(px,py)});if(D.cursor){const [px,py]=toScreen(D.cursor[0],D.cursor[1]);ctx.setLineDash([4,4]);ctx.lineTo(px,py)}ctx.stroke();ctx.setLineDash([])
   for(const p of D.pts){const [px,py]=toScreen(p[0],p[1]);ctx.fillStyle='#ffd36a';ctx.fillRect(px-3,py-3,6,6)}
  }
  for(const j of S.junc){const p=netOf().pose(netOf().byId.get(String(j.road)),j.end==='end'?netOf().byId.get(String(j.road)).length:0);const [px,py]=toScreen(p.x,p.z);ctx.strokeStyle='#ff8f6a';ctx.lineWidth=3;ctx.beginPath();ctx.arc(px,py,10,0,7);ctx.stroke()}
 }
 function hud(){
  const net=netOf(),m=S.model
  const stats=net?net.roads.length+' roads, '+net.junctions.length+' junctions':'no map'
  els.hud.innerHTML='<b>'+esc(m.name)+'</b> &middot; '+esc(isRing()?'TaniWorld ring (read only, edit makes a copy)':'custom map')+' &middot; '+stats+(S.prev?' &middot; run '+(S.prev.duration||0).toFixed(1)+' s'+(S.prev.coll.length?' &middot; <span class="fail">collision at '+S.prev.coll[0].t.toFixed(2)+' s</span>':' &middot; no collision'):S.prevError?' &middot; <span class="fail">'+esc(S.prevError)+'</span>':'')
  const hints={select:'Click to select, drag a car or person to move it, drag the white dot to turn it. Drag empty space or use the wheel to pan and zoom.',road:'Click to add points of the road. Double-click or Enter to finish, Esc to cancel. Settings are on the left.',junction:'Click the end of a road, then the ends of the other roads, then press Enter to connect them.',traj:'Click the waypoints of the path for the selected entity. Double-click or Enter to finish.',add:'Click on the map to place the new '+(S.tool.split(':')[1]??'')+'.'}
  els.hint.textContent=hints[S.tool.split(':')[0]]??''
 }
 // ----------------------------------------------------------------- tools
 const TOOLS=[['select','Select and move','&#9995;'],['road','Draw a road','&#9473;'],['junction','Connect road ends into a junction','&#10010;'],['traj','Draw a path for the selected entity','&#10551;']]
 function renderTools(){
  els.tools.innerHTML=TOOLS.map(([k,t,i])=>'<button data-tool="'+k+'" title="'+t+'" class="'+(S.tool.split(':')[0]===k?'on':'')+'">'+i+'</button>').join('')
 }
 function setTool(t){
  if(t==='traj'&&S.sel?.kind!=='entity'){toast('Select an entity first');t='select'}
  S.tool=t;S.draw=t==='road'?{kind:'road',pts:[],cursor:null}:t==='traj'?{kind:'traj',pts:[],cursor:null}:null;S.junc=[]
  renderTools();renderPanels();draw()
 }
 // build a road from clicked points
 function fitPoints(pts,mode,R,Ls){
  // pts are OD points. returns {start:[x,y,h],plan:[...]}
  const n=pts.length
  const dir=(a,b)=>{const d=hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d]}
  const h0=atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0])
  if(mode==='spline'){
   const plan=[]
   for(let i=1;i<n;i++){
    const a=pts[max(0,i-2)],b=pts[min(n-1,i+1)],hd=i<n-1?atan2(b[1]-pts[i-1][1],b[0]-pts[i-1][0]):atan2(pts[i][1]-pts[i-1][1],pts[i][0]-pts[i-1][0])
    const th=i<n-1?atan2(pts[i+1][1]-pts[i-1][1],pts[i+1][0]-pts[i-1][0]):hd
    plan.push(['H',pts[i][0],pts[i][1],th])
   }
   const t0=n>2?atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0]):h0
   return {start:[pts[0][0],pts[0][1],t0],plan}
  }
  const plan=[];let pos=[pts[0][0],pts[0][1]],hd=h0
  const lenAlong=(to)=>(to[0]-pos[0])*cos(hd)+(to[1]-pos[1])*sin(hd)
  const adv=(L,k0,k1,kind)=>{const g={kind,s:0,length:L,x:pos[0],y:pos[1],hdg:hd,k:k0,k0,k1};const e=planPoint(g,L);pos=[e.x,e.y];hd=e.hdg}
  for(let i=1;i<n-1;i++){
   const d1=dir(pts[i-1],pts[i]),d2=dir(pts[i],pts[i+1])
   const cross=d1[0]*d2[1]-d1[1]*d2[0],th=abs(atan2(cross,d1[0]*d2[0]+d1[1]*d2[1]))
   if(th<2e-3)continue
   const sg=cross>0?1:-1,len1=hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]),len2=hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1])
   let Rr=R,ls=mode==='arc'?0:Ls,T
   for(let k=0;k<40;k++){
    ls=mode==='arc'?0:min(Ls,Rr*th*.9)
    const p=ls*ls/(24*Rr),q=ls/2-ls**3/(240*Rr*Rr)
    T=(Rr+p)*tan(th/2)+q
    if(T<=min(len1,len2)*.48)break
    Rr*=.85
   }
   const A=[pts[i][0]-d1[0]*T,pts[i][1]-d1[1]*T]
   const L1=lenAlong(A);if(L1>.01){plan.push(['L',L1]);adv(L1,0,0,'line')}
   const arcLen=Rr*th-ls
   if(ls>.01){plan.push(['S',ls,0,sg/Rr]);adv(ls,0,sg/Rr,'spiral')}
   plan.push(['A',arcLen,sg/Rr]);adv(arcLen,sg/Rr,0,'arc')
   if(ls>.01){plan.push(['S',ls,sg/Rr,0]);adv(ls,sg/Rr,0,'spiral')}
  }
  const last=pts[n-1],L=lenAlong(last)
  if(L>.5){plan.push(['L',L])}
  return {start:[pts[0][0],pts[0][1],h0],plan}
 }
 function previewFit(){
  const D=S.draw;if(!D||D.kind!=='road'||D.pts.length<2){if(D)D.fit=null;return}
  try{
   const o=netOf().origin,r=fitPoints(D.pts.map(([X,Z])=>[X-o.x,o.z-Z]),S.roadMode,S.roadR,S.roadLs)
   let [x,y,h]=r.start;const out=[[x,y]]
   for(const p of r.plan){
    if(p[0]==='H'){const g=hermite([x,y,h],[p[1],p[2],p[3]]);const gg={s:0,x,y,hdg:h,...g};for(let u=0;u<=g.length;u+=2){const e=planPoint(gg,min(u,g.length));out.push([e.x,e.y])}x=p[1];y=p[2];h=p[3];continue}
    const L=p[1],g=p[0]==='L'?{kind:'line',x,y,hdg:h,length:L}:p[0]==='A'?{kind:'arc',x,y,hdg:h,length:L,k:p[2]}:{kind:'spiral',x,y,hdg:h,length:L,k0:p[2],k1:p[3]}
    for(let u=2;u<L;u+=2){const e=planPoint(g,u);out.push([e.x,e.y])}
    const e=planPoint(g,L);out.push([e.x,e.y]);x=e.x;y=e.y;h=e.hdg
   }
   D.fit=out.map(([a,b])=>[o.x+a,o.z-b])
  }catch(e){D.fit=null;window.lastFitError=e.stack}
 }
 const nextId=src=>String(max(0,...src.roads.map(r=>+r.id||0),...src.junctions.map(j=>+j.id||0))+1)
 function ensureEnds(r){
  const g0=r.plan[0],g1=r.plan.at(-1),e=planPoint(g1,g1.length)
  r.start=[g0.x,g0.y,g0.hdg];r.end=[e.x,e.y,wrap(e.hdg)]
 }
 function makeRoad(points,name){
  ensureEditable()
  const src=S.model.map.source,o=src.origin??{x:0,z:0}
  const pts=points.map(([X,Z])=>[X-o.x,o.z-Z])
  const fit=fitPoints(pts,S.roadMode,S.roadR,S.roadLs)
  const b=new Builder(src.name,o);b.net=src;b.n=+nextId(src)
  const prof=S.profile
  let profile
  if(prof==='motorway2')profile=profiles.motorway(2);else if(prof==='motorway3')profile=profiles.motorway(3);else profile=profiles[prof]()
  const road=b.road(name||'Road '+b.n,{start:fit.start,plan:fit.plan,profile,speed:S.roadSpeed/3.6,type:S.roadSpeed>80?'motorway':'town'})
  road.edit={points:pts.map(p=>[+p[0].toFixed(3),+p[1].toFixed(3)]),mode:S.roadMode,R:S.roadR,Ls:S.roadLs}
  delete road.start;delete road.end
  return road
 }
 function rebuildRoad(road,pts){
  const src=S.model.map.source
  const fit=fitPoints(pts,road.edit.mode,road.edit.R,road.edit.Ls)
  const b=new Builder(src.name,src.origin);b.net={roads:[],junctions:[]};b.n=1
  const tmp=b.road(road.name,{start:fit.start,plan:fit.plan,profile:[[],[],'none']})
  road.plan=tmp.plan;road.length=tmp.length
  road.elevation=elevation([[0,road.elevation?.[0]?.a??0]],road.length)
  road.edit.points=pts
  for(const sec of road.sections)for(const l of sec.lanes)for(const w of l.width??[])if(w.b||w.c||w.d){/* keep widths */}
 }
 function snapEnd(X,Z,tol=14){
  const net=netOf();let best=null,bd=tol/S.view.s
  for(const r of net.roads){
   if(r.junction!=='-1')continue
   for(const [end,s] of [['start',0],['end',r.length]]){
    const l=r.link?.[end==='start'?'predecessor':'successor'];if(l)continue
    const p=net.pose(r,s),d=hypot(p.x-X,p.z-Z);if(d<bd){bd=d;best={road:r.id,end,x:p.x,z:p.z}}
   }
  }
  return best
 }
 function makeJunction(){
  if(S.junc.length<2){toast('Pick at least two road ends');return}
  ensureEditable()
  const src=S.model.map.source,b=new Builder(src.name,src.origin??{x:0,z:0});b.net=src;b.n=+nextId(src)
  const arms=S.junc.map(j=>{const r=src.roads.find(x=>String(x.id)===String(j.road));ensureEnds(r);return [r,j.end]})
  push()
  try{
   const jn=b.junction('Junction '+b.n,arms,{signals:S.junctionSignals?true:undefined,district:undefined})
   for(const [r] of arms){delete r.start;delete r.end}
  }catch(e){S.undo.pop();toast('Junction failed: '+e.message);return}
  S.junc=[];S.srcVer++;S.netCache=null;changed()
  toast('Junction created')
 }
 function deleteRoad(id){
  ensureEditable()
  edit(()=>{
   const src=S.model.map.source,road=src.roads.find(r=>String(r.id)===String(id));if(!road)return
   if(road.junction!=='-1'){
    const j=road.junction
    src.roads=src.roads.filter(r=>String(r.junction)!==String(j))
    src.junctions=src.junctions.filter(x=>String(x.id)!==String(j))
    for(const r of src.roads)for(const k of ['predecessor','successor'])if(r.link?.[k]?.type==='junction'&&String(r.link[k].id)===String(j))delete r.link[k]
   }else{
    src.roads=src.roads.filter(r=>r!==road)
    for(const r of src.roads)for(const k of ['predecessor','successor'])if(r.link?.[k]&&String(r.link[k].id)===String(id)&&r.link[k].type==='road')delete r.link[k]
    for(const j of src.junctions)j.connections=j.connections.filter(c=>String(c.incoming)!==String(id)&&String(c.connecting)!==String(id))
   }
   S.sel=null;S.srcVer++;S.netCache=null
  })
 }
 // ----------------------------------------------------------------- pointer handling
 let pointers=new Map(),pinch=null,pan=null
 const local=e=>{const r=els.map.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 function hitEntity(wx,wz){
  const list=[S.model.ego,...S.model.entities]
  let best=null,bd=1e9
  for(const e of list){const p=poseOfEntity(e);if(!p)continue;const d=dimsOf(e);const rad=max(10/S.view.s,max(d.w,d.l)/2);const dd=hypot(p.x-wx,p.z-wz);if(dd<rad&&dd<bd){bd=dd;best=e}}
  return best
 }
 function hitRotate(px,py){
  if(S.sel?.kind!=='entity')return null
  const e=S.sel.id===S.model.ego.name?S.model.ego:S.model.entities.find(k=>k.name===S.sel.id);if(!e)return null
  const p=poseOfEntity(e);if(!p)return null
  const d=dimsOf(e),[sx,sy]=toScreen(p.x,p.z),l=max(9,d.l*S.view.s),hx=sx+sin(p.h)*(l/2+16),hy=sy-cos(p.h)*(l/2+16)
  return hypot(px-hx,py-hy)<12?e:null
 }
 function hitRoad(wx,wz){
  const net=netOf();if(!net)return null
  let best=null,bd=1e9
  for(const r of net.roads){
   const a=net.pose(r,0),b=net.pose(r,r.length)
   const m=hypot(a.x-b.x,a.z-b.z)
   if(hypot(a.x-wx,a.z-wz)>r.length+30&&hypot(b.x-wx,b.z-wz)>r.length+30)continue
   const pr=net.projectOn(r,wx,wz)
   if(abs(pr.over)>.5)continue
   const c=crossSection(r,clamp(pr.s,1e-6,r.length-1e-6))
   if(pr.t>c.tMax+.3||pr.t<c.tMin-.3)continue
   const d=abs(pr.t)+(r.junction==='-1'?0:.5)
   if(d<bd){bd=d;best=r}
  }
  return best
 }
 function hitHandle(px,py){
  if(S.sel?.kind!=='road')return null
  const road=netOf().byId.get(String(S.sel.id));if(!road)return null
  for(const h of handles(road)){const [sx,sy]=toScreen(h.x,h.z);if(hypot(sx-px,sy-py)<11)return h}
  return null
 }
 function onDown(e){
  els.map.setPointerCapture?.(e.pointerId)
  pointers.set(e.pointerId,local(e))
  if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={d:hypot(a[0]-b[0],a[1]-b[1]),s:S.view.s};S.drag=null;pan=null;return}
  const [px,py]=local(e),[wx,wz]=toWorld(px,py)
  const tool=S.tool.split(':')[0]
  if(e.button===1||e.button===2){pan={px,py,x:S.view.x,z:S.view.z};return}
  if(tool==='select'){
   const rot=hitRotate(px,py)
   if(rot){push();S.drag={kind:'rotate',e:rot};return}
   const hh=hitHandle(px,py)
   if(hh){ensureEditable();push();S.drag={kind:'handle',h:hh,id:S.sel.id};return}
   const ent=hitEntity(wx,wz)
   if(ent){
    S.sel={kind:'entity',id:ent.name};renderPanels()
    if(!S.playing){push();const p=poseOfEntity(ent);S.drag={kind:'move',e:ent,dx:p.x-wx,dz:p.z-wz,moved:false}}
    draw();return
   }
   const road=hitRoad(wx,wz)
   if(road){S.sel={kind:'road',id:road.id,sec:0};renderPanels();draw();pan={px,py,x:S.view.x,z:S.view.z,click:true};return}
   S.sel=null;renderPanels();pan={px,py,x:S.view.x,z:S.view.z,click:true};draw();return
  }
  if(tool==='road'){
   const D=S.draw
   const sn=snapEnd(wx,wz,16);const p=sn?[sn.x,sn.z]:[wx,wz]
   const last=D.pts.at(-1)
   if(last&&hypot(last[0]-p[0],last[1]-p[1])<1/S.view.s*5)return
   D.pts.push(p);previewFit();draw();return
  }
  if(tool==='traj'){S.draw.pts.push([wx,wz]);draw();return}
  if(tool==='junction'){
   const sn=snapEnd(wx,wz,18)
   if(sn&&!S.junc.some(j=>j.road===sn.road&&j.end===sn.end))S.junc.push({road:sn.road,end:sn.end})
   renderPanels();draw();return
  }
  if(tool==='add'){
   const cat=S.tool.split(':')[1]
   addEntity(cat,wx,wz);setTool('select');return
  }
 }
 function onMove(e){
  const prevP=pointers.get(e.pointerId);const cur=local(e)
  if(prevP)pointers.set(e.pointerId,cur)
  if(pointers.size===2&&pinch){const [a,b]=[...pointers.values()];const d=hypot(a[0]-b[0],a[1]-b[1]);zoomAt((a[0]+b[0])/2,(a[1]+b[1])/2,clamp(pinch.s*d/pinch.d,.01,40)/S.view.s);return}
  const [px,py]=cur,[wx,wz]=toWorld(px,py)
  if(S.draw){S.draw.cursor=[wx,wz];if(S.draw.kind==='road')previewFit();draw()}
  if(S.drag){
   const d=S.drag
   if(d.kind==='move'){
    d.moved=true
    const e0=d.e,nx=wx+d.dx,nz=wz+d.dz,o=netOf().origin
    const sn=nearestLaneSnap(nx,nz,poseOfEntity(e0)?.h??0)
    const w=toOd(o,{x:nx,z:nz,h:poseOfEntity(e0).h})
    e0.start={world:{x:+w.x.toFixed(3),y:+w.y.toFixed(3),h:+w.h.toFixed(4)}}
    S.dirty=true;draw();renderPanelsLight()
   }else if(d.kind==='rotate'){
    const p=poseOfEntity(d.e),h=atan2(wx-p.x,-(wz-p.z)),o=netOf().origin,w=toOd(o,{x:p.x,z:p.z,h})
    d.e.start={world:{x:+w.x.toFixed(3),y:+w.y.toFixed(3),h:+w.h.toFixed(4)}}
    draw();renderPanelsLight()
   }else if(d.kind==='handle'){
    movePoint(d,wx,wz)
   }
   return
  }
  if(pan){
   if(abs(px-pan.px)+abs(py-pan.py)>3)pan.click=false
   S.view.x=pan.x-(px-pan.px)/S.view.s;S.view.z=pan.z-(py-pan.py)/S.view.s;draw()
  }
 }
 function nearestLaneSnap(){return null}
 function movePoint(d,wx,wz){
  const src=S.model.map.source,road=src.roads.find(r=>String(r.id)===String(d.id));if(!road)return
  const o=src.origin??{x:0,z:0},x=wx-o.x,y=o.z-wz
  if(d.h.kind==='ctrl'){
   const pts=road.edit.points.map(p=>[...p]);pts[d.h.i]=[x,y]
   try{rebuildRoad(road,pts)}catch{return}
  }else{
   // imported road: replace its geometry by a smooth curve between the moved end and the other one
   const g0=road.plan[0],g1=road.plan.at(-1),e=planPoint(g1,g1.length)
   const A=[g0.x,g0.y,g0.hdg],B=[e.x,e.y,e.hdg]
   const dstart=d.h.end==='start'
   const to=dstart?[x,y,A[2]]:[x,y,B[2]]
   const gh=hermite(dstart?to:A,dstart?B:to)
   const s=dstart?to:A
   road.plan=[{s:0,x:s[0],y:s[1],hdg:s[2],...gh}];road.length=gh.length
   road.elevation=elevation([[0,road.elevation?.[0]?.a??0]],road.length)
   for(const sec of road.sections)sec.s=sec.s>=road.length?0:sec.s
  }
  S.srcVer++;S.netCache=null;S.geom=null;S.dirty=true;draw()
 }
 function onUp(e){
  pointers.delete(e.pointerId)
  if(pointers.size<2)pinch=null
  if(S.drag){
   const d=S.drag;S.drag=null
   if(d.kind==='move'&&!d.moved){S.undo.pop()}
   else changed()
  }
  if(pan&&pan.click&&S.tool==='select'){/* click on empty space handled in down */}
  pan=null
 }
 function onDbl(e){
  if(S.tool==='road')finishRoad()
  else if(S.tool==='traj')finishTraj()
 }
 function finishRoad(){
  const D=S.draw;if(!D||D.pts.length<2){D&&(D.pts=[]);return}
  try{
   push()
   const road=makeRoad(D.pts)
   S.srcVer++;S.netCache=null
   S.sel={kind:'road',id:road.id,sec:0}
   D.pts=[];D.fit=null
   changed();toast('Road added')
  }catch(err){S.undo.pop();toast('Road failed: '+err.message)}
 }
 function finishTraj(){
  const D=S.draw;if(!D||D.pts.length<2||S.sel?.kind!=='entity')return
  const o=netOf().origin,name=S.sel.id
  edit(()=>{
   const pts=D.pts.map(([X,Z],i)=>{const w=toOd(o,{x:X,z:Z,h:0});return {x:+w.x.toFixed(3),y:+w.y.toFixed(3)}})
   const hd=atan2(pts[1].y-pts[0].y,pts[1].x-pts[0].x)
   pts.forEach((p,i)=>{const a=pts[max(0,i-1)],b=pts[min(pts.length-1,i+1)];p.h=+atan2(b.y-a.y,b.x-a.x).toFixed(4)})
   let act=S.model.acts[0];if(!act){act={name:'Act',events:[]};S.model.acts.push(act)}
   const base='Path '+name;let en=base,i=2;const all=S.model.acts.flatMap(a=>a.events.map(e=>e.name));while(all.includes(en))en=base+' '+i++
   const ent=name===S.model.ego.name?S.model.ego:S.model.entities.find(k=>k.name===name)
   ent.start={world:{x:pts[0].x,y:pts[0].y,h:pts[0].h}}
   act.events.push({name:en,entity:name,trigger:{all:[{type:'time',value:0,rule:'greaterOrEqual'}]},action:{type:'trajectory',shape:'polyline',points:pts,timing:{domain:'none'},closed:false},delay:0})
   S.sel={kind:'event',id:en}
  })
  D.pts=[];setTool('select')
 }
 function zoomAt(px,py,f){
  const [wx,wz]=toWorld(px,py)
  S.view.s=clamp(S.view.s*f,.01,40)
  const [wx2,wz2]=toWorld(px,py)
  S.view.x+=wx-wx2;S.view.z+=wz-wz2;draw()
 }
 els.map.addEventListener('pointerdown',onDown);els.map.addEventListener('pointermove',onMove);els.map.addEventListener('pointerup',onUp);els.map.addEventListener('pointercancel',onUp);els.map.addEventListener('dblclick',onDbl)
 els.map.addEventListener('contextmenu',e=>e.preventDefault())
 els.map.addEventListener('wheel',e=>{e.preventDefault();const [px,py]=local(e);zoomAt(px,py,e.deltaY<0?1.2:1/1.2)},{passive:false})
 // ----------------------------------------------------------------- entities
 let counter=1
 function uniqueName(base){const names=new Set([S.model.ego.name,...S.model.entities.map(e=>e.name)]);let n=base,i=2;while(names.has(n))n=base+' '+i++;return n}
 function addEntity(cat,wx,wz){
  edit(()=>{
   const o=netOf().origin
   const ego=poseOfEntity(S.model.ego)
   const w=toOd(o,{x:wx,z:wz,h:ego?.h??0})
   const name=uniqueName(cat[0].toUpperCase()+cat.slice(1))
   S.model.entities.push({name,category:cat,start:{world:{x:+w.x.toFixed(3),y:+w.y.toFixed(3),h:+w.h.toFixed(4)}},speed:['pedestrian','child','robot'].includes(cat)?1.4:cat==='object'?0:8})
   S.sel={kind:'entity',id:name}
  })
 }
 const entByName=n=>n===S.model.ego.name?S.model.ego:S.model.entities.find(e=>e.name===n)
 function snapToLane(e){
  const net=netOf(),p=poseOfEntity(e);if(!p)return
  const q=net.nearestLane(p.x,p.z,p.h,12)
  if(!q){toast('No lane close to this entity');return}
  edit(()=>{e.start={lane:{road:q.lane.road.id,s:+net.along(q.lane,q.m).s.toFixed(3),lane:q.lane.id,offset:0}}})
 }
 // ----------------------------------------------------------------- templates and examples
 function loadModel(m,{fitView=true}={}){
  push();S.model=m;S.srcVer++;S.netCache=null;S.sel=null;S.t=0;S.playing=false
  recompute();renderPanels();if(fitView)fit();render()
 }
 function loadNcap(id,params){
  const d=ncapScenario(id)
  try{const m=buildNcap(id,params??d.defaults);m.meta.ncap.params={...(params??d.defaults)};loadModel(m)}catch(e){toast('Cannot build '+id+': '+e.message)}
 }
 const examples=[
  {name:'Pedestrian steps out',build:()=>{const m=emptyModel('Pedestrian steps out');const {net}=ncapMap();const m1=buildNcap('CPNA-25',{v:40});m1.name='Pedestrian steps out';m1.meta={};return m1}},
  {name:'Cut-in on the straight',build:()=>{const m=buildNcap('ACC-cutin',{v:80,vt:50,ttc:1});m.name='Cut-in on the straight';m.meta={};m.ego.controller='cruise';return m}},
  {name:'Lead car brakes',build:()=>{const m=buildNcap('CCRb',{v:60,headway:1.5,impact:50});m.name='Lead car brakes';m.meta={};m.ego.controller='aeb';return m}},
  {name:'Overtake on the ring road',build:()=>{const net=ncapMap().net;const m=emptyModel('Overtake');const lane=net.lanes.find(l=>l.road.name==='Lane support straight'&&l.id===-1);m.ego={name:'Ego',start:{lane:{road:lane.road.id,s:20,lane:-1,offset:0}},speed:14,controller:'cruise'};m.entities=[{name:'Slow truck',category:'truck',start:{rel:{to:'Ego',dx:40,dy:0}},speed:8}];m.acts=[{name:'Act',events:[{name:'Truck keeps lane',entity:'Slow truck',trigger:{all:[{type:'time',value:0,rule:'greaterOrEqual'}]},action:{type:'speed',target:8,profile:'step'},delay:0}]}];m.duration=15;m.criteria=[{type:'collision'}];return m}}
 ]
 // ----------------------------------------------------------------- panels
 function field(label,path,value,type='n',opts={}){
  const v=value??''
  let input
  if(type==='sel')input='<select data-p="'+path+'">'+opts.list.map(o=>'<option'+(String(o)===String(v)?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select>'
  else if(type==='b')input='<input type="checkbox" data-p="'+path+'" data-t="b"'+(v?' checked':'')+'>'
  else if(type==='s')input='<input data-p="'+path+'" data-t="s" value="'+esc(v)+'">'
  else if(type==='kmh')input='<input type="number" step="'+(opts.step??1)+'" data-p="'+path+'" data-t="kmh" value="'+(v===''?'':num(v*3.6))+'">'
  else if(type==='deg')input='<input type="number" step="1" data-p="'+path+'" data-t="deg" value="'+(v===''?'':num(v*180/PI))+'">'
  else input='<input type="number" step="'+(opts.step??'any')+'" data-p="'+path+'" data-t="n" value="'+(v===''?'':num(v))+'"'+(opts.min!=null?' min="'+opts.min+'"':'')+'>'
  return '<label class="f"><span>'+label+(opts.unit?' <small style="color:#8fa0ab">'+opts.unit+'</small>':'')+'</span>'+input+'</label>'
 }
 function setPath(root,path,val){
  const parts=path.split('.');let o=root
  for(let i=0;i<parts.length-1;i++){o=o[parts[i]];if(o==null)return}
  const k=parts.at(-1)
  if(val===''||val==null)delete o[k];else o[k]=val
 }
 function onInput(e){
  const t=e.target,p=t.dataset.p;if(!p)return
  let v
  const ty=t.dataset.t
  if(t.tagName==='SELECT')v=t.value
  else if(ty==='b')v=t.checked
  else if(ty==='s')v=t.value
  else{v=t.value===''?'':+t.value;if(v!==''&&!Number.isFinite(v))return;if(ty==='kmh'&&v!=='')v=v/3.6;if(ty==='deg'&&v!=='')v=v*PI/180}
  const [rootKey,...rest]=p.split(':')
  const path=rest.join(':')
  edit(()=>{
   if(rootKey==='m')setPath(S.model,path,v)
   else if(rootKey==='s'){ensureEditable();setPath(S.model.map.source,path,v);S.srcVer++;S.netCache=null}
   else if(rootKey==='a'){ // action type change
    const [en]=path.split('|');const ev=findEvent(en);if(ev)setAction(ev,v)
   }
   else if(rootKey==='c'){ // condition type change
    const [en,i]=path.split('|');const ev=findEvent(en);if(ev){const list=ev.trigger.all??ev.trigger.any;list[+i]=defaultCond(v,list[+i])}
   }
  })
 }
 function findEvent(n){for(const a of S.model.acts)for(const e of a.events)if(e.name===n)return e;return null}
 function defaultCond(type,old){
  const who=old?.entity??S.model.ego.name
  const d={time:{type:'time',value:0,rule:'greaterOrEqual'},ttc:{type:'ttc',entity:who,to:S.model.ego.name,value:2,rule:'less'},distance:{type:'distance',entity:who,position:{world:{x:0,y:0,h:0}},value:20,rule:'less'},relativeDistance:{type:'relativeDistance',entity:who,to:S.model.ego.name,dim:'longitudinal',value:30,rule:'less'},
   reachPosition:{type:'reachPosition',entity:who,position:{world:{x:0,y:0,h:0}},tolerance:2},speed:{type:'speed',entity:who,value:5,rule:'greater'},headway:{type:'headway',entity:who,to:S.model.ego.name,value:1,rule:'less'},
   afterEvent:{type:'afterEvent',event:S.model.acts[0]?.events[0]?.name??'',state:'end'},inLane:{type:'inLane',entity:who,road:'1',lane:-1},standStill:{type:'standStill',entity:who,value:2},collision:{type:'collision',entity:who},traveled:{type:'traveled',entity:who,value:20},acceleration:{type:'acceleration',entity:who,value:-3,rule:'less'}}
  return d[type]
 }
 function setAction(ev,type){
  const d={speed:{type:'speed',target:10,profile:'linear',rate:2},laneChange:{type:'laneChange',target:{rel:1},profile:'sinusoidal',time:3},laneOffset:{type:'laneOffset',value:1,profile:'sinusoidal',time:3},trajectory:{type:'trajectory',shape:'polyline',points:[],timing:{domain:'none'}},follow:{type:'follow',route:[]},gap:{type:'gap',to:S.model.ego.name,time:1.5,continuous:true},stop:{type:'stop',decel:6},appear:{type:'appear'},disappear:{type:'disappear'},light:{type:'light',light:'indicatorLeft',state:'flashing'},teleport:{type:'teleport',pos:{world:{x:0,y:0,h:0}}},wait:{type:'wait',duration:1}}
  delete ev.actions;ev.action=d[type]
 }
 const entityNames=()=>[S.model.ego.name,...S.model.entities.map(e=>e.name)]
 function eventCard(ev,ai){
  const a=S.model.acts[ai].events.indexOf(ev)
  const base='m:acts.'+ai+'.events.'+a
  const acts=actionsOf(ev),ac=acts[0]??{type:'wait'}
  const ap=ev.actions?base+'.actions.0':base+'.action'
  let h='<div class="card"><div class="row"><b class="grow">'+esc(ev.name)+'</b><button data-ev-del="'+esc(ev.name)+'" class="warn">Delete</button></div>'
  h+=field('Entity',base+'.entity',ev.entity,'sel',{list:entityNames()})
  h+=field('Delay',base+'.delay',ev.delay??0,'n',{unit:'s'})
  h+='<h4>Start when '+(ev.trigger.any?'any':'all')+' of</h4>'
  const list=ev.trigger.all??ev.trigger.any??[]
  list.forEach((c,i)=>{h+='<div class="card" style="padding:6px">'+condFields(ev,c,i,base+'.trigger.'+(ev.trigger.all?'all':'any')+'.'+i)+'</div>'})
  h+='<div class="row"><button data-cond-add="'+esc(ev.name)+'">+ condition</button><button data-trig-mode="'+esc(ev.name)+'">'+(ev.trigger.any?'any → all':'all → any')+'</button></div>'
  h+='<h4>Action</h4>'+field('Type','a:'+ev.name+'|',ac.type,'sel',{list:ACTIONS})+actionFields(ac,ap,ev)
  return h+'</div>'
 }
 function condFields(ev,c,i,p){
  let h=field('Condition','c:'+ev.name+'|'+i,c.type,'sel',{list:CONDS})
  const ents=entityNames()
  const ent=(k,l)=>field(l,'m:'+p.replace(/^m:/,'')+'.'+k,c[k],'sel',{list:ents})
  const P=p.startsWith('m:')?p:'m:'+p
  const f=(k,l,t='n',o={})=>field(l,P+'.'+k,c[k],t,o)
  if(c.type==='time')h+=f('value','At time','n',{unit:'s'})
  if(['ttc','headway','relativeDistance'].includes(c.type))h+=f('entity','Who','sel',{list:ents})+f('to','To','sel',{list:ents})
  if(['speed','distance','reachPosition','inLane','standStill','collision','traveled','acceleration'].includes(c.type))h+=f('entity','Who','sel',{list:ents})
  if(c.type==='relativeDistance')h+=f('dim','Measured','sel',{list:['longitudinal','lateral','euclidean']})
  if(['ttc','headway','relativeDistance','distance','speed','acceleration','traveled','standStill'].includes(c.type))h+=f('value',c.type==='speed'?'Speed':'Value',c.type==='speed'?'kmh':'n',{unit:c.type==='speed'?'km/h':c.type==='ttc'||c.type==='headway'||c.type==='standStill'?'s':'m'})
  if(['ttc','headway','relativeDistance','distance','speed','acceleration','time'].includes(c.type))h+=f('rule','Rule','sel',{list:RULEN})
  if(['distance','reachPosition'].includes(c.type))h+=f('position.world.x','x','n',{unit:'m'})+f('position.world.y','y','n',{unit:'m'})
  if(c.type==='reachPosition')h+=f('tolerance','Tolerance','n',{unit:'m'})
  if(c.type==='afterEvent')h+=f('event','Event','sel',{list:S.model.acts.flatMap(a=>a.events.map(e=>e.name))})+f('state','State','sel',{list:['end','start']})
  if(c.type==='inLane')h+=f('road','Road','s')+f('lane','Lane')
  h+=f('delay','Delay','n',{unit:'s'})
  h+='<div class="row"><button data-cond-del="'+esc(ev.name)+'|'+i+'" class="warn">Remove condition</button></div>'
  return h
 }
 function actionFields(a,p,ev){
  const f=(k,l,t='n',o={})=>field(l,p+'.'+k,a[k],t,o)
  switch(a.type){
   case 'speed':return f('target','Target speed','kmh',{unit:'km/h'})+f('profile','Shape','sel',{list:['step','linear','sinusoidal']})+f('rate','Rate','n',{unit:'m/s²'})+f('time','or time','n',{unit:'s'})
   case 'stop':return f('decel','Deceleration','n',{unit:'m/s²'})
   case 'laneChange':return field('Lanes',p+'.target.rel',a.target?.rel,'n',{step:1})+f('time','Duration','n',{unit:'s'})+f('profile','Shape','sel',{list:['sinusoidal','linear','cubic']})
   case 'laneOffset':return f('value','Offset to the left','n',{unit:'m'})+f('time','Duration','n',{unit:'s'})+f('profile','Shape','sel',{list:['linear','sinusoidal','cubic']})
   case 'gap':return f('to','Behind','sel',{list:entityNames()})+f('time','Time gap','n',{unit:'s'})+f('distance','or distance','n',{unit:'m'})
   case 'trajectory':return '<div class="msg">'+(a.points?.length??0)+' points'+(a.shape==='clothoid'?' (clothoid)':'')+'. Select the entity and use the path tool to draw a new path.</div>'
   case 'light':return f('light','Light','sel',{list:['indicatorLeft','indicatorRight','brakeLights','warningLights','lowBeam','highBeam']})+f('state','State','sel',{list:['on','off','flashing']})
   case 'wait':return f('duration','Duration','n',{unit:'s'})
   case 'teleport':return field('x',p+'.pos.world.x',a.pos?.world?.x,'n')+field('y',p+'.pos.world.y',a.pos?.world?.y,'n')+field('Heading',p+'.pos.world.h',a.pos?.world?.h,'deg')
   default:return ''
  }
 }
 function entityPanel(name){
  const e=entByName(name);if(!e)return '<div class="msg">Entity not found</div>'
  const isEgo=e===S.model.ego,base=isEgo?'m:ego':'m:entities.'+S.model.entities.indexOf(e)
  let h='<h4>'+(isEgo?'Ego vehicle':'Entity')+'</h4><div class="card">'
  h+=field('Name',base+'.name',e.name,'s')
  if(!isEgo)h+=field('Category',base+'.category',e.category,'sel',{list:CATEGORIES})+field('Model',base+'.model',e.model??'','s')
  if(isEgo)h+=field('Controller',base+'.controller',e.controller??'cruise','sel',{list:['cruise','aeb','acc','elk','lka','isa','aeb+elk','aeb+lka','cruise+door','acc+aeb','driver','pilot']})
  h+=field('Speed',base+'.speed',e.speed??0,'kmh',{unit:'km/h'})
  const p=poseOfEntity(e),o=netOf().origin,w=p?toOd(o,p):{x:0,y:0,h:0}
  const pos=e.start
  h+='<h4>Start position ('+Object.keys(pos)[0]+')</h4>'
  if(pos.world)h+=field('x',base+'.start.world.x',pos.world.x,'n',{unit:'m'})+field('y',base+'.start.world.y',pos.world.y,'n',{unit:'m'})+field('Heading',base+'.start.world.h',pos.world.h,'deg',{unit:'° ccw from east'})
  else if(pos.lane)h+=field('Road',base+'.start.lane.road',pos.lane.road,'s')+field('s',base+'.start.lane.s',pos.lane.s,'n',{unit:'m'})+field('Lane',base+'.start.lane.lane',pos.lane.lane,'n',{step:1})+field('Offset',base+'.start.lane.offset',pos.lane.offset,'n',{unit:'m'})
  else if(pos.rel)h+=field('Relative to',base+'.start.rel.to',pos.rel.to,'sel',{list:entityNames()})+field('Ahead',base+'.start.rel.dx',pos.rel.dx,'n',{unit:'m'})+field('To the left',base+'.start.rel.dy',pos.rel.dy,'n',{unit:'m'})
  h+='<div class="row"><button data-snap>Snap to lane</button><button data-toworld>As world position</button></div>'
  const dm=dimsOf(e)
  h+='<details><summary>Size</summary>'+field('Width',base+'.dims.w',e.dims?.w??dm.w,'n',{unit:'m'})+field('Length',base+'.dims.l',e.dims?.l??dm.l,'n',{unit:'m'})+field('Height',base+'.dims.h',e.dims?.h??dm.h,'n',{unit:'m'})+'</details>'
  h+='<div class="row"><button data-add-event="'+esc(e.name)+'" class="go">+ Event</button>'+(isEgo?'':'<button data-dup>Duplicate</button><button data-del-ent class="warn">Delete</button>')+'</div></div>'
  const evs=S.model.acts.flatMap((a,ai)=>a.events.filter(v=>v.entity===e.name).map(v=>[v,ai]))
  if(evs.length){h+='<h4>Events</h4><div class="list">'+evs.map(([v])=>'<div class="item'+(S.sel?.kind==='event'&&S.sel.id===v.name?' sel':'')+'" data-sel-event="'+esc(v.name)+'">'+esc(v.name)+'<small>'+esc(actionsOf(v)[0]?.type??'')+'</small></div>').join('')+'</div>'}
  return h
 }
 function roadPanel(id){
  const net=netOf(),road=net.byId.get(String(id)),src=mapSource().roads.find(r=>String(r.id)===String(id))
  if(!road||!src)return '<div class="msg">Road not found</div>'
  const ri=mapSource().roads.indexOf(src),P='s:roads.'+ri
  const sec=clamp(S.sel.sec??0,0,src.sections.length-1)
  let h='<h4>Road '+esc(src.id)+(src.junction!=='-1'?' (junction '+esc(src.junction)+')':'')+'</h4><div class="card">'
  h+=field('Name',P+'.name',src.name,'s')
  h+=field('Length','',src.length,'n',{unit:'m'}).replace('<input','<input disabled')
  h+=field('Speed limit',P+'.type.0.speed',src.type?.[0]?.speed??13.9,'kmh',{unit:'km/h'})
  h+=field('Type',P+'.type.0.type',src.type?.[0]?.type??'town','sel',{list:['town','rural','motorway','lowSpeed','pedestrian','bicycle']})
  h+=field('Height at start',P+'.elevation.0.a',src.elevation?.[0]?.a??0,'n',{unit:'m'})
  if(src.district!=null||true)h+=field('District',P+'.district',src.district??'','s')
  h+=field('Surface',P+'.material',src.material??'','sel',{list:MATERIALS})
  h+='</div><h4>Lane section '+(sec+1)+' of '+src.sections.length+' (s = '+num(src.sections[sec].s)+' m)</h4><div class="card">'
  if(src.sections.length>1)h+='<div class="row"><button data-sec="'+(sec-1)+'" '+(sec?'':'disabled')+'>&lt;</button><button data-sec="'+(sec+1)+'" '+(sec<src.sections.length-1?'':'disabled')+'>&gt;</button></div>'
  const S0=src.sections[sec]
  for(const l of S0.lanes.slice().sort((a,b)=>b.id-a.id)){
   const li=S0.lanes.indexOf(l),LP=P+'.sections.'+sec+'.lanes.'+li
   if(l.id===0){h+='<div class="row"><b style="width:30px">0</b><span class="grow">centre line</span>'+sel2(LP+'.marks.0.type',l.marks?.[0]?.type??'none',MARKS)+'</div>';continue}
   h+='<div class="row"><b style="width:30px">'+l.id+'</b>'+sel2(LP+'.type',l.type,LANE_TYPES)+'<input type="number" step="0.05" min="0" style="width:62px" title="width in m" data-p="'+LP+'.width.0.a" data-t="n" value="'+num(l.width?.[0]?.a??0)+'">'+sel2(LP+'.marks.0.type',l.marks?.[0]?.type??'none',MARKS,'outer mark')+'</div>'
   h+='<div class="row" style="margin-left:34px"><input type="number" title="speed km/h" placeholder="km/h" style="width:62px" data-p="'+LP+'.speed" data-t="kmh" value="'+(l.speed!=null?num(l.speed*3.6):'')+'">'+sel2(LP+'.material',l.material??'',MATERIALS,'material')+'<input type="number" step="0.01" title="kerb height" style="width:62px" data-p="'+LP+'.height" data-t="n" placeholder="height" value="'+(l.height??'')+'"></div>'
  }
  h+='<div class="row"><button data-lane-add="left">+ left lane</button><button data-lane-add="right">+ right lane</button><button data-lane-del class="warn">Remove outer lane</button></div>'
  h+='<div class="row"><button data-split>Split section here</button><button data-reverse>Flip direction</button></div></div>'
  h+='<div class="row"><button data-road-del class="warn">Delete '+(src.junction!=='-1'?'junction':'road')+'</button></div>'
  if(src.edit)h+='<div class="msg ok">Editable: drag the yellow points. Mode '+esc(src.edit.mode)+', radius '+src.edit.R+' m.</div>'
  else h+='<div class="msg">Drag the end points to bend this road (replaces its shape by a smooth curve).</div>'
  return h
 }
 const sel2=(p,v,list,t)=>'<select data-p="'+p+'"'+(t?' title="'+t+'"':'')+' style="width:96px">'+list.map(o=>'<option'+(o===v?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select>'
 function scenarioPanel(){
  const m=S.model
  let h='<h4>Scenario</h4><div class="card">'+field('Name','m:name',m.name,'s')
  h+='<label class="f w"><span>Description</span><textarea data-p="m:description" data-t="s" rows="2" style="width:100%;resize:vertical">'+esc(m.description)+'</textarea></label>'
  h+=field('Duration','m:duration',m.duration??'','n',{unit:'s'})+'</div>'
  h+='<h4>Environment</h4><div class="card">'
  h+=field('Time of day','m:environment.timeOfDay',m.environment?.timeOfDay??12,'n',{unit:'h',step:.25})
  h+=field('Rain','m:environment.weather.rain',m.environment?.weather?.rain??0,'n',{step:.1,min:0})+field('Snow','m:environment.weather.snow',m.environment?.weather?.snow??0,'n',{step:.1,min:0})
  h+=field('Visibility','m:environment.weather.fog',m.environment?.weather?.fog??'','n',{unit:'m'})+field('Cloud','m:environment.weather.cloud',m.environment?.weather?.cloud??0,'n',{step:.1,min:0})+field('Friction','m:environment.friction',m.environment?.friction??1,'n',{step:.05,min:0})+'</div>'
  h+='<h4>Criteria</h4><div class="card">'
  m.criteria.forEach((c,i)=>{h+='<div class="row"><span class="grow">'+esc(c.label??c.type)+'</span><button data-crit-del="'+i+'" class="warn">×</button></div>'})
  h+='<div class="row"><select data-crit-type>'+['collision','minTTC','impactSpeed','speedReduction','laneDeparture','minDistance','reached','speedLimit'].map(o=>'<option>'+o+'</option>').join('')+'</select><button data-crit-add>Add</button></div></div>'
  const np=Object.entries(m.parameters??{})
  if(np.length)h+='<h4>Parameters</h4><div class="card">'+np.map(([k,v])=>field(esc(k),'m:parameters.'+k,v,typeof v==='number'?'n':'s')).join('')+'</div>'
  if(m.warnings?.length)h+='<h4>Warnings from the file</h4><div class="msg">'+m.warnings.slice(0,12).map(esc).join('\n')+'</div>'
  return h
 }
 function eventPanel(name){
  for(let ai=0;ai<S.model.acts.length;ai++){const ev=S.model.acts[ai].events.find(e=>e.name===name);if(ev)return '<h4>Event</h4>'+eventCard(ev,ai)}
  return '<div class="msg">Event not found</div>'
 }
 function rightHtml(){
  let h=''
  const sel=S.sel
  if(S.tool==='road')h+='<h4>New road</h4><div class="card">'+field('Profile','$profile',S.profile,'sel',{list:PROFILES})+field('Speed limit','$roadSpeed',S.roadSpeed,'n',{unit:'km/h'})+field('Shape','$roadMode',S.roadMode,'sel',{list:['arc','spiral','spline']})+field('Radius','$roadR',S.roadR,'n',{unit:'m'})+field('Spiral length','$roadLs',S.roadLs,'n',{unit:'m'})+'<div class="row"><button data-road-done class="go">Finish road</button><button data-road-undo>Remove last point</button></div></div>'
  if(S.tool==='junction')h+='<h4>Junction</h4><div class="card"><div class="msg">'+S.junc.length+' road ends picked'+S.junc.map(j=>'\nroad '+j.road+' '+j.end).join('')+'</div>'+field('Traffic lights','$junctionSignals',S.junctionSignals,'b')+'<div class="row"><button data-junc-done class="go">Create junction</button><button data-junc-clear>Clear</button></div></div>'
  if(sel?.kind==='entity')h+=entityPanel(sel.id)
  else if(sel?.kind==='road')h+=roadPanel(sel.id)
  else if(sel?.kind==='event')h+=eventPanel(sel.id)
  else h+=scenarioPanel()
  if(sel&&sel.kind!=='none')h+='<div class="row"><button data-desel>Scenario settings</button></div>'
  return h
 }
 function leftHtml(){
  const m=S.model
  let h='<h4>Euro NCAP scenarios</h4><div class="row"><select data-grp class="grow">'+ncapGroups.map(g=>'<option'+(g===S.group?' selected':'')+'>'+esc(g)+'</option>').join('')+'</select></div>'
  h+='<input data-filter placeholder="filter" value="'+esc(S.filter)+'">'
  const list=ncapScenarios.filter(d=>d.group===S.group&&(!S.filter||(d.id+' '+d.name).toLowerCase().includes(S.filter.toLowerCase())))
  const cur=m.meta?.ncap?.id
  h+='<div class="list" style="max-height:170px;overflow:auto">'+list.map(d=>'<div class="item'+(cur===d.id?' sel':'')+'" data-ncap="'+d.id+'" title="'+esc(d.name)+'">'+esc(d.id)+'<small>'+esc(d.protocol.version?'v'+d.protocol.version.split(' ')[0]:'')+'</small></div>').join('')+'</div>'
  if(cur){
   const d=ncapScenario(cur),pr=m.meta.ncap.params
   h+='<div class="card"><b>'+esc(d.name)+'</b><small style="color:#aab7c0">'+esc(d.protocol.name)+' v'+d.protocol.version+', section '+esc(d.section)+'</small><div class="msg" style="max-height:80px;overflow:auto">'+esc(d.summary)+'</div>'
   for(const sp of d.parameters){
    const v=pr[sp.name]??d.defaults[sp.name]
    if(sp.options)h+=field(sp.label,'$ncap.'+sp.name,v,'sel',{list:sp.options})
    else h+=field(sp.label,'$ncap.'+sp.name,v,'n',{unit:sp.unit,step:sp.step||'any'})
   }
   h+='<details><summary>Test grid ('+d.grid().length+' cells)</summary><div class="gridsel">'+d.grid().slice(0,150).map((c,i)=>'<button data-cell="'+i+'">'+esc(Object.values(c).join(' / '))+'</button>').join('')+'</div></details></div>'
  }
  h+='<h4>Free examples</h4><div class="list">'+examples.map((x,i)=>'<div class="item" data-example="'+i+'">'+esc(x.name)+'</div>').join('')+'</div>'
  h+='<h4>Place</h4><div class="gridsel" style="grid-template-columns:repeat(2,1fr)">'+CATEGORIES.map(c=>'<button data-add="'+c+'" class="'+(S.tool==='add:'+c?'on':'')+'"><span class="dot" style="background:'+CAT_COLOR[c]+'"></span>'+c+'</button>').join('')+'</div>'
  h+='<h4>Entities</h4><div class="list"><div class="item'+(S.sel?.kind==='entity'&&S.sel.id===m.ego.name?' sel':'')+'" data-sel-ent="'+esc(m.ego.name)+'"><span class="dot" style="background:'+EGO_COLOR+'"></span>'+esc(m.ego.name)+'<small>ego</small></div>'+m.entities.map(e=>'<div class="item'+(S.sel?.kind==='entity'&&S.sel.id===e.name?' sel':'')+'" data-sel-ent="'+esc(e.name)+'"><span class="dot" style="background:'+CAT_COLOR[e.category]+'"></span>'+esc(e.name)+'<small>'+esc(e.category)+'</small></div>').join('')+'</div>'
  const events=m.acts.flatMap(a=>a.events)
  h+='<h4>Events ('+events.length+')</h4><div class="list">'+events.map(v=>'<div class="item'+(S.sel?.kind==='event'&&S.sel.id===v.name?' sel':'')+'" data-sel-event="'+esc(v.name)+'">'+esc(v.name)+'<small>'+esc(v.entity)+'</small></div>').join('')+'</div>'
  h+='<div class="row"><button data-new-act>+ Event for the ego</button></div>'
  if(!isRing()||S.tab==='map'){
   const src=mapSource()
   h+='<h4>Map</h4><div class="card"><div>'+src.roads.length+' roads, '+src.junctions.length+' junctions</div>'+(isRing()?'<button data-copy>Edit a copy of the ring</button><button data-newmap>New blank map</button>':'<button data-newmap>New blank map</button><button data-ring>Back to the ring map</button>')+'</div>'
   if(!isRing()){h+='<div class="list" style="max-height:140px;overflow:auto">'+src.roads.filter(r=>r.junction==='-1').map(r=>'<div class="item'+(S.sel?.kind==='road'&&String(S.sel.id)===String(r.id)?' sel':'')+'" data-sel-road="'+esc(r.id)+'">'+esc(r.name||'Road '+r.id)+'<small>'+num(r.length)+' m</small></div>').join('')+'</div>'}
  }
  return h
 }
 let panelTick=0
 function renderPanels(){
  const active=document.activeElement
  els.left.innerHTML=leftHtml();els.right.innerHTML=rightHtml()
  renderCtl();
 }
 function renderPanelsLight(){ // while dragging only the numbers on the right
  clearTimeout(panelTick);panelTick=setTimeout(()=>{els.right.innerHTML=rightHtml()},80)
 }
 function renderCtl(){
  els.ctl.innerHTML='<div class="row"><button data-play-toggle class="go">'+(S.playing?'Pause':'Play')+'</button><button data-restart>Restart</button></div><div class="row"><select data-speed><option value="0.25">0.25x</option><option value="0.5">0.5x</option><option value="1" selected>1x</option><option value="2">2x</option></select><span data-time style="font-variant-numeric:tabular-nums">'+S.t.toFixed(2)+' s</span></div><div class="row"><small style="color:#8fa0ab">Space plays, the timeline scrubs.</small></div>'
  els.ctl.querySelector('[data-speed]').value=String(S.speed)
 }
 function renderResults(){
  const P=S.prev,m=S.model
  let h=''
  if(S.prevError)h+='<div class="msg bad">'+esc(S.prevError)+'</div>'
  if(P){
   h+='<b>Run result</b>'
   for(const c of P.result.criteria)h+='<div class="'+(c.pass?'pass':'fail')+'">'+(c.pass?'✓ ':'✗ ')+esc(c.label)+(c.value!=null&&typeof c.value==='number'?' ('+num(c.value)+')':'')+'</div>'
   for(const c of P.coll.slice(0,3))h+='<div>Contact '+esc(c.a)+' / '+esc(c.b)+' at '+c.t.toFixed(2)+' s, '+esc(c.side)+(c.pair?'':', '+num(c.egoSpeed*3.6)+' km/h, impact at '+num(c.pctWidth)+' %')+'</div>'
   const d=m.meta?.ncap?.id&&ncapScenario(m.meta.ncap.id)
   if(d){const sc=d.score(P.result);h+='<div>Score: <span class="chip '+sc.colour+'">'+sc.colour+'</span> '+sc.points+' points</div><div style="color:#8fa0ab">'+esc(sc.basis)+'</div>'}
   if(P.warnings?.length)h+='<div style="color:#ffb86a">'+P.warnings.slice(0,3).map(esc).join('<br>')+'</div>'
  }
  if(S.problems.length)h+='<div class="msg bad">'+S.problems.slice(0,8).map(esc).join('\n')+'</div>'
  els.res.innerHTML=h||'<small style="color:#8fa0ab">The preview runs the scenario with the real story engine in a light simulation (ego keeps its speed and lane).</small>'
 }
 function render(){renderResults();drawTimeline();draw()}
 // ----------------------------------------------------------------- timeline
 function drawTimeline(){
  const W=els.tl.clientWidth,H=els.tl.clientHeight,r=dpr()
  if(els.tl.width!==W*r||els.tl.height!==H*r){els.tl.width=W*r;els.tl.height=H*r}
  tctx.setTransform(r,0,0,r,0,0);tctx.fillStyle='#101519';tctx.fillRect(0,0,W,H)
  const m=S.model,P=S.prev,T=max(1,P?.duration??m.duration??10)
  const names=[m.ego.name,...m.entities.map(e=>e.name)],rowH=clamp((H-22)/max(1,names.length),14,26),x0=96,x1=W-10
  const X=t=>x0+(t/T)*(x1-x0)
  tctx.font='11px Segoe UI';tctx.fillStyle='#8fa0ab'
  const step=[.5,1,2,5,10,20,30,60].find(s=>(x1-x0)/(T/s)>=46)??60
  for(let t=0;t<=T;t+=step){const x=X(t);tctx.fillStyle='#ffffff14';tctx.fillRect(x,16,1,H-16);tctx.fillStyle='#8fa0ab';tctx.fillText(t+'s',x+3,11)}
  names.forEach((n,i)=>{
   const y=20+i*rowH;if(y>H-6)return
   tctx.fillStyle=i===0?EGO_COLOR:CAT_COLOR[entByName(n)?.category]??'#ccc';tctx.fillText(n.slice(0,14),8,y+rowH*.65)
   tctx.fillStyle='#ffffff0a';tctx.fillRect(x0,y+2,x1-x0,rowH-4)
  })
  const evs=m.acts.flatMap(a=>a.events)
  for(const ev of evs){
   const i=names.indexOf(ev.entity);if(i<0)continue
   const st=P?.events.find(e=>e.name===ev.name)
   let t0=st?.t0,t1=st?.t1
   if(t0==null){const c=(ev.trigger.all??ev.trigger.any??[]).find(c=>c.type==='time');t0=c?.value??null}
   const y=20+i*rowH
   if(t0==null){tctx.fillStyle='#ffffff30';tctx.fillRect(X(T)-6,y+3,5,rowH-6);continue}
   if(t1==null)t1=t0+.3
   const sel=S.sel?.kind==='event'&&S.sel.id===ev.name
   tctx.fillStyle=sel?'#62f1d0':'#ffd36a';tctx.fillRect(X(t0),y+3,max(5,X(t1)-X(t0)),rowH-6)
   tctx.fillStyle=sel?'#07201a':'#2a2000';tctx.fillText(ev.name.slice(0,18),X(t0)+3,y+rowH*.65)
  }
  for(const c of P?.coll??[]){const x=X(c.t);tctx.fillStyle='#ff5d5d';tctx.fillRect(x-1,16,2,H-16)}
  tctx.fillStyle='#fff';const px=X(min(T,S.t));tctx.fillRect(px-1,14,2,H-14);tctx.beginPath();tctx.moveTo(px-5,14);tctx.lineTo(px+5,14);tctx.lineTo(px,21);tctx.fill()
  els.tl._geom={x0,x1,T,rowH,names,evs}
 }
 function tlPointer(e){
  const g=els.tl._geom;if(!g)return
  const r=els.tl.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
  const t=clamp((x-g.x0)/(g.x1-g.x0)*g.T,0,g.T)
  if(y>20){
   const i=floor((y-20)/g.rowH)
   const hit=g.evs.find(ev=>{const n=g.names.indexOf(ev.entity);if(n!==i)return false;const st=S.prev?.events.find(k=>k.name===ev.name);const t0=st?.t0??(ev.trigger.all??[]).find(c=>c.type==='time')?.value;return t0!=null&&abs(t-t0)<g.T*.03+(st?.t1!=null?st.t1-t0:0)})
   if(hit&&e.type==='pointerdown'){S.sel={kind:'event',id:hit.name};renderPanels()}
  }
  S.t=t;S.playing=false;renderCtl();drawTimeline();draw()
 }
 els.tl.addEventListener('pointerdown',e=>{els.tl.setPointerCapture(e.pointerId);tlPointer(e);els.tl._drag=true})
 els.tl.addEventListener('pointermove',e=>{if(els.tl._drag)tlPointer(e)})
 els.tl.addEventListener('pointerup',()=>{els.tl._drag=false})
 // ----------------------------------------------------------------- playback
 let last=0,raf=0
 function tick(now){
  raf=0
  if(S.playing&&S.prev){
   const dt=(now-last)/1000;S.t+=dt*S.speed
   if(S.t>=S.prev.duration){S.t=S.prev.duration;S.playing=false;renderCtl()}
   const tm=els.ctl.querySelector('[data-time]');if(tm)tm.textContent=S.t.toFixed(2)+' s'
   drawTimeline();draw()
  }
  last=now
  if(S.playing)raf=requestAnimationFrame(tick)
 }
 function play(){
  if(!S.prev){recompute();render()}
  if(!S.prev){toast(S.prevError??'Nothing to play');return}
  if(S.t>=S.prev.duration-.01)S.t=0
  S.playing=!S.playing;last=performance.now();renderCtl()
  if(S.playing&&!raf)raf=requestAnimationFrame(tick)
 }
 // ----------------------------------------------------------------- files and source
 function download(name,text,type='text/plain'){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000)
 }
 const stem=()=>(S.model.name||'scenario').replace(/[^A-Za-z0-9_.-]+/g,'_')
 function textFor(kind){
  const m=S.model
  const vi=Math.max(0,Math.min(2,+(root.querySelector('[data-fver]')?.value||0)))
  if(kind==='xodr')return writeXodr(mapSource(),{version:XODR_VERSIONS[vi]})
  if(kind==='osc1')return writeOsc1(m,{version:OSC_VERSIONS[vi],maps:roadMaps(mapSource())})
  if(kind==='osc2')return writeOsc2(m)
  return JSON.stringify(m,null,1)
 }
 function save(kind){
  try{
   const t=textFor(kind),ext={xodr:'.xodr',osc1:'.xosc',osc2:'.osc',json:'.json'}[kind]
   download(stem()+ext,t);toast('Saved '+stem()+ext)
  }catch(e){toast('Cannot save: '+e.message)}
 }
 function detect(text){
  const t=text.trimStart()
  if(t.startsWith('<')){if(/<OpenDRIVE[\s>]/.test(t.slice(0,4000)))return 'xodr';if(/<OpenSCENARIO[\s>]/.test(t.slice(0,4000)))return 'osc1';return 'xodr'}
  if(t.startsWith('{'))return 'json'
  return 'osc2'
 }
 function applyText(kind,text,{silent=false}={}){
  if(text.length>64e6)throw Error('File is larger than 64 MB')
  if(kind==='xodr'){
   const src=parseXodr(text);const errs=checkNet(src)
   push()
   S.model.map={kind:'custom',source:src,name:src.name}
   S.srcVer++;S.netCache=null;S.sel=null
   S.problems=errs
   if(src.warnings?.length)S.problems=[...errs,...src.warnings.map(w=>'Not simulated or not understood: '+w)]
   changed();fit();if(!silent)toast('Map loaded: '+src.roads.length+' roads')
  }else if(kind==='json'){
   const m=JSON.parse(text);if(m.schema!==SCHEMA)throw Error('Not a '+SCHEMA+' file')
   const errs=validateModel(m);if(errs.length)throw Error(errs[0])
   loadModel(m);if(!silent)toast('Scenario loaded')
  }else{
   const m=kind==='osc1'?parseOsc1(text,{maps:roadMaps(mapSource())}):parseOsc2(text)
   const keep=S.model.map
   // The map of a scenario file is a file name, the map in the editor stays unless it is the ring
   if(m.map.kind==='file'||m.map.kind==='ring')m.map=keep
   const errs=validateModel(m);if(errs.length)throw Error(errs[0])
   loadModel(m)
   if(m.warnings.length){S.problems=[...(S.problems??[]),...m.warnings.map(w=>'Not simulated or not understood: '+w)];renderResults()}
   if(!silent)toast((m.info?.version?'OpenSCENARIO '+m.info.version+' ':'')+'Scenario loaded'+(m.warnings.length?' with '+m.warnings.length+' item(s) not understood, see the list':''))
  }
 }
 function openFile(file){
  if(file.size>64e6){toast('File is larger than 64 MB');return}
  const fr=new FileReader()
  fr.onload=()=>{try{applyText(detect(String(fr.result)),String(fr.result))}catch(e){toast('Cannot open '+file.name+': '+e.message);S.problems=[e.message];renderResults()}}
  fr.readAsText(file)
 }
 function renderSource(){
  const kinds=Object.entries(FILEKINDS).map(([k,v])=>'<option value="'+k+'"'+(k===S.srcKind?' selected':'')+'>'+v+'</option>').join('')
  let text=S.srcText
  els.src.innerHTML='<div class="row"><select data-srckind>'+kinds+'</select><button data-src-gen>Regenerate from editor</button><button data-src-check>Check syntax</button><button data-src-apply class="go">Apply to editor</button><span class="grow"></span><button data-src-save>Download</button></div>'+(S.srcMsg?'<div class="msg '+(S.srcMsg.ok?'ok':'bad')+'">'+esc(S.srcMsg.text)+'</div>':'')+'<textarea class="src" data-srctext spellcheck="false"></textarea>'
  els.src.querySelector('textarea').value=text
 }
 function genSource(){try{S.srcText=textFor(S.srcKind);S.srcMsg=null}catch(e){S.srcText='';S.srcMsg={ok:false,text:e.message}}}
 els.src=document.createElement('div');els.src.className='srcWrap';els.src.hidden=true;els.center.append(els.src)
 function checkSource(){
  const text=els.src.querySelector('[data-srctext]').value;S.srcText=text
  try{
   let info
   if(S.srcKind==='xodr'){const s=parseXodr(text);const e=checkNet(s);info=s.roads.length+' roads, '+s.junctions.length+' junctions'+(e.length?'\nProblems:\n'+e.slice(0,8).join('\n'):'')+(s.warnings?.length?'\nNotes:\n'+s.warnings.slice(0,8).join('\n'):'');S.srcMsg={ok:!e.length,text:'OpenDRIVE: '+info}}
   else if(S.srcKind==='json'){const m=JSON.parse(text);const e=validateModel(m);S.srcMsg={ok:!e.length,text:e.length?e.slice(0,6).join('\n'):'JSON model: '+m.entities.length+' entities'}}
   else{const m=S.srcKind==='osc1'?parseOsc1(text):parseOsc2(text);const e=validateModel(m);S.srcMsg={ok:!e.length,text:(S.srcKind==='osc1'?'OpenSCENARIO 1.x':'OpenSCENARIO DSL 2')+': '+(m.entities.length+1)+' entities, '+m.acts.reduce((n,a)=>n+a.events.length,0)+' events'+(e.length?'\nProblems:\n'+e.join('\n'):'')+(m.warnings.length?'\nNot supported (kept out of the model):\n'+m.warnings.slice(0,10).join('\n'):'')}}
  }catch(e){S.srcMsg={ok:false,text:e.message}}
  renderSource()
 }
 // ----------------------------------------------------------------- events from the user
 function validate(){
  const e=[...validateModel(S.model)]
  try{e.push(...checkNet(mapSource()))}catch(x){e.push(String(x))}
  const net=netOf()
  if(net){
   for(const x of [S.model.ego,...S.model.entities]){try{const p=poseOfEntity(x);if(!p)e.push('Position of '+x.name+' cannot be resolved')}catch(err){e.push(err.message)}}
  }
  S.problems=e;renderResults()
  toast(e.length?e.length+' problem(s), see the result panel':'No problems found')
 }
 function newScenario(blank){
  const m=emptyModel('New scenario')
  const net=ncapMap().net
  const lane=net.lanes.find(l=>l.road.name==='Lane support straight'&&l.id===-1)
  m.ego={name:'Ego',start:{lane:{road:lane.road.id,s:60,lane:-1,offset:0}},speed:13.9,controller:'cruise'}
  m.duration=12;m.criteria=[{type:'collision'}]
  if(blank){
   const src={name:'New map',origin:{x:0,z:-16000},junctions:[],roads:[]}
   const b=new Builder('New map',src.origin);b.net=src
   b.road('Road 1',{start:[-200,0,0],plan:[['L',400]],profile:profiles.street(),speed:13.9})
   m.map={kind:'custom',source:src,name:'New map'}
   m.ego.start={lane:{road:'1',s:30,lane:-1,offset:0}}
  }
  loadModel(m)
 }
 root.addEventListener('click',ev=>{
  const t=ev.target.closest('button,[data-ncap],[data-example],[data-sel-ent],[data-sel-event],[data-sel-road],[data-cell]');if(!t)return
  const d=t.dataset
  const menu=root.querySelector('[data-menu]')
  if(!('save' in d)&&!('a' in d&&d.a==='menu'))menu.style.display='none'
  if('a' in d){
   switch(d.a){
    case 'new':newScenario(false);break
    case 'open':els.file.click();break
    case 'menu':menu.style.display=menu.style.display==='grid'?'none':'grid';break
    case 'undo':if(S.undo.length){S.redo.push(snap());restore(S.undo.pop())}break
    case 'redo':if(S.redo.length){S.undo.push(snap());restore(S.redo.pop())}break
    case 'validate':validate();break
    case 'play':play();break
    case 'run3d':runIn3D();break
    case 'close':api.close();break
   }
   return
  }
  if('save' in d){save(d.save);menu.style.display='none';return}
  if('tab' in d){setTab(d.tab);return}
  if('tool' in d){setTool(d.tool);return}
  if('z' in d){
   const W=els.map.clientWidth,H=els.map.clientHeight
   if(d.z==='in')zoomAt(W/2,H/2,1.4);else if(d.z==='out')zoomAt(W/2,H/2,1/1.4);else if(d.z==='fit')fit();else els.layers.hidden=!els.layers.hidden
   return
  }
  if('ncap' in d){loadNcap(d.ncap);return}
  if('cell' in d){const sc=ncapScenario(S.model.meta.ncap.id);loadNcap(sc.id,sc.grid()[+d.cell]);return}
  if('example' in d){loadModel(examples[+d.example].build());return}
  if('add' in d){setTool('add:'+d.add);return}
  if('selEnt' in d){S.sel={kind:'entity',id:d.selEnt};renderPanels();draw();return}
  if('selEvent' in d){S.sel={kind:'event',id:d.selEvent};renderPanels();drawTimeline();return}
  if('selRoad' in d){S.sel={kind:'road',id:d.selRoad,sec:0};const net=netOf(),r=net.byId.get(String(d.selRoad));if(r){const p=net.pose(r,r.length/2);S.view.x=p.x;S.view.z=p.z}renderPanels();draw();return}
  if('desel' in d){S.sel=null;renderPanels();draw();return}
  if('snap' in d){const e=entByName(S.sel.id);snapToLane(e);return}
  if('toworld' in d){const e=entByName(S.sel.id),p=poseOfEntity(e);if(p)edit(()=>{const w=toOd(netOf().origin,p);e.start={world:{x:+w.x.toFixed(3),y:+w.y.toFixed(3),h:+w.h.toFixed(4)}}});return}
  if('dup' in d){const e=entByName(S.sel.id);edit(()=>{const c=JSON.parse(JSON.stringify(e));c.name=uniqueName(e.name);const p=poseOfEntity(e);const w=toOd(netOf().origin,{x:p.x+3,z:p.z+3,h:p.h});c.start={world:{x:+w.x.toFixed(3),y:+w.y.toFixed(3),h:+w.h.toFixed(4)}};S.model.entities.push(c);S.sel={kind:'entity',id:c.name}});return}
  if('delEnt' in d){const n=S.sel.id;edit(()=>{S.model.entities=S.model.entities.filter(e=>e.name!==n);for(const a of S.model.acts)a.events=a.events.filter(v=>v.entity!==n);S.sel=null});return}
  if('addEvent' in d){addEvent(d.addEvent);return}
  if('newAct' in d){addEvent(S.model.ego.name);return}
  if('evDel' in d){edit(()=>{for(const a of S.model.acts)a.events=a.events.filter(v=>v.name!==d.evDel);S.sel=null});return}
  if('condAdd' in d){edit(()=>{const ev=findEvent(d.condAdd);const l=ev.trigger.all??ev.trigger.any;l.push(defaultCond('time'))});return}
  if('condDel' in d){const [n,i]=d.condDel.split('|');edit(()=>{const ev=findEvent(n);const l=ev.trigger.all??ev.trigger.any;l.splice(+i,1);if(!l.length)l.push(defaultCond('time'))});return}
  if('trigMode' in d){edit(()=>{const ev=findEvent(d.trigMode);if(ev.trigger.all)ev.trigger={any:ev.trigger.all};else ev.trigger={all:ev.trigger.any}});return}
  if('critDel' in d){edit(()=>S.model.criteria.splice(+d.critDel,1));return}
  if('critAdd' in d){const ty=root.querySelector('[data-crit-type]').value;edit(()=>{const c={type:ty,label:ty};if(ty==='minTTC')c.min=1.5;if(ty==='impactSpeed')c.max=0;if(ty==='speedReduction')c.min=0;if(ty==='minDistance')c.min=1;if(ty==='speedLimit')c.limit=50;if(ty==='laneDeparture')c.max=0;if(ty==='reached'){c.position={world:{x:0,y:0,h:0}};c.tolerance=3};S.model.criteria.push(c)});return}
  if('copy' in d){ensureEditable();changed();return}
  if('newmap' in d){newScenario(true);return}
  if('ring' in d){edit(()=>{S.model.map={kind:'ring'};S.srcVer++;S.netCache=null});fit();return}
  if('roadDone' in d){finishRoad();return}
  if('roadUndo' in d){S.draw.pts.pop();previewFit();draw();return}
  if('juncDone' in d){makeJunction();return}
  if('juncClear' in d){S.junc=[];renderPanels();draw();return}
  if('roadDel' in d){deleteRoad(S.sel.id);return}
  if('sec' in d&&S.sel?.kind==='road'){S.sel.sec=+d.sec;renderPanels();return}
  if('laneAdd' in d)return laneAdd(d.laneAdd)
  if('laneDel' in d)return laneDel()
  if('split' in d)return splitSection()
  if('reverse' in d)return toast('Flip direction is not available: build the road from the other end')
  if('playToggle' in d){play();return}
  if('restart' in d){S.t=0;S.playing=false;renderCtl();drawTimeline();draw();return}
  if('srcGen' in d){genSource();renderSource();return}
  if('srcCheck' in d){checkSource();return}
  if('srcApply' in d){
   const text=els.src.querySelector('[data-srctext]').value
   try{applyText(S.srcKind,text);S.srcMsg={ok:true,text:'Applied'};genSource();S.srcMsg={ok:true,text:'Applied'}}catch(e){S.srcMsg={ok:false,text:e.message}}
   renderSource();return
  }
  if('srcSave' in d){const text=els.src.querySelector('[data-srctext]').value;download(stem()+{xodr:'.xodr',osc1:'.xosc',osc2:'.osc',json:'.json'}[S.srcKind],text);return}
 })
 function addEvent(name){
  edit(()=>{
   let act=S.model.acts[0];if(!act){act={name:'Act 1',events:[]};S.model.acts.push(act)}
   const all=S.model.acts.flatMap(a=>a.events.map(e=>e.name));let n=name+' event',i=2;while(all.includes(n))n=name+' event '+i++
   act.events.push({name:n,entity:name,trigger:{all:[{type:'time',value:1,rule:'greaterOrEqual'}]},action:{type:'speed',target:5,profile:'linear',rate:2},delay:0})
   S.sel={kind:'event',id:n}
  })
 }
 function laneAdd(side){
  ensureEditable()
  const road=mapSource().roads.find(r=>String(r.id)===String(S.sel.id)),sec=road.sections[clamp(S.sel.sec??0,0,road.sections.length-1)]
  edit(()=>{
   const same=sec.lanes.filter(l=>side==='left'?l.id>0:l.id<0)
   const id=side==='left'?max(0,...same.map(l=>l.id))+1:min(0,...same.map(l=>l.id))-1
   const ref=same.slice().sort((a,b)=>abs(b.id)-abs(a.id))[0]
   sec.lanes.push({id,type:'driving',width:[{sOffset:0,a:3.5,b:0,c:0,d:0}],marks:[{sOffset:0,type:'solid',color:'standard',weight:'standard',width:.12}],link:{predecessor:id,successor:id}})
   if(ref?.marks?.length)ref.marks=[{...ref.marks[0],type:'broken'}]
   sec.lanes.sort((a,b)=>b.id-a.id);S.srcVer++;S.netCache=null
  })
 }
 function laneDel(){
  ensureEditable()
  const road=mapSource().roads.find(r=>String(r.id)===String(S.sel.id)),sec=road.sections[clamp(S.sel.sec??0,0,road.sections.length-1)]
  const outer=sec.lanes.filter(l=>l.id!==0).sort((a,b)=>abs(b.id)-abs(a.id))[0];if(!outer)return
  edit(()=>{sec.lanes=sec.lanes.filter(l=>l!==outer);S.srcVer++;S.netCache=null})
 }
 function splitSection(){
  ensureEditable()
  const road=mapSource().roads.find(r=>String(r.id)===String(S.sel.id)),k=clamp(S.sel.sec??0,0,road.sections.length-1),sec=road.sections[k]
  const end=road.sections[k+1]?.s??road.length,at=(sec.s+end)/2
  edit(()=>{road.sections.splice(k+1,0,{s:+at.toFixed(3),lanes:JSON.parse(JSON.stringify(sec.lanes))});S.srcVer++;S.netCache=null})
 }
 root.addEventListener('change',onInput)
 root.addEventListener('change',e=>{
  const t=e.target
  if(t.dataset.grp!==undefined){S.group=t.value;renderPanels()}
  else if(t.dataset.speed!==undefined){S.speed=+t.value}
  else if(t.dataset.srckind!==undefined){S.srcKind=t.value;genSource();renderSource()}
  else if(t.dataset.p?.startsWith('$')){
   const k=t.dataset.p.slice(1)
   if(k.startsWith('ncap.')){const id=S.model.meta.ncap.id,p={...S.model.meta.ncap.params,[k.slice(5)]:t.dataset.t==='kmh'?+t.value:isNaN(+t.value)?t.value:+t.value};loadNcap(id,p)}
   else{S[k]=t.dataset.t==='b'?t.checked:isNaN(+t.value)||t.tagName==='SELECT'&&isNaN(+t.value)?t.value:+t.value;if(S.draw)previewFit();draw()}
  }
 },true)
 root.addEventListener('input',e=>{
  const t=e.target
  if(t.dataset.filter!==undefined){S.filter=t.value;const pos=t.selectionStart;els.left.innerHTML=leftHtml();const f=els.left.querySelector('[data-filter]');f.focus();f.setSelectionRange(pos,pos)}
  else if(t.dataset.srctext!==undefined)S.srcText=t.value
 })
 // the generic change handler must not treat "$..." fields as model paths
 root.removeEventListener('change',onInput)
 root.addEventListener('change',e=>{if(e.target.dataset.p&&!e.target.dataset.p.startsWith('$'))onInput(e)})
 els.file.addEventListener('change',()=>{const f=els.file.files[0];if(f)openFile(f);els.file.value=''})
 els.tl.parentElement.addEventListener('wheel',e=>e.preventDefault(),{passive:false})
 function setTab(t){
  S.tab=t
  for(const b of root.querySelectorAll('[data-tab]'))b.classList.toggle('on',b.dataset.tab===t)
  els.src.hidden=t!=='source'
  if(t==='source'){genSource();renderSource()}
  if(t==='scenario')S.sel=null
  renderPanels();draw()
 }
 function layersUI(){
  els.layers.innerHTML=Object.keys(S.layers).map(k=>'<label><input type="checkbox" data-layer="'+k+'"'+(S.layers[k]?' checked':'')+'>'+k+'</label>').join('')
  els.layers.addEventListener('change',e=>{const k=e.target.dataset.layer;if(k){S.layers[k]=e.target.checked?1:0;draw()}})
 }
 function runIn3D(){
  const errs=validateModel(S.model)
  if(errs.length){toast(errs[0]);return}
  const map=isRing()?{kind:'ring'}:{kind:'custom',source:mapSource()}
  try{run(JSON.parse(JSON.stringify(S.model)),{map})}catch(e){toast('Cannot start: '+e.message)}
 }
 // ----------------------------------------------------------------- keyboard
 root.addEventListener('keydown',e=>{
  const typing=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
  if(e.key==='Escape'){
   if(S.draw?.pts?.length||S.junc.length){S.draw&&(S.draw.pts=[]);S.junc=[];renderPanels();draw()}
   else if(S.tool!=='select')setTool('select')
   else if(!typing)api.close()
   e.stopPropagation();return
  }
  if(typing)return
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(S.undo.length){S.redo.push(snap());restore(S.undo.pop())};return}
  if((e.ctrlKey||e.metaKey)&&(e.key.toLowerCase()==='y'||e.key.toLowerCase()==='z'&&e.shiftKey)){e.preventDefault();if(S.redo.length){S.undo.push(snap());restore(S.redo.pop())};return}
  if(e.key==='Enter'){if(S.tool==='road')finishRoad();else if(S.tool==='traj')finishTraj();else if(S.tool==='junction')makeJunction();return}
  if(e.key==='Delete'||e.key==='Backspace'){
   if(S.sel?.kind==='entity'&&S.sel.id!==S.model.ego.name){const n=S.sel.id;edit(()=>{S.model.entities=S.model.entities.filter(x=>x.name!==n);for(const a of S.model.acts)a.events=a.events.filter(v=>v.entity!==n);S.sel=null})}
   else if(S.sel?.kind==='event'){const n=S.sel.id;edit(()=>{for(const a of S.model.acts)a.events=a.events.filter(v=>v.name!==n);S.sel=null})}
   else if(S.sel?.kind==='road')deleteRoad(S.sel.id)
   return
  }
  const W=els.map.clientWidth,H=els.map.clientHeight
  if(e.key===' '){e.preventDefault();play();return}
  if(e.key==='+'||e.key==='=')zoomAt(W/2,H/2,1.25)
  else if(e.key==='-')zoomAt(W/2,H/2,.8)
  else if(e.key.toLowerCase()==='f')fit()
  else if(e.key==='1')setTool('select');else if(e.key==='2')setTool('road');else if(e.key==='3')setTool('junction');else if(e.key==='4')setTool('traj')
  else if(e.key.startsWith('Arrow')){const k=60/S.view.s;if(e.key==='ArrowLeft')S.view.x-=k;if(e.key==='ArrowRight')S.view.x+=k;if(e.key==='ArrowUp')S.view.z-=k;if(e.key==='ArrowDown')S.view.z+=k;draw();e.preventDefault()}
 })
 new ResizeObserver(()=>{if(!root.hidden){draw();drawTimeline()}}).observe(root)
 // ----------------------------------------------------------------- public
 const api={
  element:root,
  open(model=null){
   if(!root.parentElement)document.body.append(root)
   root.hidden=false;pause?.(true)
   if(!S.model){
    const sim=getSim?.()
    const m=model??buildNcap('CCRs',ncapScenario('CCRs').defaults)
    S.model=m;S.srcVer++
    layersUI();renderTools()
   }else if(model){S.model=model;S.srcVer++;S.netCache=null}
   renderPanels();recompute();render();fit();root.focus()
   // fit again once the layout has its size
   requestAnimationFrame(()=>{fit();drawTimeline()})
  },
  close(){root.hidden=true;S.playing=false;pause?.(false);close?.()},
  get model(){return S.model},
  load(model){S.model=model;S.srcVer++;S.netCache=null;S.sel=null;recompute();renderPanels();render();fit()},
  loadText(kind,text){applyText(kind,text)},
  state:S,paint(){paint()}
 }
 return api
}
