// Browser-reported controls only. Never open devices or send actuator commands.
const {abs,min,max}=Math
const bounded=v=>min(1,max(0,v))
const finite=v=>Number.isFinite(v)&&v>=-1.0001&&v<=1.0001
const labels={axis:'Axis',button:'Button'}
export const steps=[
 ['Center & release','Center the wheel. Release both pedals. Touch a control on each device so the browser can see it.'],
 ['Full left','Hold the wheel at the left end of your preferred driving range. Leave the pedals released.'],
 ['Full right','Turn to the opposite end of the range. Hold it there while saving.'],
 ['Full throttle','Recenter the wheel. Press only the accelerator to the maximum you want to use.'],
 ['Full brake','Release the accelerator. Press only the brake to your preferred full braking force.'],
 ['Check response','Move each control and check the gauges. Center and release everything before driving.']
]
export const tuning={steerDead:.025,pedalDead:.035,exponent:1,rotation:900}
export function readDevices(source=globalThis.navigator){
 if(typeof source?.getGamepads!=='function')return {pads:[],issue:'Gamepad API unavailable. Use a supported browser on localhost.'}
 try{return {pads:Array.from(source.getGamepads()).filter(p=>p&&p.connected!==false),issue:''}}
 catch{return {pads:[],issue:'Controller access blocked by the browser. Check site permissions and open the simulator directly.'}}
}
export const gamepads=source=>readDevices(source).pads
function key(p){
 return JSON.stringify([p.id,p.mapping??'',p.axes.length,p.buttons.length])
}
function channel(device,type,index){
 return JSON.stringify([device,type,index])
}
export function sample(pads){
 const devices=[],channels=new Map(),duplicate=new Set()
 const ids=new Set()
 for(const p of pads){
  if(!p||p.connected===false)continue
  const device=key(p)
  if(ids.has(device)){duplicate.add(device);continue}
  ids.add(device)
  devices.push({key:device,name:p.id||'Controller',slot:p.index,axes:p.axes.length,buttons:p.buttons.length})
  for(const [type,inputs] of [['axis',p.axes],['button',p.buttons]]){
   for(let i=0;i<inputs.length;i++){
    const value=type==='axis'?inputs[i]:inputs[i]?.value
    if(!finite(value))continue
    const code=channel(device,type,i)
    channels.set(code,{device,type,index:i,value,code,label:'D'+(p.index+1)+' · '+labels[type]+' '+i})
   }
  }
 }
 for(const [code,c] of channels)if(duplicate.has(c.device))channels.delete(code)
 return {devices,channels,duplicate}
}
const different=(a,b)=>a?.device!==b?.device||a?.type!==b?.type||a?.index!==b?.index
export function changes(start,now){
 return [...now.channels.values()].flatMap(c=>{
  const rest=start?.channels.get(c.code)?.value
  return finite(rest)?[{...c,rest,delta:c.value-rest}]:[]
 }).sort((a,b)=>abs(b.delta)-abs(a.delta))
}
function detect(start,now,preferred,steering,exclude=null){
 const options=changes(start,now).filter(c=>(!steering||c.type==='axis')&&different(c,exclude))
 const choice=preferred?options.find(c=>c.code===preferred):options[0]
 if(!choice||abs(choice.delta)<.16)throw Error('Hold the control farther from its rest position, or check the selected channel.')
 if(!preferred&&options[1]&&abs(options[1].delta)>.18&&abs(options[1].delta)>.69*abs(choice.delta))
  throw Error('More than one control moved. Choose the channel below.')
 return {device:choice.device,type:choice.type,index:choice.index,rest:choice.rest,end:choice.value}
}
export function captureStep(draft,now,choice=''){
 const index=draft.step||0
 if(index===0){
  if(!now.devices.length||!now.channels.size)throw Error('No unique controls are available. Check the device list.')
  return {step:1,start:now}
 }
 const {start,left,right,throttle,brake}=draft
 if(start.devices.some(d=>!now.devices.some(c=>c.key===d.key)||now.duplicate.has(d.key)))
  throw Error('The devices changed. Restart calibration with the intended devices connected.')
 if(index===1)return {...draft,step:2,left:detect(start,now,choice,true)}
 if(index===2){
  const right=detect(start,now,channel(left.device,left.type,left.index),true)
  if((right.end-left.rest)*(left.end-left.rest)>=0)throw Error('Turn the wheel to the other side of center.')
  return {...draft,step:3,right}
 }
 if(index===3)return {...draft,step:4,throttle:detect(start,now,choice,false,left)}
 if(index===4){
  const brake=detect(start,now,choice,false,left)
  const profile={version:1,wheel:{...left,right:right.end},throttle,brake,...tuning}
  if(!valid(profile))throw Error('Both pedals moved the same control in the same direction. Repeat the pedal steps.')
  return {...draft,step:5,brake,profile}
 }
 return draft
}
export function valid(profile){
 if(!profile||profile.version!==1)return false
 const {wheel,throttle,brake,steerDead,pedalDead,exponent}=profile
 for(const c of [wheel,throttle,brake]){
  if(!c||!['axis','button'].includes(c.type)||!Number.isInteger(c.index)||c.index<0||c.index>255||
   typeof c.device!=='string'||!c.device||c.device.length>2048||!finite(c.rest)||!finite(c.end)||abs(c.rest-c.end)<.16)return false
 }
 return Number.isFinite(profile.rotation)&&profile.rotation>=180&&profile.rotation<=2520&&wheel.type==='axis'&&finite(wheel.right)&&abs(wheel.right-wheel.rest)>=.16&&
  (wheel.end-wheel.rest)*(wheel.right-wheel.rest)<0&&different(wheel,throttle)&&different(wheel,brake)&&
  (different(throttle,brake)||(throttle.rest===brake.rest&&(throttle.end-throttle.rest)*(brake.end-brake.rest)<0))&&
  [steerDead,pedalDead].every(v=>Number.isFinite(v)&&v>=0&&v<=.25)&&Number.isFinite(exponent)&&exponent>=.6&&exponent<=2
}
const raw=(snapshot,c)=>snapshot.channels.get(channel(c.device,c.type,c.index))?.value
export function normalized(profile,now){
 if(!valid(profile))return null
 const {wheel,throttle,brake,steerDead,pedalDead,exponent}=profile
 const x=raw(now,wheel),t=raw(now,throttle),b=raw(now,brake)
 if(![x,t,b].every(finite))return null
 const level=(u,rest,end,dead)=>bounded(((u-rest)/(end-rest)-dead)/(1-dead))
 const turn=level(x,wheel.rest,wheel.right,steerDead)-level(x,wheel.rest,wheel.end,steerDead)
 return {steer:Math.sign(turn)*abs(turn)**exponent,throttle:level(t,throttle.rest,throttle.end,pedalDead),brake:level(b,brake.rest,brake.end,pedalDead)}
}
export function handwheel(profile,now){
 const c=profile.wheel,x=raw(now,c)
 if(!finite(x))return 0
 const position=bounded((x-c.rest)/(c.right-c.rest))-bounded((x-c.rest)/(c.end-c.rest))
 return profile.rotation*.5*position
}
export function neutral(q){return !!q&&abs(q.steer)<=.04&&q.throttle<=.012&&q.brake<=.012}
export function released(profile,now,output=normalized(profile,now)){
 if(!neutral(output))return false
 // Do not let a wide dead zone or response curve hide a held pedal.
 const {wheel,throttle,brake}=profile
 const x=raw(now,wheel)-wheel.rest
 const width=Math.abs((wheel.end-wheel.rest)*x>0?wheel.end-wheel.rest:wheel.right-wheel.rest)
 const low=c=>abs((raw(now,c)-c.rest)/(c.end-c.rest))<=.04
 return abs(x)/width<=.05&&low(throttle)&&low(brake)
}
export function interlock(){
 let active=false,rest=null
 const reset=()=>{active=false;rest=null}
 return {reset,step(q,now,focused=true,centered=neutral(q)){
  if(!q||!focused)reset()
  else if(!active){
   if(centered&&neutral(q)){
    rest??=now
    if(now-rest>=300)active=true
   }else rest=null
  }
  if(active)return {...q,state:'ready'}
  return {steer:0,throttle:0,brake:1,state:!focused?'focus':!q?'missing':'neutral'}
 }}
}
const storageKey='taniwheel/v1'
export function restoreProfile(){
 try{
  const p=JSON.parse(localStorage.getItem(storageKey))
  return valid(p)?p:null
 }catch{return null}
}
export function saveProfile(p){
 if(!valid(p))return false
 try{localStorage.setItem(storageKey,JSON.stringify(p));return true}catch{return false}
}

