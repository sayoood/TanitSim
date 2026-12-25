// Orthogonal marker planes. Compare camera Z, occlusion, IDs and colour centroids.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1280,784,'?test')
try{
 const results=await page.evaluate(async()=>{
  const T=await import('three')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {camera,lensPreset,calibrate}=await import('./src/data.js')
  const {cameraTransform,pixel}=await import('./src/projection.js')
  const {decodeMap}=await import('./src/raster.js')
  const {skies}=await import('./src/view.js')
  const {scene,cam,sensor,raster}=lab.view
  const sim=lab.state,e=sim.ego
  scene.children.forEach(o=>o.visible=false)
  scene.fog=null;scene.background=null
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const cams=[camera(),...[-.12,.13].map((cornerK,i)=>({...camera('radial'+i),...lensPreset,auto:false,noise:0,cornerK,roll:12.3,yaw:-62,pitch:6,up:2.52,width:1057,height:603})),...calibratedRig()]
  const result=[]
  for(const [k,c] of cams.map(calibrate).entries()){
   const W=c.width,H=c.height
   ctx.canvas.width=W;ctx.canvas.height=H
   e.h=.39*k;e.x=17*k;e.z=12*k-41
   const grab=async()=>{
    const bytes=await sensor(sim,skies,c,true)
    const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
    ctx.drawImage(image,0,0);image.close()
    return ctx.getImageData(0,0,W,H).data
   }
   await grab()
   const planes=[]
   // Equal angular sizes for the first two planes. The rear plane is fully occluded.
   const targets=[[.045,-.012,6.123,1601,.105],[.045,-.012,52.017,60001,.07],[-.389,.166,81.272,257,.055],[.364,-.157,18.022,65534,.055]]
   for(const [right,down,z,code,size] of targets){
    const plane=new T.Mesh(new T.PlaneGeometry(z*size,z*size),new T.MeshBasicMaterial({color:0xffffff,toneMapped:false}))
    plane.quaternion.copy(cam.quaternion)
    plane.position.set(z*right,-z*down,-z).applyQuaternion(cam.quaternion).add(cam.position)
    plane.userData.rasterId=code
    scene.add(plane);planes.push(plane)
   }
   const before=await grab(),maps=await raster(sim,c),after=await grab()
   const depth=decodeMap(maps.depth,W,H),id=decodeMap(maps.instance,W,H)
   let changed=0,unexpected=0
   for(let i=0;i<before.length;i++)if(before[i]!==after[i])changed++
   const codes=new Map(targets.map((target,i)=>[target[3],i]))
   const stats=targets.map((a,i)=>{
    const point=cameraTransform(e,c)(...planes[i].position.toArray())
    const [u,v]=pixel(c,point)
    return {u,v,z:point[2],id:a[3],expected:Math.round(100*a[2]),count:0,sumU:0,sumV:0,wrong:0,lit:0,cx:0,cy:0}
   })
   for(let i=0;i<id.length;i++){
    const u=i%W+.5,v=Math.floor(i/W)+.5
    if(id[i]===0?depth[i]!==0:!codes.has(id[i]))unexpected++
    if(codes.has(id[i])){
     const s=stats[codes.get(id[i])]
     s.count++;s.sumU+=u;s.sumV+=v
     if(depth[i]!==s.expected)s.wrong++
    }
    const value=before[4*i]
    if(value>48)for(const s of stats)if(s.id!==60001&&Math.abs(u-s.u)<W*.1&&Math.abs(v-s.v)<H*.22){
     s.lit+=value;s.cx+=u*value;s.cy+=v*value
    }
   }
   for(const s of stats)if(s.count){
    s.shift=Math.hypot(s.sumU/s.count-s.u,s.sumV/s.count-s.v)
    s.rgbShift=Math.hypot(s.cx/s.lit-s.sumU/s.count,s.cy/s.lit-s.sumV/s.count)
   }
   result.push({name:c.name,W,H,changed,unexpected,stats})
   for(const p of planes){p.removeFromParent();p.geometry.dispose();p.material.dispose()}
  }
  return result
 })
 await writeFile('evidence/depth-check.json',JSON.stringify(results,null,2))
 for(const cam of results){
  console.log(cam.name,'unexpected',cam.unexpected,'RGB components changed',cam.changed,cam.stats.map(s=>[s.count,s.wrong,s.shift?.toFixed(3),s.rgbShift?.toFixed(3)]))
 }
 for(const cam of results){
  assert.equal(cam.unexpected,0);assert.equal(cam.changed,0)
  for(const s of cam.stats){
   assert.equal(s.wrong,0)
   if(s.id===60001)assert.equal(s.count,0)
   else {assert.ok(s.count>180);assert.ok(s.shift<1);assert.ok(s.rgbShift<1)}
  }
 }
}finally{await close()}
