import {sample,readDevices,captureStep,changes,steps,normalized,released} from './wheel.js'

const gauges=['steer','throttle','brake']
const names=['Steering','Throttle','Brake']
export function wheelPanel(host,existing,accept,back){
 const $=id=>host.querySelector('#'+id)
 host.innerHTML='<div id="wheelSetup"><div id="wheelDevices"></div><div id="wheelSteps"></div><strong id="wheelTitle"></strong><p id="wheelHelp"></p>'+
 '<div id="wheelValues"></div><div id="wheelChoice"><label>Input channel<select id="wheelChannel"></select></label></div>'+
 '<div id="wheelWarning" role="status"></div><button id="wheelAccept" class="primary"></button>'+
 '<div class="split"><button id="wheelBack">Back</button><button id="wheelRestart">Recalibrate</button></div>'+
 '<div id="wheelTuning"></div><details id="wheelRaw"><summary>Live input channels</summary><div></div></details>'+
 '<p>Works with devices visible to this browser. Check both pedals after any change of drivers or devices. Lock to lock sets cockpit rotation. Profiles stay local. No force feedback or device settings are changed.</p></div>'
 let trail=[existing?{step:5,profile:structuredClone(existing)}:{step:0}],last='',frame=0,lastPaint=-Infinity
 const now=()=>{
  const {pads,issue}=readDevices()
  return {...sample(pads),issue}
 }
 const choose=()=>$('wheelChannel').value
 const message=s=>{$('wheelWarning').textContent=s}
 const controls=()=>{
  const current=trail.at(-1),i=current.step,final=i===5
  host.parentElement.scrollTop=0;message('')
  $('wheelSteps').innerHTML=steps.map((_,j)=>'<i class="'+(j<=i?'lit':'')+'"></i>').join('')
  $('wheelTitle').textContent=(i<5?(i+1)+' / 5   ·   ':'')+steps[i][0]
  $('wheelHelp').textContent=steps[i][1]
  $('wheelRestart').hidden=i===0
  $('wheelRestart').textContent=final?'Recalibrate':'Start over'
  $('wheelAccept').textContent=final?'Save & use wheel':['Save rest position','Save left','Save right','Save throttle','Save brake'][i]
  $('wheelTuning').replaceChildren();$('wheelChannel').replaceChildren(new Option('Automatic',''))
  $('wheelChoice').hidden=![1,3,4].includes(i)
  if(!$('wheelChoice').hidden)for(const c of current.start.channels.values()){
   if(i===1&&c.type!=='axis')continue
   $('wheelChannel').add(new Option(c.label,c.code))
  }
  $('wheelValues').innerHTML=Array.from({length:final?3:1},(_,i)=>
   '<div class="wg"><span></span><strong></strong><div><i></i></div></div>').join('')
  if(final){
   for(const [key,name,lo,hi,step,k,suffix] of [
    ['steerDead','Center dead zone',0,.2,.005,100,'%'],
    ['pedalDead','Pedal dead zone',0,.2,.005,100,'%'],
    ['exponent','Steering response',.6,2,.05,1,''],
    ['rotation','Lock to lock',180,2520,10,1,'°']]){
    const label=document.createElement('label')
    label.className='field'
    label.innerHTML='<span>'+name+'</span><input type="range"><output></output>'
    const input=label.children[1],out=label.children[2]
    Object.assign(input,{min:lo,max:hi,step,value:current.profile[key]})
    input.oninput=()=>{
     current.profile[key]=Number(input.value)
     out.textContent=String(+(Number(input.value)*k).toFixed(2))+suffix
    }
    input.oninput();$('wheelTuning').append(label)
   }
  }
  paint()
 }
 function paint(){
  const q=now(),current=trail.at(-1)
  const {step:i,profile}=current
  const lines=q.devices.map(d=>'D'+(d.slot+1)+'   '+d.name+'   ·   '+d.axes+' axes / '+d.buttons+' buttons')
  const ids=q.issue||lines.join('\n')||'No controller visible. Press a button with this tab in focus.'
  if(last!==ids){last=ids;$('wheelDevices').textContent=ids}
  const out=profile?normalized(profile,q):null
  const opts=current.start?changes(current.start,q):[...q.channels.values()]
  const gaugesUI=$('wheelValues').children
  const update=(idx,name,fraction,bipolar,label)=>{
   const row=gaugesUI[idx],start=bipolar?.5:0
   row.children[0].textContent=name
   row.children[1].textContent=label
   row.children[2].classList.toggle('center',bipolar)
   const bar=row.children[2].firstChild
   const amount=fraction*(bipolar?.5:1)
   bar.style.width=Math.min(100,Math.abs(amount)*100)+'%'
   bar.style.left=(start+Math.min(0,amount))*100+'%'
  }
  if(profile){
   const ready=released(profile,q,out)
   for(let j=0;j<3;j++){
    const c=j===0?profile.wheel:profile[gauges[j]]
    const d=q.devices.find(d=>d.key===c.device)
    const value=out?.[gauges[j]]??0
    const name=names[j]+(d?'    ·    D'+(d.slot+1)+' '+(c.type==='axis'?'Axis ':'Button ')+c.index:'')
    update(j,name,value,j===0,out?Math.round(value*100)+'%':'Offline')
   }
   $('wheelAccept').disabled=!ready
   message(!out?'Connect the calibrated devices.':!ready?'Center and release to enable.':'Ready to drive')
  }else{
   const source=i===2?opts.find(c=>c.device===current.left.device&&c.index===current.left.index&&c.type==='axis'):
    choose()?q.channels.get(choose()):opts.find(c=>(i!==1||c.type==='axis')&&!(i>=3&&c.device===current.left?.device&&c.type==='axis'&&c.index===current.left.index))
   update(0,source?.label||'Waiting for input',source?.value??0,true,source?source.value.toFixed(3):'—')
   $('wheelAccept').disabled=!q.channels.size||!!q.duplicate.size
   if(q.duplicate.size)message('Identical controllers are ambiguous. Leave one of each model connected.')
   else if($('wheelWarning').textContent.startsWith('Identical controllers'))message('')
  }
  if($('wheelRaw').open){
   $('wheelRaw').lastChild.textContent=[...q.channels.values()].map(c=>c.label+'     '+c.value.toFixed(3)).join('\n')||'No inputs'
  }
 }
 $('wheelAccept').onclick=()=>{
  const current=trail.at(-1)
  if(current.profile){
   if(released(current.profile,now()))accept(current.profile)
   else paint()
   return
  }
  try{trail.push(captureStep(current,now(),choose()));controls()}catch(e){message(e.message)}
 }
 $('wheelRestart').onclick=()=>{trail=[{step:0}];controls()}
 $('wheelBack').onclick=()=>{
  if(trail.length===1)return back()
  trail.pop();controls()
 }
 function tick(t){
  if(t-lastPaint>40){paint();lastPaint=t}
  frame=requestAnimationFrame(tick)
 }
 controls()
 frame=requestAnimationFrame(tick)
 return ()=>cancelAnimationFrame(frame)
}

