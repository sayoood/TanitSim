// The interface part of the 0.111 video report. The real page runs in test mode and
// advances two ticks per 30 Hz picture. A drawn pointer shows each click.
import {open} from './lab111.mjs'
import {mkdir,writeFile,rm} from 'node:fs/promises'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=')??d
const out=path.resolve(arg('out','film')),only=arg('only',''),project=path.resolve(import.meta.dirname,'..')
const {page,close,errors}=await open({tree:arg('tree','.'),width:1920,height:1080})
let folder,count,mouse=[1180,640]
const shot=async()=>{await writeFile(path.join(folder,String(count++).padStart(4,'0')+'.jpg'),await page.screenshot({type:'jpeg',quality:90}))}
const run=async(seconds,ticks=2)=>{for(let i=0;i<Math.round(seconds*30);i++){if(ticks)await page.evaluate(n=>{lab.advance(n);lab.render()},ticks);await shot()}}
const place=()=>page.evaluate(([x,y])=>{let c=document.querySelector('#filmPointer');if(!c){c=document.createElement('div');c.id='filmPointer';c.innerHTML='<svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1-3.6 6.6z" fill="#fff" stroke="#081014" stroke-width="1.3" stroke-linejoin="round"/></svg>';c.style.cssText='position:fixed;z-index:99999;pointer-events:none;left:0;top:0;filter:drop-shadow(0 3px 6px #000a)';document.body.append(c)}c.style.transform='translate('+(x-5)+'px,'+(y-3)+'px)'},mouse)
const ease=t=>t*t*(3-2*t)
async function move(x,y,seconds=.55,ticks=2){const [a,b]=mouse,n=Math.max(2,Math.round(seconds*30));for(let i=1;i<=n;i++){const t=ease(i/n);mouse=[a+(x-a)*t,b+(y-b)*t];await place();if(ticks)await page.evaluate(n=>{lab.advance(n);lab.render()},ticks);await shot()}}
async function to(target,seconds,ticks){const l=typeof target==='string'?page.locator(target).first():target;await l.scrollIntoViewIfNeeded();const b=await l.boundingBox();await move(b.x+b.width/2,b.y+b.height/2,seconds,ticks);return l}
async function click(target,seconds,ticks){const l=await to(target,seconds,ticks);await page.evaluate(()=>{const c=document.querySelector('#filmPointer svg');c.style.transform='scale(.8)'});await shot();await l.click();await page.evaluate(()=>{const c=document.querySelector('#filmPointer svg');c.style.transform=''});await shot()}
async function slide(label,value,seconds=1.6){
 const l=page.locator('label.field',{hasText:label}).locator('input').first();await l.scrollIntoViewIfNeeded()
 const b=await l.boundingBox(),[min,max,from]=await l.evaluate(e=>[+e.min,+e.max,+e.value]),px=v=>b.x+8+(b.width-16)*(v-min)/(max-min),n=Math.round(seconds*30)
 await move(px(from),b.y+b.height/2,.5)
 for(let i=1;i<=n;i++){const v=from+(value-from)*ease(i/n);mouse=[px(v),b.y+b.height/2];await place();await l.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},v);await page.evaluate(()=>{lab.advance(2);lab.render()});await shot()}
}
async function choose(id,index){await to(id,.5);await page.selectOption(id,{index});await run(.9)}
const cfg={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',curbMode:'profile'}
const start=(zone,ticks,weather,view='front')=>page.evaluate(([zone,ticks,weather,view,cfg])=>{lab.setMode(1);lab.configure(weather);lab.reset(zone,cfg);lab.chooseView(view);lab.advance(ticks);lab.render()},[zone,ticks,weather,view,cfg])
const ready=()=>page.waitForFunction(()=>document.querySelector('#indexing').hidden,null,{timeout:120000})
const zone=async(name,ticks,weather,view='front',extra={})=>{await page.evaluate(async([name,weather,view,cfg])=>{const S=await import('./src/sim.js');lab.setMode(1);lab.configure(weather);lab.reset(S.zones.findIndex(z=>z.name===name),cfg);lab.chooseView(view)},[name,weather,view,{...cfg,...extra}]);await ready();await page.evaluate(n=>{lab.advance(n);lab.render()},ticks)}
// Pictures of something that runs in real time, such as training or a preview.
const live=async(seconds,gap=0)=>{for(let i=0;i<Math.round(seconds*30);i++){if(gap)await page.waitForTimeout(gap);await shot()}}
const button=t=>page.locator('button',{hasText:t}).first()
const parts={
 async h06(){
  await zone('NCAP City',200,{hour:14,clouds:.35},'drone');await place();await run(.3);await click('#tasks',.6);await run(.4);await click(button('Run every scenario'),.7);await page.waitForTimeout(1500);await ready()
  for(let k=0;k<4;k++){await page.waitForTimeout(200);await run(1.05,8)}
  // The rest of the tour runs without pictures.
  const began=Date.now()
  while(await page.evaluate(()=>!!lab.studio.tour)&&Date.now()-began<900000){await page.evaluate(()=>{for(let i=0;i<20;i++)lab.advance(30)});await page.waitForTimeout(30)}
  console.log('tour',Math.round((Date.now()-began)/1000)+' s',await page.evaluate(()=>JSON.stringify([lab.studio.records.length,lab.studio.records.filter(r=>r.pass).length,lab.studio.records.filter(r=>!r.pass).map(r=>r.id)])))
  await page.waitForTimeout(800);await page.evaluate(()=>lab.render());await live(1.2);const box=page.locator('#panelContent')
  for(let i=0;i<60;i++){await box.evaluate(e=>{for(let q=e;q;q=q.parentElement)if(q.scrollHeight>q.clientHeight+20){q.scrollTop+=22;break}});await shot()}await live(1)
 },
 async i01(){
  await zone('NCAP City',60,{hour:14,clouds:.35});await place();await click('#scenarios',.6,0);await page.waitForTimeout(1500);await live(.6)
  await click(page.locator('[data-ncap="CCFtap"]').first(),.6,0);await page.waitForTimeout(700);await live(.8);await click('[data-a="play"]',.6,0);await live(2.4,20)
  await click(page.locator('[data-example="0"]').first(),.7,0);await page.waitForTimeout(700);await live(.8);await click('[data-a="play"]',.5,0);await live(2.2,20)
  await click('[data-tab="source"]',.6,0);await page.waitForTimeout(600);await live(.8);await page.selectOption('[data-srckind]',{index:1}).catch(()=>{});await page.waitForTimeout(400);await live(.9);await page.selectOption('[data-srckind]',{index:2}).catch(()=>{});await page.waitForTimeout(400);await live(.9)
  await click('[data-tab="map"]',.5,0);await page.waitForTimeout(300);page.once('dialog',d=>d.accept());await click('[data-a="new"]',.5,0);await page.waitForTimeout(500);const blank=page.locator('[data-newmap]');if(await blank.count()){await click(blank,.5,0);await page.waitForTimeout(500)}
  for(let i=0;i<4;i++){await click('[data-z="out"]',i?.05:.4,0);await live(.06)}
  await click('[data-tool="road"]',.5,0);await live(.2)
  for(const [x,y] of [[620,760],[860,800],[1100,740],[1360,640]]){await move(x,y,.4,0);await page.mouse.click(x,y);await live(.1)}
  await click('[data-road-done]',.5,0);await page.waitForTimeout(400);await live(.5)
  await click('[data-tool="road"]',.4,0)
  for(const [x,y] of [[700,300],[930,220],[1200,250],[1400,340]]){await move(x,y,.35,0);await page.mouse.click(x,y);await live(.08)}
  await click('[data-road-done]',.4,0);await page.waitForTimeout(400);await live(.4)
  await click('[data-add="pedestrian"]',.5,0);await move(1010,470,.5,0);await page.mouse.click(1010,470);await page.waitForTimeout(300);await live(.4)
  await click('[data-add="car"]',.5,0);await move(1180,482,.5,0);await page.mouse.click(1180,482);await page.waitForTimeout(300);await live(.9)
  await page.evaluate(()=>document.querySelector('[data-a="close"]').click())
 },
 async i02(){
  await zone('NCAP City',60,{hour:14,clouds:.35});await place();await click('#scenarios',.4,0);await page.waitForTimeout(1200);await click(page.locator('[data-ncap="CCFtap"]').first(),.4,0);await page.waitForTimeout(500)
  await click('[data-a="run3d"]',.6,0);await page.waitForTimeout(1500);await ready();await run(6.4)
 },
 async j01(){
  await zone('Ring Motorway',120,{hour:15,clouds:.35});await place();await click('#rl',.5,0);await page.waitForTimeout(1000);await live(.8)
  await click(page.locator('button',{hasText:/^Start$/}).last(),.7,0);await live(8.2,190)
  await click(button('Race track'),.7,0);await page.waitForTimeout(2500);await ready();await run(5)
 },
 async k01(){
  await zone('Little Germany',260,{hour:14,clouds:.35});await place();await click('#record',.5);await run(2.2);await page.evaluate(async()=>{window.filmRun=await lab.stopRecording();await lab.openRun(filmRun.blob);lab.render()});await page.waitForTimeout(1500);await page.selectOption('#channel',{index:1});await page.waitForTimeout(500);await live(.4)
  await click('#augment',.6,0);await page.waitForTimeout(1000);await live(.7)
  await page.locator('#augPreview').scrollIntoViewIfNeeded();await page.locator('#augPreview').check();await page.waitForFunction(()=>document.getElementById('augStatus')?.textContent.length>0,null,{timeout:120000});await page.waitForTimeout(2500);await live(2.2);await page.locator('#augPreview').uncheck()
  await click('#augStart',.6,0);const t=Date.now();while(Date.now()-t<400000&&!await page.evaluate(()=>/Done|Failed|Cancelled/.test(document.getElementById('augStatus')?.textContent))){await shot();await page.waitForTimeout(350)}
  await live(.6)
  for(let i=0;i<3;i++){const b=page.locator('#augTable button').nth(i);if(!await b.count())break;await b.click();await page.waitForTimeout(2500);for(let k=0;k<45;k++){await page.evaluate(async k=>{await lab.seek(Math.min(lab.clip.rows.length-1,Math.round(k*lab.clip.rows.length/45)));lab.render()},k);await shot()}if(i<2){await page.evaluate(async()=>{await lab.openRun(filmRun.blob);lab.render()});await page.waitForTimeout(900);await page.selectOption('#channel',{index:1}).catch(()=>{});await page.click('#augment').catch(()=>{});await page.waitForTimeout(600)}}
 }
}
try{for(const [id,f] of Object.entries(parts)){
 if(only&&!only.split(',').includes(id))continue
 folder=path.join(out,'ui-'+id);await rm(folder,{recursive:true,force:true});await mkdir(folder,{recursive:true});count=0;mouse=[1180,640]
 try{await f()}catch(e){console.log('FAILED',id,String(e).slice(0,400))}
 console.log(id,count,'pictures',(count/30).toFixed(1)+' s')
}}finally{await close()}
if(errors.length)console.log('ERRORS',errors.slice(0,4))
