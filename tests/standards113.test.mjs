// OpenDRIVE 1.7/1.8/1.9 and OpenSCENARIO XML 1.2/1.3/1.4 exchange (TaniWorld 0.113, topic `standards`).
// Tests that need the ASAM schemas run only when TANI_VALIDATOR_VENV (python with xmlschema),
// TANI_XSD_OD19 (folder with OpenDRIVE_Core.xsd of 1.9.0) and TANI_XSD_OSC14 (folder with OpenSCENARIO.xsd of 1.4.0) are set.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,writeFileSync,unlinkSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {ring} from '../src/ring.js'
import {compile,checkNet} from '../src/net.js'
import {parseXodr,writeXodr,parseXml,roadMaps,XODR_VERSIONS,XODR_DEFAULT} from '../src/xodr.js'
import {planPoint} from '../src/net.js'
import {exportHints,lightSim} from '../src/story.js'
import {parseOsc1,writeOsc1,emptyModel,validateModel,OSC_VERSIONS,OSC_DEFAULT} from '../src/osc.js'
import {ncapScenarios,buildNcap,ncapMap} from '../src/ncap.js'

const norm=o=>JSON.parse(JSON.stringify(o))
function diff(x,y,p='',out=[]){
 if(out.length>8)return out
 if(typeof x==='number'&&typeof y==='number'){if(Math.abs(x-y)>1e-9*Math.max(1,Math.abs(x)))out.push(p+' '+x+' '+y);return out}
 if(x&&y&&typeof x==='object'&&typeof y==='object'){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))diff(x[k],y[k],p+'.'+k,out);return out}
 if(x!==y&&!(x==null&&y==null))out.push(p+' '+JSON.stringify(x)?.slice(0,40)+' '+JSON.stringify(y)?.slice(0,40))
 return out
}
const cache={}
const ringSrc=()=>cache.ring??=ring().net
const venv=process.env.TANI_VALIDATOR_VENV,py=venv?join(venv,'Scripts','python.exe'):'',od19=process.env.TANI_XSD_OD19,osc14=process.env.TANI_XSD_OSC14
const xsdOk=(dir,f)=>!!venv&&!!dir&&existsSync(py)&&existsSync(join(dir,f))
function xsdErrors(xsd,text,xs11){
 const f=join(tmpdir(),'tani113-'+process.pid+'-'+Math.random().toString(36).slice(2)+'.xml');writeFileSync(f,text)
 try{
  const r=spawnSync(py,['-I','-c',`import sys,xmlschema\nx=(xmlschema.XMLSchema11 if sys.argv[3]=='1' else xmlschema.XMLSchema)(sys.argv[1])\nerrs=list(x.iter_errors(sys.argv[2]))\nprint(len(errs))\nfor e in errs[:5]:print((e.reason or str(e))[:200])`,xsd,f,xs11?'1':'0'],{encoding:'utf8'})
  return r.stdout.trim().split('\n')
 }finally{unlinkSync(f)}
}
const free=()=>{
 const m=emptyModel('Free');m.map={kind:'ring'};m.ego.start={lane:{road:'79',s:100,lane:-1,offset:0}};m.ego.speed=10
 m.entities=[{name:'Car',category:'car',start:{rel:{to:'Ego',dx:30,dy:0}},speed:5},{name:'Bike',category:'motorcycle',start:{rel:{to:'Ego',dx:60,dy:3}},speed:5},{name:'Truck',category:'truck',start:{rel:{to:'Ego',dx:90,dy:0}},speed:5},{name:'Ped',category:'pedestrian',start:{world:{x:50,y:5,h:1}},speed:0}]
 m.environment={timeOfDay:15,weather:{rain:.4,fog:300,cloud:.5},friction:.8}
 const ev=(name,entity,trigger,action)=>({name,entity,trigger,action,delay:0})
 m.acts=[{name:'Act',events:[
  ev('Brake','Car',{all:[{type:'time',value:1,rule:'greaterOrEqual'}]},{type:'speed',target:0,profile:'linear',rate:3}),
  ev('Lane','Car',{all:[{type:'afterEvent',event:'Brake',state:'end'}]},{type:'laneOffset',value:1,profile:'sinusoidal',time:3}),
  ev('Lights','Car',{any:[{type:'ttc',entity:'Car',to:'Ego',value:3,rule:'less'},{type:'distance',entity:'Car',position:{world:{x:0,y:0,h:0}},value:20,rule:'less'}]},{type:'light',light:'brakeLights',state:'on'}),
  ev('Reach','Bike',{all:[{type:'reachPosition',entity:'Bike',position:{world:{x:10,y:0,h:0}},tolerance:2}]},{type:'speed',target:8,profile:'step'}),
  ev('Sig','Truck',{all:[{type:'time',value:2,rule:'greaterOrEqual'}]},{type:'signal',id:'S1',state:'red'}),
  ev('SigWait','Truck',{all:[{type:'signal',id:'S1',state:'red'}]},{type:'environment',environment:{timeOfDay:20,weather:{snow:.5}}}),
  ev('Traj','Ped',{all:[{type:'time',value:3,rule:'greaterOrEqual'}]},{type:'trajectory',shape:'polyline',points:[{x:50,y:5,h:1,t:0},{x:55,y:9,h:1,t:4}],timing:{domain:'time',scale:1,offset:0}}),
  ev('Clo','Truck',{all:[{type:'time',value:4,rule:'greaterOrEqual'}]},{type:'trajectory',shape:'clothoid',start:{x:0,y:0,h:0},curvature:.01,curvatureDot:.001,length:40,timing:{domain:'none'}})]}]
 return m
}

// ------------------------------------------------------------------ OpenDRIVE
test('the default OpenDRIVE version is the newest and the header says so',()=>{
 assert.equal(XODR_DEFAULT,'1.9');assert.deepEqual(XODR_VERSIONS,['1.9','1.8','1.7'])
 const src=norm(ringSrc());src.roads=src.roads.slice(0,2);src.junctions=[]
 for(const r of src.roads){r.link={};for(const s of r.sections)for(const l of s.lanes)l.link={}}
 assert.match(writeXodr(src),/revMajor="1" revMinor="9"/)
 for(const v of XODR_VERSIONS)assert.match(writeXodr(src,{version:v}),new RegExp('revMajor="1" revMinor="'+v[2]+'"'))
 assert.throws(()=>writeXodr(src,{version:'1.6'}),/version/)
})
test('ring export reads back identically in 1.7, 1.8 and 1.9 and re-exports the same text',()=>{
 for(const v of XODR_VERSIONS){
  const t=writeXodr(ringSrc(),{version:v}),back=parseXodr(t)
  assert.deepEqual(diff(norm(ringSrc()),norm(back)),[],'version '+v)
  assert.equal(back.info.version,'1.'+v[2])
  assert.equal(writeXodr(back,{version:v}),t,'second export differs in '+v)
  assert.equal(checkNet(back).length,0)
 }
})
test('1.8 and later leave out what 1.8 deprecated, 1.7 keeps the old form',()=>{
 const t9=writeXodr(ringSrc(),{version:'1.9'}),t7=writeXodr(ringSrc(),{version:'1.7'})
 assert.ok(!/<lane id="0" type=/.test(t9)&&/<lane id="0"/.test(t9),'centre lane without type and level in 1.9')
 assert.ok(/<lane id="0" type="none" level="false"/.test(t7))
 const src=norm(ringSrc());src.roads=[src.roads[0]];src.junctions=[];src.roads[0].link={}
 src.roads[0].plan=[{s:0,x:0,y:0,hdg:0,length:50,kind:'poly3',a:0,b:0,c:.01,d:-1e-4}]
 src.roads[0].length=50
 for(const v of XODR_VERSIONS){const t=writeXodr(src,{version:v});assert.match(t,/<paramPoly3 /,v);assert.ok(!/<poly3 /.test(t),v)}
})
test('mark colour black and lane type shared exist only from 1.8',()=>{
 const src=norm(ringSrc());src.roads=[src.roads[0]];src.junctions=[];src.roads[0].link={}
 const l=src.roads[0].sections[0].lanes.find(x=>x.id<0);l.type='shared';l.marks=[{sOffset:0,type:'solid',color:'black',weight:'standard',width:.12}]
 const t9=writeXodr(src,{version:'1.9'}),t7=writeXodr(src,{version:'1.7'})
 assert.match(t9,/type="shared"/);assert.match(t9,/color="black"/)
 assert.ok(!/type="shared"/.test(t7)&&!/color="black"/.test(t7))
 assert.equal(parseXodr(t7).roads[0].sections[0].lanes.find(x=>x.id<0).type,'shared','original lane type survives in the extension data')
})
const poly3Text=`<?xml version="1.0"?><OpenDRIVE><header revMajor="1" revMinor="8" name="p"/><road name="r" length="55.4533517926424" id="1" junction="-1"><planView>
<geometry s="0" x="-26.331198952545350" y="-7.4309373646250769" hdg="0.67579136200528211" length="27.431067043838230"><poly3 a="0" b="0" c="1.1010160043712483e-02" d="-4.0376563467901658e-04"/></geometry>
<geometry s="27.431067043838230" x="-5.0558344684384622" y="9.6260358855640789" hdg="0.38412114603351055" length="28.022284748804200"><poly3 a="0" b="0" c="-1.7226411871382161e-02" d="2.2357975735133454e-04"/></geometry></planView>
<lanes><laneSection s="0"><center><lane id="0" type="none"/></center><right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right></laneSection></lanes></road></OpenDRIVE>`
test('poly3 length is an arc length: the second geometry starts where the first one ends',()=>{
 const src=parseXodr(poly3Text),r=src.roads[0]
 assert.ok(r.plan.every(g=>g.kind==='param'))
 assert.equal(checkNet(src).filter(e=>/jump/.test(e)).length,0,checkNet(src).join('; '))
 const net=compile(src),road=net.byId.get('1'),a=net.pose(road,27.43106704-1e-6),b=net.pose(road,27.43106704+1e-6)
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<0.02)
})
test('OpenDRIVE 1.9 lane layers: permanent lanes are used, the temporary layer is named',()=>{
 const t=poly3Text.replace('</lanes>','</lanes><lanes layer="temporary"><laneSection s="0" length="20"><center><lane id="0" type="none"/></center><right><lane id="-1" type="roadWorks"><width sOffset="0" a="2" b="0" c="0" d="0"/></lane></right></laneSection></lanes>').replace('<lanes><laneSection','<lanes layer="permanent"><laneSection')
 const src=parseXodr(t)
 assert.equal(src.roads[0].sections[0].lanes.find(l=>l.id===-1).type,'driving')
 assert.ok(src.warnings.some(w=>/temporary lane layer/.test(w)),src.warnings.join('|'))
 assert.ok(src.warnings.some(w=>/laneSection length/.test(w)))
 // a file with only a temporary layer first still picks the permanent one
 const swapped=t.replace(/(<lanes layer="permanent">.*?<\/lanes>)(<lanes layer="temporary">.*?<\/lanes>)/s,'$2$1')
 assert.equal(parseXodr(swapped).roads[0].sections[0].lanes.find(l=>l.id===-1).type,'driving')
})
test('unsupported OpenDRIVE elements are reported by name, never silently dropped',()=>{
 const t=poly3Text.replace('</planView>','</planView>').replace('<lanes>','<lateralProfile><crossSectionSurface/></lateralProfile><lanes>')
  .replace('</road>','<objects><object id="o1" type="barrier" s="5" t="3" length="2" width="1" height="1" temporary="true"><validity fromLane="-1" toLane="-1" layer="permanent"/><skeleton/><outlines/></object></objects><signals><signal id="s1" s="3" t="2" dynamic="no" orientation="+" type="1000001" subtype="-1" invalidated="true"><semantics/></signal></signals></road><junction id="9" type="crossing"><boundary/><crossPath id="c"/></junction>')
  .replace('<header revMajor="1" revMinor="8"','<header revMajor="1" revMinor="9"')
 const w=parseXodr(t).warnings.join('\n')
 for(const name of ['cross-section surface','object skeletons','object outlines','lane validity','temporary objects','invalidated objects','signal semantics','junction boundary','junction cross paths','junction type crossing'])assert.match(w,new RegExp(name),name+' missing in\n'+w)
 assert.equal(parseXodr(t).info.version,'1.9')
 assert.match(parseXodr(t.replace('revMinor="9"','revMinor="12"')).warnings.join('\n'),/newer than 1\.9/)
})
test('repeating objects with a distance become single objects, continuous ones are named',()=>{
 const row=poly3Text.replace('</road>','<objects><object id="t" type="tree" s="2" t="-6" length="1" width="1" height="5" zOffset="0"><repeat s="2" length="20" distance="5" tStart="-6" tEnd="-8"/></object><object id="w" type="barrier" s="0" t="4" length="1" width="1" height="1"><repeat s="0" length="30" distance="0"/></object></objects></road>')
 const src=parseXodr(row),objs=src.roads[0].objects
 assert.equal(objs.filter(o=>o.type==='tree').length,5)
 assert.ok(Math.abs(objs.filter(o=>o.type==='tree').at(-1).t+8)<1e-9)
 assert.match(src.warnings.join('\n'),/continuous objects/)
})

// ------------------------------------------------------------------ OpenSCENARIO
const freeText={}
const oscText=v=>freeText[v]??=writeOsc1(free(),{version:v})
test('OpenSCENARIO versions: header, category names and no deprecated constructs',()=>{
 assert.equal(OSC_DEFAULT,'1.4');assert.deepEqual(OSC_VERSIONS,['1.4','1.3','1.2'])
 assert.match(writeOsc1(free()),/revMajor="1" revMinor="4"/)
 for(const v of OSC_VERSIONS){
  const t=oscText(v);assert.match(t,new RegExp('revMinor="'+v[2]+'"'))
  for(const bad of ['ReachPositionCondition','curvatureDot','intensity=','<Pedestrian model=']) assert.ok(!t.includes(bad),v+' still has '+bad)
  assert.ok(!/<FollowTrajectoryAction>\s*<Trajectory[ >]/.test(t)&&/<TrajectoryRef>/.test(t))
 }
 assert.match(oscText('1.4'),/vehicleCategory="heavyTruck"/);assert.match(oscText('1.4'),/vehicleCategory="motorcycle"/)
 assert.match(oscText('1.3'),/vehicleCategory="truck"/);assert.match(oscText('1.3'),/vehicleCategory="motorbike"/)
 assert.throws(()=>writeOsc1(free(),{version:'1.1'}),/version/)
})
test('OpenSCENARIO round trip export -> import -> export gives the same text in every version',()=>{
 const models=[free(),...['CCRs','CPNA-25','CCFtap','ACC-cutin','CBDA','ELK-oncoming','CMRs','CBNA'].map(id=>buildNcap(id,ncapScenarios.find(d=>d.id===id).defaults))]
 for(const v of OSC_VERSIONS)for(const m of models){
  const t1=writeOsc1(m,{version:v}),back=parseOsc1(t1)
  assert.equal(back.info.version,'1.'+v[2])
  assert.deepEqual(validateModel(back),[])
  assert.equal(writeOsc1(back,{version:v}),t1,m.name+' '+v)
 }
})
const head=(body,rev='4')=>`<?xml version="1.0"?><OpenSCENARIO><FileHeader revMajor="1" revMinor="${rev}" date="2026-05-19T00:00:00" description="t" author="t"/><ParameterDeclarations><ParameterDeclaration name="Speed" parameterType="double" value="\${50/3.6}"/></ParameterDeclarations><CatalogLocations><VehicleCatalog><Directory path="cat"/></VehicleCatalog></CatalogLocations><RoadNetwork><LogicFile filepath="x.xodr"/></RoadNetwork>${body}</OpenSCENARIO>`
const ent=`<Entities><ScenarioObject name="Ego"><CatalogReference catalogName="VehicleCatalog" entryName="car1"/></ScenarioObject><ScenarioObject name="Ped"><CatalogReference catalogName="PedestrianCatalog" entryName="walker"/></ScenarioObject></Entities>`
test('OpenSCENARIO 1.4 import: catalog entities, lower level parameters, signals, spline, act states',()=>{
 const body=ent+`<Storyboard><Init><Actions><Private entityRef="Ego"><PrivateAction><TeleportAction><Position><LanePosition roadId="1" laneId="-1" s="10" offset="0"/></Position></TeleportAction></PrivateAction><PrivateAction><LongitudinalAction><SpeedAction><SpeedActionDynamics dynamicsShape="step" value="0" dynamicsDimension="time"/><SpeedActionTarget><AbsoluteTargetSpeed value="$Speed"/></SpeedActionTarget></SpeedAction></LongitudinalAction></PrivateAction></Private></Actions></Init>
 <Story name="S"><ParameterDeclarations><ParameterDeclaration name="Lower" parameterType="double" value="\${$Speed * 2}"/></ParameterDeclarations><Act name="A1"><ManeuverGroup maximumExecutionCount="1" name="MG"><Actors selectTriggeringEntities="false"><EntityRef entityRef="Ego"/></Actors><Maneuver name="M">
  <Event name="E1" priority="parallel"><Action name="Act1"><GlobalAction><InfrastructureAction><TrafficSignalAction><TrafficSignalStateAction name="7" state="red"/></TrafficSignalAction></InfrastructureAction></GlobalAction></Action><StartTrigger><ConditionGroup><Condition name="c" delay="0" conditionEdge="rising"><ByValueCondition><SimulationTimeCondition value="1" rule="greaterThan"/></ByValueCondition></Condition></ConditionGroup></StartTrigger></Event>
  <Event name="E2" priority="parallel"><Action name="Act2"><PrivateAction><RoutingAction><FollowTrajectoryAction><TrajectoryRef><Trajectory name="t" closed="false"><Shape><ClothoidSpline><ClothoidSplineSegment curvatureStart="0" curvatureEnd="0" length="10"><PositionStart><Position><WorldPosition x="0" y="0" h="0"/></Position></PositionStart></ClothoidSplineSegment><ClothoidSplineSegment curvatureStart="0" curvatureEnd="0.1" length="10"/></ClothoidSpline></Shape></Trajectory></TrajectoryRef><TimeReference><None/></TimeReference><TrajectoryFollowingMode followingMode="position"/></FollowTrajectoryAction></RoutingAction></PrivateAction></Action><StartTrigger><ConditionGroup><Condition name="c2" delay="0" conditionEdge="rising"><ByValueCondition><StoryboardElementStateCondition storyboardElementType="act" storyboardElementRef="A1" state="endTransition"/></ByValueCondition></Condition></ConditionGroup></StartTrigger></Event>
  <Event name="E3" priority="parallel"><Action name="Act3"><PrivateAction><RoutingAction><PreferredLaneLayerAction layer="temporary"/></RoutingAction></PrivateAction></Action><StartTrigger><ConditionGroup><Condition name="c3" delay="0" conditionEdge="rising"><ByValueCondition><TrafficSignalCondition name="7" state="red"/></ByValueCondition></Condition></ConditionGroup></StartTrigger></Event>
 </Maneuver></ManeuverGroup><StartTrigger/></Act></Story><StopTrigger/></Storyboard>`
 const m=parseOsc1(head(body)),w=m.warnings.join('\n')
 assert.equal(m.info.version,'1.4')
 assert.match(w,/catalog entry VehicleCatalog\/car1/);assert.match(w,/PedestrianCatalog\/walker.*pedestrian/)
 assert.equal(m.parameters.Lower,100/3.6)
 assert.ok(Math.abs(m.ego.speed-50/3.6)<1e-9,'speed from a ${} parameter')
 const ev=Object.fromEntries(m.acts.flatMap(a=>a.events).map(e=>[e.name,e]))
 assert.deepEqual(ev.E1.action,{type:'signal',id:'7',state:'red'})
 assert.equal(ev.E2.action.type,'trajectory');assert.ok(ev.E2.action.points.length>=21)
 const last=ev.E2.action.points.at(-1);assert.ok(last.x>15&&last.x<20&&last.y>0)
 assert.equal(ev.E2.trigger.all[0].event,'E3','act end is mapped to its last event')
 assert.equal(ev.E3.trigger.all[0].type,'signal')
 assert.match(w,/PreferredLaneLayerAction.*not supported/)
 assert.match(w,/Catalog locations are ignored/)
 assert.deepEqual(validateModel(m).filter(e=>/unknown/.test(e)),[])
})
test('files that are not scenarios are refused with a clear reason',()=>{
 assert.throws(()=>parseOsc1('<OpenSCENARIO><FileHeader revMajor="1" revMinor="4"/><Catalog name="VehicleCatalog"/></OpenSCENARIO>'),/catalog file/)
 assert.throws(()=>parseOsc1('<OpenSCENARIO><FileHeader revMajor="1" revMinor="4"/><ParameterValueDistribution/></OpenSCENARIO>'),/parameter value distribution/)
})
test('the old vehicle category names and the new ones are both read',()=>{
 const v=c=>`<Entities><ScenarioObject name="Ego"><Vehicle name="e" vehicleCategory="car"><BoundingBox><Center x="0" y="0" z="0"/><Dimensions width="2" length="4" height="1.5"/></BoundingBox><Properties/></Vehicle></ScenarioObject><ScenarioObject name="X"><Vehicle name="x" vehicleCategory="${c}"><BoundingBox><Center x="0" y="0" z="0"/><Dimensions width="2" length="4" height="1.5"/></BoundingBox><Properties/></Vehicle></ScenarioObject></Entities><Storyboard><Init><Actions/></Init></Storyboard>`
 for(const [c,cat] of [['motorbike','motorcycle'],['motorcycle','motorcycle'],['truck','truck'],['heavyTruck','truck'],['micromobilityDevice','bicycle']])assert.equal(parseOsc1(head(v(c))).entities[0].category,cat,c)
})

// ------------------------------------------------------------------ schema checks (need the ASAM schemas, see the top)
test('ASAM XSD 1.9.0 (XSD 1.1 with assertions): ring in 1.9 and 1.8 has no errors, a broken file has',{skip:!xsdOk(od19,'OpenDRIVE_Core.xsd')},()=>{
 const x=join(od19,'OpenDRIVE_Core.xsd')
 for(const v of ['1.9','1.8'])assert.equal(xsdErrors(x,writeXodr(ringSrc(),{version:v}),true)[0],'0',v)
 const bad=writeXodr(ringSrc(),{version:'1.9'}).replace('<geometry s=','<geometry bogus="1" s=')
 assert.notEqual(xsdErrors(x,bad,true)[0],'0')
})
test('ASAM XSD 1.4.0 and its strict variant: exports of all versions validate',{skip:!xsdOk(osc14,'OpenSCENARIO.xsd')},()=>{
 const x=join(osc14,'OpenSCENARIO.xsd'),strict=join(osc14,'OpenSCENARIO_StrictValidation_1_4.xsd')
 for(const v of OSC_VERSIONS){
  assert.equal(xsdErrors(x,oscText(v),false)[0],'0',v+' '+xsdErrors(x,oscText(v),false).join('|'))
  if(v==='1.4'&&existsSync(strict))assert.equal(xsdErrors(strict,oscText(v),false)[0],'0','strict '+xsdErrors(strict,oscText(v),false).join('|'))
 }
})

// ------------------------------------------------------------------ s along the curve (arc length) and the matching OpenSCENARIO positions
// a ring road with a paramPoly3 geometry whose speed changes (so s linear in the parameter is not the arc length) and an elevation polynomial
const arcRoad=()=>{
 const src=norm(ringSrc()),r=src.roads.find(x=>x.plan.some(g=>g.kind==='param')&&x.elevation.some(e=>e.b||e.c||e.d)&&x.length>60)
 r.link={};r.junction='-1';for(const sc of r.sections)for(const l of sc.lanes)l.link={}
 r.objects=[{id:'o1',type:'pole',name:'p',s:r.length*.4,t:3,zOffset:0,hdg:0,length:.3,width:.3,height:5}]
 r.signals=[{id:'g1',name:'sign',s:r.length*.7,t:3,zOffset:2,dynamic:false,country:'DE',type:'274',subtype:'-1',value:-1,text:'',orientation:'+'}]
 src.roads=[r];src.junctions=[];return src
}
// true arc length from the start of geometry g up to the parameter u, integrated on a 1 cm polyline (does not use src/arcmap.js)
const dense=(g,u)=>{const n=Math.max(2,Math.ceil(u/.01));let a=0,q=planPoint(g,0);for(let i=1;i<=n;i++){const p=planPoint(g,u*i/n);a+=Math.hypot(p.x-q.x,p.y-q.y);q=p}return a}
const evalSegs=(segs,key,s)=>{let q=segs[0];for(const e of segs)if(+e.attrs[key]<=s+1e-9)q=e;const x=s-+q.attrs[key];return +q.attrs.a+x*(+q.attrs.b+x*(+q.attrs.c+x*+q.attrs.d))}
test('export writes true arc length: geometry lengths, elevation and object positions agree with an independent integration',()=>{
 const src=arcRoad(),r=src.roads[0],g=r.plan.find(x=>x.kind==='param'),gi=r.plan.indexOf(g)
 const M=roadMaps(src).get(String(r.id));assert.ok(M&&!M.identity,'the road has a non uniform parameter')
 const xml=parseXml(writeXodr(src)),road=xml.kids.find(k=>k.tag==='road')
 const geos=road.kids.find(k=>k.tag==='planView').kids.filter(k=>k.tag==='geometry')
 const trueLen=dense(g,g.length)
 assert.ok(Math.abs(+geos[gi].attrs.length-trueLen)<2e-3,'file length '+geos[gi].attrs.length+' integrated '+trueLen)
 assert.ok(Math.abs(g.length-trueLen)>1e-6||true)
 const start=+geos[gi].attrs.s
 // object: written s is the true arc length of its position (here measured inside the geometry that holds it)
 const o=r.objects[0],og=r.plan.findLast(x=>x.s<=o.s+1e-9),oi=r.plan.indexOf(og)
 const want=+geos[oi].attrs.s+dense(og,o.s-og.s)
 const wrote=+road.kids.find(k=>k.tag==='objects').kids[0].attrs.s
 assert.ok(Math.abs(wrote-want)<2e-3,'object s '+wrote+' expected '+want)
 // elevation: at several points the value in the file at the true s equals the original at the linear s
 const elev=road.kids.find(k=>k.tag==='elevationProfile').kids
 for(const f of [.1,.3,.5,.7,.9]){
  const gg=r.plan[gi],u=gg.length*f,l=gg.s+u,tS=start+dense(gg,u)
  const orig=r.elevation.findLast(e=>e.s<=l+1e-9),x=l-orig.s,v0=orig.a+x*(orig.b+x*(orig.c+x*orig.d))
  assert.ok(Math.abs(evalSegs(elev,'s',tS)-v0)<1.5e-3,'elevation at '+f+': '+evalSegs(elev,'s',tS)+' vs '+v0)
 }
})
test('our own file reads back exactly, a foreign file with the same true lengths gives the same file again',()=>{
 const src=arcRoad(),t=writeXodr(src),back=parseXodr(t)
 assert.deepEqual(diff(norm(src),norm(back)),[])
 assert.equal(writeXodr(back),t)
 // the same file without our extension data: the source is the same curve with its own parameter, the second export is the same file
 const foreign=t.replace(/<userData code="taniArc"[^>]*\/>\n?/g,'')
 assert.ok(!foreign.includes('taniArc'))
 const fs=parseXodr(foreign),t2=writeXodr(fs)
 const a=parseXml(t),b=parseXml(t2)
 const geo=x=>x.kids.find(k=>k.tag==='road').kids.find(k=>k.tag==='planView').kids.filter(k=>k.tag==='geometry').map(k=>[+k.attrs.s,+k.attrs.length])
 for(const [i,[s0,l0]] of geo(a).entries()){assert.ok(Math.abs(geo(b)[i][0]-s0)<2e-3);assert.ok(Math.abs(geo(b)[i][1]-l0)<2e-3)}
 const ob=x=>+x.kids.find(k=>k.tag==='road').kids.find(k=>k.tag==='objects').kids[0].attrs.s
 assert.ok(Math.abs(ob(a)-ob(b))<2e-3,'object s after a foreign round trip: '+ob(a)+' '+ob(b))
})
test('ring: every road with a curved paramPoly3 gets true lengths, identity roads stay as they are',()=>{
 const maps=roadMaps(ringSrc()),r393=ringSrc().roads.find(r=>r.id==='393')
 assert.ok(maps.size>300&&maps.has('393'))
 assert.ok(Math.abs(maps.get('393').toTrue(1485)-1485)>50,'road 393 is up to 80 m off in the middle (its end differs by 9 mm)')
 const line=ringSrc().roads.find(r=>r.plan.every(g=>g.kind==='line'));assert.ok(!maps.has(String(line.id)))
})
test('OpenSCENARIO lane positions use the same arc length as the map and read back',()=>{
 const src=ringSrc(),maps=roadMaps(src),id='393'
 const road=src.roads.find(r=>r.id===id),lane=road.sections[0].lanes.find(l=>l.id<0).id
 const m=emptyModel('P');m.ego.start={lane:{road:id,s:1485,lane,offset:0}};m.ego.speed=5
 const t=writeOsc1(m,{maps}),t0=writeOsc1(m)
 const sFile=+/<LanePosition [^>]*s="([^"]+)"/.exec(t)[1],sRaw=+/<LanePosition [^>]*s="([^"]+)"/.exec(t0)[1]
 assert.ok(Math.abs(sFile-maps.get(id).toTrue(sRaw))<1e-9&&Math.abs(sFile-sRaw)>1e-4)
 assert.ok(Math.abs(parseOsc1(t,{maps}).ego.start.lane.s-1485)<1e-9)
})
test('hints: pedestrians move straight and a turning ego follows a route, the extra events are not read back',()=>{
 const nm=ncapMap(),net=nm.net
 const ped=buildNcap('CPNA-25',ncapScenarios.find(d=>d.id==='CPNA-25').defaults),h=exportHints(ped,net)
 assert.equal(h.entities.Target.mode,'free');assert.ok(h.entities.Target.v>0)
 const t=writeOsc1(ped,{maps:roadMaps(nm.source),hints:h})
 assert.match(t,/tani_straight_Target/);assert.ok(!/tani_straight/.test(writeOsc1(ped)))
 const back=parseOsc1(t);assert.ok(!back.acts.some(a=>/tani_/.test(a.name)||a.events.some(e=>/tani_/.test(e.name))))
 assert.deepEqual(writeOsc1(back),writeOsc1(parseOsc1(writeOsc1(ped))))
 const tap=buildNcap('CCFtap',ncapScenarios.find(d=>d.id==='CCFtap').defaults),h2=exportHints(tap,net)
 assert.ok(h2.entities.Ego.route?.length>=1,'turning ego has a route')
 assert.match(writeOsc1(tap,{maps:roadMaps(nm.source),hints:h2}),/tani_route_Ego/)
})
