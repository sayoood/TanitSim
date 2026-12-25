// Replay identical 60 Hz states twice. Compare RGB and the solid-surface labels.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import {zipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const args=process.argv.slice(2),has=x=>args.includes('--'+x)
const label=args.find(a=>!a.startsWith('--'))
assert.match(label,/^[a-z0-9-]+$/)
const name='stone82-rainc'
const {meta}=await unpack(new Blob([await readFile('evidence/'+name+'-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/'+name+'-review.json'))
const refs=(await readFile('evidence/'+name+'-trace.jsonl','utf8')).trim().split(/\r?\n/).map(x=>JSON.parse(x))
const prefix='evidence/spray84-'+label
const errors=[],samples=[],files={}
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 await page.click('#settings')
 await page.selectOption('#refeControl','Short horizon + DDC')
 await page.selectOption('#cameraReads','Batch four')
 await page.click('#weather')
 await page.click(has('snow')?'#snow':'#rain')
 const toggle=page.locator('#tyreSpray')
 assert.equal(await toggle.inputValue(),'On')
 await toggle.selectOption('Off')
 assert.equal(await toggle.inputValue(),'Off')
 await page.click(has('snow')?'#snow':'#rain')
 assert.equal(await toggle.inputValue(),'Off')
 await toggle.selectOption('On')
 await page.selectOption('#mainSignals','Near + far side')
 await page.selectOption('#stonePaint','Unmarked')
 await page.click('#rig');await page.click('#brown')
 await page.click('[data-view="front"]')
 await page.click('#settings')
 if(!has('cold')){
  await page.click('#prepareWeather')
  await page.waitForSelector('#indexing',{state:'hidden',timeout:45000})
  assert.match(await page.locator('#toast').textContent(),/weather prepared/)
 }
 const weather={...meta.frames[0].weather,tyreSpray:true}
 if(has('snow'))Object.assign(weather,{season:'winter',snow:.85,rain:0,clouds:.8,fog:.3})
 const setup=await page.evaluate(async({frames,cfg,w})=>{
  const {build}=await import('./src/build.js')
  const {step}=await import('./src/sim.js')
  const {impressions}=await import('./src/imprints.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {rigCost}=await import('./src/rig.js')
  const v=lab.view,r=v.renderer,rig=calibratedRig(),gl=r.getContext()
  const s=beginTrip(5,6,'refe',cfg)
  v.resetOptics();v.prepareRig(rigCost(rig));v.warm(s,w,rig)
  const hash=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)).toHex()
  window.frame84=async (i,save)=>{
   while(s.tick<i*6){
    step(s,frames[Math.floor(s.tick/6)])
    impressions(s,w.snow,w.rain)
   }
   const f=frames[i]
   if(s.tick!==f.tick||Math.abs(s.meters-f.m)>1e-8||Math.abs(s.ego.v-f.v)>1e-8)throw Error('Pose drift')
   const render=async on=>{
    const ww={...w,tyreSpray:on}
    v.resetOptics()
    const begin=performance.now()
    v.update(s,ww)
    const images=v.captureRig(s,ww,rig,{},true)
    const ms=performance.now()-begin
    const counts=['Tyre mist','Tyre droplets'].map(name=>v.scene.getObjectByName(name).geometry.instanceCount)
    const maps=[]
    if(save)for(const cam of rig){
     const result=await v.raster(s,cam)
     maps.push([await hash(result.depth),await hash(result.instance)])
    }
    const jpg=rig.map(cam=>images[cam.name].split(',')[1])
    const sha=await Promise.all(jpg.map(j=>hash(Uint8Array.fromBase64(j))))
    v.show(s,ww,'front')
    return {jpg:save?jpg:[jpg[0],null,null,jpg[3]],ms,counts,sha,maps}
   }
   const a=await render(i%2!==0),b=await render(i%2===0)
   return {i,tick:s.tick,speed:s.ego.v,metres:s.meters,off:i%2?b:a,on:i%2?a:b}
  }
  return {build,rig,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 },{frames,cfg:meta.config,w:weather})
 assert.equal(setup.rig.length,4)
 assert.equal(frames.length,refs.length)
 const stream={on:[],off:[],onRear:[],offRear:[]}
 const short=[0,80,105,126,150,185,237,280,300]
 for(let i=0;i<frames.length;i++){
  if(has('short')&&!short.includes(i))continue
  const save=has('short')||i%12===6||i===0
  const result=await page.evaluate(([i,a])=>window.frame84(i,a),[i,save])
  assert.deepEqual(result.off.counts,[0,0])
  assert.deepEqual(result.off.maps,result.on.maps)
  for(const key of ['on','off']){
   const {jpg,sha}=result[key]
   for(const [j,str] of jpg.entries()){
    if(!str)continue
    const data=Buffer.from(str,'base64')
    assert.equal(digest(data),sha[j])
    if(!j)stream[key].push(data)
    if(j===3)stream[key+'Rear'].push(data)
    if(save)files[i+'-'+key+'-'+setup.rig[j].name+'.jpg']=data
    if(has('short')&&[0,3].includes(j))await writeFile(label+'-'+i+'-'+key+'-'+j+'.jpg',data)
   }
   delete result[key].jpg
  }
  if(i%50===0||has('short'))console.log(i,result.on.counts,result.on.sha.map((v,j)=>v===result.off.sha[j]?'=':'x').join(''))
  samples.push(result)
  assert.deepEqual(errors,[])
 }
 await writeFile(prefix+'.zip',zipSync(files,{level:0}))
 await writeFile(prefix+'.json',JSON.stringify({name,...setup,weather,samples,errors}))
 for(const key of Object.keys(stream))await writeFile('spray84-'+label+'-'+key+'.mjpg',Buffer.concat(stream[key]))
}finally{await close()}
