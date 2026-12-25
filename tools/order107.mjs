// Locate inter-session differences on the undistorted scene geometry.
import {launch} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const {page,close}=await launch(1500,930,'?test&vehicle=q4',null,150000)
try{
 const d=JSON.parse(readFileSync('evidence/drive106-stage-day-new-branch-continuous.json'))
 const result=await page.evaluate(async({hour,cfg,start,rows})=>{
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
    for(const mode of ['early','every','plain']){
     // Preserve Three's group and explicit order. Change just the tie breaker.
     renderer.setOpaqueSort((a,b)=>{
      let m=a.material.id-b.material.id
      if(mode==='early'&&Math.max(a.material.id,b.material.id)<185||mode==='every')m=-m
      if(mode==='plain')m=0
      return a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||m||a.z-b.z||a.id-b.id
     })
     const v=test()
     const shifts=v.patch.map((k,i)=>Math.abs(k-original.patch[i]))
     variants.push({mode,changed:shifts.filter(Boolean).length,peak:Math.max(...shifts),image:v.image})
    }
    renderer.setOpaqueSort(null)
    out.push({tick:s.tick,x,y,variants:[{mode:'normal',image},...variants]})
   }
   v.show(s,w,'front')
   const cmd=validateControl(row.answer,s.tick)
   for(let i=0;i<6;i++)step(s,cmd)
  }
  return out
 },d)

 const d0=JSON.parse(readFileSync('evidence/packets107-stage.json'))
 for(const r of result)for(const a of r.variants){
  const b=Buffer.from(a.image.split(',')[1],'base64')
  a.sha=createHash('sha256').update(b).digest('hex')
  a.sessions=d0.samples.filter(s=>s.pass===0&&s.hour===14.2&&s.tick===r.tick&&s.hashes.CAM_L0===a.sha).map(s=>s.session)
  delete a.image
  console.log(r.tick,a.mode,a.changed,a.peak,a.sessions)
 }
 writeFileSync('evidence/order107.json',JSON.stringify(result,null,2))
}finally{await close()}
