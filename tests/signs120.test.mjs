import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../src/sim.js'
import {zones} from '../src/sim.js'
import {siteWorld,siteNav} from '../src/site.js'
import {layout,addEvent,eventAhead,stationOf,weatherLimit,visibility,signRow,placeOf,shut} from '../src/matrix.js'
import {topicTable} from '../src/ros-link.js'
const start=zones.findIndex(z=>z.name==='Motorway A 90'),make=(o={})=>S.createSim(start,{...S.defaults,seed:3,roadEvents:'none',...o}),go=(s,secs,f)=>{for(let i=0;i<secs*60;i++){S.step(s,S.pilot(s));f?.(i)}return s}
const at=s=>stationOf(s.world,s.ego.site.lane,s.ego.site.m)

test('electronic signs stand about every kilometre of all motorways, clear of boards and bridges', () => {
 const w=siteWorld('land'),L=layout(w)
 assert.equal(layout(siteWorld('ring')),null,'the old map has none');assert.equal(L.chains.length,6)
 for(const c of L.chains){
  const S=c.displays.map(i=>L.displays[i].S);assert.ok(c.length>6900);for(let i=1;i<S.length;i++)assert.ok(S[i]-S[i-1]>350&&S[i]-S[i-1]<1250,c.name+' '+S[i])
  for(const i of c.displays){const d=L.displays[i],r=w.net.roads[d.roadIndex];assert.ok(d.lanes.length===(r.motorway?.n??3),d.id);if(r.bridge)assert.ok(d.s<r.bridge[0]-40||d.s>r.bridge[1]+40);for(const g of r.gantries??[])assert.ok(Math.abs(g.s-d.s)>100,d.id)
   const b=placeOf(w,c.index,d.S);assert.ok(Math.hypot(b.x-d.x,b.z-d.z)<.01)}
 }
 for(const [index,z] of L.zones){const l=w.net.lanes[index];assert.ok(z.marks.every(([m,i],k)=>m>=0&&m<=l.length&&(!k||m>z.marks[k-1][0])&&L.displays[i]))}
})
test('limits fall in steps before a jam, repeat exactly and do not flicker', () => {
 const run=()=>{const s=make();go(s,1);const c=at(s).chain;addEvent(s,'jam',c,5200,{length:700});const seen=[];let changes=0,last='';go(s,150,i=>{if(i%60)return;const k=JSON.stringify(s.site.signs.state.map(q=>[q.limit[0],q.lane,q.text]));if(k!==last)changes++;last=k;seen.push(k)});return {s,c,seen,changes}}
 const a=run(),b=run();assert.deepEqual(a.seen,b.seen);assert.ok(a.changes<8,a.changes+' changes in 150 s')
 const L=a.s.world.signs,list=L.chains[a.c].displays.map(i=>[L.displays[i].S,a.s.site.signs.state[i].limit[0]]).filter(([S])=>S<5900)
 const before=list.filter(([S])=>S<5200).map(q=>q[1]||130);for(let i=1;i<before.length;i++){assert.ok(before[i]<=before[i-1],before.join());assert.ok(before[i-1]-before[i]<=50,before.join())}
 assert.equal(before.at(-1),60);assert.equal(list.filter(([S])=>S>5900).length,0)
 const other=L.chains.find(c=>c.name==='A 90 west');assert.ok(other.displays.every(i=>!a.s.site.signs.state[i].limit[0]),'the other direction stays free')
})
test('signs open again in steps when the reason is gone', () => {
 const s=make();go(s,1);const c=at(s).chain;addEvent(s,'jam',c,at(s).S+900,{seconds:20});go(s,8);const i=s.world.signs.chains[c].displays.find(i=>s.site.signs.state[i].limit[0]===60),steps=[60]
 assert.ok(i!=null);go(s,190,()=>{const v=s.site.signs.state[i].limit[0];if(v!==steps.at(-1))steps.push(v)})
 assert.deepEqual(steps,[60,80,100,120,0])
})
test('weather sets limits by visibility, water and cold', () => {
 assert.deepEqual(weatherLimit({}),[0,'']);assert.deepEqual(weatherLimit({rain:.84}),[80,'rain']);assert.deepEqual(weatherLimit({snow:.85}),[60,'grip']);assert.equal(weatherLimit({fog:1})[0],60);assert.equal(weatherLimit({fog:.55})[0],100);assert.equal(weatherLimit({rain:.8,fog:1})[1],'fog')
 for(let f=.1;f<1;f+=.1)assert.ok(visibility(f)>visibility(f+.1))
 const s=make();s.site.weather={rain:.84};go(s,3);assert.ok(s.site.signs.state.every(q=>q.limit[0]===80));assert.equal(Math.round(s.ego.site.limit*3.6),S.navigation(0,s.ego).limit===undefined?80:Math.round(s.ego.site.limit*3.6))
})
test('own car keeps to the signs and leaves a closed lane in time', () => {
 for(const kind of ['works','breakdown']){
  const s=make({seed:5});go(s,1);const v=eventAhead(s,kind,1500,{lane:-2});let over=0,inside=0,near=0
  go(s,110,i=>{const q=at(s);if(i<600||i%30||!q)return
   if(s.ego.v>s.ego.site.limit*1.03+1)over++
   const d=q.S-v.from;if(d>0&&d<v.length){near++;if(s.world.net.lanes[s.ego.site.lane].id===-2)inside++}
   for(const c of s.cars){if(c.pinned||c.lane==null||c.off)continue;const p=stationOf(s.world,c.lane,c.m);if(!p||p.chain!==v.chain)continue;const e=p.S-v.from;if(i>40*60&&e>12&&e<v.length-5&&s.world.net.lanes[c.lane].id===-2)assert.fail(kind+': a car drives in the closed part, '+e.toFixed(0)+' m')}})
  assert.equal(s.contacts,0,kind);assert.ok(over<8,kind+' too fast for '+over/2+' s');assert.ok(near>5,kind);assert.equal(inside,0,kind+' own car in the closed lane')
 }
})
test('a queue forms, moves in waves and nobody touches', () => {
 const s=make({seed:2});go(s,1);const v=eventAhead(s,'jam',900);let most=0,slow=1e9;go(s,75,i=>{if(i%30)return;const q=s.cars.filter(c=>c.queue);most=Math.max(most,q.length);const p=at(s);if(p&&p.S>v.from+60&&p.S<v.from+v.length)slow=Math.min(slow,s.ego.v)})
 assert.ok(most>25,most+' cars');assert.ok(slow<6,(slow*3.6).toFixed(0)+' km/h');assert.equal(s.contacts,0)
})
test('messages say what, where, for which lanes and until when, and fit into a recording', () => {
 const s=make();go(s,1);eventAhead(s,'works',1400,{lane:-2});go(s,4);const list=s.site.signs.messages,d=list.find(q=>q.type==='DENM'),i=list.find(q=>q.type==='IVI')
 assert.equal(d.reason.code,3);assert.equal(d.reason.cause,'roadworks');assert.deepEqual(d.lanes,[{lane:2,limit_kmh:null,state:'closed'}]);assert.ok(d.received&&d.until_s>d.since_s&&d.length_m>100)
 assert.ok(Math.abs(Math.hypot(d.position.x-s.ego.x,d.position.z-s.ego.z)-d.distance_m)<60);assert.ok(i.lanes.length===2&&i.sign.startsWith('DE 274-')&&i.position)
 assert.ok(list.every((q,k)=>!k||q.distance_m>=list[k-1].distance_m));assert.deepEqual(JSON.parse(JSON.stringify(signRow(s))),signRow(s));assert.ok(Object.keys(signRow(s).near).length>=1)
 const nav=siteNav(s.ego,s);assert.match(nav.text,/Road works in 1\.\d km/);assert.equal(nav.limit,Math.round(s.ego.site.limit*3.6))
 assert.ok(topicTable([],[],false,true).some(t=>t.name==='/tani/road_messages'));assert.ok(!topicTable().some(t=>t.name==='/tani/road_messages'))
})
test('the automatic plan depends on the seed alone', () => {
 const events=seed=>{const s=S.createSim(start,{...S.defaults,seed});go(s,2);return s.site.signs.events.map(e=>[e.kind,e.chain,Math.round(e.from),e.lane])}
 assert.deepEqual(events(7),events(7));assert.notDeepEqual(events(7),events(8));assert.ok(events(7).length+events(8).length+events(9).length>3)
})
test('the display in the car tells what the signs and messages say',async()=>{
 const {navigation}=await import('../src/sim.js'),fs=await import('node:fs'),id=S.zones.findIndex(z=>z.name==='Motorway A 90'),s=S.createSim(id,{...S.defaults,seed:42,density:0,roadEvents:'none'})
 S.step(s,S.pilot(s));eventAhead(s,'jam',900);for(let i=0;i<360;i++)S.step(s,S.pilot(s))
 const nav=navigation(0,s.ego,s);assert.match(nav.text,/queue|jam/i);assert.ok(nav.news.title&&nav.news.sign)
 assert.equal(navigation(0,s.ego).news,undefined)
 // The page has to hand over the simulation, or its box stays empty.
 for(const f of ['hud.js','a6-screens.js'])assert.match(fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8'),/navigation\(e\.s,e,sim\)/)
})
