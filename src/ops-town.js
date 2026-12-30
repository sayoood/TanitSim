// Places of the service area with ways and times between them. The real table comes from the world (tools/ops-town.mjs writes public/ops-town.json);
// the small grid here is for tests and for a start without the world.
const {abs,hypot,round}=Math
const names=['Market','Station','School','Hospital','Library','Bakery','Town hall','Park gate','Pharmacy','Museum','Garden street','Mill','Church square','Sports hall','Post office','Hotel','Old bridge','Cinema','Clinic','Workshop street']
export function gridTown(){
 const make=(n,step,v,extra)=>{
  const stops=Array.from({length:n},(_,i)=>({name:names[i%names.length]+(i>=names.length?' '+(1+i/names.length|0):''),x:(i*7%5)*step+(i%3)*9,z:(i*3%4)*step+(i%2)*12}))
  const dist=stops.map(a=>stops.map(b=>a===b?0:round((abs(a.x-b.x)+abs(a.z-b.z))*1.15+60)))
  return {stops,dist,time:dist.map(r=>r.map(d=>d?d/v+extra:0)),depot:0,charge:0}
 }
 return {name:'Test grid',taxi:make(20,210,6.6,14),foot:make(20,95,1.25,18)}
}
export const kindTown=(town,kind)=>kind==='taxi'?town.taxi:town.foot
export const geo=(x,z)=>[50+(-z)/111320,10+x/71556]
