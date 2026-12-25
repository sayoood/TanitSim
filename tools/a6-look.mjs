import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1600,964,'?test',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 const stats=await page.evaluate(async()=>{
  const T=await import('three')
  const {createSim,step,pilot}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {wipe}=await import('./src/wipers.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  const s=createSim(0,{egoModel:'a6'}),w={...skies,season:'autumn'}
  if(s.ego.model!=='a6')throw Error('Missing Audi ego')
  v.update(s,w)
  const d=v.driver,box=new T.Box3()
  if(!await d.ready)throw Error('Cabin grain unavailable')
  d.car.updateMatrixWorld(true)
  const inverse=d.car.matrixWorld.clone().invert()
  let draws=0,triangles=0
  d.car.traverse(o=>{
   if(!o.isMesh||o.material.transparent)return
   const p=o.geometry.attributes.position
   const m=inverse.clone().multiply(o.matrixWorld)
   for(let j=0;j<p.count;j++)box.expandByPoint(new T.Vector3().fromBufferAttribute(p,j).applyMatrix4(m))
   draws++;triangles+=(o.geometry.index?.count??p.count)/3
  })
  window.takeA6=([name,mode,i=0])=>{
   const t=mode==='cabin'?i:0
   w.hour=name.includes('night')?22.2:14.2
   w.rain=name.includes('rain')?.7:0
   if(w.rain)for(let k=0;k<26;k++){step(s,pilot(s));wipe(s,w)}
   v.update(s,w)
   v.show(s,w,mode==='cabin'?mode:'drone',{...droneDefault,cabinIndex:t})
   if(mode==='outer'){
    const cam=v.cam,e=s.ego
    cam.position.set(e.x+6.6*Math.sin(i),1.46,e.z+6.6*Math.cos(i))
    cam.lookAt(e.x,.77,e.z);cam.fov=30;cam.updateProjectionMatrix();r.render(v.scene,cam)
   }
   return {jpg:r.domElement.toDataURL('image/jpeg',.965),calls:r.info.render.calls,triangles:r.info.render.triangles,error:gl.getError()}
  }
  return {draws,triangles,min:box.min.toArray(),max:box.max.toArray(),size:box.getSize(new T.Vector3()).toArray()}
 })
 console.log(stats)
 for(const [i,t] of [2.137,1.467,4.928].entries())assert.ok(Math.abs(stats.size[i]-t)<.0001)
 const shots=[]
 for(const spec of [['driver','cabin'],['cockpit','cabin',1],['display','cabin',2],['drone','drone'],['rear','outer',.59],['side','outer',1.57],['front','outer',2.52],['night','cabin',1],['rain','cabin']]){
  const {jpg,...result}=await page.evaluate(p=>takeA6(p),spec)
  console.log(spec[0],result)
  assert.equal(result.error,0);assert.deepEqual(errors,[])
  await writeFile('evidence/a6-51-'+spec[0]+'.jpg',Buffer.from(jpg.split(',')[1],'base64'))
  shots.push({spec,...result})
 }
 await writeFile('evidence/a6-51-build.json',JSON.stringify({stats,shots,errors},null,2))
}finally{await close()}
