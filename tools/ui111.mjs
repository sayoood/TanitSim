// Drives the real page and takes screenshots of the 0.111 tools.
//   node tools/ui111.mjs --only=sensors,park --out=dir
import {open} from './lab111.mjs'
import path from 'node:path'
import {mkdir} from 'node:fs/promises'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,out=path.resolve(arg('out','.')),only=arg('only','').split(',').filter(Boolean)
await mkdir(out,{recursive:true})
const s=await open({tree:arg('tree','.'),width:+arg('w',1600),height:+arg('h',900),query:'?bench&vehicle=q4'}),{page}=s
const shot=n=>page.screenshot({path:path.join(out,'ui-'+n+'.png')}),wait=ms=>page.waitForTimeout(ms),click=q=>page.click(q)
const state=()=>page.evaluate(()=>({zone:lab.state.zone,v:+lab.state.ego.v.toFixed(2),m:+lab.state.meters.toFixed(1),contacts:lab.state.contacts,event:lab.state.lastEvent??'',tick:lab.state.tick,fps:document.querySelector('#fps').textContent,toast:document.querySelector('#toast').textContent,parking:lab.state.parking&&{done:lab.state.parking.done,leg:lab.state.parking.leg,pending:lab.state.parking.pending},site:lab.state.site&&{pilot:lab.state.site.pilot,park:lab.state.site.park&&{done:lab.state.site.park.done,leg:lab.state.site.park.leg,pending:lab.state.site.park.pending}}}))
const go=async name=>{await page.evaluate(n=>import('./src/sim.js').then(S=>{lab.reset(S.zones.findIndex(z=>z.name===n))}),name);await page.waitForFunction(()=>document.querySelector('#indexing').hidden,null,{timeout:90000});await wait(500)}
const text=t=>page.locator('#panelContent button',{hasText:t}).first().click()
const tests={
 async drive(){await page.keyboard.press('m');await page.evaluate(()=>lab.setMode(1));await wait(6000);console.log(await state());await shot('drive')},
 async menu(){await click('#location');await wait(300);await shot('menu');await page.keyboard.press('Escape')},
 async sensors(){await click('#sensors');await wait(2500);await page.selectOption('#cloudShow','On');await page.selectOption('#cloudCamera','On');await click('#close');await page.keyboard.press('2');await wait(5000);await shot('sensors');console.log(await state());await click('#sensors');await wait(400);await shot('sensors-panel');await page.selectOption('#cloudShow','Off');await page.selectOption('#cloudCamera','Off');await click('#close')},
 async park(){await go('Market Crossing');await page.keyboard.press('1');await click('#tasks');await wait(300);await shot('tasks');await text('Park in the next');for(let i=0;i<9;i++){await wait(5000);const q=await state();console.log(JSON.stringify(q));if(i===5)await shot('park-a');if(q.parking?.done)break}await shot('park-b')},
 async site(){await go('Little Germany');await page.evaluate(()=>lab.setMode(1));await wait(5000);console.log(await state());await shot('site');await click('#mini');await wait(500);await shot('atlas');await click('#atlasFit');await wait(400);await shot('atlas-fit');await click('#atlasClose')},
 async ncap(){await click('#tasks');await wait(300);await text('Start the scenario');await wait(1500);await page.waitForFunction(()=>document.querySelector('#indexing').hidden,null,{timeout:90000});await wait(4500);await shot('ncap');console.log(await state());console.log(await page.evaluate(()=>document.querySelector('#storyCard').innerText));await wait(3000);await shot('ncap-b')},
 async record(){for(const [z,secs] of [['Little China',6000],['Market Crossing',5000]]){await go(z);await page.evaluate(()=>lab.setMode(1));await click('#sensors');await wait(1500);await page.selectOption('#cloudRecord','On');await click('#close');await click('#record');await wait(secs)
  const q=await page.evaluate(async()=>{const run=await lab.stopRecording(),m=await import('./src/data.js'),{meta,files}=await m.unpack(run.blob),f=meta.frames.at(-1);window.clip=run.blob;return {size:run.blob.size,frames:meta.frames.length,files:Object.keys(files).length,site:meta.site?.name,parked:meta.parked.length,cars:f.cars.length,people:f.people.length,lights:f.lights?.length,body:f.ego.body?.y,lidar:meta.lidar?.length,clouds:meta.frames.filter(f=>f.lidar).length,box:f.cars[0]?.box,impacts:lab.state.contacts}});console.log(JSON.stringify(q))
  await page.evaluate(()=>lab.openRun(clip));await wait(2500);await page.selectOption('#channel',{index:1});await wait(800);await page.click('#truth');await wait(600);await shot('replay-'+z.replace(' ','-'));await page.selectOption('#channel',{index:0});await wait(800);await shot('replay3d-'+z.replace(' ','-'));await page.evaluate(()=>lab.exitReplay())}},
 async augment(){
  const zone=arg('zone','Little Germany');await go(zone);await page.evaluate(()=>lab.setMode(1));await wait(2500);await click('#record');await wait(3500)
  await page.evaluate(async()=>{const run=await lab.stopRecording();await lab.openRun(run.blob)});await wait(2500);await page.selectOption('#channel',{index:1});await wait(500)
  await click('#augment');await wait(1500);await shot('augment-panel')
  await page.locator('#augPreview').check();await page.waitForFunction(()=>document.getElementById('augStatus')?.textContent.length>0,null,{timeout:120000});await wait(3000);await shot('augment-preview');await page.locator('#augPreview').uncheck()
  await click('#augStart');await page.waitForFunction(()=>/Done|Failed|Cancelled/.test(document.getElementById('augStatus')?.textContent),null,{timeout:400000})
  console.log(await page.evaluate(()=>document.getElementById('augStatus').textContent));await shot('augment-results')
  await page.locator('#augTable button').first().click();await wait(5000);await shot('augment-open')
 },
 async editor(){await click('#scenarios');await wait(1500);await shot('editor');await page.keyboard.press('Escape')},
 async rl(){await click('#rl');await wait(1500);await shot('rl');await page.keyboard.press('Escape')},
 async rltrain(){await click('#rl');await wait(1200);const b=page.locator('button',{hasText:/^Start$/});await b.last().click();await wait(30000);await shot('rl-training')},
 async rldrive(){for(const n of ['Drift circle','Race track','Lane keeping']){await click('#rl');await wait(1200);await page.locator('button',{hasText:n}).first().click();await wait(2500);await page.waitForFunction(()=>document.querySelector('#indexing').hidden,null,{timeout:90000});await wait(9000)
  console.log(n,JSON.stringify(await state()),JSON.stringify(await page.evaluate(()=>{const e=lab.state.ego;return {slip:+(Math.atan2(e.vl??0,Math.max(1,e.v))*57.3).toFixed(1),x:+e.x.toFixed(1),z:+e.z.toFixed(1),road:e.site?.road}})));await shot('rl-'+n.split(' ')[0].toLowerCase())}}
}
try{for(const [k,f] of Object.entries(tests)){if(only.length&&!only.includes(k))continue;console.log('--',k);try{await f()}catch(e){console.log('FAILED',k,String(e).slice(0,600));await shot('fail-'+k)}}}finally{await s.close()}
console.log('errors',s.errors.length,s.errors.slice(0,5))
