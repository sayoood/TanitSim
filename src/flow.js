// The only clock is the completed 60 Hz simulation tick. No callbacks,
// wall-clock measurements or mutable scene references escape the source.
import {rewardMonitor} from './tanitrl.js'
import {navigation} from './sim.js'
import {egoSize} from './catalog.js'
export const rates=[1,2,3,4,5,6,10,12,15,20,30,60]
const round=n=>Math.round(n*1e5)/1e5
export const modules={
 core:['Simulation','clock',[],'state','A new sample after every physics step.'],
 motion:['Ego motion','source',['state'],'motion','Speed, acceleration, steering, yaw and driver inputs.'],
 actors:['Nearby actors','source',['state'],'actors','People and vehicles within 45 m in ego coordinates.'],
 nav:['Navigation','source',['state'],'route','Next manoeuvre, distance and speed limit.'],
 weather:['Environment','source',['state'],'weather','Lighting, precipitation, wind and season.'],
 rig:['Camera schedule','source',['state'],'frames','Names of cameras acquired at this tick during recording or model dispatch.'],
 reward:['TanitRL reward','source',['state'],'reward','Dense reward and cumulative return, sampled from the live driver. Episode bonuses are excluded.'],
 bays:['Parking target','source',['state'],'parking','Bay alignment, clearance and completion in Tanit Garage.'],
 gap:['Following gap','compute',['motion','actors'],'gap','Lead actor in a 3.2 m corridor. Approximate bumper gap and closing time.'],
 error:['Speed error','compute',['motion','route'],'speed','Signed difference from the current limit in km/h.'],
 smooth:['Low-pass filter','compute',['speed'],'speed','Exponential smoothing. Set the weight of the newest value.'],
 plot:['Time series','view',['any'],null,'Plot a numeric field on the driving display.'],
 radar:['Actor map','view',['actors'],null,'Top-down positions relative to the driver.'],
 info:['Value monitor','view',['any'],null,'Inspect values on the driving display.'],
 log:['Trace export','sink',['any'],null,'Log the sampled message and its source tick. Download the run in JSON.'],
 stop:['Stop condition','sink',['any'],null,'Hold the simulator when a numeric field reaches the configured bound.']
}
export const fields={reward:['total','reward','progress','pace','alignment','comfort','proximity','time','contact','red','departure'],motion:['kmh','vx','acc','steer','yaw','throttle','brake','contacts'],route:['distance','limit'],actors:['count'],gap:['meters','ttc','closing'],speed:['kmh'],weather:['hour','rain','wind','snow','clouds','fog'],parking:['distance','offset','angle','clearance','parked','level'],frames:['count']}
const presets={
 Road:[['core'],['motion',0],['actors',0],['gap',1,2],['plot',1],['radar',2],['log',3]],
 Speed:[['core'],['motion',0],['nav',0],['error',1,2],['smooth',3],['plot',4],['log',3]],
 Parking:[['core'],['motion',0],['bays',0],['actors',0],['plot',1],['info',2],['radar',3],['log',2]],
 TanitRL:[['core'],['reward',0],['motion',0],['actors',0],['plot',1],['info',1],['radar',3],['log',1]],
 Recording:[['core'],['rig',0],['weather',0],['motion',0],['log',1],['info',2],['plot',3]]
}
export const templates=Object.keys(presets)
export function makeNode(type,id,x,y){
 return {id,type,x,y,inputs:modules[type][2].map(()=>null),hz:type==='core'||type==='rig'?60:10,field:'',value:type==='smooth'?.25:30,op:'≥'}
}
export function template(name='Road'){
 const col=[],rows=[0,0,0,0,0]
 return {schema:'tani.graph/1',nodes:presets[name].map(([type,...inputs],i)=>{
  const depth=col[i]=i?1+Math.max(...inputs.map(k=>col[k])):0
  const n=makeNode(type,'n'+i,32+depth*224,54+rows[depth]++*143)
  n.inputs=inputs.map(k=>'n'+k)
  return n
 })}
}
export function accepts(type,port,from){
 const want=modules[type][2][port],out=modules[from][3]
 return !!out&&(want===out||want==='any'&&out!=='state')
}
export function fieldList(n,nodes){
 const from=nodes.find(x=>x.id===n.inputs[0])
 return from?fields[modules[from.type][3]]||[]:[]
}
export function compileFrame(raw){
 if(raw?.schema!=='tani.graph/1'||!Array.isArray(raw.nodes)||raw.nodes.length>28)throw Error('Use a TaniWorld graph with up to 28 nodes.')
 const ids=new Map(),order=[],active=new Set(),done=new Set()
 let views=0
 const nodes=raw.nodes.map(a=>{
  if(!a||typeof a.type!=='string'||!Object.hasOwn(modules,a.type)||typeof a.id!=='string'||!/^n\d{1,5}$/.test(a.id)||ids.has(a.id))throw Error('Invalid or duplicate module.')
  const [title,role,inputs]=modules[a.type]
  if(![a.x,a.y,a.value].every(v=>Number.isFinite(v)&&Math.abs(v)<100000)||!rates.includes(a.hz)||a.type==='core'&&a.hz!==60||a.type==='smooth'&&(a.value<=0||a.value>1))throw Error('Check settings for '+title+'.')
  if(!Array.isArray(a.inputs)||a.inputs.length!==inputs.length||!['≤','≥'].includes(a.op)||typeof a.field!=='string')throw Error('Invalid ports or settings for '+title+'.')
  if(role==='view'&&++views>4)throw Error('The driving display has room for four views.')
  const n={...makeNode(a.type,a.id,a.x,a.y),inputs:[...a.inputs],hz:a.hz,value:a.value,op:a.op,field:a.field}
  ids.set(a.id,n)
  return n
 })
 if(nodes.filter(n=>n.type==='core').length!==1)throw Error('Keep one simulation clock.')
 function visit(n){
  if(done.has(n.id))return
  if(active.has(n.id))throw Error('Remove the feedback loop before running.')
  active.add(n.id)
  for(const [i,id] of n.inputs.entries()){
   const from=ids.get(id),[title,,ports]=modules[n.type]
   if(!from||!accepts(n.type,i,from.type))throw Error('Connect '+ports[i]+' to '+title+'.')
   visit(from)
  }
  if(['plot','stop'].includes(n.type)){
   const list=fieldList(n,nodes)
   if(!n.field)n.field=list[0]
   if(!list.includes(n.field))throw Error('Select a numeric field for '+modules[n.type][0]+'.')
  }else n.field=''
  active.delete(n.id);done.add(n.id);order.push(n)
 }
 for(const n of nodes)visit(n)
 return {config:{schema:'tani.graph/1',nodes},order}
}
function nearby(s){
 const e=s.ego,c=Math.cos(e.h),b=Math.sin(e.h),items=[]
 for(const a of [...s.cars,...s.people,...(s.objects||[])]){
  if(e.parking&&a.level!==e.parking.level-1)continue
  const x=a.x-e.x,z=a.z-e.z
  if(x*x+z*z>2025)continue
  items.push({id:a.trackId??a.id,kind:a.kind,right:round(x*c+z*b),ahead:round(x*b-z*c),forward:round((a.v||0)*Math.cos((a.h||0)-e.h)),length:a.length??(a.kind==='person'?.7:4.6)})
 }
 return {count:items.length,items}
}
function emit(n,inputs,previous,s,w,images){
 const e=s.ego,[a,b]=inputs
 switch(n.type){
  case 'core':return {tick:s.tick}
  case 'actors':return nearby(s)
  case 'motion':return {kmh:round(e.v*3.6),vx:round(e.v),acc:round(e.acc),steer:round(e.steer),yaw:round(e.yaw),throttle:round(e.throttle),brake:round(e.braking),contacts:s.contacts,gear:e.gear,length:egoSize(e)[2]}
  case 'nav':{const v=navigation(e.s,e);return {distance:round(v.distance),limit:v.limit,command:v.command,text:v.text}}
  case 'weather':return {hour:w.hour,rain:w.rain,wind:w.wind,snow:w.snow,clouds:w.clouds,fog:w.fog,season:w.season}
  case 'rig':return {count:images.length,cameras:images}
  case 'bays':return e.parking?{...e.parking}:{status:'Outside Tanit Garage'}
  case 'gap':{
   let meters=null,closing=null,id=null
   for(const item of b.items){
    if(item.ahead<=0||Math.abs(item.right)>1.6)continue
    const d=Math.max(0,item.ahead-(item.length+a.length)/2)
    if(meters===null||d<meters){meters=round(d);closing=round(a.vx-item.forward);id=item.id}
   }
   return {id,meters,closing,ttc:closing>0?round(meters/closing):null}
  }
  case 'error':return {kmh:round(a.kmh-b.limit)}
  case 'smooth':return {kmh:round(previous?previous.kmh+(a.kmh-previous.kmh)*n.value:a.kmh)}
  default:return a
 }
}
export function createFlow(graph,origin,meta={},initial=null){
 const {config,order}=compileFrame(graph)
 const latest=new Map(),series=new Map(),trace=[]
 let bytes=0,last=origin,dropped=0
 const score=order.some(n=>n.type==='reward')?rewardMonitor():null
 if(score&&initial)score(initial)
 const views=order.filter(n=>modules[n.type][1]==='view')
 return {config,order,latest,series,views,origin,get tick(){return last},get dropped(){return dropped},get count(){return trace.length},
  sample(s,w,images=[]){
   if(s.tick!==last+1)throw Error('Clock discontinuity. Arm a new run.')
   last=s.tick
   const reward=score?.(s)
   let hold=''
   for(const n of order){
    if((last-origin)%(60/n.hz))continue
    const inputs=n.inputs.map(id=>latest.get(id))
    if(inputs.some(a=>!a))continue
    const data=n.type==='reward'?reward:emit(n,inputs.map(f=>f.data),latest.get(n.id)?.data,s,w,images)
    const sourceTicks=inputs.map(f=>f.tick)
    latest.set(n.id,{tick:last,data,sourceTicks})
    if(n.type==='plot'){
     const list=series.get(n.id)||[]
     list.push({tick:last,value:data[n.field]??null})
     if(list.length>180)list.shift()
     series.set(n.id,list)
    }
    if(n.type==='stop'){
     const v=data[n.field]
     if(Number.isFinite(v)&&(n.op==='≥'?v>=n.value:v<=n.value))hold=n.field+' '+n.op+' '+n.value
    }
    if(n.type==='log'){
     const item={id:n.id,tick:last,sourceTicks,data}
     bytes+=JSON.stringify(item).length*2
     if(bytes>8388608)dropped++
     else trace.push(item)
    }
   }
   return hold
  },
  export(){return {schema:'tani.trace/1',hz:60,origin,last,meta,config,dropped,trace:trace.slice()}}
 }
}
