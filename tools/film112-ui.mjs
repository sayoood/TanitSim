// The photo button for the 0.112 film. It makes one paid picture (about $0.05).
// The real page runs in test mode and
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
 async s01(){
  await start(0,420,{hour:14.2,clouds:.35});await place();await run(1.2);await click('#photo',.8);await run(1.6);await click('#photoGo',.7,0);await live(1.6)
  await page.waitForFunction(()=>/^Left/.test(document.querySelector('#photoState').textContent)||/fail|error|refus/i.test(document.querySelector('#photoState').textContent),null,{timeout:240000})
  console.log(await page.textContent('#photoState'));await live(1.4);await click('#photoLarge',.6,0);await live(.8)
  const b=await page.locator('#photoPair').boundingBox(),at=k=>[b.x+b.width*k,b.y+b.height*.62];await move(...at(.5),.5,0);await page.mouse.move(...at(.5));await page.mouse.down()
  const drag=async(from,to,seconds)=>{const n=Math.round(seconds*30);for(let i=1;i<=n;i++){mouse=at(from+(to-from)*ease(i/n));await page.mouse.move(...mouse);await place();await shot()}}
  await drag(.5,.06,1.8);await live(1);await drag(.06,.94,3);await live(.8);await drag(.94,.3,1.6);await page.mouse.up();await live(1);await page.keyboard.press('Escape');await live(.8)
 }
}
try{for(const [id,f] of Object.entries(parts)){
 if(only&&!only.split(',').includes(id))continue
 folder=path.join(out,'ui-'+id);await rm(folder,{recursive:true,force:true});await mkdir(folder,{recursive:true});count=0;mouse=[1180,640]
 try{await f()}catch(e){console.log('FAILED',id,String(e).slice(0,400))}
 console.log(id,count,'pictures',(count/30).toFixed(1)+' s')
}}finally{await close()}
if(errors.length)console.log('ERRORS',errors.slice(0,4))
