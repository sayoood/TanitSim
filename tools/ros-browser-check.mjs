// Drives the real page with ROS 2 switched on (Chrome, own profile folder, own server port) and prints the panel status.
//   node tools/ros-browser-check.mjs --seconds 40 [--port 4391] [--profile dir] [--lidar] [--mode lockstep|realtime] [--period 6] [--wall]
const {chromium}=await import(process.env.PLAYWRIGHT_URL??'playwright-core')
import {serve} from '../server.mjs'
const args=process.argv.slice(2),val=(k,d)=>{const i=args.indexOf('--'+k);return i<0?d:args[i+1]},flag=k=>args.includes('--'+k)
const port=Number(val('port',4391)),seconds=Number(val('seconds',40)),profile=val('profile','C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/ros113/chrome-profile')
const server=serve(port)
const context=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--headless=new'],viewport:{width:1280,height:720}})
const page=context.pages()[0]??await context.newPage()
const errors=[]
page.on('pageerror',e=>errors.push((e.stack||e.message).split('\n').slice(0,4).join(' | ')));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto('http://127.0.0.1:'+port+'/'+(flag('wall')?'?rosWall':''))
await page.waitForFunction(()=>window.ready===true,null,{timeout:120000})
await page.evaluate(()=>document.getElementById('settings').click())
await page.waitForSelector('#rosOpen',{timeout:60000})
await page.evaluate(()=>document.getElementById('rosOpen').click())
await page.waitForFunction(()=>document.querySelector('#panel h2')?.textContent==='ROS 2',null,{timeout:60000})
const choose=(label,index)=>page.evaluate(([label,index])=>{
 const row=[...document.querySelectorAll('#panelContent label.field')].find(l=>l.querySelector('span')?.textContent===label)
 const s=row.querySelector('select');s.selectedIndex=index;s.onchange()
},[label,index])
await choose('Mode',val('mode','lockstep')==='lockstep'?0:1)
await choose('Ticks per command',[1,2,3,6,10,30].indexOf(Number(val('period',6))))
if(flag('lidar'))await choose('Lidar',1)
await choose('ROS 2',1)
await page.waitForFunction(()=>/Connected/.test(document.getElementById('rosStatus')?.textContent??''),null,{timeout:60000})
await new Promise(r=>setTimeout(r,3000))
if(flag('record'))await page.evaluate(()=>document.getElementById('rosRec').click())
const t0=Date.now()
let last=''
while(Date.now()-t0<seconds*1000){
 await new Promise(r=>setTimeout(r,2000))
 const text=await page.evaluate(()=>document.getElementById('rosStatus')?.textContent??'')
 if(text!==last){console.log(((Date.now()-t0)/1000).toFixed(0)+' s  '+text);last=text}
}
if(flag('record')){
 const dl=page.waitForEvent('download',{timeout:60000})
 await page.evaluate(()=>document.getElementById('rosSave').click())
 try{const d=await dl;await d.saveAs(val('record','browser.mcap'));console.log('saved',val('record'))}catch(e){console.log('no download',e.message.split('\n')[0],JSON.stringify(errors.slice(0,6)))}
}
const info=await page.evaluate(()=>({fps:document.getElementById('fps')?.textContent,place:document.getElementById('place')?.textContent}))
console.log('page',JSON.stringify(info),'errors',JSON.stringify(errors.slice(0,5)))
await context.close();server.close()
process.exit(0)
