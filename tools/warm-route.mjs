import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const {page,close}=await launch(1280,784,'?test')
const label=process.argv[2]||'current'
if(!/^[a-z0-9-]+$/i.test(label))throw Error('Use an alphanumeric label')
try{
 const prof=await page.evaluate(async ({frost,shops})=>{
  const {skies}=await import('./src/view.js')
  const {cameraRig}=await import('./src/data.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {rigCost}=await import('./src/rig.js')
  lab.setQuality('Balanced');lab.reset(frost||shops?9:8)
  const {renderer:r}=lab.view
  const gl=r.getContext(),rgba=new Uint8Array(4)
  lab.setMode(1);lab.setRig(frost?calibratedRig():cameraRig())
  if(frost){
   lab.view.prepareRig(rigCost(lab.rig))
   lab.configure({hour:12.41,snow:.85,clouds:.62,season:'winter',wind:1})
  }
  const sample=(pass)=>{
   const now=performance.now(),p=r.info.programs.length,m={...r.info.memory}
   if(pass<6){
    lab.view.update(lab.state,skies)
    lab.view.sensor(lab.state,skies,lab.rig[pass])
   }else lab.render()
   gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
   const elapsed=performance.now()-now
   const compiled=r.info.programs.slice(p).map(p=>p.cacheKey.slice(-62))
   const materials={}
   if(compiled.length){
    lab.view.scene.traverseVisible(o=>{
     for(const m of !o.material?[]:Array.isArray(o.material)?o.material:[o.material]){
      const prog=r.properties.get(m)?.currentProgram
      if(!prog||!compiled.includes(prog.cacheKey.slice(-62))||materials[prog.id]?.length>=3)continue
      ;(materials[prog.id]??=[]).push([o.name,o.geometry?.type,m.type,m.name,m.color?.getHexString(),m.map?.image?.width,m.map?.image?.height,o.count,o.position.toArray(),o.geometry?.attributes.position?.count,m.customProgramCacheKey().slice(-28)])
     }
    })
   }
   return {pass,elapsed,compiled,materials,textures:r.info.memory.textures-m.textures,geometries:r.info.memory.geometries-m.geometries}
  }
  const snapshots=[]
  for(const t of shops?[0,113,120,180,360,600,1080,1230,1300,1500,1590,1920,2250,4010,5360,5870]:frost?[0,117,512,1024,1800,2300,2600,2800,2900,3000,...Array.from({length:85},(_,i)=>i+3001),3200,3500,3700]:[0,256,1024,2470,3100,3410,3428,3433,3434,3435,3439,3448,3464,3600,4000,4128,4132,4133,4134,4139,4150,4296,4670,5190,5500]){
   lab.advance(t-lab.state.tick)
   const frames=(frost?[6,0,1,2,3,6]:[6,0,1,2,3,4,5,6]).map(sample)
   const e=lab.state.ego
   snapshots.push({t,x:e.x,z:e.z,frames})
  }
  return snapshots
 },{frost:process.argv.includes('--snow'),shops:process.argv.includes('--frontage')})
 for(const r of prof){
  const slow=r.frames.filter(p=>p.elapsed>45||p.compiled.length||p.textures>1)
  if(slow.length)console.log(r.t,r.x.toFixed(2),slow.map(f=>[f.pass,Math.round(f.elapsed),f.compiled.length,f.textures,f.geometries]))
 }
 await writeFile('profile-'+label+'.json',JSON.stringify(prof,null,2))
}finally{await close()}

