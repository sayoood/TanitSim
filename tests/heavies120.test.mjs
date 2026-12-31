// Articulated lorries and motorcycles of build 0.120.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import * as S from '../src/sim.js'
import {addCar} from '../src/traffic.js'
import {RIG,TRAILERS,FIRMS,rigOf,articulate,straight,hinge,rideable,roomy,makeRig} from '../src/heavies.js'
const {sin,cos,hypot,abs,PI}=Math,start=(name,o={})=>S.createSim(S.zones.findIndex(z=>z.name===name),{...S.defaults,seed:1,roadEvents:'none',...o})
test('trailer and tractor hang together, and the trailer cuts the corner by the right amount',()=>{
 // A bend of 25 m radius after a straight: the middle axle of the trailer ends on a smaller circle, r2 = sqrt(r1^2 - L^2).
 const R=25,pose=(c,d)=>{const s=c.m+d;if(s<0)return {x:0,z:-s,h:0,y:0,pitch:0};const a=s/R;return {x:R-R*cos(a),z:-R*sin(a),h:a,y:0,pitch:0}},c=makeRig({id:40100,m:-40,x:0,z:0,h:0})
 for(;c.m<R*2*PI*1.5;c.m+=.1){articulate(c,pose);const px=c.tug.x-sin(c.tug.h)*(RIG.tug-RIG.pin),pz=c.tug.z+cos(c.tug.h)*(RIG.tug-RIG.pin);assert.ok(hypot(px-c.bed.x,pz-c.bed.z)<1e-9);assert.ok(abs(hypot(c.pull.x-c.bed.x,c.pull.z-c.bed.z)-RIG.axle)<1e-9)}
 const pin=hypot(c.bed.x-R,c.bed.z),axle=hypot(c.pull.x-R,c.pull.z);assert.ok(abs(axle-Math.sqrt(pin*pin-RIG.axle**2))<.02,'axle on '+axle.toFixed(2)+' m');assert.ok(hinge(c)>.2&&hinge(c)<.5)
 straight(c);assert.ok(abs(hinge(c))<1e-9)
})
test('all five trailers and six prints appear, the same number always pulls the same, and the files are there',()=>{
 const n={},f=new Set();for(let id=40000;id<41000;id++){const r=rigOf(id);assert.deepEqual(r,rigOf(id));n[r.kind]=(n[r.kind]??0)+1;if(r.firm!=null)f.add(r.firm);assert.equal(r.firm!=null,r.kind==='curtain'||r.kind==='reefer');assert.equal(!!r.box,r.kind==='box')}
 for(const k of TRAILERS){assert.ok(n[k]>60,k+' '+n[k]);const b=readFileSync(new URL('../public/trailer-'+k+'.glb',import.meta.url));assert.equal(b.toString('latin1',0,4),'glTF');const j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));for(const l of ['near','mid','far'])for(const m of ['body','alu','lamp','axle_body','axle_alu'])assert.ok(j.nodes.some(q=>q.name.startsWith(l+'_'+m)),k+' '+l+' '+m)}
 assert.equal(f.size,FIRMS.length);assert.ok(existsSync(new URL('../public/trailer-prints.jpg',import.meta.url)))
})
test('lorries keep to roads with room for them, motorcycles stay at home in rain, frost and at night',()=>{
 assert.equal(rideable({rain:.8}),0);assert.equal(rideable({snow:.5}),0);assert.equal(rideable({temperature:0}),0);assert.ok(rideable({temperature:22,hour:15})>.95);assert.ok(rideable({temperature:16,hour:3})<.3)
 for(const [name,seed] of [['Motorway A 90',2],['Business Park',3]]){const s=start(name,{seed}),{net}=s.world;let n=0
  for(let i=0;i<60*60;i++){S.step(s,S.pilot(s));if(i%20===0)for(const c of s.cars)if(c.rig&&c.lane!=null){n++;const l=net.lanes[c.lane];assert.ok(roomy(l.road),l.road.name);assert.ok(Number.isFinite(c.bed.x+c.bed.h+c.tug.y+c.bed.pitch));assert.ok(hypot(c.tug.x-c.x,c.tug.z-c.z)<5.6);assert.ok(abs(hinge(c))<1.2)}}
  assert.equal(s.contacts,0);if(/Motorway/.test(name))assert.ok(n>200)}
})
test('the old map has neither, and there a run stays as it was',()=>{
 for(const name of ['Ring Motorway','Little Germany']){const s=start(name);for(let i=0;i<20*60;i++)S.step(s,S.pilot(s));assert.ok(!s.cars.some(c=>c.rig||c.vehicle))}
})
test('a car behind a lorry keeps its distance to the end of the trailer, not to the tractor',()=>{
 const s=start('Motorway A 90',{density:0});for(let i=0;i<60;i++)S.step(s,S.pilot(s));const {net}=s.world;let lane=net.lanes[s.ego.site.lane],m=s.ego.site.m+70;for(let i=0;m>lane.length;i++){m-=lane.length;lane=net.lanes[s.site.path[i]]}
 const c=addCar(s,lane,m,{as:'rig',id:40101,v:14,pinned:true,boost:.4});assert.ok(c?.rig);assert.equal(c.kind,'truck');let least=99
 for(let i=0;i<40*60;i++){S.step(s,S.pilot(s));if(c.lane===s.ego.site.lane)least=Math.min(least,hypot(c.x-s.ego.x,c.z-s.ego.z)-RIG.l/2-2.4)}
 assert.equal(s.contacts,0);assert.ok(least>3,'gap '+least.toFixed(1)+' m')
})
