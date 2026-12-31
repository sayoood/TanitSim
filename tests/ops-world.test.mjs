// Operation center in the world: the fleet drives on the real roads and pavements of TaniWorld, among town traffic and people.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createSite,stepSite,siteZones,groundAt} from '../src/site.js'
import {opsLive,gapOf} from '../src/ops-live.js'
import {tableOf,taxiPath,at} from '../src/ops-path.js'
import table from '../src/ops-town-table.js'
const zone=siteZones.findIndex(z=>z.name==='Little Germany'),still={throttle:0,brake:1,steer:0}
function town(o){
 const sim=createSite(zone,{...siteZones[zone],from:undefined,quiet:true},{seed:o.seed,density:0,walkers:0,shopWalkers:0,start:{x:-1262,z:-10072,h:Math.PI/2}},{x:0,z:0,h:0,v:0,steer:0,throttle:0,braking:0,yaw:0,acc:0,gear:1});sim.ego.ghost=true
 const live=opsLive(sim,{taxiDemand:5,botDemand:5,walkDemand:5,...o},{parked:true});return {sim,M:live.mover,c:live.center,step(){sim.tick++;sim.time=sim.tick/60;stepSite(sim,still,1/60)}}
}
const T=town({taxis:8,bots:6,humanoids:4,seed:5}),jumps=[],deep=[],road=[],walls=[],left=new Set(),far=new Map(),MIN=9
test('drive for nine minutes',{timeout:240000},()=>{
 const last=new Map();for(let i=0;i<MIN*3600;i++){T.step()
  for(const u of T.M.units.values()){const b=u.body,q=last.get(u);assert.ok(Number.isFinite(b.x+b.z+b.h+b.v));if(q){const d=Math.hypot(b.x-q[0],b.z-q[1]);far.set(b.name,(far.get(b.name)??0)+d);if(d>(u.kind==='taxi'?.3:.06)&&u.s.state!=='workshop'&&!u.rebirth)jumps.push([b.name,d.toFixed(2),(i/60).toFixed(0)])}u.rebirth=false;last.set(u,[b.x,b.z]);if(u.at!=='home'&&Math.hypot(b.x-u.home.x,b.z-u.home.z)>8)left.add(b.name)
   if(i%12)continue;if(u.at!=='home'){const g=T.M.walls.gap(b.x,b.z,b.h,b.l,b.w,b.ground);if(g<-.03)walls.push([b.name,g.toFixed(2),(i/60).toFixed(0),b.x.toFixed(1),(-9000-b.z).toFixed(1)])}
   if(u.kind==='bot'&&u.at!=='home'&&!b.crossing&&groundAt(T.sim.world,b.x,b.z,b.ground).at?.type==='driving')road.push(b.name)
   for(const o of [...T.sim.cars,...T.sim.people]){if(o===b||o.fall||o.guestOf===u.s.id||u.moment||o.opsActor||Math.abs(o.x-b.x)>7||Math.abs(o.z-b.z)>7)continue;const k=o.kind==='person'?.7:1,g=gapOf(b.x,b.z,b.h,b.l,b.w,o.x,o.z,o.h??0,(o.l??.4)*k,(o.w??.5)*k);if(g<-.12)deep.push([b.name,o.name??o.kind,g.toFixed(2),(i/60).toFixed(0)])}}}
})
test('nobody jumps: every way starts where the last one ended',()=>assert.deepEqual(jumps.slice(0,5),[]))
test('nobody drives through somebody else',()=>assert.deepEqual(deep.slice(0,5),[]))
test('nobody drives or walks into houses, benches, posts or trees',()=>assert.deepEqual(walls.slice(0,5),[]))
test('no way of a taxi leads through something solid: every bay in use, every stop of the town',()=>{
 const w=T.sim.world,S=T.M.town.taxi.stops,bad=[],q={},see=(name,P)=>{if(!P)return;let g=9;for(let s=0;s<=P.length;s+=.25){const p=at(P,s,q);g=Math.min(g,T.M.walls.gap(p.x,p.z,p.h,4.95,1.96,p.y))}if(g<.04)bad.push([name,g.toFixed(2)])}
 for(const b of w.ops.homes){see('out '+b.i,taxiPath(w,{bay:b},{stop:S[3]}));see('in '+b.i,taxiPath(w,{lane:S[3].lane,m:S[3].m,d:S[3].d},{bay:b}))}
 for(let i=1;i<S.length;i++)see('stop '+i,taxiPath(w,{lane:S[i].lane,m:S[i].m,d:S[i].d},{stop:S[1+i%(S.length-1)]}))
 assert.deepEqual(bad,[])
})
test('delivery bots stay on the pavement and on crossings (limit E6)',()=>assert.deepEqual(road,[]))
test('taxis leave their bays, missions are done, few systems get stuck',()=>{
 // every third taxi (T-02, T-05, T-08) starts in the town, the others in the hall
 const n=T.c.numbers();assert.ok([...left].filter(k=>['T-01','T-03','T-04','T-06','T-07'].includes(k)).length>=2,'taxis on the road: '+[...left]);assert.ok(n.done.taxi>=3,JSON.stringify(n.done));assert.ok(T.M.stats.stuck<=3,'stuck '+T.M.stats.stuck+' '+T.M.stats.where?.join(' | '))
 assert.ok(T.M.stats.trips.length>=12,'trips '+T.M.stats.trips.length)
})
test('no free parking place, or a new order while it parks: a taxi never loses its way',()=>{
 const M=T.M,lane=T.sim.world.net.lanes,on=u=>u.kind==='taxi'&&u.at==='road'&&u.path&&u.s.leg&&!u.moment&&!u.own&&u.part!=null&&lane[u.part].junction==null
 let u=null;for(let i=0;i<7200&&!u;i++){T.step();u=[...M.units.values()].find(v=>on(v)&&v.to.stop&&v.path.length-v.S<7)}
 assert.ok(u,'a taxi that parks');const P=u.path;u.leg={};M.go(u.s);assert.equal(u.path,P,'first it ends the parking');assert.ok(u.later)
 let w=null;for(let i=0;i<7200&&!w;i++){T.step();w=[...M.units.values()].find(v=>on(v)&&v.path.length-v.S>30)}
 assert.ok(w,'a taxi on the road');for(let k=1;k<M.town.taxi.stops.length;k++)if(!M.spots.has('taxi'+k))M.spots.set('taxi'+k,{})
 w.path=null;M.plan(w);assert.ok(w.path,'every place is taken: it keeps moving');assert.ok(w.spot!=null||w.seek)
})
test('the table of the fast mode is the table of the world',()=>assert.deepEqual(JSON.parse(JSON.stringify(tableOf(T.sim.world))),table))
test('same seed, same world: two short runs end at the same places',{timeout:120000},()=>{
 const run=()=>{const t=town({taxis:4,bots:4,humanoids:2,seed:9});for(let i=0;i<3600;i++)t.step();return [...t.M.units.values()].map(u=>[u.body.name,u.body.x,u.body.z,u.s.state]).concat([t.c.checksum()])}
 assert.deepEqual(run(),run())
})
