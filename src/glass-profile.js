import {heightOnGlass} from './wipers.js'
// One channel for the residual between the fitted surface and actual
// triangles. The sampler uses normalized unsigned bytes with linear filtering.
export const resolution=320
export const bounds=[-.85,-1.55,1.56,1.45]
const [x0,z0,w,h]=bounds,N=resolution
export function profile(pane,indices,arm){
 const grid=new Uint8Array(N*N).fill(128)
 const u=x=>(x-x0)/w*N-.5,v=z=>(z-z0)/h*N-.5
 const P=pane.map(([x,y,z])=>[u(x),y,v(z)])
 for(let k=0;k<indices.length;k+=3){
  const [a,b,c]=P[indices[k]],[d,e,f]=P[indices[k+1]],[g,i,j]=P[indices[k+2]]
  const det=(d-a)*(j-c)-(f-c)*(g-a)
  if(Math.abs(det)<1e-8)continue
  const left=Math.max(0,Math.ceil(Math.min(a,d,g))),right=Math.min(N-1,Math.floor(Math.max(a,d,g)))
  const near=Math.max(0,Math.ceil(Math.min(c,f,j))),far=Math.min(N-1,Math.floor(Math.max(c,f,j)))
  for(let z=near;z<=far;z++)for(let x=left;x<=right;x++){
   const alpha=((x-a)*(j-c)-(z-c)*(g-a))/det,beta=((z-c)*(d-a)-(x-a)*(f-c))/det
   if(alpha<0||beta<0||alpha+beta>1)continue
   const ref=heightOnGlass(x0+(x+.5)*w/N,z0+(z+.5)*h/N)
   const dy=b+alpha*(e-b)+beta*(i-b)-ref
   grid[x+N*z]=Math.max(0,Math.min(255,128+Math.round(dy*12500)))
  }
 }
 const strips=[{q:.095,lo:.240,hi:.855},{q:.177,lo:.644,hi:1.258}]
 const stations=strips.map(()=>new Float64Array(17).fill(Infinity))
 // Collect the lowest edge at the 17 actual rubber stations per strip.
 const samples=arm.map(([x,y,z])=>{
  const a=x+.68154,b=(z+1.42722)*1.03,r=Math.hypot(a,b)
  const q=b*Math.cos(.175)+a*Math.sin(.175)
  const s=q<.136?0:1,strip=strips[s]
  const t=(r-strip.lo)/(strip.hi-strip.lo)*16,station=Math.round(t)
  const dy=y-heightOnGlass(x,z)
  if(station>=0&&station<=16&&Math.abs(q-strip.q)<.011&&Math.abs(t-station)<.39){
   stations[s][station]=Math.min(stations[s][station],dy)
  }
  return {r,q,dy,t,s}
 })
 if(!stations.every(row=>row.every(Number.isFinite)))throw Error('Missing blade stations')
 const adjustment=new Float32Array(samples.length)
 for(const [k,{q,r,dy,t,s}] of samples.entries()){
  const m=Math.max(0,Math.min(16,t)),i=Math.min(15,Math.floor(m))
  const row=stations[s],low=row[i]+(row[i+1]-row[i])*(m-i)
  const blend=Math.max(0,Math.min(1,(r-.179)/.052))
  const rubber=Math.max(0,Math.min(1,(.032-Math.abs(q-strips[s].q))/.019))
  // Fade the correction out toward the metal support and the pivot.
  const blendY=Math.max(0,Math.min(1,(.037-dy)/.023))
  adjustment[k]=blend*rubber*blendY*Math.max(-dy+.00025,-low+.00025)
 }
 return {grid,adjustment}
}
