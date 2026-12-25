import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const lens=process.argv.includes('--lens'),brown=process.argv.includes('--calibrated')
const {page,close}=await launch(1280,784,'?test')
try{
 const results=await page.evaluate(async ([lens,brown])=>{
  const {calibratedRig}=await import('./src/calibrated.js')
  const T=await import('three')
  const {cameraTransform,pixel}=await import('./src/projection.js')
  const {calibrate,refeRig,c1Rig,camera}=await import('./src/data.js')
  const {skies}=await import('./src/view.js')
  const sim=lab.state,view=lab.view,e=sim.ego
  const scene=view.scene
  scene.children.forEach(o=>o.visible=false)
  scene.fog=null;scene.background=new T.Color(0)
  const marker=new T.Mesh(new T.SphereGeometry(1,32,24),new T.MeshBasicMaterial({color:0xffffff,toneMapped:false}))
  scene.add(marker)
  const out=[],ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const custom={...camera('rolled',-84,.71,-2.015),width:1825,height:789,fov:84,roll:12.5,pitch:-6,up:2.13}
  const glass=[-.12,-.047,.096,.2].map((cornerK,i)=>({...custom,name:'glass'+i,optics:true,cornerK,auto:false,sigma:.78,vignette:.25,veil:0,noise:0}))
  for(const [index,rig] of (brown?[calibratedRig()]:lens?[glass]:[refeRig(),c1Rig(),[custom]]).entries())for(const c of rig.map(calibrate)){
   const errors=[],boundary=[]
   ctx.canvas.width=c.width;ctx.canvas.height=c.height
   for(const [i,[distance,offset,height]] of (brown?[[12,-.64,.302],[10,.65,.325],[26,-.34,-.275],[12,0,-.116],[42,.326,.059],[24,.53,-.214],[32,-.625,-.301],[15,.7,.1],[10,0,.022],[40,-.011,.303]]:lens?[[9,-.51,-.016],[18,.475,-.016],[20,-.59,.131],[20,-.59,.075],[8,.58,-.113],[12,.016,.149],[14,-.145,.162],[22,.114,.101]]:[[10,-.31,.1],[26,.18,-.086],[6,.086,.038],[12,0,-.116],[42,.326,.059]]).entries()){
    e.h=i*.71-.32;e.x=i*77-107;e.z=i*-67+14
    const a=e.h+Math.PI*c.yaw/180
    marker.position.set(e.x+c.right*Math.cos(e.h)+c.forward*Math.sin(e.h)+distance*(Math.sin(a)+offset*Math.cos(a)),c.up+distance*height,e.z+c.right*Math.sin(e.h)-c.forward*Math.cos(e.h)+distance*(-Math.cos(a)+offset*Math.sin(a)))
    marker.scale.setScalar(.012*distance)
    const p=cameraTransform(e,c)(...marker.position.toArray()),q=pixel(c,p)
    const dx=marker.position.x-e.x,dz=marker.position.z-e.z
    const local=[dx*Math.cos(e.h)+dz*Math.sin(e.h),marker.position.y,dx*Math.sin(e.h)-dz*Math.cos(e.h),1]
    const byMatrix=c.opticalFromRightUpForward.map(row=>row.reduce((s,v,k)=>s+local[k]*v,0))
    if(p.some((v,k)=>Math.abs(v-byMatrix[k])>1e-8))throw Error('extrinsic convention mismatch')
    // Render with the normal production path including worker JPEG compression.
    const jpeg=await view.sensor(sim,skies,c,true)
    const image=await createImageBitmap(new Blob([jpeg],{type:'image/jpeg'}))
    ctx.drawImage(image,0,0);image.close()
    const {data}=ctx.getImageData(0,0,c.width,c.height)
    let sum=0,x=0,y=0,top=0
    for(let j=0;j<data.length;j+=4){
     const weight=data[j]>22?data[j]:0
     if(!weight)continue
     if(j/4<c.width)top++
     sum+=weight;x+=(j/4%c.width+.5)*weight;y+=(Math.floor(j/4/c.width)+.5)*weight
    }
    if(sum<1000)throw Error('missing marker in '+c.name+' at '+q)
    const centre=[x/sum,y/sum],error=Math.hypot(centre[0]-q[0],centre[1]-q[1])
    // A clipped disk has a biased centroid, even when the projection is exact.
    // Keep an explicit boundary test against the rendered first scanline.
    const expectedRadius=c.K[0][0]*.012
    if(lens&&q[1]<expectedRadius){
     if(!top)throw Error('Missing truncated disk')
     boundary.push({expected:q,visibleCentre:centre,centroidBias:error,firstRowPixels:top})
    }else{
     if(top)throw Error('Unexpected image edge clipping')
     errors.push({expected:q,observed:centre,error})
    }
   }
   out.push({rig:brown?c.distortion:lens?c.distortion:['six','c1','custom'][index],name:c.name,errors,boundary})
  }
  return out
 },[lens,brown])
 const errors=results.flatMap(r=>r.errors.map(e=>e.error))
 const summary={samples:errors.length,clipped:results.reduce((n,r)=>n+r.boundary.length,0),maxPixelError:Math.max(...errors),meanPixelError:errors.reduce((s,v)=>s+v,0)/errors.length}
 console.log(summary);await writeFile(brown?'evidence/calibration-caltech.json':lens?'evidence/calibration-optical.json':'evidence/calibration.json',JSON.stringify({summary,results},null,2))
 assert.equal(summary.clipped,lens?2:0);assert.equal(summary.samples,brown?40:lens?30:55)
 assert.ok(summary.maxPixelError<.6)
}finally{await close()}
