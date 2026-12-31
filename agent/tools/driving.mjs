// Tools for driving stacks: test, search, tune, free drives, worlds.
import {checkCommand,checkConfig} from './fleet.mjs'
import {ToolError} from '../mcp.mjs'
import {fingerprint,version} from '../home.mjs'
import {get,put} from '../store.mjs'
import {caseName,ncapScenarios,values} from '../cases.mjs'
import {label,normalise,KNOBS} from '../stack.mjs'
import {ready,search,suite,tune,versus} from '../suite.mjs'
import {starts} from '../lessons.mjs'
import {ask,holds,release} from '../pool.mjs'
import {recall,line} from '../lessons.mjs'
import {join,num,pct,rowText,signed} from '../say.mjs'
import {long,stackSchema,stackShort,scenariosSchema,seedSchema} from './shared.mjs'
const totals=s=>s.set==='held'?'':(100*s.safety).toFixed(1)+' of 100 points on '+s.cases+' cases'+(s.quiet?', calm in '+(s.quiet-s.alarms)+' of '+s.quiet+' harmless ones, score '+(100*s.score).toFixed(1):'')+(s.errors?', '+s.errors+' ERRORS':'')
function hint(scenarios,stack){const l=recall((scenarios??[]).join(' ')+' '+label(stack),{limit:3}).find(l=>l.state==='confirmed'&&l.test?.better&&label(l.test.better)!==label(stack));return l?'Known: '+line(l):null}
const test={
 name:'test_stack',title:'Test a driving stack',reads:false,repeatable:true,always:true,
 description:'Test, score or compare a driving stack (AEB, ACC, lane keeping, own controller, own program, trained network) in NCAP scenarios with full vehicle physics. Gives points, false alarms in harmless twins and the worst cases. Known cases come from the store at once.',
 input:{type:'object',additionalProperties:false,properties:{
  stack:{...stackSchema,default:'assist'},
  against:{...stackShort,description:'Second stack for a paired comparison on the same cases'},
  scenarios:scenariosSchema,
  vary:{type:'object',description:'One number of the stack, several values: {"aeb.ttc":"0.8:1.4:0.1"} or {"aeb.ttc":[0.9,1.2]}. One result line per value'},
  set:{type:'string',enum:['nominal','grid'],default:'nominal',description:'nominal: one case per scenario, seconds. grid: all speeds and offsets of the protocols, about a minute'},
  split:{type:'string',enum:['dev','held-out'],default:'dev',description:'held-out: only to confirm a finished stack; answers with totals, looks are counted'},
  limit:{type:'integer',minimum:1,maximum:905,description:'At most this many cases, spread over the scenarios'},
  show:{type:'integer',minimum:0,maximum:40,default:5,description:'How many failed cases to list'}}},
 example:{stack:'aeb+elk',scenarios:['pedestrian'],set:'grid'},
 run:(a,ctx)=>{
  const s=normal(a.stack),b=a.against!==undefined?normal(a.against):null,many=a.vary?varied(s,a.vary):null,o={scenarios:a.scenarios,set:a.split==='held-out'?'grid':a.set,split:a.split,limit:a.limit,harmless:true}
  return long(ctx,{id:'job-'+fingerprint({t:'test',s,b,o,...(many?{many}:{}),v:version(),...(s.url||b?.url?{at:Date.now()}:{})}),title:'test '+label(s)+(b?' against '+label(b):''),recipe:{tool:'test_stack',stack:s,against:b,...o},async work(c){
   if(many){const out=[],refs=[],ends=[];for(const [i,m] of many.entries()){const x=await suite(m,o,{...c,progress:c.progress&&((d,t)=>c.progress(i*t+d,many.length*t,'value '+(i+1)+' of '+many.length))}),one=x.sel.danger.length===1&&!x.sel.calm.length;const end=one?rowText(caseName(x.sel.danger[0]),x.rows[0]):totals(x.sum);refs.push(x.id);ends.push(end);out.push(label(m)+': '+end)}return {text:join(out,ends.length>1&&new Set(ends).size===1&&'All values end alike: '+Object.keys(a.vary)[0]+' changes nothing on these cases.'),refs}}
   const x=await suite(s,o,c),y=b?await suite(b,o,c):null,out=[]
   out.push(label(s)+': '+totals(x.sum)+' ['+x.id+(x.computed?', '+x.computed+' new':', from the store')+']')
   if(y){const v=versus(y,x);out.push(label(b)+': '+totals(y.sum)+' ['+y.id+']','Difference '+label(s)+' minus '+label(b)+': '+signed(100*v.all.gain)+' points in 100, 95 % range '+signed(100*v.all.low)+' to '+signed(100*v.all.high)+'; better in '+v.all.better+', worse in '+v.all.worse+' of '+v.all.n+' cases. '+(v.all.low>0?'Better.':v.all.high<0?'Worse.':'No proven difference.'),whence(y,x))}
   if(x.held)out.push('Look '+x.looks+' at the held-out cases. Every further look makes them weaker as a proof; choose with split "dev".'+(x.seen?' '+x.seen+' of these cases were already looked at one by one.':''))
   out.push('By group: '+Object.entries(x.sum.groups).map(([g,[p,n]])=>g.replace('Frontal: ','')+' '+num(p)+'/'+n).join(' · '))
   if(x.sel.single&&x.sel.danger.length<=40)out.push(...x.sel.danger.map((k,i)=>'  '+rowText(caseName(k),x.rows[i])))
   else if(!x.held&&a.show){const n=x.sel.danger.length,bad=x.sel.danger.map((k,i)=>[k,x.rows[i]]).filter(([,r])=>r.points<1).sort((p,q)=>p[1].points-q[1].points||(q[1].hit??0)-(p[1].hit??0)),odd=x.sel.calm.map((k,i)=>[k,x.rows[n+i]]).filter(([,r])=>r.points<1)
    if(bad.length>a.show)out.push('Failed by scenario: '+byScenario(bad,x.sel.danger))
    if(bad.length)out.push('Failed ('+bad.length+(bad.length>a.show?', the worst of each scenario first':'')+'):',...spread(bad,a.show).map(([k,r])=>'  '+rowText(caseName(k),r)))
    if(odd.length)out.push('False alarms ('+odd.length+'):',...spread(odd,Math.ceil(a.show/2)).map(([k,r])=>'  '+rowText(caseName(k),r)))
    if(bad.length||odd.length)out.push('Next: inspect {"id":"'+caseName((bad[0]??odd[0])[0])+'","stack":'+JSON.stringify(a.stack)+'} shows why.')
    out.push(hint(a.scenarios,s))}
   return {text:join(out),refs:[x.id,y?.id].filter(Boolean),data:{suite:x.id,summary:x.sum,...(y?{against:y.id,other:y.sum}:{})}}
  }})
 }}
function varied(s,vary){
 const e=Object.entries(vary);if(e.length!==1)throw new ToolError('vary takes one number, for example {"aeb.ttc":"0.8:1.4:0.1"}. For several numbers at once use tune.')
 const [k,v]=e[0],list=(Array.isArray(v)?v:values(String(v))).map(Number);if(!list.length||list.length>40||list.some(x=>!Number.isFinite(x)))throw new ToolError('Give 1 to 40 numbers for '+k)
 return list.map(x=>normal({...s,params:{...(s.params??{}),[k]:x}}))
}
const tally=l=>{const m=new Map();for(const k of l)m.set(k,(m.get(k)??0)+1);return m}
const byScenario=(bad,all)=>{const n=tally(all.map(c=>c.id));return [...tally(bad.map(([c])=>c.id))].sort((p,q)=>q[1]-p[1]).map(([id,k])=>id+' '+k+'/'+n.get(id)).join(', ')}
/** Which scenarios make the difference. For held-out cases this stays closed. */
function whence(old,now){
 if(now.held)return null
 const by={},cases=[...now.sel.danger,...now.sel.calm];cases.forEach((c,i)=>{const d=now.rows[i].points-old.rows[i].points;if(d)by[c.id]=(by[c.id]??0)+d})
 const l=Object.entries(by).filter(([,d])=>Math.abs(d)>.04).sort((p,q)=>Math.abs(q[1])-Math.abs(p[1]));if(!l.length)return null
 return 'Points won or lost by scenario: '+l.slice(0,8).map(([id,d])=>id+' '+signed(d)).join(', ')+(l.length>8?', '+(l.length-8)+' more':'')+(l.length<4?'. So few scenarios say little about others, that is why the range is wide.':'')
}
// The worst first, but not five times the same scenario.
function spread(list,n){const by=new Map();for(const e of list)by.set(e[0].id,[...(by.get(e[0].id)??[]),e]);const out=[];for(let i=0;out.length<Math.min(n,list.length);i++)for(const q of by.values())if(q[i]&&out.length<n)out.push(q[i]);return out}
export const normal=s=>{try{return normalise(s)}catch(e){throw new ToolError(e.message)}}
const seek={
 name:'search_failures',title:'Search for failures',repeatable:true,
 description:'Search critical scenarios: find where a driving stack crashes. Spends a fixed number of runs in one scenario, also between the grid points, and tells the failure rate, the limit from which it fails, the worst and the mildest case.',
 input:{type:'object',additionalProperties:false,required:['scenario'],properties:{scenario:{type:'string',description:'One scenario id, e.g. CPNCO-50 (find {"what":"scenarios"})'},stack:{...stackShort,default:'assist'},ranges:{type:'object',description:'Limits per parameter, e.g. {"v":[20,60],"side":"far"}. Default: the whole range'},budget:{type:'integer',minimum:8,maximum:400,default:60,description:'Number of runs'}}},
 example:{scenario:'CCFtap',stack:'aeb+elk',ranges:{v:[10,25]}},
 run:(a,ctx)=>{
  const s=normal(a.stack);if(!ncapScenarios.some(d=>d.id===a.scenario))throw new ToolError(wrongScenario(a.scenario))
  return long(ctx,{id:'job-'+fingerprint({t:'search',s,a,v:version()}),title:'search '+a.scenario+' with '+label(s),recipe:{tool:'search_failures',...a},async work(c){
   const r=await search(s,{scenario:a.scenario,ranges:a.ranges,budget:a.budget},c),d=ncapScenarios.find(d=>d.id===a.scenario)
   return {refs:[r.id],data:{...r,worst:r.worst.map(t=>[caseName(t.c),t.r.hit])},text:join(a.scenario+' ('+d.name+') with '+label(s)+': '+r.failed+' of '+r.runs+' runs failed; '+pct(r.rate)+' of evenly spread cases ('+pct(r.share[0])+' to '+pct(r.share[1])+') ['+r.id+']','Searched '+r.ranges.map(x=>x.k+' '+num(x.lo)+'–'+num(x.hi)+' '+(x.unit??'')).join(', '),
    r.rule&&'Mostly fails with '+r.rule.k+' '+(r.rule.up?'above ':'below ')+r.rule.cut+' '+(r.rule.unit??'')+' (this limit is right for '+pct(r.rule.right)+' of the runs)',
    r.worst.length?['Worst:',...r.worst.map(t=>'  '+rowText(caseName(t.c),t.r))]:null,r.mildest&&r.failed>3&&'Mildest: '+rowText(caseName(r.mildest.c),r.mildest.r),r.near&&(!r.failed||r.near.r.gap<1)&&'Closest without a failure: '+rowText(caseName(r.near.c),r.near.r))}
  }})
 }}
const wrongScenario=id=>{const l=ncapScenarios.map(d=>d.id),hit=l.find(x=>x.toLowerCase()===String(id).toLowerCase());return 'Unknown scenario '+id+'. '+(hit?'Write '+hit:'See find {"what":"scenarios","query":"'+id+'"}')}
const tuner={
 name:'tune',title:'Tune numbers',repeatable:true,
 description:'Tune, optimise or calibrate numbers of a driving stack with few runs: many candidates on few cases, the best on all development cases, and a last check of the winner on held-out cases. For built-in functions ('+Object.keys(KNOBS).join(', ')+') and for params of an own controller.',
 input:{type:'object',additionalProperties:false,required:['ranges'],properties:{ranges:{type:'object',additionalProperties:{type:'array',items:{type:'number'},minItems:2,maxItems:2},description:'Name to [lowest, highest], e.g. {"aeb.ttc":[0.8,2.5]}'},stack:{...stackShort,default:'assist'},scenarios:scenariosSchema,candidates:{type:'integer',minimum:4,maximum:60,default:18},starts:{type:'array',items:{type:'object'},maxItems:12,description:'Own guesses to try first, e.g. [{"aeb.ttc":1.1}]. Good guesses save runs. Settings from confirmed lessons are tried by themselves'},objective:{type:'string',enum:['score','safety','calm'],default:'score',description:'score = safety x calm'}}},
 example:{ranges:{'aeb.ttc':[.8,2.5]},scenarios:['pedestrian','bicyclist']},
 run:(a,ctx)=>{
  const s=normal(a.stack),known=starts(s,a.ranges);return long(ctx,{id:'job-'+fingerprint({t:'tune',s,a,known,v:version()}),title:'tune '+Object.keys(a.ranges).join(', '),recipe:{tool:'tune',...a},async work(c){
   const r=await tune(s,{...a,starts:[...(a.starts??[]),...known.map(k=>k.p)]},c),t=x=>pct(x.safety)+' safe, '+(x.calm==null?'':pct(x.calm)+' calm, ')+'score '+(100*x.score).toFixed(1)
   return {refs:[r.id],data:{best:r.best,confirmed:r.confirmed,dev:r.dev,proof:r.proof},text:join('Best: '+label(r.best)+' ['+r.id+', '+(r.quick?r.quick+' quick and ':'')+r.full+' full new runs]','Development cases: before '+t(r.dev.before)+' → after '+t(r.dev.after),
    r.proof?'Held-out cases: before '+t(r.proof.before)+' → after '+t(r.proof.after)+'; difference '+signed(100*r.proof.gain.gain)+' points in 100 ('+signed(100*r.proof.gain.low)+' to '+signed(100*r.proof.gain.high)+') on '+r.proof.gain.n+' cases. This counts as a look at them':'Nothing beat the start '+label(r.base)+'.',
    r.proof&&(r.confirmed?'Confirmed on cases that were not used for tuning.':(r.proof.gain.gain>0&&r.proof.gain.n<30?'Not confirmed: better, but '+r.proof.gain.n+' cases are too few to prove it. Test more scenarios with "split":"held-out" once at the end.':'NOT confirmed on the held-out cases: do not call this an improvement.')),known.length&&'Tried first, from the memory: '+[...new Set(known.flatMap(k=>k.ids))].join(', '),'Runners-up: '+r.table.slice(1,4).map(([n,,,v])=>n+' '+(100*v).toFixed(1)).join(' · '),
    r.confirmed&&'Keep it: remember {"do":"add","text":"...","evidence":["'+r.id+'"],"test":{"better":'+JSON.stringify(r.best)+',"than":'+JSON.stringify(r.base)+',"scenarios":'+JSON.stringify(a.scenarios)+'}}')}
  }})
 }}
// ---------------------------------------------------------------- free drives
const roadSchema={place:{type:'string',description:'Name of a place, e.g. "Little Germany", "Ring Motorway", "Tanit Garage" (find {"what":"places"})'},traffic:{type:'string',enum:['none','light','normal','busy'],default:'normal'},events:{type:'boolean',description:'Sudden events: jaywalkers, animals, breakdowns'},friction:{type:'number',minimum:.05,maximum:1.2,description:'Grip of the road: 1 dry, 0.45 wet, 0.25 snow, 0.12 ice'},speed:{type:'number',minimum:0,maximum:200,description:'Speed at the start, km/h'}}
const driveLines=r=>[r.metres+' m in '+r.seconds+' s, mean '+r.mean_kmh+' km/h, top '+r.top_kmh+'; '+(r.contacts?r.contacts+' CONTACT(S)':'no contact')+(r.parked!==undefined?', '+(r.parked?'parked':'NOT parked'):''),'Safety: shortest time to collision '+(r.min_ttc??'over 3')+' s, closest moving road user '+(r.min_gap??'over 14')+' m, hardest braking '+r.max_brake+' m/s2'+(r.red_lights!==undefined?', red lights '+r.red_lights:''),'Comfort: jerk '+r.jerk_rms+' m/s3, sideways '+r.lat_acc+' m/s2; over the limit '+r.over_limit_s+' s, off the road '+r.off_road_s+' s, standing '+r.standing_s+' s']
const eventLines=(e,n=8)=>e.length?['Events: '+e.slice(0,n).map(([t,x])=>t+' s '+x).join(' · ')+(e.length>n?' · and '+(e.length-n)+' more':'')]:[]
const drive={
 name:'drive',title:'Free drive',repeatable:true,
 description:'Run a free simulation drive in a town, country road, motorway, race track or car park with traffic, people and events, driven by the built-in pilot or by a stack. Gives distance, contacts, time to collision, comfort and events. Several seeds give a rate.',
 input:{type:'object',additionalProperties:false,required:['place'],properties:{...roadSchema,seconds:{type:'number',minimum:1,maximum:600,default:60},seeds:{type:'array',items:{type:'integer',minimum:1,maximum:999999},minItems:1,maxItems:40,default:[1],description:'One run per seed; equal seeds give equal traffic'},stack:{...stackShort,default:'pilot'},parking:{type:'string',description:'A parking task of the Tanit Garage, e.g. "Reverse into bay"; "bay" parks at the roadside in a town'},style:{type:'string',enum:['race','drift','trail'],description:'Special pilots for Tanit Ring and Off-road Park'}}},
 example:{place:'Street Life',seconds:60,seeds:[1,2,3]},
 run:(a,ctx)=>{
  const s=normal(a.stack);if(s.assist&&s.assist!=='pilot')throw new ToolError('Free drives need stack "pilot", a code- or model- id, or a program address. Assistance functions such as "'+label(s)+'" are tested with test_stack.')
  const o={place:a.place,traffic:a.traffic,events:a.events,friction:a.friction,speed:a.speed,seconds:a.seconds,...(a.parking==='bay'?{pilot:'park'}:a.parking?{parking:a.parking}:{}),...(a.style?{pilot:a.style}:{})}
  return long(ctx,{id:'job-'+fingerprint({t:'drive',s,o,seeds:a.seeds,v:version()}),title:'drive in '+a.place,recipe:{tool:'drive',...a},async work({signal,progress}){
   const it=await ready(s);let done=0
   const runs=await Promise.all(a.seeds.map(async seed=>{const recipe={o:{...o,seed},stack:it.stack,version:version()},id='drive-'+fingerprint(recipe),old=it.stack.url?null:get(id);let r=old?.result;if(!r){r=await ask('drive',{o:recipe.o,stack:it.stack,...it.more},{signal,net:!!it.stack.url});put('drive',{recipe,result:r,head:label(it.stack)+' in '+a.place+' · seed '+seed},id)}progress(++done,a.seeds.length);return {id,seed,...r}}))
   const bad=runs.filter(r=>r.contacts),total=runs.reduce((x,r)=>x+r.metres,0)
   if(runs.length===1)return {text:join(a.place+', seed '+runs[0].seed+' ['+runs[0].id+'], ended at '+runs[0].end,driveLines(runs[0]),eventLines(runs[0].events)),refs:[runs[0].id],data:runs[0]}
   return {refs:runs.map(r=>r.id),data:runs,text:join(a.place+': '+runs.length+' drives, '+(total/1000).toFixed(1)+' km, '+bad.length+' with contact'+(a.parking?', parked '+runs.filter(r=>r.parked).length:''),...runs.slice(0,12).map(r=>'  seed '+r.seed+' ['+r.id+']: '+r.metres+' m, '+(r.contacts?'CONTACT '+(r.events.find(e=>/^contact/.test(e[1]))?.join(' s ')??''):'no contact')+', TTC '+(r.min_ttc??'>3')+' s, brake '+r.max_brake+', jerk '+r.jerk_rms),runs.length>12&&'  … '+(runs.length-12)+' more in the store: find {"what":"runs","query":"'+a.place+'"}')}
  }})
 }}
// ---------------------------------------------------------------- a world to act in
const world={
 name:'world',title:'Act in a world',
 description:'Drive yourself, step by step: open a world, act for some seconds, read the scene. A car that follows the lane does the fine work; you set speed and lane, or pedals and steering. The id stays valid, also after a restart, because the world is played again from its actions.',
 input:{type:'object',additionalProperties:false,required:['do'],properties:{do:{type:'string',enum:['open','act','close']},id:{type:'string',description:'World to act in (from open)'},...roadSchema,seed:seedSchema,fleet:{type:'object',description:'open: autonomous fleet on, e.g. {"taxis":12,"bots":10}. act: command as in operate'},seconds:{type:'number',minimum:.1,maximum:30,default:3,description:'act: how long'},kmh:{type:'number',minimum:0,maximum:250,description:'act: wanted speed; 0 stops'},lane:{type:'string',enum:['keep','left','right'],description:'act: change lane once'},steer:{type:'number',minimum:-1,maximum:1,description:'act: own steering, left is positive'},throttle:{type:'number',minimum:0,maximum:1},brake:{type:'number',minimum:0,maximum:1},reverse:{type:'boolean'},care:{type:'boolean',default:true,description:'act: the car still brakes for others when kmh is used'},until:{type:'string',enum:['stop'],description:'act: end early when the car stands'}}},
 example:{do:'open',place:'Ring Motorway',traffic:'light'},
 async run(a,ctx){
  if(a.do==='open'){
   if(a.fleet&&typeof a.fleet==='object')checkConfig(a.fleet)
   if(!a.place)throw new ToolError('Name a place, for example {"do":"open","place":"Little Germany"}')
   const o={place:a.place,traffic:a.traffic,events:a.events,friction:a.friction,speed:a.speed,seed:a.seed??1,...(a.fleet?{fleet:a.fleet}:{})},r=await ask('world',{key:'new',o,acts:[]},{signal:ctx.signal,pin:'new-'+fingerprint(o)}).finally(()=>release('new-'+fingerprint(o)))
   const w=put('world',{o,acts:[],version:version(),head:'world '+a.place});return {text:join('World '+w.id+' in '+a.place+', seed '+o.seed,sceneText(r.scene),'Next: world {"do":"act","id":"'+w.id+'","seconds":3,"kmh":40}'),refs:[w.id],data:r}
  }
  const w=a.id?get(a.id):null;if(!w||w.kind!=='world')throw new ToolError('Unknown world '+(a.id??'')+'. Open one first: {"do":"open","place":"Little Germany"}')
  if(a.do==='close'){release(w.id);return {text:'Closed '+w.id+' after '+w.acts.length+' actions. It stays in the store and can be opened by its id again.',refs:[w.id]}}
  if(w.version!==version())throw new ToolError('The simulator changed since '+w.id+' was opened, so it would not play the same. Open a new world.')
  const act={};for(const k of ['seconds','kmh','lane','steer','throttle','brake','reverse','until'])if(a[k]!==undefined)act[k]=a[k];if(a.fleet)act.fleet=checkCommand(a.fleet);if(a.care===false)act.care=false
  const fresh=!holds(w.id),r=await ask('world',{key:w.id,o:w.o,acts:w.acts,next:act},{signal:ctx.signal,pin:w.id});put('world',{o:w.o,acts:[...w.acts,act],version:w.version,head:w.head},w.id)
  return {text:join((r.did.why==='contact'?'CONTACT. ':'')+r.did.metres+' m in '+r.did.seconds+' s'+(r.did.why==='stopped'?', car stands':'')+(r.did.fleet?r.did.fleet.ok?' · operation center: done'+(r.did.fleet.waits?' (waits for a free piece of road)':''):' · operation center REFUSED: '+r.did.fleet.why:''),eventLines(r.did.events,4),sceneText(r.scene),fresh&&w.acts.length>0&&'(played again from its '+w.acts.length+' actions)'),refs:[w.id],data:r}
 }}
export const sceneText=s=>['t='+s.t+' s · '+s.kmh+' km/h (limit '+s.limit_kmh+') · '+s.road+(s.lane?' · '+(Math.abs(s.lane.offset)<.15?'centred in the lane':Math.abs(s.lane.offset)+' m '+(s.lane.offset>0?'left':'right')+' of the lane centre'):'')+(s.off_road?' · OFF THE ROAD':'')+(s.contacts?' · '+s.contacts+' contact(s) so far':''),(s.signal||s.next)&&[s.signal&&'signal '+s.signal.light+' in '+s.signal.metres+' m',s.next&&s.next.text+(s.next.metres?' in '+s.next.metres+' m':'')].filter(Boolean).join(' · '),s.near.length?'Around: '+s.near.map(o=>o.kind+' #'+o.id+' '+(o.ahead>=0?o.ahead+' m ahead':-o.ahead+' m behind')+(Math.abs(o.left)>1.2?' '+Math.abs(o.left)+' m '+(o.left>0?'left':'right'):'')+' '+o.kmh+' km/h').join(' · '):'Nobody near',s.fleet&&'Fleet: '+Object.entries(s.fleet.states).map(q=>q[1]+' '+q[0]).join(', ')+' · next to you: '+s.fleet.near.map(u=>u.id+' '+u.state+' '+u.metres+' m, '+u.kmh+' km/h').join('; '),s.fleet?.open.length&&'Operation center, open requests: '+s.fleet.open.map(t=>t.sys+' '+t.kind+' ('+t.seconds+' s)').join('; '),s.fleet?.news.length&&'News: '+s.fleet.news.join(' | ')].filter(Boolean)
export default [test,seek,tuner,drive,world]

