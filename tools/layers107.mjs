// Locate inter-session differences on the undistorted scene geometry.
import {launch} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const {page,close}=await launch(1500,930,'?test&vehicle=q4',null,150000)
try{
 const d=JSON.parse(readFileSync('evidence/drive106-stage-day-new-branch-continuous.json'))
 const d0=JSON.parse(readFileSync('evidence/packets107-stage.json'))
 const result=await page.evaluate(async({hour,cfg,start,rows,keys})=>{
  const T=await import('three')
  const {beginTrip}=await import('./src/navigator.js')
  const {pilot,step}=await import('./src/sim.js')
  const {validateControl}=await import('./src/data.js')
  const {calibratedRig,buildGrid}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {skies}=await import('./src/view.js'),w={...skies,hour},v=lab.view,cams=calibratedRig()
  const s=beginTrip(2,12,'pilot',cfg),grid=buildGrid(),targets={1128:[168,250],1170:[327,257]}
  while(s.tick<start)step(s,pilot(s))
  s.trip.driver='refe'
  s.trip.spec={...s.trip.spec,driver:'refe'}
  v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
  const out=[]
  for(const row of rows.slice(0,11)){
   if(row.tick!==s.tick)throw Error('Wrong trajectory')
   v.update(s,w)
   const image=v.captureRig(s,w,cams,{},true).CAM_L0
   if(targets[s.tick]){
    const [x,y]=targets[s.tick],k=2*((511-y)*960+x)
    v.sensor(s,w,cams[1])

    const renderer=v.renderer
    const test=()=>{
     const image=v.sensor(s,w,cams[1])
     const gl=renderer.getContext(),buffer=new Uint8Array(4*32*32)
     gl.readPixels(x-16,512-y-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
     return {image,patch:Array.from(buffer)}
    }
    const original=test()

    const variants=[]
    const pool=new Map()
    v.scene.traverseVisible(o=>{if(o.isMesh&&o.material?.id<211&&!o.material.transparent)pool.set(o.material.id,o)})
    const digest=async image=>{
     const b=Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0))
     return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
    }
    const before=await digest(image)
    const expected=keys.find(k=>k[0]===s.tick&&k[2]!==before)[2]
    for(const [id,o] of pool){
     const m=o.material
     for(const side of [-1,1]){
      const cmp=x=>x.id===id?side*10000:x.id
      renderer.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||cmp(a.material)-cmp(b.material)||a.z-b.z||a.id-b.id)
      const trial=test()
      const shifts=trial.patch.map((k,i)=>Math.abs(k-original.patch[i]))
      const peak=Math.max(...shifts)
      if(!peak)continue
      const hash=await digest(trial.image)
      variants.push({id,side,peak,count:shifts.filter(Boolean).length,match:hash===expected,hash,name:o.name,geo:o.geometry.type,vertices:o.geometry.attributes.position.count,tex:m.map?.image?.width,map:m.map?.image?.src?.split('/').pop()?.slice(0,55),key:m.customProgramCacheKey?.().slice(0,42)})
     }
    }
    renderer.setOpaqueSort(null)
    out.push({tick:s.tick,variants,before,expected})
   }
   v.show(s,w,'front')
   const cmd=validateControl(row.answer,s.tick)
   for(let i=0;i<6;i++)step(s,cmd)
  }
  return out
 },{...d,keys:d0.samples.filter(s=>s.pass===0&&s.hour===14.2).map(s=>[s.tick,s.session,s.hashes.CAM_L0])})


 for(const r of result){console.log(r.tick,r.variants.length,r.variants.filter(a=>a.match))}
 writeFileSync('evidence/layers107.json',JSON.stringify(result,null,2))
}finally{await close()}
