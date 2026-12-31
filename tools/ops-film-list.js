// Lists what every system of a film run does and when, to choose the moments of the film.
// It runs in the page of the film, not in Node: after some minutes both round the last digits differently, and the runs drift apart.
/** look(i) after step i of the run (60 steps a second); rows: [second, system, state, event, moment, at, x, y, heading, stop, party]. */
export function filmList({sim,live}){
 const rows=[],track=[],last=new Map(),mem=new Map(),r1=v=>+v.toFixed(1)
 return {rows,track,look(i){
  const t=+(i/60).toFixed(1)
  // twice a second: where every system, every person and every car that is not parked is; the cameras look for a free view in it
  if(i%30===0){const own={};for(const u of live.mover.units.values()){const b=u.body;own[u.s.id]=[r1(b.x),r1(b.z),+b.h.toFixed(2)]}
   track.push({u:own,p:sim.people.filter(p=>p.kind!=='robot'&&!p.ops).flatMap(p=>[r1(p.x),r1(p.z)]),c:sim.cars.filter(c=>!c.parked).flatMap(c=>[r1(c.x),r1(c.z)])})}
  if(i%6===0)for(const u of live.mover.units.values()){const b=u.body;if(u.kind==='taxi'||u.at!=='road')continue;const m=mem.get(u)??mem.set(u,{on:false,met:-99}).get(u)
   const row=what=>rows.push([t,u.s.id,what,'','',u.at,+b.x.toFixed(1),+(-9000-b.z).toFixed(1),+b.h.toFixed(2),'',''])
   if(!!b.crossing!==m.on){m.on=!!b.crossing;if(m.on)row('crosses')}
   // a person comes towards the robot and passes it
   if(b.v>.5&&!b.crossing&&i/60-m.met>=8&&sim.people.some(p=>p.opsTown&&p.v>.5&&Math.hypot(p.x-b.x,p.z-b.z)<1.5&&Math.cos((p.h??0)-b.h)<-.7)){m.met=i/60;row('meets')}}
  for(const u of live.mover.units.values()){const k=u.s.state+(u.s.event?':'+u.s.event.k:'')+(u.moment?'*'+u.moment.id+u.moment.phase:'')+'|'+u.at;if(last.get(u)===k)continue;last.set(u,k)
   const b=u.body,S=live.town.taxi.stops[u.spot];rows.push([t,u.s.id,u.s.state,u.s.event?.k??'',u.moment?u.moment.id+({run:' run',end:' end'}[u.moment.phase]??''):'',u.at,+b.x.toFixed(1),+(-9000-b.z).toFixed(1),+b.h.toFixed(2),u.at==='stop'&&u.kind==='taxi'?S?.kind+' '+S?.name:'',u.s.mission?.party??''])}}}
}
