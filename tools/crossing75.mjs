// Sample the real keyboard handler with the installed feedback input contract.
// No action is applied by the model. The driver hits exactly the same poses.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {zipSync,strToU8} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const sha=b=>createHash('sha256').update(b).digest('hex')
const ref=process.argv.includes('--ref')
const tag=ref?'old':'new'
const errors=[],files={},poses=[]
const archive=JSON.parse(await readFile(new URL('./capture-74.json',import.meta.url)))
if(ref)Object.assign(archive,JSON.parse(await readFile(new URL('./display-73.json',import.meta.url))))
const source=JSON.parse(await readFile('evidence/key74-installed.json'))
const {keys,rows}=source.checks.standing72
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 for(const [name,{body,sha256}] of Object.entries(archive)){
  assert.equal(sha(body),sha256)
  await p.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
 }
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 const info=await page.evaluate(async()=>{
  const {observation}=await import('./src/data.js'),{build}=await import('./src/build.js')
  const {skies}=await import('./src/view.js'),{calibratedRig}=await import('./src/calibrated.js')
  const rig=calibratedRig(),v=lab.view,w={...skies,hour:14.2}
  lab.reset(0,{...lab.state.cfg,refeMode:'feedback'})
  window.readTurn75=(n,sample)=>{
   lab.advance(n)
   const s=lab.state,{model,x,z,v:speed,h,gear,throttle,steer}=s.ego
   const row={tick:s.tick,model,x,z,v:speed,h,gear,throttle,steer,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps,paused:lab.paused,event:s.event}
   if(!sample)return {row}
   const start=performance.now()
   v.resetOptics();v.update(s,w)
   const views=Object.fromEntries(rig.map(c=>[c.name,v.sensor(s,w,c,false,null,.92).split(',')[1]]))
   const ms=performance.now()-start
   return {row,ms,observation:observation(s,views,rig)}
  }
  return {build,cfg:lab.state.cfg,w,driver:'Manual keyboard',quality:.92}
 })
 assert.equal(info.build,'TaniWorld 0.'+(ref?73:74)+'.0')
 let prior=0
 for(const ref of rows){
  const t=ref.tick,sample=t>=8340&&t%6===0
  const {row,ms,observation}=await page.evaluate(a=>readTurn75(...a),[t-prior,sample])
  for(const [k,v] of Object.entries(row))assert.equal(v===0?0:v,ref[k],t+' '+k)
  prior=t
  if(sample){
   const {cameras,...packet}=observation
   assert.equal(packet.ego.wheelbase_m,2.764)
   assert.ok(Number.isFinite(packet.ego.tire_steering_angle))
   assert.deepEqual(cameras.map(c=>c.name),['CAM_F0','CAM_L0','CAM_R0','CAM_B0'])
   const rig=cameras.map(({jpeg,...cal})=>cal)
   info.rig??=rig
   assert.deepEqual(info.rig,rig)
   const views={}
   for(const {name,jpeg} of cameras){
    const path=t+'/'+name+'.jpg',b=Buffer.from(jpeg,'base64')
    files[path]=b
    views[name]={path,sha:sha(b)}
   }
   poses.push({row,ms,packet,views})
  }
  for(const key of keys[t]||[]){
   if(key[0]==='+')await page.keyboard.down(key.slice(1))
   else await page.keyboard.up(key.slice(1))
  }
 }
 assert.equal(poses.length,41)
 assert.deepEqual(errors,[])
 files['manifest.json']=strToU8(JSON.stringify({info,keys,poses,errors},null,2))
 const data=zipSync(files,{level:0})
 console.log(info.build,data.length,sha(data),new Set(poses.map(p=>p.packet.navigation.command)))
 await writeFile('evidence/crossing75-'+tag+'.zip',data)
}finally{await close()}