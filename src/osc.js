// Scenario model and the two OpenSCENARIO languages. Pure logic.
//
// model {schema:'tani.scenario/1', name, description, map:{kind:'ring'|'custom'|'file', source?, file?},
//  ego:{name, start:pos, speed, controller:'cruise'|'driver'|'pilot'|'aeb', model?},
//  entities:[{name, category, model?, dims?:{w,l,h}, start:pos, speed}],
//  acts:[{name, trigger?, events:[{name, entity, trigger, action|actions, delay}]}],
//  environment:{timeOfDay (hours), weather:{rain,snow,fog (m visibility),cloud}, friction},
//  criteria:[{type,...}], parameters:{name:value}, duration, meta, warnings:[...]}
// pos   {lane:{road,s,lane,offset}} | {world:{x,y,h}} (OpenDRIVE: x east, y north, h counter-clockwise from east)
//     | {rel:{to,dx,dy,dh}} (dx ahead, dy to the left of the reference entity) | {road:{road,s,t}}
//     | {relLane:{to,dLane,ds,offset}}
// trigger {all:[cond|trigger]} or {any:[cond|trigger]}
// cond  {type:'time'|'ttc'|'distance'|'relativeDistance'|'reachPosition'|'speed'|'headway'|'afterEvent'|'inLane'|
//        'standStill'|'collision'|'traveled'|'acceleration', entity, to, rule, value, delay, ...}
// action {type:'speed'|'laneChange'|'laneOffset'|'trajectory'|'follow'|'gap'|'stop'|'appear'|'disappear'|'light'|
//        'signal'|'environment'|'teleport'|'wait', ...}
import {parseXml,esc,fmt,el,xml,LIMITS} from './xodr.js'
const {PI,abs,hypot,round}=Math
export const SCHEMA='tani.scenario/1'
// OpenSCENARIO XML versions that writeOsc1 can write (revMinor 4, 3, 2). 1.3 also covers 1.3.1 (same schema content, revMinor 3).
export const OSC_VERSIONS=['1.4','1.3','1.2']
export const OSC_DEFAULT='1.4'
export const CATEGORIES=['car','van','truck','bus','bicycle','motorcycle','pedestrian','child','robot','object','target']
export const RULES=['greater','less','equal','greaterOrEqual','lessOrEqual','notEqual']
export const COND_TYPES=['time','ttc','distance','relativeDistance','reachPosition','speed','headway','afterEvent','inLane','standStill','collision','traveled','acceleration','signal']
export const ACTION_TYPES=['speed','laneChange','laneOffset','trajectory','follow','gap','stop','appear','disappear','light','signal','environment','teleport','wait']
export const emptyModel=(name='Scenario')=>({schema:SCHEMA,name,description:'',map:{kind:'ring'},ego:{name:'Ego',start:{world:{x:0,y:0,h:0}},speed:0,controller:'cruise'},entities:[],acts:[],environment:{},criteria:[],parameters:{},warnings:[]})
const isNum=v=>typeof v==='number'&&Number.isFinite(v)
const clone=o=>o===undefined?undefined:JSON.parse(JSON.stringify(o))
export const cloneModel=clone
// ---------------------------------------------------------------- checks
// Problems that make a scenario unusable. An empty list is good.
export function validateModel(m){
 const e=[]
 if(!m||m.schema!==SCHEMA)return ['Not a '+SCHEMA+' model']
 const names=new Set(),all=[m.ego,...(m.entities??[])]
 for(const x of all){
  if(!x?.name||typeof x.name!=='string'){e.push('An entity has no name');continue}
  if(names.has(x.name))e.push('Entity name "'+x.name+'" is used twice')
  names.add(x.name)
  if(x!==m.ego&&!CATEGORIES.includes(x.category))e.push('Entity '+x.name+' has unknown category "'+x.category+'"')
  if(!checkPos(x.start))e.push('Entity '+x.name+' has no valid start position')
  if(x.speed!=null&&!isNum(x.speed))e.push('Entity '+x.name+' has a speed that is not a number')
 }
 const events=new Set()
 for(const a of m.acts??[])for(const ev of a.events??[]){
  if(!ev.name)e.push('An event has no name')
  else if(events.has(ev.name))e.push('Event name "'+ev.name+'" is used twice')
  events.add(ev.name)
  if(ev.entity&&!names.has(ev.entity))e.push('Event '+ev.name+' belongs to unknown entity '+ev.entity)
 }
 const walk=(t,ev)=>{
  for(const c of t?.all??t?.any??[]){
   if(c.all||c.any){walk(c,ev);continue}
   if(!COND_TYPES.includes(c.type))e.push('Event '+ev+': unknown condition '+c.type)
   if(c.type==='afterEvent'&&!events.has(c.event))e.push('Event '+ev+' waits for unknown event '+c.event)
   for(const k of ['entity','to'])if(c[k]&&!names.has(c[k]))e.push('Event '+ev+': condition refers to unknown entity '+c[k])
   for(const k of ['value','delay'])if(c[k]!=null&&!isNum(c[k]))e.push('Event '+ev+': condition '+k+' is not a number')
  }
 }
 for(const a of m.acts??[]){if(a.trigger)walk(a.trigger,a.name);for(const ev of a.events??[]){walk(ev.trigger,ev.name);for(const ac of actionsOf(ev))if(!ACTION_TYPES.includes(ac.type))e.push('Event '+ev.name+': unknown action '+ac.type)}}
 return e
}
const checkPos=p=>!!p&&(p.world?[p.world.x,p.world.y,p.world.h??0].every(isNum):p.lane?isNum(p.lane.s)&&p.lane.lane!=null:p.rel?!!p.rel.to&&isNum(p.rel.dx??0):p.road?isNum(p.road.s):p.relLane?!!p.relLane.to:false)
export const actionsOf=ev=>ev.actions??(ev.action?[ev.action]:[])
// ---------------------------------------------------------------- numbers and parameters
const parseNum=(v,ctx,def)=>{
 if(v==null||v===''){if(def===undefined)throw Error(ctx+' is missing');return def}
 const x=Number(v);if(!Number.isFinite(x))throw Error(ctx+' is not a finite number: "'+String(v).slice(0,30)+'"')
 return x
}
// Small arithmetic evaluator for ${...} expressions. No eval.
function arith(src,params){
 const t=src.match(/\$[A-Za-z_][A-Za-z0-9_]*|\d+\.?\d*(?:[eE][-+]?\d+)?|[-+*/%()]|\bpow\b|,/g)??[]
 let i=0
 const val=name=>{const v=params[name.slice(1)];const x=Number(v);if(!Number.isFinite(x))throw Error('Parameter '+name+' is not a number');return x}
 const prim=()=>{
  const k=t[i++]
  if(k==null)throw Error('Bad expression '+src)
  if(k==='('){const v=sum();if(t[i++]!==')')throw Error('Bad expression '+src);return v}
  if(k==='-')return -prim()
  if(k==='+')return prim()
  if(k[0]==='$')return val(k)
  const x=Number(k);if(!Number.isFinite(x))throw Error('Bad expression '+src);return x
 }
 const prod=()=>{let v=prim();while(['*','/','%'].includes(t[i])){const o=t[i++],r=prim();v=o==='*'?v*r:o==='/'?v/r:v%r}return v}
 const sum=()=>{let v=prod();while(['+','-'].includes(t[i])){const o=t[i++],r=prod();v=o==='+'?v+r:v-r}return v}
 const v=sum();if(i<t.length)throw Error('Bad expression '+src)
 return v
}
const subst=(s,params)=>{
 if(typeof s!=='string'||s.indexOf('$')<0)return s
 const m=s.match(/^\$\{(.*)\}$/s)
 if(m)return String(arith(m[1],params))
 if(/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(s)){const v=params[s.slice(1)];if(v==null)throw Error('Unknown parameter '+s);return String(v)}
 return s
}
// ---------------------------------------------------------------- OpenSCENARIO 1.x reader
const kid=(n,t)=>n?.kids.find(k=>k.tag===t)
const kids=(n,t)=>n?.kids.filter(k=>k.tag===t)??[]
const RULE_IN={greaterThan:'greater',lessThan:'less',equalTo:'equal',greaterOrEqual:'greaterOrEqual',lessOrEqual:'lessOrEqual',notEqualTo:'notEqual'}
const RULE_OUT=Object.fromEntries(Object.entries(RULE_IN).map(([a,b])=>[b,a]))
const VEH_IN={car:'car',van:'van',truck:'truck',heavyTruck:'truck',trailer:'truck',semitrailer:'truck',semitractor:'truck',workMachine:'truck',landVehicle:'car',other:'car',bus:'bus',motorbike:'motorcycle',motorcycle:'motorcycle',bicycle:'bicycle',micromobilityDevice:'bicycle',standupScooter:'bicycle',wheelchair:'pedestrian',train:'truck',tram:'bus'}
// Parse OpenSCENARIO XML 1.0 to 1.4. Unsupported constructs go to model.warnings, named.
export function parseOsc1(text,limits={}){
 const root=parseXml(text,limits),maps=limits.maps??null
 // lane and road positions of a file are true arc lengths, the model uses the linear parameter of the map (see arcmap.js, maps = roadMaps(source) of xodr.js)
 const sIn=(id,s)=>{const M=maps?.get(String(id));return M?M.toLin(s):s}
 if(root.tag!=='OpenSCENARIO')throw Error('Not an OpenSCENARIO file: the root element is <'+root.tag+'>')
 if(!kid(root,'Entities')&&!kid(root,'Storyboard')){
  if(kid(root,'Catalog'))throw Error('This is a catalog file ('+(kid(root,'Catalog').attrs.name||'unnamed')+'), not a scenario: catalogs are not read')
  if(kid(root,'ParameterValueDistribution'))throw Error('This is a parameter value distribution file, not a scenario: open the scenario file it points to')
  throw Error('The file has neither Entities nor a Storyboard (not a scenario)')
 }
 const m=emptyModel('Scenario'),W=m.warnings
 const warn=s=>{if(W.length<200&&!W.includes(s))W.push(s)}
 const header=kid(root,'FileHeader')
 const rev={major:+(header?.attrs.revMajor??1),minor:+(header?.attrs.revMinor??0)}
 if(rev.major!==1||rev.minor>4)warn('OpenSCENARIO revision '+rev.major+'.'+rev.minor+' is newer than 1.4, read like 1.4')
 Object.defineProperty(m,'info',{value:{standard:'OpenSCENARIO',revMajor:rev.major,revMinor:rev.minor,version:rev.major+'.'+rev.minor},enumerable:false,configurable:true})
 // parameters first, they are substituted while reading
 const params={}
 // declarations of lower levels (story, act, maneuver group, ...) are read as global ones: scopes are not separated
 const declNodes=[];{const st=[root];while(st.length){const n=st.pop();if(n.tag==='ParameterDeclaration')declNodes.push(n);else for(let i=n.kids.length-1;i>=0;i--)if(n.tag!=='Catalog')st.push(n.kids[i])}}
 for(const p of declNodes){
  const n=p.attrs.name;if(!n||n in params)continue
  let v=p.attrs.value??''
  if(v.indexOf('$')>=0){try{v=subst(v,params)}catch{}}
  params[n]=['double','integer','unsignedInt','unsignedShort'].includes(p.attrs.parameterType??p.attrs.type)?(Number.isFinite(+v)?+v:v):v
 }
 const A=(n,k,def)=>{const v=n.attrs[k];return v==null?def:subst(v,params)}
 const N=(n,k,def,ctx)=>parseNum(A(n,k),(ctx??n.tag)+'.'+k,def)
 if(header){m.name=A(header,'description','')||'Scenario';m.description=A(header,'description','')}
 for(const [k,v] of Object.entries(params))if(!k.startsWith('tani_'))m.parameters[k]=v
 if(typeof params.tani_criteria==='string'){try{m.criteria=JSON.parse(params.tani_criteria)}catch{warn('tani_criteria is not valid JSON')}}
 if(typeof params.tani_meta==='string'){try{m.meta=JSON.parse(params.tani_meta)}catch{warn('tani_meta is not valid JSON')}}
 if(typeof params.tani_name==='string')m.name=params.tani_name
 const rn=kid(root,'RoadNetwork'),lf=kid(rn,'LogicFile')
 if(lf?.attrs.filepath){
  const f=A(lf,'filepath','')
  m.map=f==='ring'||f==='tani:ring'?{kind:'ring'}:{kind:'file',file:f}
 }
 if(kid(root,'CatalogLocations')?.kids.length)warn('Catalog locations are ignored, entities must be defined inline')
 // positions
 const pos=n=>{
  const p=n.kids[0]
  if(!p)throw Error('Empty Position')
  const t=p.tag
  if(t==='WorldPosition')return {world:{x:N(p,'x',0,t),y:N(p,'y',0,t),h:N(p,'h',0,t)}}
  if(t==='LanePosition')return {lane:{road:A(p,'roadId',''),s:sIn(A(p,'roadId',''),N(p,'s',0,t)),lane:N(p,'laneId',0,t),offset:N(p,'offset',0,t)}}
  if(t==='RoadPosition')return {road:{road:A(p,'roadId',''),s:sIn(A(p,'roadId',''),N(p,'s',0,t)),t:N(p,'t',0,t)}}
  if(t==='RelativeObjectPosition'||t==='RelativeWorldPosition')return {rel:{to:A(p,'entityRef',''),dx:N(p,'dx',0,t),dy:N(p,'dy',0,t),dh:N(kid(p,'Orientation')??{attrs:{},tag:'Orientation'},'h',0,t)}}
  if(t==='RelativeLanePosition')return {relLane:{to:A(p,'entityRef',''),dLane:N(p,'dLane',0,t),ds:N(p,'ds',0,t,'dsLane'),offset:N(p,'offset',0,t)}}
  warn('Position type '+t+' is not supported')
  return {world:{x:0,y:0,h:0}}
 }
 const posOf=n=>{const p=kid(n,'Position');return p?pos(p):null}
 // entities
 const objects=kids(kid(root,'Entities'),'ScenarioObject')
 let egoName=null
 for(const o of objects){
  const name=A(o,'name','');if(!name)continue
  let body=o.kids.find(k=>['Vehicle','Pedestrian','MiscObject'].includes(k.tag))
  if(!body){
   const cr=kid(o,'CatalogReference')
   if(!cr){warn('Entity '+name+' has no definition, ignored');continue}
   const cn=(cr.attrs.catalogName||'?')+'/'+(cr.attrs.entryName||'?')
   body={tag:/pedestrian|person|walker/i.test(cn)?'Pedestrian':/misc|cone|object|barrier|obstacle|sign/i.test(cn)?'MiscObject':'Vehicle',attrs:{vehicleCategory:'car'},kids:[]}
   warn('Entity '+name+' comes from the catalog entry '+cn+': catalog files are not read, it is simulated as a default '+(body.tag==='Pedestrian'?'pedestrian':body.tag==='MiscObject'?'object':'car'))
  }
  const props={};for(const p of kids(kid(body,'Properties'),'Property'))props[p.attrs.name]=p.attrs.value
  const bb=kid(body,'BoundingBox'),dim=kid(bb,'Dimensions')
  const e={name,category:'car',start:{world:{x:0,y:0,h:0}},speed:0}
  if(body.tag==='Vehicle'){
   e.category=props.tani_category??VEH_IN[body.attrs.vehicleCategory]??'car'
   if(!props.tani_category&&!(body.attrs.vehicleCategory in VEH_IN))warn('Vehicle category '+body.attrs.vehicleCategory+' of '+name+' is simulated as a car')
  }
  else if(body.tag==='Pedestrian')e.category=props.tani_category??'pedestrian'
  else e.category=props.tani_category??'object'
  if(!CATEGORIES.includes(e.category))e.category='car'
  if(props.model)e.model=props.model
  else if(body.tag==='Pedestrian'&&body.attrs.model)e.model=body.attrs.model
  if(dim)e.dims={w:N(dim,'width',1.8,'Dimensions'),l:N(dim,'length',4.5,'Dimensions'),h:N(dim,'height',1.5,'Dimensions')}
  const isEgo=props.isEgo==='true'||props.tani_ego==='true'||/^ego/i.test(name)
  const ctl=kid(kid(o,'ObjectController'),'Controller')??kid(kid(o,'ObjectController'),'CatalogReference')
  if(ctl?.attrs.name)e.controller=ctl.attrs.name
  if(props.tani_egoopts){try{e.egoOpts=JSON.parse(props.tani_egoopts)}catch{warn('tani_egoopts is not valid JSON')}}
  if(isEgo&&!egoName){egoName=name;e.isEgo=true}
  m.entities.push(e)
 }
 const byName=new Map(m.entities.map(e=>[e.name,e]))
 // init
 const sb=kid(root,'Storyboard')
 const init=kid(kid(sb,'Init'),'Actions')
 const readSpeedAction=(sa,ctx)=>{
  const dyn=kid(sa,'SpeedActionDynamics'),tg=kid(sa,'SpeedActionTarget')
  const a={type:'speed',profile:A(dyn??{attrs:{}},'dynamicsShape','step')}
  const dim=A(dyn??{attrs:{}},'dynamicsDimension','rate'),val=dyn?N(dyn,'value',0,ctx):0
  if(a.profile==='cubic')a.profile='linear'
  if(a.profile!=='step'){if(dim==='time')a.time=val;else if(dim==='rate')a.rate=val;else{a.distance=val}}
  const abs_=kid(tg,'AbsoluteTargetSpeed'),rel=kid(tg,'RelativeTargetSpeed')
  if(abs_)a.target=N(abs_,'value',0,ctx)
  else if(rel){a.ref={entity:A(rel,'entityRef',''),mode:A(rel,'speedTargetValueType',rel.attrs.valueType??'delta')==='factor'?'factor':'delta'};a.target=N(rel,'value',0,ctx);if(A(rel,'continuous','false')==='true')a.continuous=true}
  else throw Error(ctx+': SpeedAction has no target')
  return a
 }
 for(const priv of kids(init,'Private')){
  const ent=byName.get(A(priv,'entityRef',''))
  if(!ent){warn('Init action for unknown entity '+priv.attrs.entityRef);continue}
  for(const pa of kids(priv,'PrivateAction')){
   const c=pa.kids[0]
   if(!c)continue
   if(c.tag==='TeleportAction'){const p=posOf(c);if(p)ent.start=p}
   else if(c.tag==='LongitudinalAction'&&kid(c,'SpeedAction')){const s=readSpeedAction(kid(c,'SpeedAction'),'Init');if(!s.ref)ent.speed=s.target;else warn('Relative initial speed of '+ent.name+' ignored')}
   else if(c.tag==='ControllerAction'){const ac=kid(kid(c,'AssignControllerAction'),'Controller');if(ac?.attrs.name)ent.controller=A(ac,'name','');else warn('Init '+(c.kids[0]?.tag??'ControllerAction')+' of '+ent.name+' is not supported')}
   else warn('Init action '+c.tag+' of '+ent.name+' is not supported')
  }
 }
 for(const g of kids(init,'GlobalAction')){
  const ea=kid(g,'EnvironmentAction');if(ea){m.environment=readEnv(kid(ea,'Environment'),A,N)}
  else warn('Init global action not supported: '+(g.kids[0]?.tag??'?'))
 }
 // ego
 const egoE=byName.get(egoName)??m.entities.find(e=>['car','van','truck','bus'].includes(e.category))
 if(egoE){
  m.ego={name:egoE.name,start:egoE.start,speed:egoE.speed??0,controller:egoE.controller==='aeb'||egoE.controller==='driver'||egoE.controller==='pilot'?egoE.controller:'cruise',...(egoE.egoOpts??{})}
  if(egoE.model)m.ego.model=egoE.model
  m.entities.splice(m.entities.indexOf(egoE),1)
 }else warn('No ego vehicle found, the first entity of the scenario is not a car')
 // trigger
 const cond=c=>{
  const name=A(c,'name','');const delay=N(c,'delay',0,'Condition')
  const by=kid(c,'ByEntityCondition'),val=kid(c,'ByValueCondition')
  const base=x=>({...x,...(delay?{delay}:{}),...(name?{label:name}:{})})
  const rule=n=>RULE_IN[A(n,'rule','greaterThan')]??'greater'
  if(val){
   const t=val.kids[0]
   if(t.tag==='SimulationTimeCondition')return base({type:'time',value:N(t,'value',0,t.tag),rule:rule(t)})
   if(t.tag==='StoryboardElementStateCondition'){
    const et=A(t,'storyboardElementType','event'),st=A(t,'state','')
    return base({type:'afterEvent',event:A(t,'storyboardElementRef',''),state:st==='startTransition'||st==='runningState'?'start':'end',...(et!=='event'?{elem:et}:{})})
   }
   if(t.tag==='TrafficSignalCondition')return base({type:'signal',id:A(t,'name',''),state:A(t,'state','')})
   warn('Condition '+t.tag+' is not supported, replaced by "always true"');return base({type:'time',value:0,rule:'greaterOrEqual'})
  }
  if(by){
   const who=kids(kid(by,'TriggeringEntities'),'EntityRef').map(x=>A(x,'entityRef',''))[0]
   const ec=kid(by,'EntityCondition')?.kids[0];if(!ec)throw Error('ByEntityCondition without a condition')
   const t=ec.tag,ent=who
   if(t==='SpeedCondition')return base({type:'speed',entity:ent,value:N(ec,'value',0,t),rule:rule(ec)})
   if(t==='TimeToCollisionCondition'){
    const tg=kid(ec,'TimeToCollisionConditionTarget'),er=kid(tg,'EntityRef')
    if(!er)warn('TimeToCollision against a position is not supported, uses the ego')
    return base({type:'ttc',entity:ent,to:er?A(er,'entityRef',''):m.ego.name,value:N(ec,'value',0,t),rule:rule(ec)})
   }
   if(t==='TimeHeadwayCondition')return base({type:'headway',entity:ent,to:A(ec,'entityRef',''),value:N(ec,'value',0,t),rule:rule(ec)})
   if(t==='RelativeDistanceCondition'){const d=A(ec,'relativeDistanceType','longitudinal');return base({type:'relativeDistance',entity:ent,to:A(ec,'entityRef',''),dim:d==='lateral'?'lateral':d==='longitudinal'?'longitudinal':'euclidean',value:N(ec,'value',0,t),rule:rule(ec)})}
   if(t==='DistanceCondition')return base({type:'distance',entity:ent,position:posOf(ec)??{world:{x:0,y:0,h:0}},value:N(ec,'value',0,t),rule:rule(ec)})
   if(t==='ReachPositionCondition')return base({type:'reachPosition',entity:ent,position:posOf(ec)??{world:{x:0,y:0,h:0}},tolerance:N(ec,'tolerance',1,t)})
   if(t==='StandStillCondition')return base({type:'standStill',entity:ent,value:N(ec,'duration',0,t)})
   if(t==='CollisionCondition'){const er=kid(ec,'EntityRef');return base({type:'collision',entity:ent,to:er?A(er,'entityRef',''):undefined})}
   if(t==='TraveledDistanceCondition')return base({type:'traveled',entity:ent,value:N(ec,'value',0,t)})
   if(t==='AccelerationCondition')return base({type:'acceleration',entity:ent,value:N(ec,'value',0,t),rule:rule(ec)})
   warn('Entity condition '+t+' is not supported, replaced by "always true"')
   return base({type:'time',value:0,rule:'greaterOrEqual'})
  }
  throw Error('Condition without a body')
 }
 const trigger=tr=>{
  const groups=kids(tr,'ConditionGroup').map(g=>({all:kids(g,'Condition').map(cond)}))
  if(!groups.length)return {all:[{type:'time',value:0,rule:'greaterOrEqual'}]}
  return groups.length===1?groups[0]:{any:groups}
 }
 // actions
 const action=(pa,ctx,entityName)=>{
  const c=pa.kids[0];if(!c)return null
  const t=c.tag
  if(t==='LongitudinalAction'){
   const sa=kid(c,'SpeedAction'),ld=kid(c,'LongitudinalDistanceAction')
   if(sa){const s=readSpeedAction(sa,ctx);if(s.ref&&s.ref.mode==='delta'&&s.target===0&&!s.continuous&&s.ref.entity===entityName)return {type:'wait',duration:s.time??0};return s}
   if(ld){const a={type:'gap',to:A(ld,'entityRef',''),continuous:A(ld,'continuous','true')==='true'};if(ld.attrs.timeGap!=null)a.time=N(ld,'timeGap',0,ctx);else a.distance=N(ld,'distance',0,ctx);return a}
  }
  if(t==='LateralAction'){
   const lc=kid(c,'LaneChangeAction'),lo=kid(c,'LaneOffsetAction')
   if(lc){
    const dyn=kid(lc,'LaneChangeActionDynamics'),tg=kid(lc,'LaneChangeTarget'),rt=kid(tg,'RelativeTargetLane'),at=kid(tg,'AbsoluteTargetLane')
    const a={type:'laneChange',profile:dyn?A(dyn,'dynamicsShape','sinusoidal'):'sinusoidal'}
    if(a.profile==='cubic')a.profile='sinusoidal'
    if(dyn){const v=N(dyn,'value',3,ctx),dim=A(dyn,'dynamicsDimension','time');if(dim==='time')a.time=v;else if(dim==='distance')a.distance=v;else a.rate=v}
    if(rt)a.target={rel:N(rt,'value',1,ctx),to:A(rt,'entityRef',entityName)}
    else if(at)a.target={lane:N(at,'value',-1,ctx)}
    else throw Error(ctx+': LaneChangeAction has no target')
    if(lc.attrs.targetLaneOffset!=null)a.offset=N(lc,'targetLaneOffset',0,ctx)
    return a
   }
   if(lo){
    const dyn=kid(lo,'LaneOffsetActionDynamics'),tg=kid(lo,'LaneOffsetTarget'),ab=kid(tg,'AbsoluteTargetLaneOffset'),rl=kid(tg,'RelativeTargetLaneOffset')
    return {type:'laneOffset',value:N(ab??rl,'value',0,ctx),profile:dyn?A(dyn,'dynamicsShape','linear'):'linear',...(dyn?.attrs.maxLateralAcc!=null?{rate:N(dyn,'maxLateralAcc',1,ctx)}:{}),continuous:A(lo,'continuous','false')==='true'}
   }
  }
  if(t==='VisibilityAction'){const vis=A(c,'graphics','true')==='true';return {type:vis?'appear':'disappear'}}
  if(t==='TeleportAction'){const p=posOf(c);return {type:'teleport',pos:p}}
  if(t==='AppearanceAction'){
   const ls=kid(c,'LightStateAction')
   if(ls){const lt=kid(kid(ls,'LightType'),'VehicleLight');return {type:'light',light:lt?A(lt,'vehicleLightType','indicatorLeft'):'indicatorLeft',state:A(kid(ls,'LightState')??{attrs:{}},'mode','on'),...(ls.attrs.transitionTime!=null?{time:N(ls,'transitionTime',0,ctx)}:{})}}
  }
  if(t==='RoutingAction'){
   const ft=kid(c,'FollowTrajectoryAction'),ar=kid(c,'AssignRouteAction'),ap=kid(c,'AcquirePositionAction')
   if(ft){
    const tj=kid(kid(ft,'TrajectoryRef'),'Trajectory')??kid(ft,'Trajectory');if(!tj){warn('Event '+ctx+': trajectories from a catalog are not supported');return null}
    const sh=kid(tj,'Shape'),pl=kid(sh,'Polyline'),cl=kid(sh,'Clothoid'),cs=kid(sh,'ClothoidSpline'),nu=kid(sh,'Nurbs')
    const tr=kid(ft,'TimeReference'),timing=kid(tr,'Timing')
    const a={type:'trajectory',shape:'polyline',points:[],closed:A(tj,'closed','false')==='true'}
    if(pl)for(const v of kids(pl,'Vertex')){const p=posOf(v);const w=p?.world;a.points.push(w?{x:w.x,y:w.y,h:w.h,...(v.attrs.time!=null?{t:N(v,'time',0,ctx)}:{})}:{pos:p,...(v.attrs.time!=null?{t:N(v,'time',0,ctx)}:{})})}
    else if(cl){a.shape='clothoid';const p=posOf(cl);a.start=p?.world;if(p&&!p.world){a.startPos=p;warn('Event '+ctx+': clothoid start given as '+Object.keys(p)[0]+' position is kept in the file but the simulator needs a world position')};a.curvature=N(cl,'curvature',0,ctx);a.curvatureDot=N(cl,cl.attrs.curvaturePrime!=null?'curvaturePrime':'curvatureDot',0,ctx);a.length=N(cl,'length',1,ctx);if(cl.attrs.startTime!=null)a.t0=N(cl,'startTime',0,ctx)}
    else if(cs){
     // clothoid spline (1.4): sampled to a polyline, a point about every metre
     let x=0,y=0,h=0,first=true
     for(const sg of kids(cs,'ClothoidSplineSegment')){
      const psn=kid(sg,'PositionStart'),ps=psn?pos(psn):null,w=ps?.world
      if(w){x=w.x;y=w.y;h=w.h}else if(first){warn('Event '+ctx+': a clothoid spline without a start position (it starts where the entity is) is not supported');return null}
      h+=N(sg,'hOffset',0,ctx);first=false
      const k0=N(sg,'curvatureStart',0,ctx),k1=N(sg,'curvatureEnd',0,ctx),L=N(sg,'length',1,ctx),n=Math.max(1,Math.ceil(L)),d=L/n
      if(!a.points.length)a.points.push({x,y,h})
      for(let i=0;i<n;i++){
       const ka=k0+(k1-k0)*i/n,kb=k0+(k1-k0)*(i+1)/n,hm=h+d*(ka*.75+kb*.25)*.5
       x+=d*Math.cos(hm);y+=d*Math.sin(hm);h+=d*(ka+kb)/2;a.points.push({x,y,h})
      }
     }
     if(a.points.length<2){warn('Event '+ctx+': empty clothoid spline');return null}
    }
    else{warn('Trajectory shape '+(nu?'Nurbs':'?')+' is not supported');return null}
    a.timing=timing?{domain:'time',scale:N(timing,'scale',1,ctx),offset:N(timing,'offset',0,ctx)}:{domain:'none'}
    return a
   }
   if(ar){
    const r=kid(ar,'Route')
    if(r)return {type:'follow',route:kids(r,'Waypoint').map(w=>posOf(w))}
   }
   if(ap){const p=posOf(ap);return {type:'follow',route:[p]}}
  }
  warn('Action '+t+(c.kids[0]?'/'+c.kids[0].tag:'')+' is not supported')
  return null
 }
 // global actions: environment, traffic signal state, add/delete entity. Everything else is named in the warnings.
 const globalActions=(ga,evName)=>{
  const c=ga.kids[0];if(!c)return []
  if(c.tag==='EnvironmentAction'){
   const env=kid(c,'Environment');if(!env){warn('Event '+evName+': environment from a catalog is not supported');return []}
   return [{type:'environment',environment:readEnv(env,A,N)}]
  }
  if(c.tag==='InfrastructureAction'){
   const sa=kid(kid(c,'TrafficSignalAction'),'TrafficSignalStateAction')
   if(sa)return [{type:'signal',id:A(sa,'name',''),state:A(sa,'state','')}]
   warn('Event '+evName+': infrastructure action '+(c.kids[0]?.kids[0]?.tag??c.kids[0]?.tag??'?')+' is not supported');return []
  }
  if(c.tag==='EntityAction'){
   if(kid(c,'DeleteEntityAction'))return [{type:'disappear'}]
   const add=kid(c,'AddEntityAction'),p=add&&posOf(add)
   if(p)return [{type:'teleport',pos:p},{type:'appear'}]
  }
  warn('Event '+evName+': global action '+c.tag+(c.kids[0]?'/'+c.kids[0].tag:'')+' is not supported');return []
 }
 // story
 const used=new Set()
 const unique=n=>{let k=n||'Event',i=2;while(used.has(k))k=(n||'Event')+'_'+i++;used.add(k);return k}
 let duration=null
 const reg={}
 for(const st of kids(sb,'Story'))for(const act of kids(st,'Act')){
  const a={name:A(act,'name','Act'),events:[]}
  const stt=kid(act,'StartTrigger');if(stt){const tr=trigger(stt);if(!(tr.all?.length===1&&tr.all[0].type==='time'&&tr.all[0].value===0&&!tr.all[0].delay))a.trigger=tr}
  for(const mg of kids(act,'ManeuverGroup')){
   const mgName=A(mg,'name','')
   const actors=kids(kid(mg,'Actors'),'EntityRef').map(x=>A(x,'entityRef','')),selTrig=A(kid(mg,'Actors')??{attrs:{}},'selectTriggeringEntities','false')==='true'
   if(selTrig)warn('selectTriggeringEntities is not supported, actors are taken from the list')
   for(const mv of kids(mg,'Maneuver'))for(const ev of kids(mv,'Event')){
    if(/^tani_(straight|route)_/.test(ev.attrs.name??''))continue
    const name=unique(A(ev,'name','Event')),mvName=A(mv,'name','')
    const acts=[],acNames=[]
    for(const ac of kids(ev,'Action')){if(ac.attrs.name)acNames.push(ac.attrs.name);const pa=kid(ac,'PrivateAction');const ga=kid(ac,'GlobalAction')
     if(!pa&&ga){acts.push(...globalActions(ga,name));continue}
     if(!pa){warn('Event '+name+': '+(kid(ac,'UserDefinedAction')?'user defined action':'action')+' is not supported');continue}
     const x=action(pa,name,actors[0]);if(x)acts.push(x)}
    for(const who of actors.length?actors:[null]){
     const evn=actors.length>1?unique(name+'_'+who):name
     const rec={name:evn,entity:who===null?m.ego.name:who,trigger:kid(ev,'StartTrigger')?trigger(kid(ev,'StartTrigger')):{all:[{type:'time',value:0,rule:'greaterOrEqual'}]},delay:0}
     if(acts.length===1)rec.action=clone(acts[0]);else rec.actions=clone(acts)
     if(!acts.length)rec.action={type:'wait',duration:0}
     a.events.push(rec)
     for(const [ty,nm] of [['story',A(st,'name','')],['act',a.name],['maneuverGroup',mgName],['maneuver',mvName],...acNames.map(n=>['action',n])])((reg[ty]??={})[nm]??=[]).push(evn)
    }
   }
  }
  if(!a.events.length&&/^tani_/.test(a.name))continue
  m.acts.push(a)
 }
 // conditions on the state of a story, act or maneuver (group) are mapped to its first (start) or last (end) event, an approximation
 {
  const fix=t=>{for(const c of t?.all??t?.any??[]){
   if(c.all||c.any){fix(c);continue}
   if(c.type==='afterEvent'&&c.elem){
    const list=reg[c.elem]?.[c.event]
    if(list?.length){c.event=c.state==='start'?list[0]:list.at(-1);warn('Condition on the '+c.elem+' state is simulated with its '+(c.state==='start'?'first':'last')+' event')}
    else warn('Condition on '+c.elem+' "'+c.event+'" cannot be resolved (no events), it will never trigger')
    delete c.elem
   }}}
  for(const a of m.acts){fix(a.trigger);for(const ev of a.events)fix(ev.trigger)}
 }
 // stop trigger → duration
 const stop=kid(sb,'StopTrigger')
 for(const g of kids(stop,'ConditionGroup'))for(const c of kids(g,'Condition')){
  const t=kid(c,'ByValueCondition')?.kids[0]
  if(t?.tag==='SimulationTimeCondition')duration=N(t,'value',0,'SimulationTimeCondition')
 }
 if(duration!=null)m.duration=duration
 // events that name an entity that is the ego use its name; conditions without entity → ego
 if(typeof params.tani_offtime==='string'){try{const x=JSON.parse(params.tani_offtime);for(const a of m.acts)for(const ev of a.events)for(const ac of actionsOf(ev))if(ac.type==='laneOffset'&&x[ev.name]!=null)ac.time=+x[ev.name]}catch{warn('tani_offtime is not valid JSON')}}
 return m
}
function readEnv(env,A,N){
 const out={}
 if(!env)return out
 const tod=kid(env,'TimeOfDay'),w=kid(env,'Weather')
 if(tod?.attrs.dateTime){const mm=/T(\d\d):(\d\d)/.exec(tod.attrs.dateTime);if(mm)out.timeOfDay=+mm[1]+ +mm[2]/60}
 if(w){
  out.weather={}
  const pr=kid(w,'Precipitation'),fog=kid(w,'Fog')
  if(pr){const I=N(pr,'precipitationIntensity',0,'Precipitation',0)||0;const v=Math.min(1,I/50);if(A(pr,'precipitationType','rain')==='snow')out.weather.snow=v;else out.weather.rain=v}
  if(fog&&fog.attrs.visualRange!=null)out.weather.fog=N(fog,'visualRange',1000,'Fog')
  const cc=w.attrs.fractionalCloudCover;if(cc){const map={zeroOktas:0,oneOktas:.125,twoOktas:.25,threeOktas:.375,fourOktas:.5,fiveOktas:.625,sixOktas:.75,sevenOktas:.875,eightOktas:1,skyOff:0};out.weather.cloud=map[cc]??.5}
 }
 const rc=kid(env,'RoadCondition');if(rc?.attrs.frictionScaleFactor!=null)out.friction=N(rc,'frictionScaleFactor',1,'RoadCondition')
 return out
}
// ---------------------------------------------------------------- OpenSCENARIO 1.x writer
const VEH_OUT={car:'car',van:'van',truck:'truck',bus:'bus',target:'car',motorcycle:'motorbike',bicycle:'bicycle'}
// OpenSCENARIO 1.4 renamed two vehicle categories (motorbike -> motorcycle, truck -> heavyTruck)
const VEH_OUT_14={...VEH_OUT,truck:'heavyTruck',motorcycle:'motorcycle'}
const DIMS={car:[1.85,4.5,1.5],van:[2.0,5.4,2.0],truck:[2.5,8,3.2],bus:[2.55,12,3.2],bicycle:[.6,1.8,1.7],motorcycle:[.8,2.1,1.5],pedestrian:[.5,.5,1.75],child:[.4,.4,1.15],robot:[.5,.4,1.3],object:[1,1,1],target:[1.85,4.5,1.2]}
export const defaultDims=c=>{const d=DIMS[c]??DIMS.car;return {w:d[0],l:d[1],h:d[2]}}
const ruleOut=r=>RULE_OUT[r]??'greaterThan'
let MAPS=null
const sOut=(id,s)=>{const M=MAPS?.get(String(id));return M?M.toTrue(s):s}
const posXml=p=>{
 if(!p)throw Error('Missing position')
 let k
 if(p.world)k=el('WorldPosition',{x:p.world.x,y:p.world.y,z:0,h:p.world.h??0,p:0,r:0})
 else if(p.lane)k=el('LanePosition',{roadId:p.lane.road,laneId:p.lane.lane,offset:p.lane.offset??0,s:sOut(p.lane.road,p.lane.s)})
 else if(p.road)k=el('RoadPosition',{roadId:p.road.road,s:sOut(p.road.road,p.road.s),t:p.road.t??0})
 else if(p.rel)k=el('RelativeObjectPosition',{entityRef:p.rel.to,dx:p.rel.dx??0,dy:p.rel.dy??0},p.rel.dh?[el('Orientation',{type:'relative',h:p.rel.dh})]:null)
 else if(p.relLane)k=el('RelativeLanePosition',{entityRef:p.relLane.to,dLane:p.relLane.dLane??0,ds:p.relLane.ds??0,offset:p.relLane.offset??0})
 else throw Error('Unknown position kind')
 return el('Position',{},[k])
}
const timeCond=(name,delay,v,rule='greaterOrEqual')=>({name,delay,body:el('ByValueCondition',{},[el('SimulationTimeCondition',{value:v,rule:ruleOut(rule)})])})
function condXml(c,ev,m,n){
 const name=c.label??ev+'_c'+n,delay=c.delay??0
 const ent=c.entity??m.ego.name
 const by=body=>el('ByEntityCondition',{},[el('TriggeringEntities',{triggeringEntitiesRule:'any'},[el('EntityRef',{entityRef:ent})]),el('EntityCondition',{},[body])])
 let body
 switch(c.type){
  case 'time':body=el('ByValueCondition',{},[el('SimulationTimeCondition',{value:c.value??0,rule:ruleOut(c.rule??'greaterOrEqual')})]);break
  case 'afterEvent':body=el('ByValueCondition',{},[el('StoryboardElementStateCondition',{storyboardElementType:'event',storyboardElementRef:c.event,state:c.state==='start'?'startTransition':'endTransition'})]);break
  case 'speed':body=by(el('SpeedCondition',{value:c.value,rule:ruleOut(c.rule??'greaterThan')}));break
  case 'ttc':body=by(el('TimeToCollisionCondition',{value:c.value,freespace:'true',rule:ruleOut(c.rule??'lessThan')},[el('TimeToCollisionConditionTarget',{},[el('EntityRef',{entityRef:c.to??m.ego.name})])]));break
  case 'headway':body=by(el('TimeHeadwayCondition',{entityRef:c.to??m.ego.name,value:c.value,freespace:'true',rule:ruleOut(c.rule??'lessThan')}));break
  case 'relativeDistance':body=by(el('RelativeDistanceCondition',{entityRef:c.to??m.ego.name,relativeDistanceType:c.dim==='lateral'?'lateral':c.dim==='euclidean'?'euclidianDistance':'longitudinal',value:c.value,freespace:'true',rule:ruleOut(c.rule??'lessThan')}));break
  case 'distance':body=by(el('DistanceCondition',{value:c.value,freespace:'false',rule:ruleOut(c.rule??'lessThan')},[posXml(c.position)]));break
  // ReachPositionCondition is deprecated since 1.2: a DistanceCondition with the tolerance as limit does the same
  case 'reachPosition':body=by(el('DistanceCondition',{value:c.tolerance??1,freespace:'false',rule:'lessOrEqual'},[posXml(c.position)]));break
  case 'standStill':body=by(el('StandStillCondition',{duration:c.value??0}));break
  case 'traveled':body=by(el('TraveledDistanceCondition',{value:c.value}));break
  case 'acceleration':body=by(el('AccelerationCondition',{value:c.value,rule:ruleOut(c.rule??'greaterThan')}));break
  case 'signal':body=el('ByValueCondition',{},[el('TrafficSignalCondition',{name:c.id,state:c.state})]);break
  case 'collision':body=by(el('CollisionCondition',{},c.to?[el('EntityRef',{entityRef:c.to})]:null));break
  case 'inLane':body=by(el('DistanceCondition',{value:5,freespace:'false',rule:'lessOrEqual'},[posXml({lane:{road:c.road,lane:c.lane,s:c.s??0,offset:0}})]));break
  default:throw Error('Unknown condition type '+c.type)
 }
 return el('Condition',{name,delay:delay+(c._extraDelay??0),conditionEdge:'rising'},[body])
}
function triggerXml(tr,ev,m,extraDelay=0){
 let n=0
 const flat=t=>(t.all??t.any??[]).flatMap(c=>c.all||c.any?[c]:[c])
 const group=conds=>el('ConditionGroup',{},conds.flatMap(c=>c.all||c.any?(c.all??[]).map(x=>condXml({...x,_extraDelay:extraDelay},ev,m,n++)):[condXml({...c,_extraDelay:extraDelay},ev,m,n++)]))
 if(tr.any){
  // OR of groups
  const groups=tr.any.map(x=>x.all?group(x.all):group([x]))
  return el('StartTrigger',{},groups)
 }
 return el('StartTrigger',{},[group(flat(tr))])
}
function actionXml(a,m,who){
 const priv=k=>el('PrivateAction',{},[k])
 switch(a.type){
  case 'speed':{
   const dyn=el('SpeedActionDynamics',{dynamicsShape:a.profile??'step',value:a.profile==='step'||!a.profile?0:(a.time??a.rate??a.distance??2),dynamicsDimension:a.time!=null?'time':a.distance!=null?'distance':'rate'})
   const tg=a.ref?el('RelativeTargetSpeed',{entityRef:a.ref.entity,value:a.target,speedTargetValueType:a.ref.mode==='factor'?'factor':'delta',continuous:a.continuous?'true':'false'}):el('AbsoluteTargetSpeed',{value:a.target})
   return priv(el('LongitudinalAction',{},[el('SpeedAction',{},[dyn,el('SpeedActionTarget',{},[tg])])]))
  }
  case 'stop':return priv(el('LongitudinalAction',{},[el('SpeedAction',{},[el('SpeedActionDynamics',{dynamicsShape:'linear',value:a.decel??6,dynamicsDimension:'rate'}),el('SpeedActionTarget',{},[el('AbsoluteTargetSpeed',{value:0})])])]))
  case 'gap':return priv(el('LongitudinalAction',{},[el('LongitudinalDistanceAction',{entityRef:a.to,continuous:a.continuous===false?'false':'true',freespace:'true',[a.time!=null?'timeGap':'distance']:a.time??a.distance??10})]))
  case 'laneChange':{
   const dim=a.time!=null?'time':a.distance!=null?'distance':'rate'
   const dyn=el('LaneChangeActionDynamics',{dynamicsShape:a.profile??'sinusoidal',value:a.time??a.distance??a.rate??3,dynamicsDimension:dim})
   const tg=a.target?.lane!=null?el('AbsoluteTargetLane',{value:a.target.lane}):el('RelativeTargetLane',{entityRef:a.target?.to??who,value:a.target?.rel??1})
   return priv(el('LateralAction',{},[el('LaneChangeAction',{targetLaneOffset:a.offset},[dyn,el('LaneChangeTarget',{},[tg])])]))
  }
  case 'laneOffset':return priv(el('LateralAction',{},[el('LaneOffsetAction',{continuous:a.continuous?'true':'false'},[el('LaneOffsetActionDynamics',{dynamicsShape:a.profile??'linear',maxLateralAcc:a.rate},null),el('LaneOffsetTarget',{},[el('AbsoluteTargetLaneOffset',{value:a.value??0})])])]))
  case 'appear':case 'disappear':return priv(el('VisibilityAction',{graphics:a.type==='appear'?'true':'false',traffic:a.type==='appear'?'true':'false',sensors:a.type==='appear'?'true':'false'}))
  case 'signal':return el('GlobalAction',{},[el('InfrastructureAction',{},[el('TrafficSignalAction',{},[el('TrafficSignalStateAction',{name:a.id??a.name,state:a.state})])])])
  case 'environment':return envXml(a.environment??{})
  case 'teleport':return priv(el('TeleportAction',{},[posXml(a.pos)]))
  case 'light':return priv(el('AppearanceAction',{},[el('LightStateAction',{transitionTime:a.time??0},[el('LightType',{},[el('VehicleLight',{vehicleLightType:a.light})]),el('LightState',{mode:a.state??'on'})])]))
  case 'trajectory':{
   let shape
   if(a.shape==='clothoid'){
    shape=el('Shape',{},[el('Clothoid',{curvature:a.curvature,curvaturePrime:a.curvatureDot,length:a.length,startTime:a.t0},[posXml(a.startPos??{world:a.start})])])
   }else shape=el('Shape',{},[el('Polyline',{},a.points.map(p=>el('Vertex',{time:p.t},[posXml(p.pos??{world:{x:p.x,y:p.y,h:p.h??0}})])))])
   const tr=a.timing?.domain==='time'?el('TimeReference',{},[el('Timing',{domainAbsoluteRelative:'relative',scale:a.timing.scale??1,offset:a.timing.offset??0})]):el('TimeReference',{},[el('None')])
   return priv(el('RoutingAction',{},[el('FollowTrajectoryAction',{},[el('TrajectoryRef',{},[el('Trajectory',{name:'trajectory_'+(who??'x'),closed:a.closed?'true':'false'},[shape])]),tr,el('TrajectoryFollowingMode',{followingMode:'position'})])]))
  }
  case 'follow':return priv(el('RoutingAction',{},[el('AssignRouteAction',{},[el('Route',{name:'route_'+(who??'x'),closed:'false'},(a.route??[]).map(p=>el('Waypoint',{routeStrategy:'shortest'},[posXml(p)])))])]))
  case 'wait':return priv(el('LongitudinalAction',{},[el('SpeedAction',{},[el('SpeedActionDynamics',a.duration>0?{dynamicsShape:'linear',value:a.duration,dynamicsDimension:'time'}:{dynamicsShape:'step',value:0,dynamicsDimension:'rate'}),el('SpeedActionTarget',{},[el('RelativeTargetSpeed',{entityRef:who,value:0,speedTargetValueType:'delta',continuous:'false'})])])]))
  default:return null
 }
}
function envXml(env){
 const w=env.weather??{},tod=env.timeOfDay??12,hh=String(Math.floor(tod)).padStart(2,'0'),mm=String(Math.round((tod%1)*60)).padStart(2,'0')
 const cloud=['zeroOktas','oneOktas','twoOktas','threeOktas','fourOktas','fiveOktas','sixOktas','sevenOktas','eightOktas'][Math.round((w.cloud??0)*8)]
 const kidsList=[el('TimeOfDay',{animation:'false',dateTime:'2026-06-21T'+hh+':'+mm+':00'}),
  el('Weather',{fractionalCloudCover:cloud},[
   el('Sun',{illuminance:Math.round(1e5*Math.max(0,Math.sin(((tod-6)/12)*PI))),azimuth:0,elevation:Math.max(.05,Math.sin(((tod-6)/12)*PI))*1.2}),
   w.fog!=null?el('Fog',{visualRange:w.fog}):el('Fog',{visualRange:100000}),
   el('Precipitation',{precipitationType:w.snow>0?'snow':w.rain>0?'rain':'dry',precipitationIntensity:(w.snow>0?w.snow:w.rain??0)*50})
  ]),
  el('RoadCondition',{frictionScaleFactor:env.friction??1})]
 return el('GlobalAction',{},[el('EnvironmentAction',{},[el('Environment',{name:'Environment'},kidsList)])])
}
// OpenSCENARIO text of version 1.4 (default), 1.3 or 1.2, without elements and attributes that 1.2 to 1.4 deprecated. Parameters of the model are declared, criteria and meta data ride along as tani_* parameters.
// controller, turn, launch, setSpeed, aeb and acc settings of the ego have no OSC 1 place, so they travel as one property
const egoExtras=m=>{const {name,start,speed,model,...rest}=m.ego;return rest}
// maps: roadMaps(source) of xodr.js, so that s of lane and road positions is written as true arc length like in the .xodr of the same map
// hints: exportHints(model,net) of story.js. Other tools move entities only along their lane and at junctions straight on, our engine also moves
// pedestrians and bicycles straight along their heading and turns the ego by its `turn` setting: these motions are written as a trajectory or route
// in extra events named tani_straight_* / tani_route_* (they are skipped when the file is read again).
export function writeOsc1(model,{date,version=OSC_DEFAULT,maps=null,hints=null}={}){
 MAPS=maps
 try{return writeOsc1Raw(model,{date,version,hints})}finally{MAPS=null}
}
function hintStories(m,hints){
 const out=[]
 const trig=(n,edge='rising')=>el('StartTrigger',{},[el('ConditionGroup',{},[el('Condition',{name:n+'_start',delay:0,conditionEdge:edge},[el('ByValueCondition',{},[el('SimulationTimeCondition',{value:0,rule:'greaterThan'})])])])])
 const group=(name,who,ev)=>el('ManeuverGroup',{maximumExecutionCount:1,name:'mg_'+name},[el('Actors',{selectTriggeringEntities:'false'},[el('EntityRef',{entityRef:who})]),el('Maneuver',{name:'m_'+name},[ev])])
 const D=m.duration??20
 const straight=[],route=[]
 for(const [who,h] of Object.entries(hints?.entities??{})){
  if(h.mode==='free'&&h.v>.05){
   const dist=Math.max(100,h.v*D*3+50),n='tani_straight_'+who
   const v=(x,y,hh)=>el('Vertex',{},[el('Position',{},[el('WorldPosition',{x,y,z:0,h:hh,p:0,r:0})])])
   straight.push(group(n,who,el('Event',{name:n,priority:'parallel',maximumExecutionCount:1},[el('Action',{name:n+'_a'},[el('PrivateAction',{},[el('RoutingAction',{},[el('FollowTrajectoryAction',{},[el('TrajectoryRef',{},[el('Trajectory',{name:n,closed:'false'},[el('Shape',{},[el('Polyline',{},[v(h.x,h.y,h.h),v(h.x+Math.cos(h.h)*dist,h.y+Math.sin(h.h)*dist,h.h)])])])]),el('TimeReference',{},[el('None')]),el('TrajectoryFollowingMode',{followingMode:'position'})])])])]),trig(n,'none')])))
  }
  if(h.route?.length){
   const n='tani_route_'+who
   route.push(group(n,who,el('Event',{name:n,priority:'parallel',maximumExecutionCount:1},[el('Action',{name:n+'_a'},[el('PrivateAction',{},[el('RoutingAction',{},[el('AssignRouteAction',{},[el('Route',{name:n,closed:'false'},h.route.map(p=>el('Waypoint',{routeStrategy:'shortest'},[posXml(p)])))])])])]),trig(n,'none')])))
  }
 }
 if(straight.length)out.push(el('Story',{name:'tani_straight'},[el('Act',{name:'tani_straight_act'},[...straight,trig('tani_straight')])]))
 if(route.length)out.push(el('Story',{name:'tani_route'},[el('Act',{name:'tani_route_act'},[...route,trig('tani_route')])]))
 return out
}
function writeOsc1Raw(model,{date,version,hints}){
 if(!OSC_VERSIONS.includes(String(version)))throw Error('OpenSCENARIO version '+version+' cannot be written, choose '+OSC_VERSIONS.join(', '))
 const minor=+String(version).split('.')[1],vehOut=minor>=4?VEH_OUT_14:VEH_OUT
 const m=model,errs=validateModel(m);if(errs.length)throw Error('Invalid scenario: '+errs[0])
 const all=[{...m.ego,category:'car',isEgo:true},...m.entities]
 const decl=[]
 for(const [k,v] of Object.entries(m.parameters??{}))if(/^[A-Za-z_][A-Za-z0-9_]*$/.test(k))decl.push(el('ParameterDeclaration',{name:k,parameterType:typeof v==='number'?'double':'string',value:typeof v==='number'?fmt(v):String(v)}))
 if(m.criteria?.length)decl.push(el('ParameterDeclaration',{name:'tani_criteria',parameterType:'string',value:JSON.stringify(m.criteria)}))
 if(m.meta)decl.push(el('ParameterDeclaration',{name:'tani_meta',parameterType:'string',value:JSON.stringify(m.meta)}))
 // the OSC 1 lane offset dynamics have no duration, so it travels beside the file
 {const x={};for(const a of m.acts)for(const ev of a.events)for(const ac of actionsOf(ev))if(ac.type==='laneOffset'&&ac.time!=null)x[ev.name]=ac.time;if(Object.keys(x).length)decl.push(el('ParameterDeclaration',{name:'tani_offtime',parameterType:'string',value:JSON.stringify(x)}))}
 decl.push(el('ParameterDeclaration',{name:'tani_name',parameterType:'string',value:m.name}))
 const ents=all.map(e=>{
  const d=e.dims??defaultDims(e.category)
  const bb=el('BoundingBox',{},[el('Center',{x:d.l/2*.6,y:0,z:d.h/2}),el('Dimensions',{width:d.w,length:d.l,height:d.h})])
  const props=[el('Property',{name:'tani_category',value:e.category}),...(e.model?[el('Property',{name:'model',value:e.model})]:[]),...(e.isEgo?[el('Property',{name:'isEgo',value:'true'}),...(Object.keys(egoExtras(m)).length?[el('Property',{name:'tani_egoopts',value:JSON.stringify(egoExtras(m))})]:[])]:[])]
  const P=el('Properties',{},props)
  let body
  if(['pedestrian','child','robot'].includes(e.category))body=el('Pedestrian',{mass:e.category==='child'?35:75,name:e.model??e.category,pedestrianCategory:'pedestrian'},[bb,P])
  else if(['object'].includes(e.category))body=el('MiscObject',{mass:50,miscObjectCategory:'obstacle',name:e.model??'object'},[bb,P])
  else body=el('Vehicle',{name:e.model??e.category,vehicleCategory:vehOut[e.category]??'car'},[bb,
   el('Performance',{maxSpeed:80,maxAcceleration:10,maxDeceleration:10}),
   el('Axles',{},[el('FrontAxle',{maxSteering:.5,wheelDiameter:.7,trackWidth:d.w-.2,positionX:d.l*.35,positionZ:.35}),el('RearAxle',{maxSteering:0,wheelDiameter:.7,trackWidth:d.w-.2,positionX:0,positionZ:.35})]),P])
  const sc=[body]
  if(e.controller)sc.push(el('ObjectController',{},[el('Controller',{name:e.controller},[el('Properties',{})])]))
  return el('ScenarioObject',{name:e.name},sc)
 })
 const initPriv=all.map(e=>el('Private',{entityRef:e.name},[
  el('PrivateAction',{},[el('TeleportAction',{},[posXml(e.start)])]),
  el('PrivateAction',{},[el('LongitudinalAction',{},[el('SpeedAction',{},[el('SpeedActionDynamics',{dynamicsShape:'step',value:0,dynamicsDimension:'rate'}),el('SpeedActionTarget',{},[el('AbsoluteTargetSpeed',{value:e.speed??0})])])])])
 ]))
 const initGlobal=m.environment&&Object.keys(m.environment).length?[envXml(m.environment)]:[]
 const stories=[]
 for(const a of m.acts??[]){
  const groups=(a.events??[]).map(ev=>{
   const trg=triggerXml(ev.trigger,ev.name,m,ev.delay??0)
   const acts=actionsOf(ev)
   const who=ev.entity??m.ego.name
   const actionEls=acts.map((x,i)=>{const px=actionXml(x,m,who);return px?el('Action',{name:ev.name+'_a'+i},[px]):null}).filter(Boolean)
   if(!actionEls.length)actionEls.push(el('Action',{name:ev.name+'_a0'},[actionXml({type:'wait'},m,who)]))
   return el('ManeuverGroup',{maximumExecutionCount:1,name:'mg_'+ev.name},[
    el('Actors',{selectTriggeringEntities:'false'},[el('EntityRef',{entityRef:who})]),
    el('Maneuver',{name:'m_'+ev.name},[el('Event',{name:ev.name,priority:'parallel',maximumExecutionCount:1},[...actionEls,trg])])
   ])
  })
  const start=a.trigger?triggerXml(a.trigger,a.name,m):el('StartTrigger',{},[el('ConditionGroup',{},[el('Condition',{name:a.name+'_start',delay:0,conditionEdge:'rising'},[el('ByValueCondition',{},[el('SimulationTimeCondition',{value:0,rule:'greaterOrEqual'})])])])])
  stories.push(el('Story',{name:'Story_'+a.name},[el('Act',{name:a.name},[...groups,start])]))
 }
 stories.push(...hintStories(m,hints))
 const stop=el('StopTrigger',{},m.duration!=null?[el('ConditionGroup',{},[el('Condition',{name:'end',delay:0,conditionEdge:'rising'},[el('ByValueCondition',{},[el('SimulationTimeCondition',{value:m.duration,rule:'greaterThan'})])])])]:null)
 const logic=m.map?.kind==='file'?m.map.file:m.map?.kind==='custom'?'custom.xodr':'tani:ring'
 const doc=el('OpenSCENARIO',{},[
  el('FileHeader',{revMajor:1,revMinor:minor,date:date??'2026-01-01T00:00:00',description:m.description||m.name,author:'TaniWorld'}),
  el('ParameterDeclarations',{},decl),
  el('CatalogLocations'),
  el('RoadNetwork',{},[el('LogicFile',{filepath:logic})]),
  el('Entities',{},ents),
  el('Storyboard',{},[el('Init',{},[el('Actions',{},[...initGlobal,...initPriv])]),...stories,stop])
 ])
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+xml(doc)
}
// ---------------------------------------------------------------- OpenSCENARIO DSL 2 subset
// Documented subset (see docs/notes-111/scenario.md):
//   import ... / comments (# ...)               ignored
//   scenario name:                              header, then
//     actor: vehicle | pedestrian | bicycle | motorcycle | truck | bus | child | robot | object | target
//     param: float|int|string|speed|length|time = value
//     do serial|parallel|one_of [(duration: 5s)]:   composition (one_of takes its first branch)
//       actor.drive() with: speed(..), position(..), lane(..)   modifiers, one per line
//       actor.change_speed(target: 50kph, rate_peak: 3mps2)
//       actor.change_lane(side: left|right, rate_peak: 1mps | time: 3s, num_of_lane_changes: 1)
//       actor.walk(speed: 1.4mps)
//       actor.stop(rate_peak: 6mps2)
//       wait elapsed(2s) | wait ttc(a, b) < 2s | wait speed(a) > 10kph | wait distance(a, b) < 20m | wait headway(a,b) < 1s
// Units: m km cm mm s ms min kph mps mph mps2 deg rad.
const UNIT={m:1,km:1000,cm:.01,mm:.001,s:1,ms:.001,min:60,kph:1/3.6,mps:1,mph:.44704,mps2:1,deg:PI/180,rad:1,g:9.80665}
const VALUE=/^(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*([a-z]+2?)?$/
function dslValue(s,ctx){
 s=s.trim()
 const q=VALUE.exec(s)
 if(q){
  const u=q[2]
  if(u&&!(u in UNIT))throw Error(ctx+': unknown unit "'+u+'"')
  return +q[1]*(u?UNIT[u]:1)
 }
 if(/^"(.*)"$/.test(s))return s.slice(1,-1)
 if(s==='true')return true
 if(s==='false')return false
 return s
}
function splitArgs(s){
 const out=[];let d=0,cur='',q=null
 for(const c of s){
  if(q){cur+=c;if(c===q)q=null;continue}
  if(c==='"'||c==="'"){q=c;cur+=c;continue}
  if(c==='('||c==='[')d++
  if(c===')'||c===']')d--
  if(c===','&&d===0){out.push(cur);cur='';continue}
  cur+=c
 }
 if(cur.trim())out.push(cur)
 return out
}
// call(args) -> {name,args:{k:v},pos:[v]}
function parseCall(s,ctx){
 const m=/^([A-Za-z_][A-Za-z0-9_.]*)\s*\((.*)\)\s*$/s.exec(s.trim())
 if(!m)throw Error(ctx+': cannot read "'+s.trim().slice(0,50)+'"')
 const args={},pos=[]
 for(const a of splitArgs(m[2])){
  const k=/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/s.exec(a)
  if(k)args[k[1]]=dslValue(k[2],ctx);else if(a.trim())pos.push(dslValue(a,ctx))
 }
 return {name:m[1],args,pos}
}
const TYPE_IN={vehicle:'car',car:'car',truck:'truck',bus:'bus',van:'van',pedestrian:'pedestrian',person:'pedestrian',child:'child',bicycle:'bicycle',bike:'bicycle',motorcycle:'motorcycle',motorbike:'motorcycle',robot:'robot',object:'object',target:'target'}
const TYPE_OUT={car:'vehicle',van:'vehicle',truck:'truck',bus:'bus',pedestrian:'pedestrian',child:'child',bicycle:'bicycle',motorcycle:'motorcycle',robot:'robot',object:'object',target:'target'}
const LANE_W=3.5
export function parseOsc2(text,limits={}){
 if(typeof text!=='string')throw Error('OSC2 input must be text')
 if(text.length>(limits.bytes??LIMITS.bytes))throw Error('OSC2 input is too large')
 const m=emptyModel('Scenario'),W=m.warnings
 const warn=s=>{if(W.length<200&&!W.includes(s))W.push(s)}
 // lines with indentation
 const lines=[]
 let pragma=null
 text.split(/\r?\n/).forEach((raw,i)=>{
  const pr=/^\s*#@tani\s+(.*)$/.exec(raw)
  if(pr){try{pragma=JSON.parse(pr[1])}catch{warn('#@tani line '+(i+1)+' is not valid JSON')}return}
  const noC=raw.replace(/(^|\s)#.*$/,'')
  if(!noC.trim())return
  const ind=/^[ \t]*/.exec(noC)[0].replace(/\t/g,'    ').length
  lines.push({ind,text:noC.trim(),no:i+1})
 })
 if(lines.length>200000)throw Error('OSC2 input has too many lines')
 // block tree
 const root={kids:[],ind:-1},stack=[root]
 for(const l of lines){
  while(stack.at(-1).ind>=l.ind)stack.pop()
  const node={...l,kids:[]};stack.at(-1).kids.push(node);stack.push(node)
  if(stack.length>64)throw Error('OSC2: nesting deeper than 64 at line '+l.no)
 }
 const sc=root.kids.find(n=>/^scenario\s/.test(n.text))
 if(!sc){if(!root.kids.length)throw Error('OSC2: empty input');throw Error('OSC2: no "scenario" block found')}
 const head=/^scenario\s+([A-Za-z_][A-Za-z0-9_.]*)\s*(?:inherits\s+\S+)?\s*:?\s*$/.exec(sc.text)
 if(!head)throw Error('OSC2 line '+sc.no+': cannot read scenario header "'+sc.text+'"')
 m.name=head[1]
 const actors=new Map(),params={}
 const names=()=>[...actors.keys()]
 const doBlocks=[]
 for(const n of sc.kids){
  const t=n.text
  if(/^do\b/.test(t)){doBlocks.push(n);continue}
  const mp=/^map\s*:\s*(.*)$/.exec(t)
  if(mp){const v=dslValue(mp[1].replace(/^string\s*=\s*/,''),'map');m.map=v==='ring'||v==='tani:ring'?{kind:'ring'}:{kind:'file',file:String(v)};continue}
  const d=/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:=\s*(.*))?(?:with\s*:.*)?$/.exec(t)
  if(d){
   const [,nm,ty,def]=d
   if(TYPE_IN[ty]){actors.set(nm,{name:nm,category:TYPE_IN[ty],start:{world:{x:0,y:0,h:0}},speed:0});continue}
   if(['float','int','string','bool','speed','length','time','angle','acceleration'].includes(ty)){if(def!=null)params[nm]=dslValue(def,'parameter '+nm);continue}
   warn('Line '+n.no+': field type "'+ty+'" is not supported, field '+nm+' ignored');continue
  }
  if(/^(import|type|extend|enum|struct|actor|action|modifier|global)\b/.test(t)){warn('Line '+n.no+': "'+t.split(/\s/)[0]+'" declarations are not supported and ignored');continue}
  warn('Line '+n.no+': unsupported statement "'+t.slice(0,40)+'" ignored')
 }
 m.parameters=params
 if(!actors.size)throw Error('OSC2: the scenario declares no actors')
 const egoKey=names().find(k=>/^ego/i.test(k))??names().find(k=>actors.get(k).category==='car')
 const evs=[],used=new Set()
 const uniq=n=>{let k=n,i=2;while(used.has(k))k=n+'_'+i++;used.add(k);return k}
 const T0={all:[{type:'time',value:0,rule:'greaterOrEqual'}]}
 let nEv=0
 const after=ends=>ends.length?{all:ends.map(e=>({type:'afterEvent',event:e,state:'end'}))}:T0
 const atRoot=trig=>trig===T0
 // modifiers
 const mods=n=>{
  const list=[]
  const w=/^(?:[^:]*?)\bwith\s*:\s*(.*)$/.exec(n.text)
  if(w&&w[1].trim())list.push({text:w[1].trim(),no:n.no})
  for(const k of n.kids)list.push({text:k.text,no:k.no})
  return list.map(x=>({...parseCall(x.text,'line '+x.no),no:x.no}))
 }
 const compile=(n,trig)=>{
  const t=n.text
  const blk=/^(serial|parallel|one_of)\s*(?:\((.*)\))?\s*:?$/.exec(t.replace(/^do\s+/,''))
  if(blk){
   const opts=blk[2]?parseCall('x('+blk[2]+')','line '+n.no).args:{}
   let ends=[],kidsList=n.kids
   if(blk[1]==='one_of'){if(kidsList.length>1)warn('Line '+n.no+': one_of runs only its first branch');kidsList=kidsList.slice(0,1)}
   if(blk[1]==='parallel'||blk[1]==='one_of'){
    for(const c of kidsList)ends.push(...compile(c,trig))
   }else{
    let cur=trig
    for(const c of kidsList){const e=compile(c,cur);if(e.length)cur=after(e);ends=e.length?e:ends}
   }
   if(opts.duration!=null){
    const name=uniq('wait_'+(nEv++))
    evs.push({name,entity:egoKey,trigger:trig,action:{type:'wait',duration:opts.duration}})
    // The block ends when the wait is over; serial chains continue after it.
    return [name]
   }
   return ends
  }
  if(/^wait\b/.test(t)){
   const body=t.replace(/^wait\s+/,'')
   const name=uniq('wait_'+(nEv++))
   let c
   const el_=/^elapsed\s*\((.*)\)$/.exec(body)
   if(el_){const v=parseCall('elapsed('+el_[1]+')','line '+n.no),d=v.pos[0]??v.args.duration;if(!isNum(d))throw Error('line '+n.no+': elapsed needs a duration');evs.push({name,entity:egoKey,trigger:trig,action:{type:'wait',duration:d}});return [name]}
   const q=/^(ttc|speed|distance|headway)\s*\((.*?)\)\s*(<=|>=|<|>|==|!=)\s*(.+)$/.exec(body)
   if(!q)throw Error('OSC2 line '+n.no+': cannot read wait condition "'+body+'"')
   const a=parseCall(q[1]+'('+q[2]+')','line '+n.no),val=dslValue(q[4],'line '+n.no)
   const rule={'<':'less','>':'greater','<=':'lessOrEqual','>=':'greaterOrEqual','==':'equal','!=':'notEqual'}[q[3]]
   const [x,y]=a.pos
   const who=x??egoKey
   if(!actors.has(who)||(y!=null&&!actors.has(y)))throw Error('OSC2 line '+n.no+': unknown actor in wait condition')
   if(q[1]==='speed')c={type:'speed',entity:who,value:val,rule}
   else if(q[1]==='ttc')c={type:'ttc',entity:who,to:y??egoKey,value:val,rule}
   else if(q[1]==='headway')c={type:'headway',entity:who,to:y??egoKey,value:val,rule}
   else c={type:'relativeDistance',entity:who,to:y??egoKey,dim:'longitudinal',value:val,rule}
   evs.push({name,entity:who,trigger:{all:[...(trig.all??[]),c]},action:{type:'wait',duration:0}})
   return [name]
  }
  const call=/^([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\s*\((.*?)\)\s*(?:with\s*:.*)?$/s.exec(t)
  if(!call){warn('Line '+n.no+': unsupported statement "'+t.slice(0,50)+'" ignored');return []}
  const [,who,act]=call
  const ent=actors.get(who);if(!ent)throw Error('OSC2 line '+n.no+': unknown actor "'+who+'"')
  const args=parseCall(act+'('+call[3]+')','line '+n.no),ms=mods(n)
  const name=uniq(who+'_'+act+'_'+(nEv++))
  const actions=[]
  if(act==='drive'){
   for(const md of ms){
    if(md.name==='speed'){
     const v=md.args.speed??md.pos[0];if(!isNum(v))throw Error('OSC2 line '+md.no+': speed() needs a speed')
     if((md.args.at??'start')==='start'&&atRoot(trig)){ent.speed=v;continue}
     actions.push({type:'speed',profile:(md.args.at==='end')?'linear':'step',...(md.args.at==='end'?{rate:2.5}:{}),target:v})
    }else if(md.name==='position'){
     const dist=md.args.distance??md.pos[0]??0,ref=md.args.ahead_of??md.args.behind??md.args.ref??egoKey
     const sign=md.args.behind!=null?-1:1
     if(atRoot(trig))ent.start={rel:{to:ref,dx:sign*dist,dy:ent.start?.rel?.dy??0}}
     else warn('Line '+md.no+': position() after the start is ignored')
    }else if(md.name==='lane'){
     const ref=md.args.same_as??md.args.side_of??egoKey
     const dy=md.args.same_as!=null?0:(md.args.side==='right'?-1:1)*LANE_W*(md.args.num??1)
     if(atRoot(trig)){const r=ent.start?.rel;ent.start={rel:{to:r?.to??ref,dx:r?.dx??0,dy}}}
     else warn('Line '+md.no+': lane() after the start is ignored')
    }else warn('Line '+md.no+': modifier '+md.name+'() is not supported')
   }
   if(args.args.duration!=null)actions.push({type:'wait',duration:args.args.duration})
  }else if(act==='change_speed'){
   const v=args.args.target??args.pos[0];if(!isNum(v))throw Error('OSC2 line '+n.no+': change_speed needs target:')
   const a={type:'speed',profile:'linear',target:v}
   if(args.args.rate_peak!=null)a.rate=args.args.rate_peak;else if(args.args.duration!=null)a.time=args.args.duration;else a.rate=2.5
   actions.push(a)
  }else if(act==='change_lane'){
   const side=args.args.side??'left',k=args.args.num_of_lane_changes??1
   const a={type:'laneChange',profile:'sinusoidal',target:{rel:(side==='right'?-1:1)*k,to:who}}
   // OSC DSL: left is positive in OpenDRIVE lane ids; the simulator uses the same
   if(args.args.rate_peak!=null)a.time=LANE_W/Math.max(.1,args.args.rate_peak);else a.time=args.args.duration??3
   actions.push(a)
  }else if(act==='walk'){
   actions.push({type:'speed',profile:'step',target:args.args.speed??args.pos[0]??1.4})
  }else if(act==='stop'){
   actions.push({type:'stop',decel:args.args.rate_peak??6})
  }else{warn('Line '+n.no+': action '+act+'() is not supported');return []}
  if(!actions.length)return []
  evs.push({name,entity:who,trigger:trig,...(actions.length===1?{action:actions[0]}:{actions})})
  return [name]
 }
 for(const b of doBlocks){
  const body=b.text.replace(/^do\s*/,'')
  // "do serial:" or "do:" with children
  const head2=/^(serial|parallel|one_of)\b/.test(body)?b:{...b,text:'serial:',kids:b.kids}
  compile(head2,T0)
 }
 if(!doBlocks.length)warn('The scenario has no "do" block, only initial speeds are set')
 const ego=actors.get(egoKey)
 m.ego={name:ego.name,start:ego.start,speed:ego.speed,controller:'cruise'}
 for(const [k,e] of actors)if(k!==egoKey)m.entities.push(e)
 if(evs.length)m.acts.push({name:'Act',events:evs.map(e=>({...e,delay:0}))})
 if(pragma){
  if(pragma.criteria)m.criteria=pragma.criteria
  if(pragma.meta)m.meta=pragma.meta
  if(pragma.environment)m.environment=pragma.environment
  if(pragma.map&&m.map.kind!=='file')m.map=pragma.map
  if(pragma.duration!=null)m.duration=pragma.duration
  if(pragma.ego)Object.assign(m.ego,pragma.ego)
  if(pragma.entities)for(const [k,o] of Object.entries(pragma.entities)){const e=k===m.ego.name?m.ego:m.entities.find(x=>x.name===k);if(e)Object.assign(e,o)}
  if(pragma.extraEvents?.length){if(!m.acts.length)m.acts.push({name:'Act',events:[]});m.acts[0].events.push(...pragma.extraEvents)}
 }
 return m
}
const dv=v=>{const x=+(+v).toPrecision(10);return String(x)}
// speeds read better in kph when that is exact to 1e-6
const dsp=v=>{const k=+v*3.6,r=+k.toFixed(4);return abs(k-r)<1e-7?dv(r)+'kph':dv(v)+'mps'}
const ident=s=>String(s).replace(/[^A-Za-z0-9_]/g,'_').replace(/^(\d)/,'_$1')
// Behaviour the DSL subset cannot express goes to a #@tani line; the rest is plain DSL.
export function writeOsc2(model){
 const m=model,errs=validateModel(m);if(errs.length)throw Error('Invalid scenario: '+errs[0])
 const id=n=>ident(n)
 const out=[],extra=[],unsupported=[]
 out.push('# TaniWorld scenario, OpenSCENARIO DSL 2 subset')
 out.push('import osc.standard')
 out.push('scenario '+id(m.name)+':')
 if(m.map?.kind==='file')out.push(' map: string = "'+String(m.map.file).replace(/"/g,"'")+'"')
 const all=[m.ego,...m.entities]
 for(const e of all)out.push(' '+id(e.name)+': '+(e===m.ego?'vehicle':TYPE_OUT[e.category]??'vehicle'))
 for(const [k,v] of Object.entries(m.parameters??{}))if(/^[A-Za-z_]\w*$/.test(k))out.push(' '+k+': '+(typeof v==='number'?'float = '+dv(v):'string = "'+String(v).replace(/"/g,"'")+'"'))
 out.push(' do parallel:')
 for(const e of all){
  const lines=[]
  if(e.speed)lines.push('speed('+dsp(e.speed)+', at: start)')
  const p=e.start
  if(p?.rel){
   lines.push('position(distance: '+dv(Math.abs(p.rel.dx??0))+'m, '+((p.rel.dx??0)<0?'behind':'ahead_of')+': '+id(p.rel.to)+', at: start)')
   if(p.rel.dy)lines.push('lane('+(p.rel.dy<0?'side: right, ':'side: left, ')+'side_of: '+id(p.rel.to)+', num: '+dv(Math.round(Math.abs(p.rel.dy)/LANE_W))+', at: start)')
   else lines.push('lane(same_as: '+id(p.rel.to)+', at: start)')
  }else if(p){unsupported.push('start position of '+e.name+' is a '+Object.keys(p)[0]+' position');}
  if(lines.length){out.push('  '+id(e.name)+'.drive() with:');for(const l of lines)out.push('   '+l)}
 }
 // events: each one is its own serial branch with its trigger as the first wait
 const evNames=new Set()
 for(const a of m.acts??[])for(const ev of a.events??[]){
  const acts=actionsOf(ev)
  const lines=[],who=id(ev.entity??m.ego.name)
  let ok=true
  const tr=ev.trigger,conds=(tr.all??[]).filter(c=>!c.all&&!c.any)
  if(tr.any||(tr.all??[]).some(c=>c.all||c.any)||a.trigger||ev.delay){ok=false;unsupported.push('event '+ev.name+' has a trigger with alternatives, an act trigger or a delay')}
  const waits=[]
  for(const c of conds){
   const rule={less:'<',greater:'>',lessOrEqual:'<=',greaterOrEqual:'>=',equal:'==',notEqual:'!='}[c.rule??'greaterOrEqual']
   if(c.delay)ok=false
   if(c.type==='time'){if(c.value>0)waits.push('wait elapsed('+dv(c.value)+'s)')}
   else if(c.type==='speed')waits.push('wait speed('+id(c.entity??m.ego.name)+') '+rule+' '+dv(c.value)+'mps')
   else if(c.type==='ttc')waits.push('wait ttc('+id(c.entity??m.ego.name)+', '+id(c.to??m.ego.name)+') '+rule+' '+dv(c.value)+'s')
   else if(c.type==='headway')waits.push('wait headway('+id(c.entity??m.ego.name)+', '+id(c.to??m.ego.name)+') '+rule+' '+dv(c.value)+'s')
   else if(c.type==='relativeDistance'&&c.dim!=='lateral')waits.push('wait distance('+id(c.entity??m.ego.name)+', '+id(c.to??m.ego.name)+') '+rule+' '+dv(c.value)+'m')
   else{ok=false;unsupported.push('condition '+c.type+' of event '+ev.name)}
  }
  if(waits.length>1){ok=false;unsupported.push('event '+ev.name+' needs more than one trigger condition')}
  for(const x of acts){
   if(x.type==='speed'&&!x.ref&&!x.continuous)lines.push(who+'.change_speed(target: '+dsp(x.target)+(x.profile==='step'?', rate_peak: 1000mps2':x.rate!=null?', rate_peak: '+dv(x.rate)+'mps2':x.time!=null?', duration: '+dv(x.time)+'s':'')+')')
   else if(x.type==='laneChange'&&x.target?.rel!=null&&x.target.rel!==0&&x.target.to==null||x.type==='laneChange'&&x.target?.rel!=null&&(x.target.to===(ev.entity??m.ego.name)))lines.push(who+'.change_lane(side: '+(x.target.rel<0?'right':'left')+', num_of_lane_changes: '+Math.abs(x.target.rel)+(x.time!=null?', duration: '+dv(x.time)+'s':''+(x.rate!=null?', rate_peak: '+dv(x.rate)+'mps':'')) +')')
   else if(x.type==='stop')lines.push(who+'.stop(rate_peak: '+dv(x.decel??6)+'mps2)')
   else if(x.type==='wait')lines.push('wait elapsed('+dv(x.duration??0)+'s)')
   else{ok=false;unsupported.push('action '+x.type+' of event '+ev.name)}
  }
  if(!ok||!lines.length){extra.push(ev);continue}
  out.push('  serial:')
  for(const w of waits)out.push('   '+w)
  for(const l of lines)out.push('   '+l)
 }
 if(unsupported.length)for(const u of new Set(unsupported))out.push('# not expressible in the DSL subset (kept in #@tani line): '+u)
 const p={}
 if(m.criteria?.length)p.criteria=m.criteria
 if(m.meta)p.meta=m.meta
 if(m.environment&&Object.keys(m.environment).length)p.environment=m.environment
 if(m.duration!=null)p.duration=m.duration
 if(m.map&&m.map.kind!=='file')p.map=m.map
 {const x=egoExtras(m);if(x.controller==='cruise')delete x.controller;if(Object.keys(x).length)p.ego=x}
 const ent={}
 for(const e of all){const o={};if(e.model)o.model=e.model;if(e.dims)o.dims=e.dims;if(e.category&&e!==m.ego&&TYPE_IN[TYPE_OUT[e.category]]!==e.category)o.category=e.category;if(e.start&&!e.start.rel)o.start=e.start;if(Object.keys(o).length)ent[id(e.name)]=o}
 // names are written as identifiers, the pragma restores the original names
 if(Object.keys(ent).length)p.entities=ent
 if(extra.length)p.extraEvents=extra
 if(Object.keys(p).length)out.push('#@tani '+JSON.stringify(p))
 return out.join('\n')+'\n'
}
export {hypot,abs,round}
