// Use a manually verified planar road patch from each private reference.
// The reviewed corners exclude the vehicle, horizon, route overlay and lines.
// This is a relative texture, not an absolute scale or an albedo estimate.
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
const patches=[
 ['road7',[225,287],[383,287],[357,380],[78,380]],
 ['road63',[363,346],[398,346],[386,381],[338,381]],
 ['road105',[432,299],[476,299],[538,381],[421,381]],
 ['road7',[468,290],[507,290],[549,379],[470,379]]
]
const N=128,clamp=x=>Math.max(0,Math.min(1,x))
function rectify([name,a,b,c,d]){
 const width=810,height=384
 const pixels=execFileSync('ffmpeg',['-v','error','-i','references/'+name+'.jpg','-f','rawvideo','-pix_fmt','gray','pipe:1'],{windowsHide:true})
 if(pixels.length!==width*height)throw Error('Recheck approved source dimensions '+name+' '+pixels.length)
 // Map the unit square through a projective transform, preserving straight lines.
 const sx=a[0]-b[0]+c[0]-d[0],sy=a[1]-b[1]+c[1]-d[1]
 const X=b[0]-c[0],Y=b[1]-c[1],U=d[0]-c[0],V=d[1]-c[1]
 const g=(sx*V-sy*U)/(X*V-Y*U),h=(X*sy-Y*sx)/(X*V-Y*U)
 const values=[],mean=[],med=[]
 for(let j=0;j<N;j++){
  const row=[]
  for(let i=0;i<N;i++){
   const u=(i+.5)/N,v=(j+.5)/N
   const f=k=>(a[k]*(1-u-v)+b[k]*u*(1+g)+d[k]*v*(1+h))/(1+g*u+h*v)
   const x=f(0),y=f(1),xi=Math.floor(x),yi=Math.floor(y),p=yi*width+xi
   if(xi<0||yi<0||xi+1>=width||yi+1>=height)throw Error('Invalid quad')
   const sample=q=>pixels[q]*(xi+1-x)+pixels[q+1]*(x-xi)
   const l=sample(p)*(yi+1-y)+sample(p+width)*(y-yi)
   row.push(l);values.push(l)
  }
  med.push(row.sort((a,b)=>a-b)[N/2])
 }
 // Suppress low-frequency sky gradients. Reject a patch with strong outliers
 // before mixing any data. Taper edges back to a neutral scalar for tiling.
 for(let j=0;j<N;j++){
  const s=med.slice(Math.max(0,j-12),Math.min(N,j+13))
  mean.push(s.reduce((a,b)=>a+b)/s.length)
 }
 const dev=values.map((v,i)=>v-mean[Math.floor(i/N)])
 const rms=Math.sqrt(dev.reduce((a,b)=>a+b*b,0)/dev.length)
 const extremes=dev.filter(v=>Math.abs(v)>26).length
 console.log(name,Math.round(rms*100)/100,extremes)
 if(rms>12||extremes>12)throw Error('Inspect source for obstruction or lettering')
 return dev.map((v,i)=>{
  const x=i%N,y=Math.floor(i/N)
  const taper=clamp(Math.min(x,N-1-x,y,N-1-y)/14)
  return Math.round(160+Math.min(72,Math.max(-72,10*v))*taper)
 })
}
export function relief(){
 const samples=patches.map(rectify)
 const data=Buffer.alloc(4*N*N)
 for(let y=0;y<2*N;y++)for(let x=0;x<2*N;x++)data[y*N*2+x]=samples[Math.floor(x/N)+2*Math.floor(y/N)][y%N*N+x%N]
 return data
}
if(process.argv[1]?.endsWith('surface-samples.mjs'))writeFileSync('lane-relief.pgm',Buffer.concat([Buffer.from('P5\n256 256\n255\n'),relief()]))
