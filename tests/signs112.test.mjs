import test from 'node:test'
import assert from 'node:assert/strict'
import {siteWorld} from '../src/site.js'
import {signalPlan} from '../src/signals112.js'
import {inside} from '../src/net.js'
const w=siteWorld('ring'),{net}=w,plan=signalPlan(net),road=['driving','shoulder','entry','exit','bus','taxi','parking','onRamp','offRamp','biking','median']
test('every signalised arm of the second world has a mast or a pole',()=>{
 const arms=net.junctions.filter(j=>j.program&&j.shape).reduce((n,j)=>n+j.shape.arms.filter(a=>a.road.signals?.some(q=>q.dynamic&&String(q.junction)===String(j.id)&&(q.orientation==='+')===(a.end==='end'))).length,0)
 assert.equal(plan.length,arms);assert.ok(plan.length>=20,String(plan.length))
 for(const r of plan){assert.ok(r.poles.length&&r.heads.length,r.j.name+' '+r.road.name);assert.ok(r.heads.some(h=>h.far||h.pole||h.arm))}
})
test('no mast, pole or head stands on a carriageway, a crosswalk or inside a junction outline',()=>{
 const bad=[]
 for(const r of plan)for(const s of r.solids){
  const q=net.locate(s.x,s.z)
  if(q&&q.lane&&road.includes(q.lane.type)||q?.junction)bad.push([r.j.name,r.road.name,s.kind,q.lane?.type??'junction'].join(' '))
  for(const j of net.junctions)if(j.shape&&inside(j.shape.outline,s.x,s.z))bad.push([r.j.name,'in outline',j.name,s.kind].join(' '))
  const cw=s.road.objects.filter(o=>o.type==='crosswalk')
  for(const o of cw)if(Math.abs(o.s-s.s)<o.length/2+.35)bad.push([r.j.name,s.road.name,'landing',s.kind,o.s.toFixed(1),s.s.toFixed(1)].join(' '))
 }
 assert.deepEqual([...new Set(bad)].slice(0,10),[])
})
test('far masts stand beyond the junction and heads hang over the exit lanes',()=>{
 let far=0
 for(const r of plan){
  if(!r.mast)continue;far++
  const a=r.j.shape.arms.find(x=>x.road===r.road&&x.end===r.end),d=Math.hypot(r.mast.x-a.x,r.mast.z-a.z)
  assert.ok(d>12,r.j.name+' mast only '+d.toFixed(1)+' m from its own arm')
  for(const h of r.heads.filter(h=>h.far))assert.ok(h.y>4.9,'head too low '+h.y)
 }
 assert.ok(far>=10,'far masts '+far)
})
test('road signs keep off carriageways, junction outlines and crosswalk landings, and speak the language of their country',()=>{
 const bad=[],langs={DE:/^[\p{Script=Latin}\d .,'·|^<>/()-]*$/u,US:/^[A-Z0-9 .,'|^<>-]*$/,CN:/./}
 for(const r of net.roads){
  if(r.junction!=='-1')continue
  for(const s of r.signals){
   if(s.dynamic)continue
   const p=net.pose(r,s.s,s.t),q=net.locate(p.x,p.z)
   if(q&&q.lane&&road.includes(q.lane.type))bad.push([r.name,s.name,'on',q.lane.type].join(' '))
   for(const j of net.junctions)if(j.shape&&inside(j.shape.outline,p.x,p.z))bad.push([r.name,s.name,'in junction'].join(' '))
   for(const o of r.objects.filter(o=>o.type==='crosswalk'))if(Math.abs(o.s-s.s)<o.length/2+.4&&Math.abs(s.t)>2)bad.push([r.name,s.name,'landing'].join(' '))
   if(!['DE','US','CN'].includes(s.country))bad.push([r.name,s.name,'country',s.country].join(' '))
   if(s.country==='US'&&s.name==='limit'&&s.unit!=='mph')bad.push('unit '+r.name)
   if(s.country==='DE'&&/[A-Z]{4,}/.test(String(s.text).replace(/NCAP|CITY/g,''))&&s.name!=='town')bad.push('shouting '+s.text)
  }
 }
 assert.deepEqual([...new Set(bad)].slice(0,10),[])
})
test('stop signs say ALL WAY in the USA and the country code follows the road',()=>{
 const stops=net.roads.flatMap(r=>r.signals.filter(s=>s.name==='stop').map(s=>({s,r})))
 assert.ok(stops.length>=6)
 for(const {s,r} of stops){assert.equal(s.country,r.district==='us'?'US':r.district==='cn'?'CN':'DE',r.name);if(s.country==='US')assert.equal(s.text,'ALL WAY')}
 const all=net.roads.flatMap(r=>r.signals.filter(s=>!s.dynamic))
 for(const c of ['DE','US','CN'])assert.ok(all.some(s=>s.country===c),c)
 assert.ok(!all.some(s=>/Tanit Ring Motorway|Klein-Deutschland/.test(s.text)))
 assert.ok(all.some(s=>s.name==='announce')&&all.some(s=>s.name==='beacon'))
})
import {sightLines,remaining} from '../src/signals112.js'
test('no tree or lamp stands on a sight line to a signal head or sign of its approach',()=>{
 const segs=sightLines(net),bad=[]
 const hit=(x,z,r)=>segs.some(([ax,az,bx,bz,rr])=>{const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l)):0;return Math.hypot(x-ax-t*dx,z-az-t*dz)<rr+r})
 for(const t of w.trees)if(t.kind!=='fir'&&hit(t.x,t.z,0))bad.push('tree '+Math.round(t.x-net.origin.x)+','+Math.round(net.origin.z-t.z))
 for(const l of w.lamps)if(hit(l.x,l.z,0))bad.push('lamp')
 assert.ok(segs.length>300)
 assert.deepEqual(bad.slice(0,6),[])
})
test('countdown follows the signal programme',()=>{
 const j=net.junctions.find(q=>q.program&&q.name==='C1'),p=j.program,arm=p.rows[0].arm
 for(let t=0;t<p.cycle;t+=.5){const n=remaining(j,arm,t);assert.ok(n>=0&&n<=99)}
 const t=p.rows[0].from+.2;assert.equal(remaining(j,arm,t),Math.ceil(p.rows[0].to-((t+p.shift)%p.cycle+p.cycle)%p.cycle))
})
import {signal} from '../src/traffic.js'
test('red and amber burn together only in Germany, for the last second before green',()=>{
 let de=0,other=0
 for(const j of net.junctions){
  if(!j.program)continue
  const districts=new Set(j.shape.arms.map(a=>a.road.district)),mixed=j.program.redAmber
  for(const r of j.program.rows){
   let last='',n=0
   for(let i=0;i<j.program.cycle*10;i++){
    const s=signal(j,r.arm,i/10+.05)
    if(s==='red-amber'){n++;assert.ok(mixed,'no such phase here');assert.notEqual(last,'amber')}
    if(last==='red-amber'&&s!=='red-amber')assert.equal(s,'green')
    if(last==='amber'&&s!=='amber')assert.equal(s,'red')
    last=s
   }
   assert.ok(n<=10,'phase of '+n/10+' s')
   if(districts.has('de')){assert.equal(n,10);de++}
   if(districts.has('us')||districts.has('cn')){assert.equal(n,0);other++}
  }
 }
 assert.ok(de>0&&other>0)
})
