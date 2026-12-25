import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':process.argv.includes('--before')?'before':'stage'
const prefix='evidence/tanit100-'+id
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-600))})
})
try{
 const data=await page.evaluate(async()=>{
  const {episode}=await import('./src/tanitrl.js'),{skies,droneDefault}=await import('./src/view.js')
  const {build}=await import('./src/build.js'),{refeRig}=await import('./src/data.js')
  const v=lab.view,w={...skies},photos={},counts={},times=[]
  const gl=v.renderer.getContext(),rig=refeRig().slice(0,4)
  for(const [task,name,x,z,h] of [[11,'P1',0,-2,0],[12,'P2',-13.5,2,Math.PI],[13,'P3',-13.5,2,Math.PI],[12,'lift',-13.5,5,-2.36],[11,'ramp',17.77,20,0],[2,'entry',0,12,0],[2,'charge',0,1.5,1.27]]){
   const s=episode({scenario:'parking',task}).sim
   Object.assign(s.ego,{x,z:4200+z,h})
   const draw=()=>{v.update(s,w);v.show(s,w,'front',droneDefault)}
   draw()
   const frame=()=>v.renderer.domElement.toDataURL('image/jpeg',.965)
   photos[name]=frame()
   counts[name]={calls:v.renderer.info.render.calls,triangles:v.renderer.info.render.triangles}
   if(name==='entry'){
    const a=rig.map(c=>v.sensor(s,w,c))
    v.show(s,w,'drone',droneDefault)
    const b=rig.map(c=>v.sensor(s,w,c))
    if(a.some((p,i)=>p!==b[i]))throw Error('Cutaway changed a sensor view')
    a.forEach((value,i)=>photos[rig[i].name]=value)
    const px=new Uint8Array(4)
    for(let i=0;i<38;i++){
     s.ego.z-=.051
     const start=performance.now()
     draw()
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
     if(i>5)times.push(performance.now()-start)
    }
   }
  }
  return {build,photos,counts,times,glError:gl.getError()}
 })
 assert.deepEqual(errors,[])
 assert.equal(data.glError,0)
 const photos={}
 for(const [key,value] of Object.entries(data.photos)){
  const bytes=Buffer.from(value.split(',')[1],'base64')
  assert.ok(bytes.length>16000)
  photos[key]=createHash('sha256').update(bytes).digest('hex')
  await writeFile(prefix+'-'+key+'.jpg',bytes)
 }
 const t=data.times.slice().sort((a,b)=>a-b)
 const summary={...data,photos,errors,p50:(t[15]+t[16])/2,p95:t[30]}
 console.log(summary.build,summary.counts.entry,summary.p50,summary.p95)
 await writeFile(prefix+'.json',JSON.stringify(summary,null,2))
}finally{await close()}
