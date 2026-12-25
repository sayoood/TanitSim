import {launch} from './browser.mjs'
import {writeFile,readFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const quick=process.argv.includes('--preview')
const {page,close}=await launch(1280,784,'?test&vehicle=q4')
const errors=[]
page.on('pageerror',err=>errors.push(String(err)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const drives=[
 ['works',1,235,1180,[381,592,856]],['passage',15,180,1580,[550,863,1238]],
 ['yield',15,240,1260,[540,803,1083],1],['play',16,150,1605,[254,380,564]],
 ['march',17,192,1840,[456,672,998]],['load',18,120,570,[250,326,380]],
 ['bridge',19,160,590,[314,361,431]]]
try{
 const build=await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {Recording,camera,unpack}=await import('./src/data.js')
  const {build}=await import('./src/build.js')
  const {actorsAt}=await import('./src/labels.js')
  const v=lab.view,w={...skies},cam={...camera(),width:640,height:360,maps:true}
  let s
  window.roll87=([zone,meeting])=>{
   s=createSim(zone,{workCrew:true,egoModel:'q4',smoothTraffic:true,orbitPreview:true,repeaters:false,meeting})
   v.resetOptics()
  }
  window.frame87=async([tick,archive])=>{
   while(s.tick<tick)step(s,pilot(s))
   v.update(s,w)
   let packed
   if(archive){
    const r=new Recording(s,[cam],'Autopilot',v.world.parked)
    Object.assign(r.meta,w,{build,session:Date.now(),part:1,scheduleOrigin:tick,quality:'Balanced',clock:'real-time'})
    const rgb=v.sensor(s,w,cam)
    r.push(s,w,null,{[cam.name]:rgb},{[cam.name]:v.raster(s,cam)})
    const zip=await r.zip('snapshot')
    const {meta}=await unpack(zip),f=meta.frames[0]
    if(JSON.stringify(f.objects)!==JSON.stringify(s.objects)||JSON.stringify(f.people)!==JSON.stringify(s.people))throw Error('Replay pose mismatch')
    const labels=actorsAt(meta,f)
    packed={tracks:labels.tracks.filter(a=>a.id>=8700&&a.id<8900),url:await new Promise(ok=>{
     const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(zip)
    })}
    v.update(f,w)
   }
   const drone=s.zone===1?{height:2.39,side:1.75,back:1.3,tilt:6,fov:43}:
    s.zone===16?{height:2.47,side:.28,back:-1.35,tilt:10,fov:55}:
    s.zone===17?{height:3.21,side:.28,back:4.7,tilt:9.1,fov:54}:
    s.zone===15?{...droneDefault,height:4.71,tilt:12,fov:46}:
    {back:.2,height:1.75,side:0,tilt:2.7,fov:s.zone===19?26:34}
   v.show(s,w,'drone',drone)
   const jpeg=v.renderer.domElement.toDataURL('image/jpeg',.946).split(',')[1]
   const {s:station,v:speed,d}=s.ego
   return {jpeg,packed,row:{tick,station,speed,d,phase:s.encounter?.phase,contacts:s.contacts,
    actors:[...s.people,...s.cars,...(s.objects||[])].filter(a=>a.id>=8700&&a.id<8900).map(a=>[a.id,a.x,a.z,a.ground??0,a.h])}}
  }
  return build
 })
 for(const [name,zone,start,end,checks,meeting=0] of drives){
  if(process.argv.some(s=>s.startsWith('--only='))&&!process.argv.includes('--only='+name))continue
  await page.evaluate(p=>window.roll87(p),[zone,meeting])
  const data=[],rows=[]
  const ticks=quick?checks:Array.from({length:Math.floor((end-start)/4)+1},(_,i)=>start+i*4)
  for(const [i,tick] of ticks.entries()){
   const {jpeg,packed,row}=await page.evaluate(p=>window.frame87(p),[tick,!quick&&i===Math.floor(ticks.length*.45)])
   const bytes=Buffer.from(jpeg,'base64')
   if(quick)await writeFile('survey87-test-'+name+'-'+i+'.jpg',bytes)
   if(packed){
    const zip=Buffer.from(packed.url,'base64')
    await writeFile('evidence/road87-snapshot-'+name+'.zip',zip)
    row.proof={tracks:packed.tracks,sha256:hash(zip)}
   }
   data.push(bytes);rows.push({...row,sha256:hash(bytes)})
   assert.equal(row.contacts,0)
   assert.deepEqual(errors,[])
  }
  console.log(name,rows.length,rows.at(-1).phase)
  if(quick)continue
  const path='evidence/TaniWorld-road87-'+name+'.mp4'
  const result=spawnSync('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate','15','-i','pipe:0','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',path],{windowsHide:true,input:Buffer.concat(data)})
  assert.equal(result.status,0,result.stderr.toString())
  const info=JSON.parse(spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',path],{windowsHide:true}).stdout).streams[0]
  assert.equal(+info.nb_read_frames,rows.length)
  await writeFile('evidence/road87-'+name+'.json',JSON.stringify({name,zone,meeting,build,info,driver:'Simulator pilot',rows,sha256:hash(await readFile(path))}))
 }
}finally{await close()}
