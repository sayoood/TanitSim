// Simulated time only. Waiting for a bridge reply does not age the route.
export const progressLimit=45*60
export const driveGain=4.3,rollingLoss=.13
export function belowResistance(e,config){
 return e.v===0&&e.braking===0&&config?.rolling!=='smooth'&&e.throttle>0&&e.throttle*driveGain<=rollingLoss
}
export function progressHint(sim){
 const t=sim.trip
 if(t?.driver!=='refe'||t.status!=='driving')return ''
 const ticks=sim.tick-t.progressTick
 if(ticks<360||ticks>=progressLimit)return ''
 const e=sim.ego
 const cause=e.braking>0?'Braking':belowResistance(e,sim.cfg)?'Low throttle at rest':
  e.throttle>0?'Throttle '+(100*e.throttle).toFixed(1)+'%':'No throttle'
 return cause+' · Under 1 m progress in '+Math.floor(ticks/60)+' s · '+Math.ceil((progressLimit-ticks)/60)+' s to timeout'
}
// Detect sustained low speed using consecutive stored samples only.
// A slow period can be deliberate, including at a traffic light.
export function lowSpeedEvents(rows,events){
 let start=-1,count=0,firstSlow=-1,replies=0
 function flush(end){
  if(start<0)return
  const seconds=(rows[end].tick-rows[start].tick)/60
  if(seconds>=5){
   const index=firstSlow<0?start:firstSlow
   events.push({code:'slow',title:'Below 0.1 m/s · '+replies+' replies',start,end,index,value:seconds,held:count})
  }
  start=-1;firstSlow=-1;count=0;replies=0
 }
 for(let i=0;i<rows.length;i++){
  const r=rows[i]
  if(start!==-1&&r.tick-rows[i-1].tick>3)flush(i-1)
  if(!r.syncRoute||Math.abs(r.v)>=.1||!Number.isFinite(r.v)){flush(i-1);continue}
  if(start<0)start=i
  if(r.belowResistance){if(firstSlow<0)firstSlow=i;count++}
  if(Number.isFinite(r.latency))replies++
 }
 flush(rows.length-1)
}
