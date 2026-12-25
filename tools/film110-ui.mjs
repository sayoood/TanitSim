// The interface part of the 0.110 film. The real page runs in test mode and
// advances two ticks per 30 Hz picture. A drawn pointer shows each click.
import {open} from './lab110.mjs'
import {mkdir,writeFile,rm} from 'node:fs/promises'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=')??d
const out=path.resolve(arg('out','film')),only=arg('only',''),project=path.resolve(import.meta.dirname,'..')
const {page,close,errors}=await open({tree:'.',width:1920,height:1080})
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
const parts={
 async j01(){await start(0,420,{hour:13.5,clouds:.2});await place();await run(.4);await click('#weather');await run(.3);await slide('Time of day',17.6,1.8);await slide('Cloud cover',.75,1.0);await slide('Time of day',21.4,1.2);await choose('#streetLamps',1);await run(.5)},
 async j02(){await start(4,200,{hour:14.2,clouds:.24});await place();await run(.3);await click('#location');await run(.35)
  await page.evaluate(()=>{const r=Math.random;Math.random=()=>{Math.random=r;return .48213}})
  await click(page.locator('#menu button',{hasText:'Random drive'}));await run(4.2)},
 async j03(){await start(22,120,{hour:16.2,clouds:.35},'drone');await place();await click('#record',.7);await run(3.2);await to('#record',.4,0)
  await page.evaluate(async()=>{window.filmRun=await lab.stopRecording()});await run(.6,0)
  // Reopen the finished archive and play it with its labels.
  const span=await page.evaluate(async()=>{await lab.openRun(filmRun.blob);lab.render();return [lab.clip.rows[0].tick,lab.clip.rows.at(-1).tick,lab.clip.rows.length]})
  await page.waitForTimeout(600);await run(.5,0);await page.selectOption('#channel',{index:1}).catch(()=>{});await run(.3,0);if(await page.locator('#truth').isVisible())await click('#truth',.5,0)
  for(let i=0;i<105;i++){await page.evaluate(async i=>{await lab.seek(Math.min(lab.clip.rows.length-1,Math.round(i*lab.clip.rows.length/105)));lab.render()},i);await shot()}
  await page.evaluate(()=>lab.exitReplay()).catch(()=>{})},
 async j04(){await start(0,300,{hour:14});await place();await click(page.locator('nav button',{hasText:'Graph'}),.6);await page.waitForTimeout(1200);await run(.5,0);await move(980,560,1,0);await move(1330,700,1.2,0);await run(1.6,0)}
}
try{for(const [id,f] of Object.entries(parts)){
 if(only&&!only.split(',').includes(id))continue
 folder=path.join(out,'ui-'+id);await rm(folder,{recursive:true,force:true});await mkdir(folder,{recursive:true});count=0;mouse=[1180,640]
 try{await f()}catch(e){console.log('FAILED',id,String(e).slice(0,400))}
 console.log(id,count,'pictures',(count/30).toFixed(1)+' s')
}}finally{await close()}
// Earlier drives with the learned driver and the learned speed controller.
for(const [id,file,from,seconds] of [['j05','Orchard-Mill-108.mp4',13,9],['j06','TanitRL-Ramp.mp4',5,7]])if(!only||only.split(',').includes(id)){
 const d=path.join(out,'ui-'+id);await rm(d,{recursive:true,force:true});await mkdir(d,{recursive:true})
 spawnSync('ffmpeg',['-v','error','-ss',String(from),'-t',String(seconds),'-i',path.join(project,'evidence',file),'-vf','fps=30','-q:v','2',path.join(d,'%04d.jpg')],{stdio:'inherit'});console.log(id)
}
if(errors.length)console.log('ERRORS',errors.slice(0,4))
