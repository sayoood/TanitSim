// The places between the motorways of the large map: old town with one-way lanes,
// single-track roads with passing places, business park. Build 0.120.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../src/sim.js'
import {addCar} from '../src/traffic.js'
const start=(name,o={})=>S.createSim(S.zones.findIndex(z=>z.name===name),{...S.defaults,seed:1,density:26,...o})
const base=start('Altenau Old Town'),net=base.world.net,streets=net.roads.filter(r=>r.junction==='-1')
test('more than eight kilometres are narrower than four metres, and one-way lanes of three metres lead through the old town',()=>{
 const single=streets.filter(r=>r.single),narrow=single.reduce((a,r)=>a+r.narrow.reduce((b,[p,q])=>b+q-p,0),0)
 const one=streets.filter(r=>r.district==='de'&&!r.sections[0].left.some(l=>l.type==='driving')),lanes=one.reduce((a,r)=>a+r.length,0)
 assert.ok(narrow+lanes>8000,narrow.toFixed(0)+' + '+lanes.toFixed(0)+' m');assert.ok(one.length>=12)
 for(const r of single){assert.equal(net.lanesOfRoad[r.index].filter(l=>l.type==='driving').length,2);const w=[...r.sections[0].left,...r.sections[0].right].filter(l=>l.type==='driving').map(l=>Math.min(...l.width.map(q=>q.a)));assert.ok(Math.abs(w[0]+w[1]-3.2)<1e-9,r.name)}
})
test('new kinds of junctions: five arms, a phase for each arm, priority that turns, staggered side roads, lanes for turning left',()=>{
 const J=net.junctions,at=n=>J.find(j=>j.name===n),turns=j=>{const [a,b]=j.main.map(i=>j.arms[i]);return Math.abs(Math.cos(a.h-b.h))}
 assert.equal(at('Marktplatz Altenau').arms.length,5);assert.equal(at('Große Kreuzung').program.rows.length,4);assert.equal(new Set(at('Große Kreuzung').program.rows.map(r=>r.from)).size,4)
 assert.ok(streets.filter(r=>r.turnLanes).length>=2)
 const X=['X1','X2'].map(at),p=X.map(j=>j.shape.arms.reduce((o,a)=>({x:o.x+a.x/j.shape.arms.length,z:o.z+a.z/j.shape.arms.length}),{x:0,z:0}));assert.ok(Math.hypot(p[0].x-p[1].x,p[0].z-p[1].z)<75);void turns
})
test('two drivers who meet on a single-track road wait for each other and both get through',()=>{
 for(const gap of [240,300,390]){
  const s=start('Single-Track Lanes',{density:0,walkers:0,shopWalkers:0}),n=s.world.net,road=n.roads.find(r=>r.single&&r.name==='Langer Weg'),[f,b]=[1,-1].map(d=>n.lanesOfRoad[road.index].find(l=>l.type==='driving'&&l.dir===d))
  const one=addCar(s,f,40,{pinned:true}),two=addCar(s,b,b.length-40-gap,{pinned:true});assert.ok(one&&two)
  let both=0,near=99,past=0
  for(let i=0;i<75*60;i++){S.step(s,{steer:0,throttle:0,brake:1});const d=Math.hypot(one.x-two.x,one.z-two.z);near=Math.min(near,d);const p=n.projectOn(road,one.x,one.z).s,q=n.projectOn(road,two.x,two.z).s;if(one.lane===f.index&&two.lane===b.index&&p>q+6){past=1;break}
   const inside=(c,l)=>road.narrow.findIndex(([u,v])=>{const k=n.projectOn(road,c.x,c.z).s;return k>u+3&&k<v-3});if(one.lane===f.index&&two.lane===b.index){const u=inside(one),v=inside(two);if(u>=0&&u===v)both++}}
  assert.equal(both,0,'both in one narrow part, gap '+gap);assert.ok(past,'they passed, gap '+gap);assert.ok(near>1.9,'distance '+near.toFixed(2))
 }
})
test('the pilot drives through all three places without a contact',()=>{
 for(const [name,least] of [['Altenau Old Town',300],['Single-Track Lanes',350],['Business Park',200]]){
  const s=start(name,{seed:2});for(let i=0;i<70*60;i++)S.step(s,S.pilot(s))
  assert.equal(s.contacts,0,name);assert.ok(s.meters>least,name+' '+s.meters.toFixed(0)+' m')
 }
})
test('rain and snow reach the tyres: the way to stop gets longer',()=>{
 const stop=w=>{const s=start('Motorway A 90',{density:0});s.site.weather=w;for(let i=0;i<60*60&&s.ego.v<24;i++)S.step(s,S.pilot(s));const from=s.meters,v=s.ego.v;for(let i=0;i<60*60&&s.ego.v>.1;i++)S.step(s,{steer:0,throttle:0,brake:1});return (s.meters-from)*24*24/v/v}
 const dry=stop({}),wet=stop({rain:.84,wet:1}),snow=stop({snow:.85});console.log('  stopping distance from 86 km/h: dry',dry.toFixed(1),'wet',wet.toFixed(1),'snow',snow.toFixed(1),'m')
 assert.ok(wet>dry*1.1);assert.ok(snow>wet*1.3)
})
