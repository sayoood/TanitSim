import {rearOffset} from './catalog.js'
// Short history of vehicle tire centers, fixed to simulation ticks.
// Position is quantized to 1 cm before drawing and recording.
export const spacing=6,duration=360,capacity=18
const {round,cos,sin,hypot}=Math
export function impressions(sim,snow,rain=0){
 const wet=snow<=0&&rain>.03
 if(!!sim.snowTracksWet!==wet){
  delete sim.snowTracks
  if(wet)sim.snowTracksWet=true
  else delete sim.snowTracksWet
 }
 if(!wet&&!(snow>0)){if(sim.snowTracks)delete sim.snowTracks;return}
 const {ego,cars,tick}=sim
 let history=sim.snowTracks??=[]
 const previous=history.at(-1)
 if(previous&&tick>=previous.tick&&tick-previous.tick<spacing)return
 if(previous&&tick-previous.tick!==spacing)history=sim.snowTracks=[]
 const dist=a=>(a.x-ego.x)**2+(a.z-ego.z)**2
 const close=cars.filter(c=>!c.elevated&&dist(c)<68*68).sort((a,b)=>dist(a)-dist(b)).slice(0,capacity-1)
 const tracks=[ego,...close].map((e,i)=>{
  const rear=e.kind==='bus'?3.02:e.kind==='truck'?1.775:rearOffset(e)
  const x=e.x-sin(e.h)*rear,z=e.z+cos(e.h)*rear
  return [i?(e.trackId??e.id):-1,round(x*100),round(z*100),round(e.h*1000),e.kind==='bus'||e.kind==='truck'?98:81]
 })
 history.push({tick,tracks})
 while(tick-history[0].tick>(wet?90:duration))history.shift()
}
// Include a complete history at the beginning of every archive, and
// just one new 10 Hz row at subsequent samples. This survives random seeks.
export function trackRecord(s,last){
 const a=s.snowTracks
 if(!a?.length)return {}
 const end=a.at(-1)
 if(last==null)return {imprints:a,resetImprints:true}
 if(end.tick<=last)return {}
 return a.length===1?{imprints:a,resetImprints:true}:{imprints:[end]}
}
export function checkTracks(f){
 if(!Object.hasOwn(f,'imprints'))return
 const bad=()=>{throw Error('Invalid tire track history')}
 const records=f.imprints
 if(!Array.isArray(records)||!records.length||records.length>(f.resetImprints===true?1+duration/spacing:1))bad()
 let prior=null
 for(const row of records){
  if(!Number.isSafeInteger(row?.tick)||row.tick<0||row.tick>f.tick||f.tick-row.tick>duration+spacing||
    prior!=null&&row.tick!==prior+spacing||!Array.isArray(row.tracks)||!row.tracks.length||row.tracks.length>capacity)bad()
  prior=row.tick
  const owners=new Set()
  for(const a of row.tracks){
   if(!Array.isArray(a)||a.length!==5||!a.every(Number.isSafeInteger)||owners.has(a[0])||Math.abs(a[1])>1e6||
    Math.abs(a[2])>1e6||Math.abs(a[3])>1e9||![81,98].includes(a[4]))bad()
   owners.add(a[0])
  }
 }
 if(f.tick-prior>=spacing)bad()
}
export function trackHistory(rows,i){
 const end=rows[i].tick,result=[]
 for(let j=i;j>=0&&rows[j].tick>=end-duration-spacing;j--){
  const r=rows[j]
  if(!r.imprints)continue
  for(let k=r.imprints.length-1;k>=0;k--){
   const frame=r.imprints[k]
   if(!result.length||frame.tick===result.at(-1).tick-spacing)result.push(frame)
   if(result.length>=1+duration/spacing)return result.reverse()
  }
  if(r.resetImprints)break
 }
 return result.reverse()
}
export function strokes(history,draw){
 if(history?.length<2)return
 const last=history.at(-1).tick
 let previous
 for(const {tracks,tick} of history){
  const next=new Map()
  for(const [id,X,Z,angle,offset] of tracks){
   const h=angle*.001,dx=cos(h)*offset*.01,dz=sin(h)*offset*.01
   const x=X*.01,z=Z*.01
   const old=previous?.get(id)
   next.set(id,{x,z,dx,dz})
   if(!old)continue
   const travel=hypot(old.x-x,old.z-z)
   // Break a stroke on respawn or missing observations.
   if(travel<.01||travel>7.5)continue
   for(const a of [-1,1])draw(old.x+a*old.dx,old.z+a*old.dz,x+a*dx,z+a*dz,(last-tick)/duration,offset===98,id)
  }
  previous=next
 }
}

