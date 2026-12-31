// The mixed off-road course of build 0.120: asphalt, tracks and water in one drive.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../src/sim.js'
import {groundAt} from '../src/site.js'
import {grounds} from '../src/body.js'
import {COURSE,KINDS,MID,mixedAt,groundOf,partAt} from '../src/mixed.js'
const {abs,max}=Math,start=(o={})=>S.createSim(S.zones.findIndex(z=>z.name==='Mixed Off-road Course'),{...S.defaults,seed:1,...o})
const s0=start(),net=s0.world.net,road=net.roads.find(r=>r.mixed)
test('one way of almost three kilometres with eleven kinds of ground, steep but passable',()=>{
 assert.ok(road.length>2800&&road.length<3100);assert.equal(new Set(COURSE.map(c=>c[1])).size,Object.keys(KINDS).length);assert.equal(road.sections.length,COURSE.length)
 let grade=0,k=0,lo=99,hi=-99;for(let s=0;s<road.length;s+=3){const p=net.pose(road,s);grade=max(grade,abs(p.grade));k=max(k,abs(p.k));lo=Math.min(lo,p.y);hi=max(hi,p.y)}
 assert.ok(grade>.10&&grade<.18,'gradient '+grade);assert.ok(1/k>40,'radius '+1/k);assert.ok(hi-lo>40,'climb '+(hi-lo))
 const lanes=net.lanes.filter(l=>l.road===road);assert.equal(lanes.length,COURSE.length);assert.ok(lanes.every(l=>l.dir===1));lanes.forEach(l=>assert.ok(grounds[KINDS[COURSE[l.sec.index][1]][0]]))
})
test('borders between two kinds have no step, neither in height nor in what the tyre meets',()=>{
 for(let i=1;i<COURSE.length;i++)for(let u=-2;u<=2;u+=.25){const s=COURSE[i][0],a=mixedAt(s-1e-4,u,i-1),b=mixedAt(s+1e-4,u,i);assert.ok(abs(a.dy-b.dy)<.004,COURSE[i][1]+' '+(a.dy-b.dy));const A=groundOf(a),B=groundOf(b);if(abs(u)<1.8&&!['ford'].includes(A))assert.equal(A,B,COURSE[i-1][1]+' to '+COURSE[i][1]+' at '+u)}
})
test('the tyre stands on the drawn shape: holes, ruts and the bed of the ford',()=>{
 const seen=new Set();let deep=0
 for(let s=2;s<road.length-2;s+=1.7)for(const u of [-.8,0,.8]){const p=net.pose(road,s,MID+u),g=groundAt(s0.world,p.x,p.z,p.y+1),o=mixedAt(s,u);assert.ok(abs(g.y-p.y-o.dy)<.02,'at '+s);seen.add(g.type);deep=Math.min(deep,o.dy)}
 for(const t of ['asphalt','concrete','cobbles','gravel','dirt','mud','sand','rock','ford'])assert.ok(seen.has(t),t);assert.ok(deep<-.3)
})
test('on split ground the right wheels have less grip than the left ones',()=>{
 let left=0,right=0,n=0;for(let s=1575;s<1745;s+=1){n++;left+=groundOf(mixedAt(s,.9))==='asphalt';right+=groundOf(mixedAt(s,-.9))==='gravel'}
 assert.ok(left/n>.9&&right/n>.9,left/n+' '+right/n)
})
test('the pilot drives the whole course, slowly on rock and in mud, without leaving the bed',()=>{
 const s=start({density:0}),e=s.ego
 let off=0,lost=0,v={},at=0;for(let i=0;i<480*60&&at<2930;i++){S.step(s,S.pilot(s));const q=s.world.net.locate(e.x,e.z,e.body.y+1);if(q?.road?.mixed){at=q.s;off=max(off,abs(q.t-MID));const k=COURSE[partAt(q.s)][1];v[k]=max(v[k]??0,e.v)}else lost++}
 assert.equal(s.contacts,0);assert.ok(off<.5,'offset '+off);assert.ok(at>2920,'reached '+at);assert.equal(lost,0)
 assert.equal(Object.keys(v).length,Object.keys(KINDS).length);assert.ok(v.gravel>8.5,'gravel '+v.gravel);const mid={};for(const [k,[, ,top]] of Object.entries(KINDS))mid[k]=v[k]-top;assert.ok(mid.asphalt<1.5)
})
