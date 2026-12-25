// Smoke test of the sensor panel inside the real page (uses the page's own panel element and style.css).
import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writeFile} from 'node:fs/promises'
const out=process.argv[2]
const L=await launch({width:1280,height:1500});const {page}=L
await page.evaluate(POSE_JS)
await page.evaluate(()=>window.sensorPose({zone:0,ticks:60}))
const info=await page.evaluate(async()=>{
 const {sensorPanel,lidarCost}=await import('./src/sensor-panel.js'),{makeLidar}=await import('./src/lidar.js'),{makeSurround}=await import('./src/surround.js')
 const v=lab.view,clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
 const content=document.getElementById('panelContent'),panelEl=document.getElementById('panel')
 // the same helpers as main.js
 const panel=(title,html='')=>{panelEl.hidden=false;panelEl.querySelector('h2').textContent=title;content.innerHTML=html}
 const add=html=>content.insertAdjacentHTML('beforeend',html)
 const fields=(target,list,cb=()=>{})=>{
  for(const [key,label,min,max,step=1,unit='',type='range'] of list){
   const row=document.createElement('label');row.className='field'
   const output=type==='range'?'<output></output>':''
   row.innerHTML='<span>'+label+'</span><input type="'+type+'" min="'+min+'" max="'+max+'" step="'+step+'">'+output
   const input=row.querySelector('input');input.value=target[key]
   const update=()=>{target[key]=clamp(step===1?Math.round(Number(input.value)):Number(input.value),min,max);if(output)row.querySelector('output').textContent=target[key]+unit;cb(key)}
   if(output){input.oninput=update;row.querySelector('output').textContent=target[key]+unit}else input.onchange=()=>{update();input.value=target[key]}
   content.append(row)
  }
 }
 const select=(label,values,i,cb)=>{const row=document.createElement('label');row.className='field';row.innerHTML='<span>'+label+'</span><select></select>';const s=row.lastChild;values.forEach(t=>s.add(new Option(t,t)));s.selectedIndex=i;s.onchange=()=>cb(s.selectedIndex);content.append(row);return s}
 const on=(id,fn)=>{document.getElementById(id).onclick=fn}
 const lid=makeLidar(v),sv=makeSurround(v,{model:'q4'})
 const state={lidar:lid.defaults('q4').map(x=>({...x,mount:{...x.mount}})),index:0,cloud:{mode:'height',size:1,rMax:100},surround:{enabled:true}}
 let changes=0
 const ctx={panel,add,fields,select,on,lidar:lid,surround:sv,state,egoModel:()=>'q4',changed:()=>{changes++},preview:()=>{},toast:()=>{}}
 sensorPanel(ctx)
 // Exercise the controls: change the model and add a sensor.
 const before=content.querySelectorAll('select').length
 content.querySelectorAll('select')[1].selectedIndex=1;content.querySelectorAll('select')[1].onchange()
 document.getElementById('lidarAdd').click()
 return {fields:content.querySelectorAll('.field').length,selects:before,changes,lidars:state.lidar.length,summary:document.getElementById('lidarSummary')?.textContent?.slice(0,200),cost:lidarCost(state.lidar)}
})
console.log(JSON.stringify(info,null,1))
await page.evaluate(()=>{const p=document.getElementById('panel');p.style.maxHeight='none';p.style.height='auto'})
await page.screenshot({path:out})
await L.close()
