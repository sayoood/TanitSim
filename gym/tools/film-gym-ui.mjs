// Records the real controls of gym.html during a real training in the browser: transparent pictures of the panels and the policy of each moment.
//   node gym/tools/film-gym-ui.mjs <out folder> [--secs=150] [--every=2.5] [--goal=0]
import {createRequire} from 'node:module'
import {serve} from '../../server.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
const [,,out]=process.argv,arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const need=createRequire(path.join(process.env.TANI_MODULES??process.cwd(),'x.js')),{chromium}=need('playwright-core');mkdirSync(out,{recursive:true})
const server=serve(0);await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1.6});await page.goto('http://127.0.0.1:'+server.address().port+'/gym.html?robots=64&quality=low');await page.waitForFunction(()=>globalThis.gym?.ready,null,{timeout:180000})
 await page.addStyleTag({content:'#hall{visibility:hidden}html,body{background:transparent!important}#fps,#hallInfo,header .end{visibility:hidden}.glass{backdrop-filter:none!important}'})
 const list=[],goal=+arg('goal',0);let n=0
 const snap=async(kind,extra={})=>{const f='ui-'+String(n++).padStart(3,'0');writeFileSync(path.join(out,f+'.png'),await page.screenshot({omitBackground:true}));list.push({f,kind,...extra})}
 const place=q=>page.evaluate(q=>{const e=typeof q==='number'?document.querySelectorAll('#goals button')[q]:document.querySelector(q),r=e.getBoundingClientRect();return [(r.x+r.width*.62)*1.6,(r.y+r.height*.6)*1.6]},q)
 await page.evaluate(()=>gym.choose(0));await snap('idle')
 for(const g of [1,2,3,4,goal]){const at=await place(g);await page.evaluate(g=>gym.choose(g),g);await page.waitForTimeout(250);await snap('goal',{goal:g,at})}
 const at=await place('#go');await page.click('#go');await page.waitForFunction(()=>gym.S.log.length>0,null,{timeout:60000});await snap('start',{at})
 const t0=Date.now(),secs=+arg('secs',150),every=+arg('every',2.5)
 for(let t=every;t<=secs;t+=every){
  await page.waitForTimeout(Math.max(0,t0+t*1000-Date.now()));const q=await page.evaluate(async()=>{const {writePolicy}=await import('/src/gym-core.js'),s=gym.S,l=s.log.at(-1),b=new Uint8Array(writePolicy(s.policy));let r='';for(let i=0;i<b.length;i+=32768)r+=String.fromCharCode(...b.subarray(i,i+32768));return {log:l,now:{speed:s.speed,bytes:s.last.bytes,steps:s.last.steps,seconds:s.last.seconds,learn:s.info.robots},b:btoa(r)}})
  await snap('train',{log:q.log,now:q.now});writeFileSync(path.join(out,list.at(-1).f+'.bin'),Buffer.from(q.b,'base64'))
  if(n%8===0)console.log(JSON.stringify(q.log))
 }
 console.log(JSON.stringify(list.at(-1).log),await page.evaluate(()=>document.getElementById('kSpeed').textContent+' '+document.getElementById('kMem').textContent));writeFileSync(path.join(out,'ui.json'),JSON.stringify(list))
}finally{await browser.close();server.close()}
