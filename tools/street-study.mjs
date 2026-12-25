// Author with the actual renderer. The reference pass only overrides v22's
// modules. Same traffic, geometry coordinates, camera and environment.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before'),version=legacy?'22':'23'
const prefix='evidence/street-'+version
const errors=[]
const {page,close}=await launch(1600,964,'?test',async page=>{
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
 if(legacy)for(const path of ['world.js','pavement.js','plaza.js','lighting.js','view.js','sim.js']){
  const body=await readFile('checkpoint22/src/'+path,'utf8')
  await page.route('**/src/'+path,r=>r.fulfill({contentType:'text/javascript',body}))
 }
})
const frames=[]
try{
 await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {renderer,cam}=lab.view
  const gl=renderer.getContext()
  const clear={density:0,walkers:0,sideTraffic:0,promenade:0,transit:0,circleCars:0,bike:0}
  const tickTo=(s,t)=>{while(s.tick<t)step(s,pilot(s))}
  const snapshot=(s,w={},view='front',drone={})=>{
   Object.assign(lab.state,s)
   lab.configure({hour:14.2,clouds:.25,...w},drone)
   lab.chooseView(view);lab.render()
   return {jpg:document.getElementById('world').toDataURL('image/jpeg',.965),
    tick:s.tick,contacts:s.contacts,meters:s.meters,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,
    glError:gl.getError(),x:s.ego.x,z:s.ego.z,cam:cam.position.toArray()}
  }
  window.frame=key=>{
   if(key==='report'){
    const s=createSim()
    for(let i=0;i<4500;i++)step(s,{steer:0,brake:+(i>=816&&i<1170||i>=1296),throttle:+(i<236||i>=1170&&i<1296)})
    return snapshot(s,{},'drone',{back:8.4,height:3.71,tilt:13.6,fov:57})
   }
   if(key==='ramp'){
    const s=createSim(0,clear);tickTo(s,348)
    return snapshot(s,{hour:12.9},'drone',{back:.4,height:4.7,tilt:31,side:7.6,fov:49})
   }
   if(key==='circle'){const s=createSim(2);tickTo(s,505);return snapshot(s)}
   if(key==='a6'){const s=createSim(13);tickTo(s,521);return snapshot(s)}
   if(key==='country'){const s=createSim(14);tickTo(s,334);return snapshot(s)}
   if(key==='promenade'){const s=createSim(8);tickTo(s,412);return snapshot(s)}
   const s=createSim(0,clear)
   tickTo(s,key==='signal'?986:key==='crossing'?374:888)
   if(key==='signal')return snapshot(s,{hour:16.5},'drone',{back:2.5,height:4.71,tilt:0,side:1.55,fov:24})
   if(key==='wet')return snapshot(s,{hour:18.47,clouds:.78,rain:.78})
   if(key==='night')return snapshot(s,{hour:22.3,rain:.38})
   if(key==='lane')return snapshot(s,{hour:15,azimuth:117},'drone',{back:5,height:3.9,tilt:31,side:4.4,fov:66})
   return snapshot(s)
  }
  const {calibratedRig}=await import('./src/calibrated.js')
  const {calibrate}=await import('./src/data.js')
  const {pixel,cameraTransform}=await import('./src/projection.js')
  const {span}=await import('./src/promenade.js')
  window.signalTest=async()=>{
   const readings=[],c=calibratedRig()[0],lens=calibrate(c)
   const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{willReadFrequently:true})
   canvas.width=c.width;canvas.height=c.height
   const sheet=document.createElement('canvas'),detail=sheet.getContext('2d')
   sheet.width=720;sheet.height=360;detail.imageSmoothingEnabled=false
   const crops=[]
   for(const side of [false,true])for(const offset of [1.864,5.564])for(const stop of [false,true])for(const green of [false,true]){
    const s=createSim(0,clear)
    const gap=stop?(side?18.4:30):46
    const e=s.ego
    if(side)Object.assign(e,{x:gap,z:-186-offset,h:-Math.PI/2,u:span-gap,s:186+offset,d:gap,lateral:offset})
    else Object.assign(e,{x:offset,z:-186+gap,h:0,s:186-gap,d:offset})
    s.time=(side===green)?15:4;s.tick=s.time*60
    const w={...skies,hour:14.2,clouds:.25}
    lab.view.update(s,w)
    const jpg=lab.view.sensor(s,w,c,false)
    const im=new Image()
    im.src=jpg;await im.decode();g.drawImage(im,0,0)
    const idx=green?2:0
    const target=side?[-13.53+.254,6.01-idx*.46,-186-(offset>4?5.75:2.41)]:[3.1,5.56+.439-idx*.438,-186+10.91+.223]
    const point=cameraTransform(e,lens)(...target)
    const [x,y]=pixel(lens,point).map(Math.round)
    const r=Math.ceil(772.5*.177/point[2])+1
    const data=g.getImageData(x-r,y-r,r*2+1,r*2+1).data
    let visible=0,opposing=0,peak=0
    for(let k=0;k<data.length;k+=4){
     const a=data[k+Number(green)],b=data[k+Number(!green)]
     if(a>135&&a-b>47&&a-data[k+2]>24)visible++
     if(b>135&&b-a>47&&b-data[k+2]>24)opposing++
     peak=Math.max(peak,a)
    }
    const n=readings.length
    detail.drawImage(canvas,x-15,y-15,30,30,n%8*90,Math.floor(n/8)*180,90,90)
    detail.fillStyle='#19242c';detail.fillRect(n%8*90,Math.floor(n/8)*180+90,90,90)
    detail.fillStyle='#fff';detail.font='13px Segoe UI'
    detail.fillText((side?'Side':'Main')+' '+(offset>4?'outer':'inner'),n%8*90+8,Math.floor(n/8)*180+110)
    detail.fillText(gap+' m',n%8*90+8,Math.floor(n/8)*180+131)
    detail.fillText(visible+' pixels',n%8*90+8,Math.floor(n/8)*180+153)
    readings.push({side,offset,gap,green,x,y,r,visible,opposing,peak})
   }
   return {readings,sheet:sheet.toDataURL('image/png')}
  }
  window.runBench=()=>{
   const s=createSim(),w={...skies},v=lab.view
   const pixels=new Uint8Array(4)
   function batch(n){
    for(let i=0;i<n;i++){
     step(s,pilot(s));v.update(s,w);v.show(s,w,'front')
    }
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   }
   batch(30)
   const start=performance.now(),times=[]
   for(let i=0;i<40;i++){const t=performance.now();batch(6);times.push((performance.now()-t)/6)}
   const elapsed=performance.now()-start
   return {msPerFrame:times,frames:240,elapsed,fps:240000/elapsed,quality:'Balanced',view:'front',resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],contacts:s.contacts,glError:gl.getError()}
  }
 })
 for(const key of ['report','crossing','signal','lane','ramp','wet','night','circle','a6','country','promenade']){
  const {jpg,...details}=await page.evaluate(key=>frame(key),key)
  assert.equal(details.glError,0)
  assert.equal(details.contacts,0)
  assert.deepEqual(errors,[])
  frames.push({key,...details})
  await writeFile(prefix+'-'+key+'.jpg',Buffer.from(jpg.split(',')[1],'base64'))
  console.log(key,details.tick,details.calls,details.triangles)
 }
 const perf=await page.evaluate(()=>runBench())
 assert.equal(perf.glError,0)
 assert.deepEqual(errors,[])
 const {sheet,readings}=await page.evaluate(()=>signalTest())
 await writeFile(prefix+'-lenses.png',Buffer.from(sheet.split(',')[1],'base64'))
 console.log('signal pixels',readings.map(r=>r.visible))
 await writeFile(prefix+'.json',JSON.stringify({frames,perf,readings},null,2))
 assert.ok(readings.every(r=>r.visible>2&&r.visible>r.opposing))
 assert.deepEqual(errors,[])
 console.log('front bench',perf.fps,perf.resolution)
}finally{await close()}
