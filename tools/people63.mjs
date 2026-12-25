import {launch} from './browser.mjs'
import {display63} from './avenue-reference.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='comparison63'
await mkdir(dir,{recursive:true})
const preview=process.argv.includes('--preview')
const errors=[]
for(const before of preview?[false]:[true,false]){
 const {page,close}=await launch(1440,900,'?test&vehicle=q4',async p=>{
  p.on('pageerror',err=>errors.push(String(err)))
  p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
  if(!process.argv.includes('--installed'))await display63(p,before?62:63)
 })
 try{
  for(const id of [1000,1001]){
   const info=await page.evaluate(async id=>{
    const {createSim,step}=await import('./src/sim.js')
    const {skies}=await import('./src/view.js')
    const {camera}=await import('./src/data.js')
    const {build}=await import('./src/build.js')
    const v=lab.view
    const cfg={density:0,walkers:3,shopWalkers:0,sideTraffic:0,promenade:0,transit:0,bike:0,circleCars:0,overhead:0}
    const s=createSim(0,cfg),a=s.people.find(p=>p.id===id)
    const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true}
    const frames=[]
    let arrival=null
    while(s.tick<36*60){
     const prior=a.moving
     step(s,{steer:0,throttle:0,brake:1})
     if(prior&&!a.moving&&arrival==null)arrival=s.tick
     if(s.tick>17*60)frames[s.tick]=structuredClone(s)
    }
    if(!arrival)throw Error('Missing crossing')
    const c={...camera('Close',0,0,0),width:896,height:784,fov:36,up:1.04,pitch:-1}
    v.resetOptics()
    const {decodePair}=await import('./src/raster.js')
    window.capture63=async offset=>{
     const sim=frames[arrival+offset],p=sim.people.find(p=>p.id===id)
     Object.assign(sim.ego,{x:p.x-1.64,z:p.z-4.05,h:Math.PI-.3848})
     v.update(sim,w)
     const jpeg=v.sensor(sim,w,c,false,null,.96).split(',')[1]
     let raster
     if([-36,0,58,87,135,301,341,410].includes(offset)){
      const {depth,instance}=await v.raster(sim,c)
      const pair=decodePair(depth,instance,c.width,c.height)
      let pixels=0,feet=0
      for(let j=0;j<pair.instance.length;j++)if(pair.instance[j]===id+1&&pair.depth[j]>300&&pair.depth[j]<550){
       if(j>=c.width*c.height*.715)feet++
       pixels++
      }
      if(!feet)throw Error('Missing feet in raster')
      raster={pixels,feet}
     }
     return {tick:sim.tick,heading:p.h,speed:p.v,ground:p.ground,x:p.x,z:p.z,raster,jpeg}
    }
    let maxYaw=0
    for(let i=arrival-120;i<arrival+532;i++){
     const heading=f=>f.people.find(p=>p.id===id).h
     const angle=heading(frames[i])-heading(frames[i-1])
     maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))*180/Math.PI)
    }
    return {arrival,build,id,maxYaw}
   },id)
   console.log(info)
   assert.equal(info.build,before?'TaniWorld 0.62.0':'TaniWorld 0.63.0')
   const rows=[]
   const key=(before?'old':'new')+id
   for(const offset of preview?[-70,-52,-36,-29,-18,-12,-6,0,12,30,58,87,135,301,341,410]:Array.from({length:220},(_,i)=>i*3-126)){
    const {jpeg,...meta}=await page.evaluate(n=>window.capture63(n),offset)
    const file=preview?'preview'+id+'-'+offset:key+'-'+String(rows.length).padStart(4,'0')
    await writeFile(dir+'/'+file+'.jpg',Buffer.from(jpeg,'base64'))
    rows.push({offset,...meta})
    assert.deepEqual(errors,[])
   }
   if(!preview)await writeFile(dir+'/'+key+'.json',JSON.stringify({info,rows},null,1))
  }
 }finally{await close()}
}
