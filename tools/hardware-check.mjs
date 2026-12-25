import assert from 'node:assert/strict'
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const errors=[],shots=[]
const {page,close}=await launch(1600,964,'?test',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 await page.click('#weather')
 await page.selectOption('#stonePaint','Unmarked')
 await page.selectOption('#signalPaint','Amber')
 await page.click('#dusk')
 assert.equal(await page.inputValue('#stonePaint'),'Unmarked')
 assert.equal(await page.inputValue('#signalPaint'),'Amber')
 await page.click('#traffic')
 await page.selectOption('#egoFriction','μ 0.45')
 await page.click('#apply')
 assert.equal(await page.evaluate(()=>lab.state.cfg.friction),.45)
 await page.evaluate(async()=>{
  const {createSim,at,width,signal}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const v=lab.view,r=v.renderer,cam=v.cam
  const gl=r.getContext()
  window.grab=({scene,dx=0,dz=0,fov=30,stamp=20})=>{
   const s=createSim(scene==='ice'?3:scene==='stone'||scene==='paint'?5:0)
   s.time=stamp;s.tick=stamp*60
   const w={...skies,amberSignals:scene!=='graphite',unmarked:scene!=='paint'}
   v.update(s,w)
   v.show(s,w,'front',droneDefault)
   let bands=0,painted=0
   v.scene.traverse(o=>{if(o.name==='Stone Lane paint'){bands+=o.count;if(o.visible)painted+=o.count}})
   if(scene!=='stone'&&scene!=='paint'){
    const a=scene==='ice'?935:scene==='speed'?21:60-10.91
    const off=scene==='ice'?width(a)+1.08:scene==='speed'?width(a)+2.72:9.74
    const q=at(a,off),y=scene==='ice'?2.1:scene==='speed'?2.884:2.81
    cam.position.set(q.x+dx*Math.cos(q.h)-dz*Math.sin(q.h),y+.21,q.z+dx*Math.sin(q.h)+dz*Math.cos(q.h))
    cam.lookAt(q.x,y,q.z);cam.fov=fov;cam.updateProjectionMatrix()
    s.ego.x=q.x;s.ego.z=q.z
    r.render(v.scene,cam)
   }
   return {jpg:r.domElement.toDataURL('image/jpeg',.965),bands,painted,signal:signal(60,s.time),calls:r.info.render.calls,error:gl.getError()}
  }
 })
 for(const [name,scene,dx,dz,fov,stamp] of [
  ['signal','signal',-1.6,3.8,27,19],['graphite','graphite',-1.6,3.8,27,2],['yellow','signal',-1.6,3.8,27,14],
  ['housing','signal',-2.4,-3.9,27],['ice','ice',-2.8,4.2,31],['ice-back','ice',2,-4.2,30],
  ['speed','speed',-1.5,2.4,29],['speed-back','speed',1.25,-2.1,30],['stone','stone'],['paint','paint']]){
  const {jpg,...data}=await page.evaluate(p=>grab(p),{scene,dx,dz,fov,stamp})
  assert.equal(data.error,0);assert.deepEqual(errors,[])
  assert.ok(data.bands>2000);assert.equal(data.painted,scene==='paint'?data.bands:0)
  await writeFile('evidence/model52-'+name+'.jpg',Buffer.from(jpg.split(',')[1],'base64'))
  shots.push({name,...data});console.log(name,data.calls,data.bands,data.painted)
 }
 await writeFile('evidence/model52.json',JSON.stringify({shots,errors},null,2))
}finally{await close()}
