// Research sensor. Only calibrated forward pixels and the fixed rear axle offset.
// Ground projection is invalid on ramps. A clean patch is not proof of free space.
import {cameraTransform,pixel,sourceBounds} from './projection.js'
import {detector} from './signal-assist.js'

const median=a=>{
 a.sort((x,y)=>x-y)
 return .5*(a[(a.length-1)>>1]+a[a.length>>1])
}
function fit(pairs){
 if(pairs.length<7)return null
 const slopes=[]
 for(const [x,y] of pairs)for(const [a,b] of pairs)if(x-a>=2)slopes.push((y-b)/(x-a))
 if(!slopes.length)return null
 const m=median(slopes),c=median(pairs.map(([x,y])=>y-m*x)),w=median(pairs.map(p=>p[2]))
 const ok=pairs.filter(([x,y,width])=>Math.abs(y-m*x-c)<.17&&Math.abs(width-w)<.32)
 if(ok.length<7)return null
 const near=ok[0][0],far=ok.at(-1)[0]
 if(near>10||far-near<4)return null
 let sx=0,sy=0,xx=0,xy=0
 for(const [x,y] of ok){sx+=x;sy+=y;xx+=x*x;xy+=x*y}
 const n=ok.length,slope=(xy-sx*sy/n)/(xx-sx*sx/n),b=(sy-slope*sx)/n
 if(Math.abs(b)>3||Math.abs(slope)>.65)return null
 return {n,near,far,left_m:+b.toFixed(5),slope:+slope.toFixed(5),width_m:+median(ok.map(p=>p[2])).toFixed(4)}
}

export function roadProbe(cam,rear,divider=false){
 if(!Number.isFinite(rear)||rear<=0||rear>=2)throw Error('Missing rear axle offset')
 const lamps=detector(cam),tf=cameraTransform({x:0,z:0,h:0},cam),[mx,my]=sourceBounds(cam)
 const {width:W,height:H}=cam
 function sample(x,y){
  const q=tf(-y,.01,rear-x)
  if(q[2]<=0||Math.abs(q[0])>mx*q[2]||Math.abs(q[1])>my*q[2])return -1
  const [u,v]=pixel(cam,q)
  if(u<0||u>=W||v<0||v>=H)return -1
  return ((v|0)*W+(u|0))*4
 }
 // Calibrated stripe pairs on transverse slices, in rear axle coordinates.
 const grid=Array.from({length:27},(_,i)=>Int32Array.from({length:501},(_,j)=>sample(5+i*.5,(j-250)*.04)))
 const light=new Int16Array(501),scores=new Int16Array(501)
 function lane(p){
  const pairs=[],twins=[],outer=[]
  for(const [i,row] of grid.entries()){
   const x=5+i*.5
   for(let j=0;j<501;j++){
    const k=row[j]
    light[j]=k<0?-1:(19595*p[k]+38470*p[k+1]+7471*p[k+2]+32768)>>16
   }
   if(divider){
    // A ridge detector with 20 cm flanks suppresses both members of
    // a double white line. Score the two peaks and three valleys together.
    let best=0,center=null
    for(let j=7;j<494;j++){
     const y=(j-250)*.04
     if(y< -3.5||y>4.5||light[j-6]<0||light[j+6]<0)continue
     const middle=light[j]
     const a=light[j-3],b=light[j+3]
     if(Math.min(a,b)<82)continue
     const score=Math.min(a-Math.max(middle,light[j-6]),b-Math.max(middle,light[j+6]))
     if(score>32&&score>best){best=score;center=y}
    }
    if(center!==null)twins.push([x,center,.24])
    const marks=[]
    for(let j=6;j<495;j++){
     if(light[j]>=90&&light[j-5]>=0&&light[j+5]>=0&&light[j]-Math.max(light[j-5],light[j+5])>32)
      marks.push((j-250)*.04)
    }
    outer.push([x,marks])
   }
   for(let j=5;j<496;j++){
    const a=light[j-5],b=light[j+5]
    const score=2*light[j]+light[j-1]+light[j+1]-4*Math.max(a,b)
    scores[j]=a>=0&&b>=0&&light[j]>=100&&score>=136?score:0
   }
   let best=0,pair=null
   for(let j=6;j<495;j++){
    if(!scores[j]||scores[j]<scores[j-1]||scores[j]<=scores[j+1])continue
    for(let k=j-77;k>=Math.max(6,j-116);k--){
     if(scores[k]<=best||scores[k]<scores[k-1]||scores[k]<=scores[k+1])continue
     const y=(j+k-500)*.02,score=Math.min(scores[j],scores[k])
     if(Math.abs(y)<=.46*x&&score>best){best=score;pair=[x,y,(j-k)*.04]}
    }
   }
   if(pair)pairs.push(pair)
  }
  const line=fit(pairs)
  if(!divider)return {line}
  const left=fit(twins)
  if(left&&left.n>=12&&left.far-left.near>=6&&Math.abs(left.slope)<.22){
   // Require intermittent paint across the lane, at a plausible normal
   // distance. Without it, never infer an adjacent lane from a divider.
   const scale=Math.hypot(1,left.slope),width=3.7*scale
   const hits=outer.filter(([x,ys])=>ys.some(y=>Math.abs(y-(left.left_m+left.slope*x-width))<.13)).length
   const b=left.left_m-.5*width
   if(hits>=3&&Math.abs(b)<=2.65)
    return {line,divider:{...left,left_m:+b.toFixed(5),width_m:+width.toFixed(4),hits}}
  }
  return {line,divider:null}
 }
 // Project dense rows over the centre of the marking pair. Count suspicious
 // structure, colour, shadows and clipped samples, including transverse paint.
 function patch(p,line){
  if(!line)return null
  let valid=0,dark=0,bright=0,chroma=0,edges=0,total=0,maxBand=0,sum=0,squares=0
  for(let i=0;i<97;i++){
   const x=5.9+i*.1,mid=line.left_m+line.slope*x
   let last=null,band=0
   for(let j=-27;j<=27;j++){
    const k=sample(x,mid+j*.04)
    total++
    if(k<0){last=null;continue}
    const r=p[k],g=p[k+1],b=p[k+2],l=(r+2*g+b)>>2
    valid++;sum+=l;squares+=l*l
    if(l<23)dark++
    if(l>155)bright++
    if(Math.max(r,g,b)-Math.min(r,g,b)>46)chroma++
    if(last!==null&&Math.abs(l-last)>28){edges++;band++}
    last=l
   }
   maxBand=Math.max(maxBand,band)
  }
  return {valid,total,dark,bright,chroma,edges,maxBand,mean:valid?Math.round(sum/valid):0,
   contrast:valid?Math.round(Math.sqrt(Math.max(0,squares/valid-(sum/valid)**2))):0}
 }
 return rgba=>{
  const signal=lamps(rgba),{line,...optional}=lane(rgba)
  return {signal,lane:line,patch:patch(rgba,line),...optional}
 }
}

export function probeJPEG(cam,rear,divider=false){
 const probe=roadProbe(cam,rear,divider)
 const canvas=new OffscreenCanvas(cam.width,cam.height)
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
 if(!ctx)throw Error('No front camera decoder')
 return async bytes=>{
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
  try{
   if(bitmap.width!==cam.width||bitmap.height!==cam.height)throw Error('Front camera size changed')
   ctx.drawImage(bitmap,0,0)
   return probe(ctx.getImageData(0,0,cam.width,cam.height).data)
  }finally{bitmap.close()}
 }
}
