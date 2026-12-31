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
const T=town({taxis:8,bots:6,humanoids:4,seed:5}),jumps=[],deep=[],road=[],walls=[],left=new Set(),far=new Map(),rides=new Map(),heads=[],out=new Map(),MIN=9;let doors=0
test('drive for nine minutes',{timeout:240000},()=>{
 const last=new Map();for(let i=0;i<MIN*3600;i++){T.step()
  for(const u of T.M.units.values()){const g=T.M.guests.get(u.s.id);if(u.kind!=='taxi')continue
   if(g&&g.m&&g.phase!=='wait'&&!g.noted?.includes(g.phase)){(g.noted??=[]).push(g.phase);const r=rides.get(g.m)??rides.set(g.m,{in:[],out:[]}).get(g.m);r[g.phase].push(g.list.map(a=>a.avatar).join())}
   // under the edge of the roof every guest bends below the top of the door, 1.742 m above the road
   if(g&&g.phase!=='wait'&&i%6===0&&u.at!=='home')for(const a of g.list){const X=a.x-u.body.x,Z=a.z-u.body.z,w=Math.abs(X*Math.cos(u.body.h)+Z*Math.sin(u.body.h));if(!T.sim.people.includes(a)||w<.8||w>1.05)continue;doors++;const top=(a.ground??u.body.ground)+(a.duckTo||(a.height??1.75))-u.body.ground;if(top>1.75)heads.push([u.body.name,g.phase,w.toFixed(2),top.toFixed(2)])}
   if(g?.phase==='wait'&&u.s.stage==='trip'&&u.s.state==='trip')rides.get(g.m)?.in.push('left at the stop')}
  if(i%60===0)for(const p of T.sim.people)if(p.leftAt!=null)out.set(p,T.M.time)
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
test('one ride, one group: who gets in gets out, and only once',()=>{
 const R=[...rides.values()],full=R.filter(r=>r.in.length&&r.out.length);assert.ok(full.length>=3,'rides with both ends '+full.length)
 assert.deepEqual(R.filter(r=>r.in.length>1||r.out.length>1||r.in.length&&r.out.length&&r.in[0]!==r.out[0]),[])
})
test('guests bend at the low door, and they stay in the town after the ride',()=>{
 assert.ok(doors>20,'moments in the door '+doors);assert.deepEqual(heads.slice(0,5),[])
 const early=[...out].filter(([p,t])=>t<T.M.time-1.5&&t-p.leftAt<55).map(([p,t])=>(t-p.leftAt).toFixed(0));assert.ok(out.size>=3,'guests who got out '+out.size);assert.deepEqual(early,[])
})
test('visitors of the operation center: from every bay a free way to the door of the hall',()=>{
 const M=T.M,bad=[];for(const b of T.sim.world.ops.homes){const s=M.bayStop({home:b}),w=[...s.way,...s.door(1)];for(let i=1;i<w.length;i++)if(M.walls.line(w[i-1][0],w[i-1][1],w[i][0],w[i][1],s.y)<0)bad.push([b.i,i])}
 assert.deepEqual(bad,[])
})
test('delivery bots stay on the pavement and on crossings (limit E6)',()=>assert.deepEqual(road,[]))
test('taxis leave their bays, missions are done, few systems get stuck',()=>{
 // every third taxi (T-02, T-05, T-08) starts in the town, the others in the hall; the nearest free one gets the mission
 const n=T.c.numbers();assert.ok([...left].filter(k=>['T-01','T-03','T-04','T-06','T-07'].includes(k)).length>=1,'taxis on the road: '+[...left]);assert.ok(n.done.taxi>=3,JSON.stringify(n.done));assert.ok(T.M.stats.stuck<=3,'stuck '+T.M.stats.stuck+' '+T.M.stats.where?.join(' | '))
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
