// The large map of build 0.120: the old map inside it stays as it was, new roads
// join smoothly, traffic merges, and every new exit leads somewhere.
import test from 'node:test'
import assert from 'node:assert/strict'
import {ring} from '../src/ring.js'
import {compile,checkNet} from '../src/net.js'
import {siteWorld,siteZones} from '../src/site.js'
import * as S from '../src/sim.js'
const {hypot,abs,atan2,sin,cos,PI,max}=Math,wrap=a=>atan2(sin(a),cos(a)),w=siteWorld('land'),{net}=w,old=siteWorld('ring').net,fresh=r=>+r.id>=5000
test('the large map has no structural error and contains every road of the old one under its old number',()=>{
 const a=ring().net,b=ring({wide:true}).net;assert.deepEqual(checkNet(b),[])
 const by=new Map(b.roads.map(r=>[r.id,r]));for(const r of a.roads){const q=by.get(r.id);assert.ok(q,r.name);assert.equal(q.name,r.name);assert.equal(q.junction,r.junction)}
 assert.ok(!a.roads.some(fresh),'the old map has no new numbers');assert.ok(b.roads.findIndex(fresh)===a.roads.length,'new roads stand behind the old ones')
})
test('old starts keep their place in the list, new ones stand behind the filmed streets',()=>{
 const at=n=>siteZones.findIndex(z=>z.name===n);assert.equal(at('Little Germany'),0);assert.equal(at('TanitRLGym'),9)
 for(const n of ['Motorway A 90','Service Area East','Motorway Cross','Southern Motorway','Country Roads'])assert.ok(at(n)>at('TanitRLGym')&&siteZones[at(n)].site==='land',n)
 // The nine old starts, and the operation center behind all others.
 assert.ok(siteZones.filter(z=>z.site==='ring'&&z.name!=='Operation Center').length===9)
 assert.equal(at('Operation Center'),siteZones.length-1)
})
test('lanes join without gap, bend or step',()=>{
 let n=0;for(const l of net.lanes)for(const q of l.next){if(!fresh(l.road)&&!fresh(q.road))continue;n++;const i=l.n-1,t=l.road.name+' > '+q.road.name
  assert.ok(hypot(l.X[i]-q.X[0],l.Z[i]-q.Z[0])<.35,t+' gap');assert.ok(abs(wrap(q.H[0]-l.H[i]))<8*PI/180,t+' bend');assert.ok(abs(l.Y[i]-q.Y[0])<.05,t+' step')}
 assert.ok(n>300,n+' joins')
})
test('bends and slopes suit the speed of the road',()=>{
 for(const r of net.roads)if(fresh(r)&&r.junction==='-1'){let k=0,g=0;for(let i=1;i<r.n;i++){k=max(k,abs(r.K[i]));g=max(g,abs(r.Y[i]-r.Y[i-1])/r.d)}
  assert.ok(g<(r.mixed?.18:.055),r.name+' slope '+g.toFixed(3));if(r.motorway)assert.ok(k<1/590,r.name+' radius '+(1/k).toFixed(0));else assert.ok(k<1/14,r.name+' radius '+(1/k).toFixed(0))}
})
test('bridges leave room for lorries below, and their piers stand beside the lanes',()=>{
 let seen=0;for(const r of net.roads)if(r.piers){for(let s=r.bridge[0];s<=r.bridge[1];s+=2){const p=net.pose(r,s);for(const q of net.roads){if(q===r||q.junction!=='-1')continue;const c=net.projectOn(q,p.x,p.z);if(abs(c.over)>.3||abs(c.t)>14)continue;const d=p.y-net.pose(q,c.s,c.t).y;if(d>1){seen++;assert.ok(d-1.3>4.7,`${r.name} over ${q.name}: ${(d-1.3).toFixed(2)} m`)}}}
  for(const s of r.piers.at)for(const t of r.piers.t){const p=net.pose(r,s,t),q=net.locate(p.x,p.z,0);assert.ok(!q||q.type!=='driving'||q.y>4,`${r.name}: a pier stands on ${q?.road?.name} ${q?.lane?.id}`)}}
 assert.ok(seen>20)
})
test('every exit is announced and leads back to the network',()=>{
 // Where a merging lane ends, the way goes on in the lane to its left.
 for(const r of net.roads.filter(r=>/^(Exit [ABCD] (east|west)|Exit A 9.*|Service exit (Süd|Nord|Weiher Süd|Weiher Nord))$/.test(r.name))){let l=net.lanesOfRoad[r.index][0],m=0;while(l&&m<4000){m+=l.length;let q=l;while(q&&!q.next.length)q=q.inner;l=q?.next[0]}assert.ok(m>=4000,r.name+' ends after '+m.toFixed(0)+' m')}
 const before=net.roads.filter(r=>r.motorway&&net.lanesOfRoad[r.index].some(l=>l.id===-r.motorway.n-1&&l.next.some(q=>/^(Exit|Service exit|Entry A 88)/.test(q.road.name))))
 assert.equal(before.length,22,'pieces of motorway with an exit lane; the last piece before the ring has only one way on');for(const r of before)assert.ok(r.gantries?.length>=1,r.name+' has no board')
 for(const g of before.flatMap(r=>r.gantries))assert.ok(g.exit.name&&g.ahead.length===2&&/^A 9[01]$/.test(g.route))
})
test('own car and traffic use the new roads without contact, and nobody stands in a merging lane',()=>{
 for(const [name,seed] of [['Motorway A 90',1],['Service Area East',2],['Motorway Cross',1],['Southern Motorway',1],['Country Roads',1]]){const s=S.createSim(S.zones.findIndex(z=>z.name===name),{...S.defaults,seed});let narrow=0
  for(let i=0;i<60*60;i++){S.step(s,S.pilot(s));if(i%30)continue;assert.ok(s.ego.site.lane!=null,name+' left the road');for(const c of s.cars){const l=!c.parked&&c.lane!=null&&net.lanes[c.lane];if(l&&l.type==='entry'&&!c.off&&net.along(l,c.m).w<2.4)narrow++}}
  assert.equal(s.contacts,0,name);assert.equal(narrow,0,name+': cars where the lane is already closed');assert.ok(s.meters>300,name)}
})
test('no solid object stands on a lane of the large map',()=>{
 const w=siteWorld('land'),net=w.net,o=net.origin,bad=[]
 for(const b of w.solids){
  if(['pump','column','jersey','guard','parapet'].includes(b.kind))continue // these belong to the road
  const n=Math.max(1,Math.ceil((b.l??0)/3)),m=Math.max(1,Math.ceil((b.w??0)/3)),c=Math.cos(b.h??0),s=Math.sin(b.h??0)
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const u=b.r?0:(j/m-.5)*b.w,v=b.r?0:(i/n-.5)*b.l,q=net.locate(b.x+u*c-v*s,b.z+u*s+v*c)
   if(q&&['driving','shoulder','entry','exit'].includes(q.lane?.type)&&Math.abs((b.y??0)-(q.y??b.y??0))<4)bad.push([b.kind,Math.round(b.x-o.x),Math.round(o.z-b.z),q.road?.name,q.lane.type].join(' '))
  }
 }
 assert.deepEqual([...new Set(bad)].slice(0,12),[])
})
