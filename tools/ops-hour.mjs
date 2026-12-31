// One hour of the fleet in the world, for several seeds: limits E3, E5, E6 and W3 of docs/notes-ops/concept.md
//   node --import ./tools/test-scene.mjs tools/ops-hour.mjs [seeds=4,5,6,7,8] [minutes=60] [workers=3]
// Twice the normal number of missions, 12 taxis, 10 bots, 4 humanoids. Result: docs/report-ops/results/world.json
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {writeFileSync,mkdirSync} from 'node:fs'
const FLEET={taxis:12,bots:10,humanoids:4,taxiDemand:4.4,botDemand:3.6,walkDemand:5}
if(!isMainThread){
 const {createSite,stepSite,siteZones,groundAt}=await import('../src/site.js'),{opsLive,gapOf}=await import('../src/ops-live.js')
 const zone=siteZones.findIndex(z=>z.name==='Little Germany'),still={throttle:0,brake:1,steer:0}
 const start=(seed,fleet)=>{const sim=createSite(zone,{...siteZones[zone],from:undefined,quiet:true},{seed,density:0,walkers:0,shopWalkers:0,start:{x:-1262,z:-10072,h:Math.PI/2}},{x:0,z:0,h:0,v:0,steer:0,throttle:0,braking:0,yaw:0,acc:0,gear:1});sim.ego.ghost=true;return {sim,live:opsLive(sim,{...fleet,seed},{parked:true}),step(){sim.tick++;sim.time=sim.tick/60;stepSite(sim,still,1/60)}}}
 parentPort.on('message',({seed,minutes})=>{
  const T=start(seed,FLEET),{sim,live}=T,M=live.mover,c=live.center,over=new Map(),solid=new Map(),ms=[];let road=0,top=0,walkers=0,seen=0
  // houses, benches, bins, posts, trees: nobody of the fleet may stand in them
  const wall=(who,b,w)=>{for(const o of M.walls.near(b.x,b.z)){const g=M.walls.to(o,b.x,b.z,b.h??0,b.l??.4,w,b.ground??0);if(g<-.03){const id=who+' in '+o.kind,q=solid.get(id)??{deep:0,seconds:0,t:sim.time};q.deep=Math.max(q.deep,-g);q.seconds+=.1;solid.set(id,q)}}}
  for(let i=0;i<minutes*3600;i++){
   const a=performance.now();T.step();ms.push(performance.now()-a);if(i%6)continue
   for(const u of M.units.values())if(u.at!=='home')wall(u.s.id,u.body,u.body.w)
   for(const g of M.guests.values())for(const a of g.list)if(!a.inside)wall('guest of '+a.guestOf,a,.35)
   if(i%30===0)for(const p of sim.people)if((p.opsTown||p.opsOut)&&p.guestOf==null&&!p.opsActor){seen++;if(M.walls.gap(p.x,p.z,p.h??0,.4,.35,p.ground??0)<-.03)walkers++}
   for(const u of M.units.values()){const b=u.body;if(u.kind==='bot'){top=Math.max(top,b.v*3.6);if(i%60===0&&u.at!=='home'&&!b.crossing&&groundAt(sim.world,b.x,b.z,b.ground).at?.type==='driving')road++}
    for(const o of [...sim.cars,...sim.people]){if(o===b||o.fall||Math.abs(o.x-b.x)>7||Math.abs(o.z-b.z)>7||o.guestOf===u.s.id||u.moment||o.opsActor)continue;const k=o.kind==='person'?.7:1,g=gapOf(b.x,b.z,b.h,b.l,b.w,o.x,o.z,o.h??0,(o.l??.4)*k,(o.w??.5)*k);if(g<-.03){const id=[b.name,o.name??o.kind].sort().join(' and '),q=over.get(id)??{deep:0,seconds:0,t:sim.time};q.deep=Math.max(q.deep,-g);q.seconds+=.1;over.set(id,q)}}}
  }
  const N=c.numbers(),ratio={};for(const [,t,kind,fast] of M.stats.trips)(ratio[kind]??=[]).push([+(t/fast).toFixed(4),Math.round(t),Math.round(fast)]);ms.sort((a,b)=>a-b)
  parentPort.postMessage({seed,done:N.done,cancelled:N.cancelled,km:N.km,trips:M.stats.trips.length,ratio,stuck:M.stats.stuck,fetched:M.stats.fetched??0,near:N.near,contacts:N.contacts,overlaps:[...over].map(([who,q])=>({who,cm:Math.round(q.deep*100),seconds:+q.seconds.toFixed(1),t:Math.round(q.t)})),solids:[...solid].map(([who,q])=>({who,cm:Math.round(q.deep*100),seconds:+q.seconds.toFixed(1),t:Math.round(q.t)})),walkers:walkers/Math.max(1,seen),slow:ms[Math.floor(ms.length*.999)],road,top:+top.toFixed(2),step:ms[ms.length>>1]})
 })
}else{
 const seeds=(process.argv[2]??'4,5,6,7,8').split(',').map(Number),minutes=+(process.argv[3]??60),rows=[],spread=l=>{const r=l.map(q=>q[0]).sort((a,b)=>a-b),at=f=>+r[Math.floor(f*(r.length-1))].toFixed(3);return {p10:at(.1),p90:at(.9),total:+(l.reduce((s,q)=>s+q[1],0)/l.reduce((s,q)=>s+q[2],0)).toFixed(3)}};let next=0;const t0=Date.now(),mid=l=>{l=[...l].sort((a,b)=>a-b);return l.length?+(l.length%2?l[l.length>>1]:(l[l.length/2-1]+l[l.length/2])/2).toFixed(3):null}
 await Promise.all(Array.from({length:Math.min(seeds.length,+(process.argv[4]??3))},()=>new Promise((done,fail)=>{const w=new Worker(new URL(import.meta.url)),give=()=>next<seeds.length?w.postMessage({seed:seeds[next++],minutes}):(w.terminate(),done());w.on('message',r=>{rows.push(r);console.log(((Date.now()-t0)/1000).toFixed(0)+' s, seed',r.seed,JSON.stringify(r.done),'stuck',r.stuck,'fetched',r.fetched,'overlaps',JSON.stringify(r.overlaps),'solid things',JSON.stringify(r.solids),'walkers',(r.walkers*100).toFixed(2)+' %','on the road',r.road,'top',r.top,'ms',r.step.toFixed(2),'slowest of 1000',r.slow.toFixed(1));give()});w.on('error',fail);give()})))
 rows.sort((a,b)=>a.seed-b.seed);const sum=f=>rows.reduce((s,r)=>s+f(r),0),all=k=>rows.flatMap(r=>r.ratio[k]??[])
 const result={seeds,minutes,fleet:FLEET,hours:seeds.length*minutes/60,missions:sum(r=>r.done.taxi+r.done.bot+r.done.humanoid),done:{taxi:sum(r=>r.done.taxi),bot:sum(r=>r.done.bot),humanoid:sum(r=>r.done.humanoid)},km:+sum(r=>r.km).toFixed(1),trips:sum(r=>r.trips),stuck:sum(r=>r.stuck),fetched:sum(r=>r.fetched),overlaps:rows.flatMap(r=>r.overlaps.map(o=>({seed:r.seed,...o}))),solids:rows.flatMap(r=>r.solids.map(o=>({seed:r.seed,...o}))),walkers:+(sum(r=>r.walkers)/rows.length).toFixed(5),slow:+Math.max(...rows.map(r=>r.slow)).toFixed(1),road:sum(r=>r.road),top:Math.max(...rows.map(r=>r.top)),ratio:Object.fromEntries(['taxi','bot','humanoid'].map(k=>[k,{n:all(k).length,median:mid(all(k).map(q=>q[0])),...spread(all(k))}])),step:mid(rows.map(r=>r.step))}
 const file=new URL('../docs/report-ops/results/world.json',import.meta.url);mkdirSync(new URL('.',file),{recursive:true});if(process.argv[5])writeFileSync(process.argv[5],JSON.stringify(Object.fromEntries(['taxi','bot','humanoid'].map(k=>[k,all(k)]))));else if(minutes>=60)writeFileSync(file,JSON.stringify(result,null,1));console.log(JSON.stringify(result,null,1))
}
