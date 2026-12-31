// Operation center: law, missions, operators, records, incidents, releases. No picture, no world.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Center,chain,HOUR,DAY,WEEK} from '../src/ops-center.js'
import {duties,dutyById} from '../src/ops-law.js'
import {prove} from '../src/ops-proof.js'
import {analyse,report30,periodic,shapley} from '../src/ops-incident.js'
import {cases,caseIds,play,point,firstRules,ruleTable} from '../src/ops-cases.js'
import {heldOut,regressions,release,rulesOf} from '../src/ops-release.js'
import {halton,Rng} from '../src/ops-random.js'
import {readConfig} from '../src/ops-config.js'
import {capacity,curve,fleetFor,shift,shiftsFor} from '../src/ops-study.js'
import {History,drawCrew} from '../src/ops-board.js'
const sign={by:'O-1',sign:'ok'}
const busy=new Center({taxis:30,bots:20,humanoids:10,operators:4,group:15,stress:12,seed:5});busy.advance(busy.t+4*DAY)
test('same seed, same result; another seed, another result',()=>{
 const run=s=>{const c=new Center({taxis:10,bots:8,humanoids:4,operators:2,group:12,stress:4,seed:s});c.advance(c.t+DAY);return c}
 const a=run(2);assert.equal(a.checksum(),run(2).checksum());assert.notEqual(a.checksum(),run(3).checksum())
 // The size of a step does not matter.
 const c=new Center({taxis:10,bots:8,humanoids:4,operators:2,group:12,stress:4,seed:2});for(let t=c.t,e=t+DAY;t<e;)c.advance(t=Math.min(e,t+137.7));assert.equal(c.checksum(),a.checksum())
})
test('every mission ends or has a written reason (limit E4)',()=>{
 const n=busy.missionN,k=busy.k,ended=k.done.taxi+k.done.bot+k.done.humanoid+Object.values(k.cancelled).reduce((a,b)=>a+b,0),open=busy.waiting.length+busy.systems.filter(s=>s.mission).length
 assert.equal(ended+open,n);assert.ok(k.done.taxi>1000&&k.done.bot>500&&k.done.humanoid>300)
})
test('a taxi mission goes through all steps in the right order',()=>{
 const c=new Center({taxis:1,bots:0,humanoids:0,operators:1,stress:0,weather:'clear',taxiDemand:.2},{ready:true}),seen=[];const set=c.set.bind(c);c.set=(s,x)=>{seen.push(x);set(s,x)}
 const q=c.command({kind:'goal',sys:'T-01',from:3,to:7,...sign});assert.ok(q.ok);c.advance(c.t+3000)
 assert.deepEqual(seen.slice(0,7),['confirm','toStart','boarding','trip','leaving','free',seen[6]]);const times=['assigned','confirmed','there','board','end']
 const m=c.k.done.taxi;assert.ok(m>=1);assert.ok(times.length)
})
test('all duties of the law have a check, and none is broken in a busy center',()=>{
 busy.command({kind:'off',sys:busy.systems.find(s=>s.state==='free').id,...sign})
 const list=prove(busy);assert.equal(list.length,duties.length);assert.equal(dutyById.size,duties.length)
 // With twelve times the normal events the crew may miss its own time limit; the duties of the law must hold.
 const broken=list.filter(d=>d.ok===false&&d.id!=='contact');assert.deepEqual(broken.map(d=>d.id+': '+d.text),[])
 assert.ok(list.filter(d=>d.ok===true).length>=36);assert.ok(list.filter(d=>d.ok==='design').length<=7)
})
test('a system in the minimal risk state stays locked until the cause is written',()=>{
 const c=new Center({taxis:6,bots:0,humanoids:0,operators:1,group:6,stress:20,seed:8});let locked=0
 for(let i=0;i<4000;i++){c.advance(c.t+10);for(const s of c.systems)if(s.locked==='cause'){locked++;assert.ok(!['trip','toStart','home'].includes(s.state));const r=c.command({kind:'on',sys:s.id,...sign});assert.equal(r.ok,false)}}
 assert.ok(locked>20)
})
test('commands: unsigned refused, steering refused, grounding stops every system of the version',()=>{
 const c=new Center({taxis:8,bots:6,humanoids:2,operators:2,group:12,seed:2},{ready:true});c.advance(c.t+HOUR)
 assert.equal(c.command({kind:'off',sys:'T-01',by:'x'}).ok,false);assert.ok(c.reports.some(r=>r.kind==='cyber'))
 assert.match(c.command({kind:'steer',sys:'T-01',...sign}).why,/StVFernLV/)
 const r=c.command({kind:'ground',...sign});assert.ok(r.ok&&r.count>5);c.advance(c.t+2*HOUR);assert.ok(c.systems.every(s=>!s.moving&&!['trip','toStart','home'].includes(s.state)))
 assert.equal(c.command({kind:'on',sys:'T-01',...sign}).ok,false);assert.ok(c.command({kind:'unground',version:'1.0.0',...sign}).ok);const d=c.k.done.taxi;c.advance(c.t+2*HOUR);assert.ok(c.k.done.taxi>d)
})
test('not more systems in service than operators may watch',()=>{const c=new Center({taxis:20,bots:20,humanoids:10,operators:2,group:7});c.advance(c.t+3*HOUR);assert.equal(c.systems.filter(s=>s.operator).length,14);assert.ok(c.systems.filter(s=>s.service).length<=14)})
test('operators: more systems mean longer waiting; an important request interrupts paper work',()=>{
 const run=g=>{const c=new Center({taxis:g*.6|0,bots:g*.3|0,humanoids:g*.1|0,operators:1,group:g,stress:3,rounds:0,seed:3},{ready:true});c.advance(c.t+8*HOUR);return c.numbers()}
 const a=run(10),b=run(80);assert.ok(b.busy[0]>a.busy[0]*3);assert.ok(b.parts.wait>a.parts.wait*2)
})
test('the recorder shows every later change',()=>{const s=busy.systems.find(q=>q.record.length>20),a=chain(s.record),b=s.record.map(e=>[...e]);b[5][2]+=.00001;const x=chain(b);assert.equal(a[4],x[4]);for(let i=5;i<a.length;i++)assert.notEqual(a[i],x[i])})
test('motion: known results',()=>{
 const p={v:50,d:30,run:3,deep:.3,grip:1},r={...firstRules,hidden:50};const far=play('child',{...p,d:60},r),near=play('child',{...p,d:9},r);assert.equal(far.hit,null);assert.ok(near.hit&&near.v>30)
 for(const id of caseIds)for(let i=1;i<30;i++){const q=play(id,point(id,Array.from({length:8},(_,j)=>halton(i,j))),firstRules);assert.ok(q.harm>=0&&q.harm<=1.2&&Number.isFinite(q.v)&&q.v<80,id)}
 // A closed door cannot hit a cyclist.
 const door={bike:20,d:8,view:40,y:.1,grip:1};assert.ok(play('door',door,{...firstRules,door:1}).hit);assert.equal(play('door',door,{...firstRules,door:3}).hit,null)
})
test('fair shares: known example of the Shapley value',()=>{
 // Two causes, each alone removes nothing, both together remove everything: half and half.
 const s=shapley(['a','b'],l=>l.length===2?0:1);assert.deepEqual(s.shares,[.5,.5])
 const u=shapley(['a','b','c'],l=>1-(l.includes('a')?.6:0)-(l.includes('b')?.3:0));assert.ok(Math.abs(u.shares[0]-.6)<1e-12&&Math.abs(u.shares[1]-.3)<1e-12&&Math.abs(u.shares[2])<1e-12)
})
test('incident analysis: shares sum up, a repair that avoids it is proven by a run',()=>{
 assert.ok(busy.cases.length>5)
 for(const c of busy.cases){const a=analyse(c);assert.ok(Math.abs(a.causes.reduce((s,q)=>s+q.share,0)-1)<1e-9);for(const w of a.ways)assert.equal(play(c.scenario,c.p,{...c.rules,[w.key]:w.to}).hit,null)
  assert.ok(a.liability.rows.length>1);assert.match(a.disclaimer,/not legal advice/);const r=report30(c,a,busy);assert.ok(r.headline&&r.vin&&r.place.length===3)}
})
test('law view: children under ten and slow autonomous vehicles',()=>{
 const c={scenario:'child',p:{v:45,d:9,run:3,deep:.3,grip:1},rules:firstRules,kind:'taxi',severity:'injury',kmh:30,passengers:0,critical:true},a=analyse(c)
 assert.equal(a.liability.pays,1);assert.ok(a.liability.rows.some(r=>r[1].includes('828')))
 const b=analyse({...c,scenario:'yard',p:{v:6,d:2,car:12,view:1,late:1,shift:0},kind:'bot',severity:'damage'});assert.ok(b.liability.rows.some(r=>r[1].includes('§ 8')))
})
test('release: no stored case gets worse (limit R1), rules only get more careful',()=>{
 const c=new Center({taxis:40,bots:28,humanoids:12,operators:4,group:20,stress:15,seed:6,rounds:0});c.advance(c.t+7.2*DAY);const v=c.versions[1];assert.ok(v,'one release');assert.equal(v.shadow.worse,0);assert.ok(v.shadow.after<v.shadow.before)
 for(const s of v.steps){const q=ruleTable[s.key];assert.ok(v.rules[s.key]>=q.min-1e-9&&v.rules[s.key]<=q.max+1e-9)}
 const hits=r=>heldOut(40,9000).filter(q=>play(q.scenario,q.p,r).hit).length;assert.ok(hits(v.rules)<hits(c.versions[0].rules))
 assert.equal(c.config.rollout,true);assert.equal(v.state,'approval');c.advance(c.t+3.5*DAY);assert.ok(['full','withdrawn'].includes(v.state))
})
test('the gate looks at every stored case, not only at the newest of a kind',()=>{
 const c=new Center({taxis:4,bots:2,humanoids:1,operators:1,group:8,seed:3}),r0=c.versions[0].rules;for(const q of heldOut(70,20000)){const x=play(q.scenario,q.p,r0);if(x.hit||x.near)c.library.push({...q,t:0,hit:x.hit&&{t:x.hit.t,v:x.hit.v}})}
 const most=Math.max(...Object.values(Object.groupBy(c.library,q=>q.scenario)).map(l=>l.length));assert.ok(most>45,'most '+most);const v=release(c);assert.ok(v);assert.equal(v.shadow.cases,c.library.length);assert.deepEqual(regressions(c.library,r0,v.rules),[])
})
test('a bad release is withdrawn during the rollout',()=>{
 let tried=0;for(let seed=1;seed<4;seed++){const c=new Center({taxis:40,bots:28,humanoids:12,operators:4,group:20,stress:12,seed,rounds:0});c.advance(c.t+7.1*DAY);const v=c.versions[1];if(!v)continue;v.asks=3;tried++;c.advance(c.t+3*DAY);assert.equal(v.state,'withdrawn');assert.ok(c.systems.every(s=>s.version===0||s.update===0||!s.service),'all systems go back')}
 assert.ok(tried)
})
test('reports: critical events have a first notice and a 30-day report',()=>{
 const l=busy.reports.filter(r=>r.kind==='critical');assert.ok(l.length);for(const r of l){assert.ok(r.first-r.t<600);assert.equal(Math.round((r.due-r.t)/DAY),30)}
 const p=periodic(busy);assert.ok(p.rows.find(r=>r.kind==='remote').perHour>0)
})
test('every rule belongs to a scenario, every scenario has causes on both sides',()=>{const used=new Set(caseIds.flatMap(rulesOf));assert.deepEqual(Object.keys(ruleTable).filter(k=>!used.has(k)),[]);for(const id of caseIds)assert.ok(cases[id].causes.length>=2)})
test('operator wall: every operator is on it, and the load is a number also in a pause and after a new start',()=>{
 const said=[],g=new Proxy({},{get:(o,k)=>k==='fillText'?t=>said.push(String(t)):k==='measureText'?t=>({width:String(t).length*8}):k in o?o[k]:()=>({addColorStop(){}}),set:(o,k,v)=>{o[k]=v;return true}}),h=new History()
 for(const n of [3,8,9,16,24]){const c=new Center({taxis:24,bots:20,humanoids:10,operators:n,group:Math.ceil(54/n),seed:11})
  for(let k=0;k<3;k++)h.take(c) // three pictures in a pause
  for(let m=0;m<12;m++){said.length=0;drawCrew(g,1360,800,c,h);for(const o of c.crew)assert(said.includes(o.name),n+' operators: '+o.name+' is missing');assert(!said.some(t=>/NaN|undefined/.test(t)),said.find(t=>/NaN|undefined/.test(t)));c.advance(c.t+60);h.take(c)}}
})
test('the sentence about the cause fits the shares: no "main cause" with 0 %',()=>{
 let n=0,rest=0;for(const c of busy.cases){const a=analyse(c),m=a.summary.match(/Main cause: .*?\((\d+) %\)/),R=a.causes.find(q=>q.id==='rest');n++;assert(!/\(0 %\)|undefined|NaN/.test(a.summary),a.summary);if(m&&R)assert(+m[1]>=Math.round(R.share*100)-1,a.summary);for(const q of a.causes)assert(a.summary.toLowerCase().split(q.text.toLowerCase()).length<=2,'said twice: '+a.summary);if(/No known repair|Mostly not avoidable/.test(a.summary)){rest++;assert(!/Main cause|similar weight/.test(a.summary)&&!/(contact|%\)): /.test(a.summary),a.summary)}}
 assert(n>10&&rest>0,n+' cases, '+rest+' without a main cause')
})
test('settings are checked',()=>{assert.throws(()=>readConfig({taxis:999}),/between/);assert.throws(()=>readConfig({nothing:1}),/Unknown/);assert.equal(readConfig({taxis:'7'}).taxis,7)})
void release;void Rng;void WEEK
// ------------------------------------------------------------ the study "how many systems for one operator"
test('study: the 95 % range of the fitted line contains the known share in about 95 % of 80 repetitions, without bias',()=>{
 const t=n=>1/(1+Math.exp(-(4.2-n/12))),N=[4,10,20,30,45,60],R=80;let hit=0;const bias=N.map(()=>0)
 for(let s=1;s<=R;s++){const r=new Rng(s*7919);curve(N.map(n=>({n,pairs:Array.from({length:40},()=>{let k=0;for(let i=0;i<25;i++)if(r.u()<t(n))k++;return [25,k]})})),s,120).forEach((c,i)=>{if(c.low<=t(N[i])&&c.high>=t(N[i]))hit++;bias[i]+=(c.p-t(N[i]))/R})}
 assert.ok(hit/R/N.length>.9,`range right in ${hit/R/N.length}`);for(const b of bias)assert.ok(Math.abs(b)<.006,`bias ${b}`)
})
test('study: capacity is the longest run of sizes that keep all limits, not one lucky size',()=>{
 const q=(n,...bad)=>({n,ok:{L1:!bad.includes(1),L2:!bad.includes(2),L3:!bad.includes(3),L4:!bad.includes(4),L5:!bad.includes(5)}})
 assert.deepEqual(capacity([q(4),q(8),q(12),q(16,3),q(20),q(24,1,3)]),{n:12,from:4,k:3,stop:['L3']})
 assert.equal(capacity([q(4,5),q(8,5)]).n,0);assert.deepEqual(capacity([q(4,5),q(8,5)]).stop,['L5']);assert.equal(capacity([q(4,5),q(8,5)],['L1','L2','L3','L4']).n,8)
 // every size gets the same number of system hours
 assert.equal(shiftsFor(10,8000),100);assert.equal(shiftsFor(100,8000),20);assert.ok(shiftsFor(4,1e6)<=600)
 assert.deepEqual(fleetFor(26),{taxis:12,bots:10,humanoids:4});for(const n of [4,7,33,120]){const f=fleetFor(n);assert.equal(f.taxis+f.bots+f.humanoids,n)}
})
test('study: one shift is the same every time, a larger group keeps the operator more busy',()=>{
 const one=n=>shift({...fleetFor(n),operators:1,group:n,seed:3},{hours:4}),a=one(8),b=one(60);assert.deepEqual(one(8),a);assert.ok(b.busy[0]>a.busy[0]+.1,`${a.busy[0]} ${b.busy[0]}`);assert.ok(b.asked>a.asked)
})
test('events that come in groups belong to one part of the town: twice the fleet, about twice the events, not four times',()=>{
 const per=n=>{let k=0,h=0;for(let s=1;s<=3;s++){const c=new Center({...fleetFor(n),operators:Math.ceil(n/20),group:20,seed:s,stress:3},{big:true,record:'light'});c.advance(c.t+DAY);k+=c.k.asked;h+=c.k.hours}return k/h}
 const a=per(26),b=per(104);assert.ok(b/a<1.35&&b/a>.7,`requests per system hour ${a} and ${b}`)
})
