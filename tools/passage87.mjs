import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {createSim,step,pilot,overlaps} from '../src/sim.js'
import {build} from '../src/build.js'
const sim=createSim(15,{egoModel:'q4',smoothTraffic:true,workCrew:true,orbitPreview:true,seed:42})
const k=sim.encounter.station,seen=new Map()
let maxWaiting=0,clearance=Infinity,visits=0
for(let tick=1;tick<=230*60;tick++){
 step(sim,pilot(sim))
 let count=0,waiting=0
 for(const c of [sim.ego,...sim.cars]){
  const dir=c.dir??1,t=dir*(c.s-k),id=c.id??-1
  if(t< -55||t>55)continue
  if(t< -26&&c.v<.1)waiting++
  if(Math.abs(t)>=26)continue
  count++
  let r=seen.get(id)
  if(!r){
   r={id,dir,entry:tick,first:t}
   seen.set(id,r)
  }
  r.exit=tick;r.last=t
  if(Math.abs(t)<10){
   r.crossed=true
   visits++
   assert.ok(!sim.objects.some(a=>overlaps(c,a)),'Barrier overlap at '+tick+' for '+id)
   for(let gap=1.1;gap>0;gap-=.1)if(sim.objects.some(a=>overlaps(c,a,gap)))clearance=Math.min(clearance,gap)
  }
 }
 assert.ok(count<=1,'Two vehicles in the taper at '+tick)
 maxWaiting=Math.max(maxWaiting,waiting)
}
const actors=Array.from(seen.values()).filter(r=>r.crossed)
assert.ok(actors.length>=10&&actors.some(a=>a.dir<0)&&actors.some(a=>a.dir>0))
assert.ok(actors.every(a=>a.first< -25&&a.last>25))
assert.equal(sim.contacts,0)
assert.equal(sim.emergencyClamps,0)
const film='evidence/TaniWorld-road87-later.mp4'
const digest=buf=>createHash('sha256').update(buf).digest('hex')
const base={build,seed:42,ticks:sim.tick,maxWaiting,visits,actors,contacts:sim.contacts,emergencyClamps:sim.emergencyClamps}
console.log('Passage',actors.map(a=>[a.id,Math.floor(a.entry/60),Math.ceil(a.exit/60)]),maxWaiting,clearance)
if(process.argv.includes('--dry'))process.exit(0)
if(process.argv.includes('--film')){
 const {launch}=await import('./browser.mjs')
 const {page,close}=await launch(1280,784,'?test&vehicle=q4')
 const errors=[]
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 try{
  await page.evaluate(async()=>{
   const {createSim,step,pilot,at}=await import('./src/sim.js'),{skies}=await import('./src/view.js')
   const s=createSim(15,{egoModel:'q4',smoothTraffic:true,workCrew:true,orbitPreview:true,seed:42})
   const v=lab.view,station=s.encounter.station-34
   const observer={...s.ego,...at(station,.3),s:station,d:.3}
   window.lateView=tick=>{
    while(s.tick<tick)step(s,pilot(s))
    // Only the render camera moves to the roadside. Integration and driver
    // input continue against the original ego and the full traffic scene.
    const view={...s,ego:observer}
    v.update(view,skies)
    v.show(view,skies,'drone',{back:0,side:.28,height:5.82,tilt:9.61,fov:32})
    return {image:v.renderer.domElement.toDataURL('image/jpeg',.942).split(',')[1],ego:s.ego.s,contacts:s.contacts}
   }
  })
  const frames=[]
  for(let tick=99*60;tick<127*60;tick+=4){
   const {image,ego,contacts}=await page.evaluate(t=>lateView(t),tick)
   assert.ok(Math.abs(ego-k)>190&&!contacts)
   frames.push(Buffer.from(image,'base64'))
  }
  assert.deepEqual(errors,[])
  execFileSync('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate','15','-i','pipe:0','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',film],{input:Buffer.concat(frames),windowsHide:true})
 }finally{await close()}
}
const info=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=nb_read_frames,duration,width,height','-of','json',film],{windowsHide:true})).streams[0]
assert.equal(Number(info.nb_read_frames),420)
const out={...base,info,sha256:digest(await readFile(film))}
const path='evidence/road87-later.json'
if(process.argv.includes('--film'))await writeFile(path,JSON.stringify(out,null,2))
else assert.deepEqual(out,JSON.parse(await readFile(path)))
