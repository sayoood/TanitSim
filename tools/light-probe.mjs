import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1440,874,'?test')
const report={studies:[]}
const scenes=[
 [0,26,{hour:6.84,azimuth:-99,clouds:.09,fog:.29},{pitch:4}],
 [9,1360,{hour:7.18,azimuth:-12,fog:.24,clouds:.04},{pitch:5}],
 [9,1392,{hour:21.65,rain:.31,clouds:.44},{yaw:44,pitch:5}],
 [9,1470,{hour:12.52,azimuth:57,clouds:.13},{yaw:37,pitch:3}]
]
try{
 const stats=await page.evaluate(()=>({stats:lab.view.lightStats,walls:lab.view.world.walls}))
 await writeFile('evidence/daylight-walls.json',JSON.stringify(stats,null,2))
 for(const [i,[z,t,weather,pose]] of scenes.entries()){
  const data=await page.evaluate(async({z,t,weather,pose})=>{
   const {skies}=await import('./src/view.js'),{camera}=await import('./src/data.js')
   lab.setMode(1);lab.reset(z);lab.advance(t)
   const {view,state:s}=lab,c={...camera('probe'),up:1.55,width:1440,height:810,fov:87,...pose}
   const gl=view.renderer.getContext(),W=c.width,H=c.height,canvas=document.createElement('canvas')
   canvas.width=W*2;canvas.height=H*2
   const ctx=canvas.getContext('2d',{alpha:false})
   function shoot(bounce,shafts){
    const w={...skies,...weather,bounce,shafts}
    view.update(s,w);view.show(s,w,'sensor',null,null,c)
    const p=new Uint8Array(W*H*4)
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,p)
    if(gl.getError()!==gl.NO_ERROR)throw Error('GL error')
    return p
   }
   function compare(A,B){
    let delta=0,shift=0,moved=0,highest=0
    for(let i=0;i<A.length;i+=4){
     let max=0
     for(let k=0;k<3;k++){
      const d=B[i+k]-A[i+k]
      delta+=Math.abs(d);shift+=d
      max=Math.max(max,Math.abs(d))
     }
     if(max>0)moved++
     highest=Math.max(highest,max)
    }
    return {changed:moved,meanDelta:delta/(3*W*H),meanSigned:shift/(3*W*H),peak:highest}
   }
   const frames=[]
   for(const [bounce,shafts] of [[0,0],[1,0],[0,1],[1,1]]){
    frames.push(shoot(bounce,shafts))
    ctx.drawImage(view.renderer.domElement,W*bounce,H*shafts)
   }
   const repeat=compare(frames[0],shoot(0,0))
   const lens={...c,optics:true,auto:false,cornerK:0,noise:0,vignette:0,sigma:.8,veil:0}
   const optical=[]
   for(const k of [0,1]){
    const w={...skies,...weather,bounce:k,shafts:k}
    view.update(s,w);view.sensor(s,w,lens)
    const p=new Uint8Array(W*H*4)
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,p);optical.push(p)
   }
   const {x,z:worldZ,h}=s.ego
   return {z,t,weather,c,x,worldZ,h,repeat,bounce:compare(frames[0],frames[1]),shafts:compare(frames[0],frames[2]),both:compare(frames[0],frames[3]),optical:compare(...optical),sheet:canvas.toDataURL('image/jpeg',.955)}
  },{z,t,weather,pose})
  const {sheet,...meta}=data
  await writeFile('evidence/lighting-'+i+'.jpg',Buffer.from(sheet.split(',')[1],'base64'))
  console.log(z,t,JSON.stringify({bounce:meta.bounce.changed,shafts:meta.shafts.changed,both:meta.both.changed,repeat:meta.repeat.changed,optical:meta.optical.changed}))
  report.studies.push(meta)
 }
 report.eco=await page.evaluate(async()=>{
  const {view,state}=lab
  lab.setQuality('Eco')
  const {skies}=await import('./src/view.js'),{camera}=await import('./src/data.js')
  const frames=[]
  for(const k of [0,1]){
   const w={...skies,hour:7.18,azimuth:-12,fog:.24,clouds:.04,bounce:k,shafts:k}
   view.update(state,w)
   frames.push(view.sensor(state,w,camera()))
  }
  return {equal:frames[0]===frames[1],glError:view.renderer.getContext().getError()}
 })
 await writeFile('evidence/daylight-ablation.json',JSON.stringify(report,null,2))
 assert.ok(report.eco.equal);assert.equal(report.eco.glError,0)
 for(const x of report.studies){
  assert.ok(x.repeat.peak<=1)
  assert.ok(x.bounce.changed>10000&&x.optical.changed>10000)
 }
 assert.equal(report.studies[2].shafts.changed,0)
 assert.ok(report.studies[0].shafts.changed>10000)
}finally{await close()}
