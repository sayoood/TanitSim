// Scenario tooling 0.111: OpenDRIVE and OpenSCENARIO files, story engine, Euro NCAP geometry.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,writeFileSync,unlinkSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {ring} from '../src/ring.js'
import {compile,checkNet} from '../src/net.js'
import {parseXodr,writeXodr,parseXml,LIMITS} from '../src/xodr.js'
import {parseOsc1,writeOsc1,parseOsc2,writeOsc2,emptyModel,validateModel} from '../src/osc.js'
import {lightSim,startStory,stepLight,finishStory,runLight,egoStart,storyStatus,attachStory} from '../src/story.js'
import {ncapScenarios,ncapScenario,buildNcap,ncapMap,ncapTour,ncapGroups} from '../src/ncap.js'

const cache={}
const ringSrc=()=>cache.ring??=ring().net
const ringXodr=()=>cache.xodr??=writeXodr(ringSrc(),{version:'1.7'})
const norm=o=>JSON.parse(JSON.stringify(o))
function diff(x,y,p='',out=[]){
 if(out.length>8)return out
 if(typeof x==='number'&&typeof y==='number'){if(Math.abs(x-y)>1e-9*Math.max(1,Math.abs(x)))out.push(p+' '+x+' '+y);return out}
 if(x&&y&&typeof x==='object'&&typeof y==='object'){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))diff(x[k],y[k],p+'.'+k,out);return out}
 if(x!==y&&!(x==null&&y==null))out.push(p+' '+JSON.stringify(x)?.slice(0,40)+' '+JSON.stringify(y)?.slice(0,40))
 return out
}
const ncapNet=m=>m.map.kind==='custom'?compile(m.map.source):ncapMap().net

// ------------------------------------------------------------------ OpenDRIVE
test('ring to xodr to ring is lossless and compiles to the same network',()=>{
 const src=ringSrc(),text=ringXodr(),back=parseXodr(text)
 assert.deepEqual(diff(norm(src),norm(back)),[])
 assert.equal(checkNet(back).length,0)
 const a=compile(src),b=compile(back)
 assert.equal(a.lanes.length,b.lanes.length)
 assert.equal(a.junctions.length,b.junctions.length)
 assert.match(text,/<OpenDRIVE>/)
 assert.match(text,/revMajor="1" revMinor="7"/)
})
test('geometry accuracy: planView of the written file reproduces arcs, spirals and elevation',()=>{
 const src=ringSrc(),back=compile(parseXodr(ringXodr())),ref=compile(src)
 let worst=0,n=0
 for(const r of ref.roads.slice(0,120)){
  const q=back.byId.get(r.id)
  for(const f of [0,.25,.5,.77,1]){
   const s=r.length*f,p=ref.pose(r,s,1.5),k=back.pose(q,s,1.5)
   worst=Math.max(worst,Math.hypot(p.x-k.x,p.z-k.z),Math.abs((p.y??0)-(k.y??0)));n++
  }
 }
 assert.ok(n>500)
 assert.ok(worst<1e-6,'worst deviation '+worst)
})
test('xodr writer escapes text and rejects non-finite numbers',()=>{
 const src=norm(ringSrc());src.roads=src.roads.slice(0,1);src.junctions=[]
 for(const r of src.roads){r.link={};for(const s of r.sections)for(const l of s.lanes)l.link={}}
 src.roads[0].name='A "quoted" <road> & more'
 const t=writeXodr(src)
 assert.ok(!t.includes('<road> &'))
 assert.equal(parseXodr(t).roads[0].name,'A "quoted" <road> & more')
 const bad=norm(src);bad.roads[0].plan[0].x=NaN
 assert.throws(()=>writeXodr(bad),/finite|number|NaN/i)
 const bad2=norm(src);bad2.roads[0].length=Infinity
 assert.throws(()=>writeXodr(bad2),/finite|number|Infinity/i)
})
test('xml reader never expands entities and stays inside its limits',()=>{
 const bomb='<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;">]><OpenDRIVE><header name="&c;"/></OpenDRIVE>'
 let r
 try{r=parseXodr(bomb)}catch(e){r=e}
 // either refused or parsed without expansion
 if(r instanceof Error)assert.match(r.message,/DOCTYPE|entity|ENTITY|not allowed|undefined/i)
 else assert.ok(JSON.stringify(r).length<5000)
 for(const t of ['','<OpenDRIVE>','<OpenDRIVE><road></OpenDRIVE>','not xml','<a><b></a></b>','\u0000\u0001<x/>','<OpenDRIVE><header revMajor="1" revMinor="7" name="x"/><road id="1" length="NaN" junction="-1"/></OpenDRIVE>'])
  assert.throws(()=>parseXodr(t),Error,'should reject '+JSON.stringify(t.slice(0,30)))
 const deep='<a>'.repeat(LIMITS.depth+5)+'</a>'.repeat(LIMITS.depth+5)
 assert.throws(()=>parseXml(deep),/depth|deep|nest/i)
 assert.throws(()=>parseXodr(ringXodr(),{bytes:1000}),/size|large|bytes|limit/i)
 assert.throws(()=>parseXml('<a x="1" x="2"/>'),Error)
})
test('numeric character references and the five predefined entities decode',()=>{
 const x=parseXml('<a t="&lt;&amp;&#65;&#x42;&quot;&apos;&gt;"/>')
 const root=x.root??x
 const t=(root.attrs??root.attributes??root.a).t
 assert.equal(t,'<&AB"\'>')
})
test('independent XSD check of the ring export (OpenDRIVE 1.7)',{skip:!existsSync(xsdPython())},()=>{
 const f=join(tmpdir(),'tani111-ring.xodr');writeFileSync(f,ringXodr())
 try{
  const r=spawnSync(xsdPython(),['-I','-c',`import sys,xmlschema\nx=xmlschema.XMLSchema(sys.argv[1])\nerrs=list(x.iter_errors(sys.argv[2]))\nprint(len(errs))\nfor e in errs[:5]:print(e.reason[:160])`,xsd('opendrive_17_core.xsd'),f],{encoding:'utf8'})
  assert.equal(r.stdout.trim().split('\n')[0],'0',r.stdout+r.stderr)
 }finally{unlinkSync(f)}
})
function venv(){return process.env.TANI_VALIDATOR_VENV??'no-validator'}
function xsdPython(){return join(venv(),'Scripts','python.exe')}
function xsd(n){return join(venv(),'Lib','site-packages','schemas',n)}
test('independent XSD check of OpenSCENARIO 1.2 export',{skip:!existsSync(xsdPython())},()=>{
 const models=['CCRs','CPNA-25','CCFtap','ACC-cutin','CBDA','ELK-oncoming'].map(id=>buildNcap(id,ncapScenario(id).defaults))
 const free=emptyModel('Free');free.map={kind:'ring'};free.ego.start={lane:{road:'79',s:100,lane:-1,offset:0}};free.ego.speed=10
 free.entities=[{name:'Car',category:'car',start:{rel:{to:'Ego',dx:30,dy:0}},speed:5}]
 free.acts=[{name:'Act',events:[{name:'Brake',entity:'Car',trigger:{all:[{type:'time',value:1,rule:'greaterOrEqual'}]},action:{type:'speed',target:0,profile:'linear',rate:3},delay:0},
  {name:'Lane',entity:'Car',trigger:{all:[{type:'afterEvent',event:'Brake',state:'end'}]},action:{type:'laneOffset',value:1,profile:'sinusoidal',time:3},delay:0},
  {name:'Lights',entity:'Car',trigger:{any:[{type:'ttc',entity:'Car',to:'Ego',value:3,rule:'less'},{type:'distance',entity:'Car',position:{world:{x:0,y:0,h:0}},value:20,rule:'less'}]},action:{type:'light',light:'brakeLights',state:'on'},delay:0}]}]
 models.push(free)
 let bad=''
 for(const m of models){
  const f=join(tmpdir(),'tani111-'+process.pid+'.xosc');writeFileSync(f,writeOsc1(m))
  try{
   const r=spawnSync(xsdPython(),['-I','-c',`import sys,xmlschema\nx=xmlschema.XMLSchema(sys.argv[1])\n# the copy of the schema that ships with scenariogeneration declares LightType and AppearanceAction as sequences, the official XSD uses a choice\nerrs=[e for e in x.iter_errors(sys.argv[2]) if 'AppearanceAction' not in str(e.path) and 'LightType' not in str(e.path)]\nprint(len(errs))\nfor e in errs[:4]:print(e.reason[:200],e.path)`,xsd('OpenSCENARIO_1_2.xsd'),f],{encoding:'utf8'})
   if(r.stdout.trim().split('\n')[0]!=='0')bad+=m.name+': '+r.stdout+r.stderr+'\n'
  }finally{unlinkSync(f)}
 }
 assert.equal(bad,'')
})

// ------------------------------------------------------------------ scenario files
const summary=(m,net)=>{
 const {sim,result}=runLight(m,{net})
 return {coll:result.collisions.map(c=>[+c.t.toFixed(2),c.b,c.side,+(c.pctWidth??0).toFixed(1)]),crit:result.criteria.map(c=>c.pass),speed:+sim.ego.v.toFixed(3),minTTC:+(result.minTTC??0).toFixed(2)}
}
test('OSC 1 and OSC 2 round trips keep the behaviour of every NCAP scenario',()=>{
 const net=ncapMap().net
 let n=0
 for(const d of ncapScenarios){
  if(d.id==='Sbend')continue
  const m=buildNcap(d.id,d.defaults);m.ego.controller='cruise'
  const base=summary(m,net)
  for(const [w,p] of [[writeOsc1,parseOsc1],[writeOsc2,parseOsc2]]){
   const back=p(w(m))
   assert.deepEqual(validateModel(back),[],d.id)
   assert.equal(back.entities.length,m.entities.length,d.id)
   assert.deepEqual(summary(back,net),base,d.id+' '+w.name)
  }
  n++
 }
 assert.ok(n>55)
})
test('unsupported constructs become warnings, not silence',()=>{
 const xml=`<?xml version="1.0"?><OpenSCENARIO><FileHeader revMajor="1" revMinor="2" date="2026-01-01T00:00:00" description="x" author="a"/><ParameterDeclarations/><CatalogLocations/><RoadNetwork/><Entities><ScenarioObject name="Ego"><Vehicle name="v" vehicleCategory="car"><ParameterDeclarations/><BoundingBox><Center x="1" y="0" z="0.5"/><Dimensions width="2" length="4.5" height="1.5"/></BoundingBox><Performance maxSpeed="60" maxAcceleration="5" maxDeceleration="10"/><Axles><FrontAxle maxSteering="0.5" wheelDiameter="0.6" trackWidth="1.6" positionX="2.8" positionZ="0.3"/><RearAxle maxSteering="0" wheelDiameter="0.6" trackWidth="1.6" positionX="0" positionZ="0.3"/></Axles><Properties/></Vehicle></ScenarioObject></Entities><Storyboard><Init><Actions><Private entityRef="Ego"><PrivateAction><TeleportAction><Position><WorldPosition x="10" y="5" h="0.5"/></Position></TeleportAction></PrivateAction><PrivateAction><ControllerAction><OverrideControllerValueAction><Throttle value="0.5" active="true"/></OverrideControllerValueAction></ControllerAction></PrivateAction></Private></Actions></Init><StopTrigger/></Storyboard></OpenSCENARIO>`
 const m=parseOsc1(xml)
 assert.ok(m.warnings.length>=1,'controller action must be reported')
 assert.ok(m.warnings.some(w=>/OverrideControllerValue|Controller/i.test(w)),JSON.stringify(m.warnings))
 assert.deepEqual(validateModel(m),[])
})
test('scenario parsers reject malformed and hostile input',()=>{
 const cases=['','<OpenSCENARIO>','<a/>','<!DOCTYPE x [<!ENTITY y "z">]><OpenSCENARIO/>','{"a":1}']
 for(const t of cases)assert.throws(()=>parseOsc1(t),Error,JSON.stringify(t))
 const bomb='<!DOCTYPE l [<!ENTITY a "aaaaaaaaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;">]><OpenSCENARIO><FileHeader description="&c;"/></OpenSCENARIO>'
 assert.throws(()=>parseOsc1(bomb),Error)
 for(const t of ['','scenario x:','scenario x:\n do parallel:\n  Ego.drive() with:\n   speed(NaNkph, at: start)\n','scenario x:\n Ego: vehicle\n do serial:\n  wait elapsed(1xs)\n'])
  { let m;try{m=parseOsc2(t)}catch(e){assert.ok(e instanceof Error);continue} ; assert.ok(Array.isArray(m.warnings)) }
 const m=emptyModel('x');m.ego.speed=NaN
 assert.ok(validateModel(m).length>0)
 assert.throws(()=>writeOsc1(m),/finite|NaN|number/i)
})
test('parameters and expressions in OSC 1 resolve, large inputs are refused',()=>{
 const m=buildNcap('CCRs',ncapScenario('CCRs').defaults)
 let t=writeOsc1(m)
 t=t.replace(/<ParameterDeclarations>/,'<ParameterDeclarations><ParameterDeclaration name="vv" parameterType="double" value="20"/>')
 const back=parseOsc1(t)
 assert.ok(Number.isFinite(back.ego.speed))
 assert.throws(()=>parseOsc1(t,{bytes:200}),Error)
})

// ------------------------------------------------------------------ story engine
function lineModel(){
 const m=emptyModel('Triggers');m.map={kind:'ring'}
 m.ego={name:'Ego',start:{lane:{road:'79',s:100,lane:-1,offset:0}},speed:10,controller:'cruise'}
 m.entities=[{name:'Lead',category:'car',start:{rel:{to:'Ego',dx:40,dy:0}},speed:10},{name:'Side',category:'car',start:{rel:{to:'Ego',dx:-30,dy:0}},speed:10}]
 m.duration=14;m.criteria=[{type:'collision'}]
 const T=v=>({all:[{type:'time',value:v,rule:'greaterOrEqual'}]})
 m.acts=[{name:'Act',events:[
  {name:'E1',entity:'Lead',trigger:T(2),action:{type:'speed',target:0,profile:'linear',rate:5},delay:0},
  {name:'E2',entity:'Side',trigger:{all:[{type:'afterEvent',event:'E1',state:'end'}]},action:{type:'speed',target:20,profile:'linear',rate:4},delay:.5},
  {name:'E3',entity:'Lead',trigger:{all:[{type:'standStill',entity:'Lead',value:1}]},action:{type:'disappear'},delay:0},
  {name:'E4',entity:'Side',trigger:{any:[{type:'ttc',entity:'Side',to:'Ego',value:1.0,rule:'less'},{type:'time',value:99,rule:'greaterOrEqual'}]},action:{type:'speed',target:10,profile:'step'},delay:0}]}]
 return m
}
test('storyboard triggers fire at the right 60 Hz tick, in order, and deterministically',()=>{
 const net=ncapMap().net,m=lineModel()
 const a=runLight(m,{net}),b=runLight(m,{net})
 const ev=r=>Object.fromEntries(Object.entries(r.sim.story.data.ev).map(([k,v])=>[k,[v.t0,v.t1]]))
 assert.deepEqual(ev(a),ev(b))
 const e=ev(a)
 assert.ok(Math.abs(e.E1[0]-2)<=1/60+1e-9,'E1 starts at 2 s: '+e.E1[0])
 assert.ok(Math.abs(e.E1[1]-(2+2))<.1,'E1 lasts 2 s (10 m/s at 5 m/s2): '+e.E1[1])
 assert.ok(e.E2[0]>=e.E1[1]+.5-1/60,'delay after the event end: '+e.E2[0])
 assert.ok(e.E3[0]>=e.E1[1]+1-2/60,'stand still for 1 s first: '+e.E3[0])
 assert.equal(a.result.collisions.length,0)
 assert.deepEqual(a.sim.story.data.log.map(x=>x.type).slice(0,3),b.sim.story.data.log.map(x=>x.type).slice(0,3))
})
test('story state is plain data, survives a JSON round trip and works without sim.world',()=>{
 const net=ncapMap().net,m=lineModel()
 const sim=lightSim(m,{net});startStory(sim,m)
 for(let i=0;i<120;i++)stepLight(sim)
 const st=storyStatus(sim)
 assert.ok(st.t>1.9&&st.t<2.1)
 const copy=JSON.parse(JSON.stringify(sim.story.data));assert.ok(copy.ev.E1)
 // first world: no network, ego relative positions only
 const m2=emptyModel('flat');m2.ego={name:'Ego',start:{world:{x:0,y:0,h:Math.PI/2}},speed:10,controller:'cruise'}
 m2.entities=[{name:'Ball',category:'object',start:{rel:{to:'Ego',dx:30,dy:0}},speed:0}]
 const flat={tick:0,time:0,cars:[],people:[],ego:{x:0,z:0,h:0,v:10},world:undefined}
 startStory(flat,m2)
 assert.equal(flat.cars.length+flat.people.length+(flat.objects?.length??0),1)
 flat.story.before(flat,1/60);flat.story.after(flat,1/60)
 const a=[...flat.cars,...flat.people,...(flat.objects??[])][0]
 assert.ok(a.scripted&&a.id>=60000)
 assert.ok(Math.abs(a.z+30)<1&&Math.abs(a.x)<1,'30 m ahead of a north-heading ego: '+a.x+','+a.z)
})
test('actors that become loose are not scripted any more',()=>{
 const net=ncapMap().net,m=lineModel()
 const sim=lightSim(m,{net});startStory(sim,m)
 for(let i=0;i<30;i++)stepLight(sim)
 const a=sim.cars.find(c=>c.scripted)
 a.loose=true;const x=a.x,z=a.z
 for(let i=0;i<30;i++)stepLight(sim)
 assert.ok(Math.hypot(a.x-x,a.z-z)<5,'a loose actor is left to the physics')
})

// ------------------------------------------------------------------ NCAP geometry
const NO_AVOID=new Set(['CCFhos','CCFhol','CCFtap','CMFtap','CCFtap-SfS','CMFtap-SfS','CBTAfo','CBTAno','ACC-cutin','CBDA'])
const first=r=>r.collisions.find(c=>!c.pair)
test('every NCAP scenario hits its nominal impact point without braking',()=>{
 const net=ncapMap().net,bad=[]
 for(const d of ncapScenarios){
  const m=buildNcap(d.id,d.defaults);m.ego.controller='cruise'
  assert.deepEqual(validateModel(m),[],d.id)
  const n=m.meta.ncap.nominal,tol=n.tol??m.meta.ncap.tol?.lateral??.1,{result}=runLight(m,{net:ncapNet(m)})
  const c=first(result)
  const say=s=>bad.push(d.id+': '+s)
  if(n.kind==='dooring'){const p=result.collisions.find(x=>x.pair);if(!p)say('no contact with the door');else if(Math.abs(p.t-n.T)>.25)say('door contact at '+p.t.toFixed(2)+' s, nominal '+n.T.toFixed(2));continue}
  if(n.kind==='none'){if(c)say('unexpected collision');continue}
  if(!c){say('no collision');continue}
  if(n.T!=null&&!/^ACC-|LVD/.test(d.id)&&Math.abs(c.t-n.T)>(/turn|contact/.test(n.kind)?.3:.15))say('time '+c.t.toFixed(2)+' vs '+n.T.toFixed(2))
  if(n.kind==='side'){if(!/left|right/.test(c.side)||Math.abs(c.pctLength-25)>12)say('side contact expected at 25 % length: '+c.side+' '+c.pctLength.toFixed(0));continue}
  if(n.kind==='contact'){if(Math.abs(Math.abs(c.lateral)-1.1)>.35||c.pctLength<85)say('corner contact expected: '+c.lateral.toFixed(2));continue}
  if(n.lateral!=null){const e=Math.abs(c.lateral-n.lateral);if(e>(n.kind==='front-turn'?Math.max(tol,.1):tol)+.005)say('lateral '+c.lateral.toFixed(3)+' vs '+n.lateral.toFixed(3))}
  const want=n.kind==='rear'?'rear':'front'
  if(c.side!==want)say('side '+c.side)
 }
 assert.deepEqual(bad,[])
})
test('a braking and steering ego avoids every scenario that can be avoided',()=>{
 const net=ncapMap().net,bad=[]
 for(const d of ncapScenarios){
  if(NO_AVOID.has(d.id))continue
  const m=buildNcap(d.id,d.defaults)
  if(m.meta.ncap.nominal.kind==='none'&&!/ELK|LKA|LDW/.test(d.id))continue
  m.ego.controller=/acc/.test(m.ego.controller)?m.ego.controller:'aeb+elk'
  const {result}=runLight(m,{net:ncapNet(m)});if(first(result))bad.push(d.id)
 }
 assert.deepEqual(bad,[])
})
test('lane keeping scenarios depart the lane without support and stay with it',()=>{
 const net=ncapMap().net
 for(const id of ['LKA-solid','LKA-dashed','ELK-edge','US-LDW']){
  const m=buildNcap(id,ncapScenario(id).defaults)
  m.ego.controller='cruise';const a=runLight(m,{net}).result
  assert.equal(a.criteria.every(c=>c.pass),false,id+' crosses the line without support')
  m.ego.controller=/ELK/.test(id)?'elk':'lka';const b=runLight(m,{net}).result
  if(!/LDW/.test(id))assert.equal(b.criteria.every(c=>c.pass),true,id+' stays with elk')
 }
})
test('road edge: a slow drift reaches the edge on the straight, and support that works passes in every case',()=>{
 const net=ncapMap().net,d=ncapScenario('ELK-edge')
 for(const p of d.grid())for(const c of ['cruise','elk','lka']){
  const m=buildNcap('ELK-edge',{...d.defaults,...p});m.ego.controller=c
  // on the straight from start to end, and inside the line at the start
  const lane=net.lanes.find(l=>l.road.id===m.ego.start.lane.road&&l.id===m.ego.start.lane.lane),s=m.ego.start.lane.s;assert.ok(s>=0&&s+m.ego.speed*m.duration<=lane.road.length-10,JSON.stringify(p));assert.ok(Math.abs(m.ego.start.lane.offset)<.7)
  assert.equal(runLight(m,{net}).result.criteria.every(k=>k.pass),c!=='cruise',c+JSON.stringify(p))
 }
})
test('catalogue is complete, ordered and every scenario sits on an NCAP City road',()=>{
 assert.ok(ncapScenarios.length>=55)
 assert.equal(new Set(ncapScenarios.map(d=>d.id)).size,ncapScenarios.length)
 for(const d of ncapScenarios){
  for(const k of ['id','name','group','protocol','section','summary','speeds','impact','parameters','build','score'])assert.ok(d[k]!=null,d.id+' '+k)
  assert.ok(ncapGroups.includes(d.group),d.id)
 }
 assert.deepEqual(ncapTour.map(x=>x.id).sort(),ncapScenarios.map(d=>d.id).sort())
 const net=ncapMap().net,roads=new Set(['Car-to-car straight','City street west','City street east','City street north','City street south','Lane support straight','Test gate'])
 for(const d of ncapScenarios){
  if(d.id==='Sbend')continue
  const m=buildNcap(d.id,d.defaults),st=egoStart(net,m),lane=net.nearestLane(st.x,st.z,st.h,6)
  assert.ok(lane,d.id+' ego start is on a lane');assert.ok(roads.has(lane.lane.road.name)||lane.lane.junction!=null,d.id+' on '+lane.lane.road.name)
 }
})
test('scoring returns a band for a clean run and for a hit',()=>{
 const net=ncapMap().net
 const d=ncapScenario('CCRs'),m=buildNcap('CCRs',d.defaults)
 m.ego.controller='cruise';const hit=d.score(runLight(m,{net}).result)
 m.ego.controller='aeb';const miss=d.score(runLight(m,{net}).result)
 assert.equal(miss.colour,'green');assert.equal(miss.points,1)
 assert.notEqual(hit.colour,'green')
})
test('the first-world sim can host a story without a network (attachStory on plain data)',()=>{
 const m=lineModel(),net=ncapMap().net
 const sim=lightSim(m,{net});startStory(sim,m)
 for(let i=0;i<30;i++)stepLight(sim)
 const plain=JSON.parse(JSON.stringify(sim.story.data));sim.story={data:plain}
 attachStory(sim,{})
 assert.equal(typeof sim.story.before,'function')
})
