import {launch} from './browser.mjs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const ref=process.argv.includes('--ref'),film=process.argv.includes('--film')
const label=ref?'old':process.argv.includes('--installed')?'installed':'stage'
const sha=b=>createHash('sha256').update(b).digest('hex')
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref){
  const archive=JSON.parse(await readFile(new URL('./display-73.json',import.meta.url)))
  for(const [name,{body,sha256}] of Object.entries(archive)){
   assert.equal(sha(body),sha256)
   await p.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
  }
 }
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 const meta=await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js'),{camera}=await import('./src/data.js')
  const {skies}=await import('./src/view.js'),{build}=await import('./src/build.js')
  const {decodeMap}=await import('./src/raster.js')
  const v=lab.view,s=createSim(0,{...lab.state.cfg,walkers:0,shopWalkers:0})
  const shops=v.world.walls.filter(a=>a.x>13&&a.x<17&&a.turn< -1.5).sort((a,b)=>Math.abs(a.z+55)-Math.abs(b.z+55))
  const day={...skies,hour:14.2},night={...day,hour:21.75,rain:.12}
  const camera0={...camera('Front',0,0,0),width:1280,height:720,fov:79,up:1.55,pitch:2}
  window.arch=(type,time=0,mode='close',depth=false,offset=0)=>{
   const a=shops.find(x=>x.type===type)
   let x=a.x-2.85,z=a.z+3.1,yaw=90,fov=83,pitch=4
   if(mode==='wide'){x=4.8;z=a.z+3.2;yaw=73;fov=86;pitch=6}
   if(mode==='turn'){x=5.1;z=-50;yaw=57;fov=94;pitch=1}
   if(mode==='front'){x=1.85;z=-25;yaw=0;fov=92;pitch=-2}
   if(mode==='inside'){x=3.1;z=-8.7;yaw=48;fov=84;pitch=0}
   if(mode==='cross'){x=41;z=-55;yaw=113;fov=87;pitch=4}
   z+=offset
   Object.assign(s.ego,{x,d:x,z,s:-z,v:0,h:0})
   const w=time?night:day,c={...camera0,yaw,fov,pitch}
   const start=performance.now()
   v.resetOptics();v.update(s,w)
   const jpeg=v.sensor(s,w,c).split(',')[1]
   const ms=performance.now()-start
   const {calls,triangles}=v.renderer.info.render
   const row={x,z,ms,calls,triangles,fov,pitch,yaw}
   if(!depth)return {jpeg,row}
   return v.raster(s,c).then(pair=>{
    const d=decodeMap(pair.depth,c.width,c.height)
    row.depth=[]
    for(let i=100;i<1200;i+=30)row.depth.push(d[368*1280+i])
    row.ids=Array.from(new Set(decodeMap(pair.instance,c.width,c.height)))
    return {jpeg,row}
   })
  }
  window.scene74={v,drive:createSim(0,{...lab.state.cfg,egoModel:'q4'}),pilot,day,step,camera0}
  return {build,shops,store:v.world.displays?.stats,adapter:v.renderer.getContext().getParameter(v.renderer.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 })
 console.log(meta.build,meta.store)
 const shots={}
 async function snap(k,...args){
  const {jpeg,row}=await page.evaluate(a=>arch(...a),args)
  const b=Buffer.from(jpeg,'base64')
  await writeFile('evidence/shop74-'+label+'-'+k+'.jpg',b)
  shots[k]={...row,hash:sha(b)}
 }
 for(const i of [5,0,7,3,2,6,1,4])await snap('display'+i,i,0,'close',true)
 for(const i of [5,0,3,7])await snap('wide'+i,i,0,'wide')
 for(const mode of ['turn','front','cross','inside'])for(const t of [0,1])await snap(mode+t,0,t,mode,true)
 for(const i of [0,3,5,7])await snap('lit'+i,i,1,'close')
 const bench=await page.evaluate(async()=>{
  const data={}
  for(const key of ['front','turn','cross']){
   const samples=[]
   for(let i=0;i<36;i++){
    const {row}=arch(0,0,key,false,i*.012)
    if(i>3)samples.push(row.ms)
   }
   data[key]=samples
  }
  return data
 })
 console.log('front',shots.front0.calls,shots.front0.triangles,'turn',shots.turn0.calls,shots.turn0.triangles)
 const motion=[]
 if(film){
  await mkdir('comparison74',{recursive:true})
  const frames=[]
  // Rerender each side from its own scene. No image warps or interpolated frames.
  for(let i=0;i<420;i++){
   const {row,jpeg}=await page.evaluate(i=>{
    if(i<180){
     const {v,drive,day,pilot,step,camera0}=scene74
     if(!i)v.resetOptics()
     while(drive.tick<60+2*i)step(drive,pilot(drive))
     v.update(drive,day)
     const jpeg=v.sensor(drive,day,{...camera0,yaw:67,pitch:4,fov:84}).split(',')[1]
     const {tick,contacts,meters,ego:{x,z,v:speed,model}}=drive
     return {row:{tick,contacts,meters,x,z,speed,model},jpeg}
    }
    const kind=i<300?5:3
    const {row,jpeg}=arch(kind,kind===3?1:0,'close',false,2.4-4.8*((i-180)%120)/119)
    return {row:{kind,x:row.x,z:row.z},jpeg}
   },i)
   const b=Buffer.from(jpeg,'base64')
   frames.push(b);motion.push({...row,hash:sha(b)})
  }
  await writeFile('comparison74/'+label+'.mjpg',Buffer.concat(frames))
  console.log('Camera study',motion.length,motion[179])
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/shop74-'+label+'.json',JSON.stringify({meta,shots,bench,errors,motion}))
}finally{await close()}
