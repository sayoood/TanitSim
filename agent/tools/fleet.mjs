// The operation center as one tool: robotaxis, delivery bots and humanoid robots under technical supervision.
import {ToolError} from '../mcp.mjs'
import {fingerprint,version} from '../home.mjs'
import {get,put} from '../store.mjs'
import {ask,poolSize} from '../pool.mjs'
import {join,num,pct} from '../say.mjs'
import {closest} from '../schema.mjs'
import {long} from './shared.mjs'
import {settings,defaults,readConfig,study} from '../../src/ops-config.js'
import {events} from '../../src/ops-events.js'
import {cases} from '../../src/ops-cases.js'
import {capacity,smooth} from '../../src/ops-study.js'
const keys=settings.map(s=>s.key),range=s=>s.options?Object.keys(s.options).join('|'):typeof s.value==='boolean'?'true|false':s.min+'–'+s.max
const fleetSchema={type:'object',description:'e.g. {"taxis":12,"operators":3}; all: do "settings"'}
export function checkConfig(o={}){
 const bad=Object.keys(o).find(k=>!(k in defaults));if(bad){const n=closest(bad,keys);throw new ToolError('Unknown setting '+bad+(n.length?'. Did you mean '+n[0]+'?':'')+' List: operate {"do":"settings"}')}
 try{readConfig(o)}catch(e){throw new ToolError(e.message)}return o
}
const ok=(v,limit,least)=>v?.n?pct(v.ok)+' of '+v.n+' within '+limit+' s (goal '+pct(least)+')':'none'
const list=o=>Object.entries(o??{}).filter(q=>q[1]).map(q=>q[1]+' '+q[0]).join(', ')
const stateText=r=>[r.clock+' · '+r.hours+' h · '+r.services+' of '+r.fleet+' systems in service ('+list(r.states)+') · software '+r.version+' · weather '+r.weather,
 'Missions done: '+list(r.done)+' · '+r.open+' waiting · '+r.km+' km · pick-up in '+num(r.pickup==null?null:r.pickup/60)+' min (median)',
 'Operators busy '+pct(r.busy)+' (busiest '+pct(r.busiest)+', goal at most '+pct(study.busy)+') · '+r.asked+' requests, '+r.alone+' more solved by the systems alone',
 'First action: red '+ok(r.red,study.red.seconds,study.red.share)+' · amber '+ok(r.amber,study.amber.seconds,study.amber.share)+' · hidden faults noticed: '+ok(r.silent,study.silent.seconds,study.silent.share),
 'Critical moments '+r.critical+', near misses '+r.near+', contacts '+r.contacts+(r.contacts?' ('+list(r.severity)+')':'')+' · safe stops '+r.mrc,
 r.waiting.length&&'Waiting now: '+r.waiting.map(t=>t.sys+' '+t.kind+' ('+t.seconds+' s, '+t.operator+')').join('; '),
 'News: '+r.news.slice(-4).map(n=>n.t+' '+n.text).join(' | ')]
const reports=['incidents','incident','law','releases','scenarios','operators','systems']
const say={
 incidents:r=>r.total?[r.total+' contacts, worst first (id | time | system | what | km/h | injury or damage | state):',r.list.map(q=>'  '+[q.id,q.t,q.sys,q.name,q.kmh,q.severity,q.state].join(' | ')),'Analysis: {"do":"report","what":"incident","case":"'+r.list[0].id+'"}']:'No contact so far.',
 incident:r=>[r.id+' · '+r.t+' · '+r.sys+' · '+r.severity,r.summary,'Causes (share of the damage, from repeated runs with repairs):',r.causes.map(c=>'  '+pct(c.share)+' '+c.side+': '+c.text+' ('+c.law+')'+(c.avoids?' · this repair alone avoids it':'')),
  'Careful human driver: '+(r.human.hit?'also a contact, '+r.human.kmh+' km/h':'avoids it'),r.ways.length?'Rule that avoids it: '+r.ways.map(w=>w.text+' '+w.from+' → '+w.to+' '+w.unit).join('; '):'No rule of today avoids it','Who pays, first view:',r.rows.map(q=>'  '+q[0]+' · '+q[1]+' · '+q[3]+': '+q[2]),'Open: '+r.open.join('. '),'Reserve '+r.reserve[0]+' to '+r.reserve[1]+' €','What follows:',r.measures.map(m=>'  '+m.what+' ('+m.law+')'+(m.done?' ✓':'')),r.disclaimer],
 law:r=>[r.total+' duties: '+r.ok+' proven by this run (✓), '+r.design+' built in (·), '+r.idle+' not needed so far (–), '+r.open+' broken (✗)',r.list.map(d=>'  '+(d.ok===true?'✓':d.ok===false?'✗':d.ok?'·':'–')+' '+d.law+' '+d.clause+' · '+d.duty+' → '+d.text)],
 releases:r=>['Live: '+r.live,r.list.map(v=>'  '+v.id+' · '+v.t+' · '+v.state+(v.state==='rollout'?' '+pct(v.share):'')+(v.shadow?' · tested on '+v.shadow.cases+' stored cases: damage '+v.shadow.before+' → '+v.shadow.after+', '+v.shadow.worse+' worse':'')+(v.why?' · '+v.why:'')+' · '+v.notes.join('; '))],
 scenarios:r=>[r.total+' stored critical moments (scenario | who | stored | with contact):',r.list.map(q=>'  '+[q.id+' '+q.name,q.who,q.n,q.contacts].join(' | '))],
 operators:r=>r.list.map(o=>o.id+': '+o.group+' systems, busy '+pct(o.busy)+', '+o.tasks+' tasks, '+o.rounds+' looks, '+o.wrong+' wrong releases, '+o.waiting+' waiting'),
 systems:r=>r.list.map(s=>s.id+' '+s.state+' · charge '+pct(s.charge)+' · '+s.operator+' · '+s.version+(s.why?' · '+s.why:'')+(s.locked?' · locked':''))
}
const commandSchema={type:'object',description:'{"kind":"off"|"on"|"goal"|"inject","sys":"T-01","event"|"scenario"} or {"kind":"ground"|"unground","version"}'}
const KINDS=['off','on','ground','unground','goal','inject'],FIELDS=['kind','sys','version','from','to','event','scenario','p']
/** Commands of agents are checked here, because their schema is kept short. */
export function checkCommand(c){
 if(!KINDS.includes(c?.kind))throw new ToolError('The command needs a kind: '+KINDS.join(', ')+'. Example: {"kind":"off","sys":"T-01"}')
 const bad=Object.keys(c).find(k=>!FIELDS.includes(k));if(bad)throw new ToolError('Unknown field '+bad+' in the command. Known: '+FIELDS.join(', '))
 if(c.scenario&&!cases[c.scenario])throw new ToolError('Unknown scenario '+c.scenario+'. Known: '+Object.keys(cases).join(', '));if(c.event&&(!events[c.event]||events[c.event].critical))throw new ToolError('Unknown event '+c.event+'. Known: '+natural.join(', '));return c
}
const natural=Object.keys(events).filter(k=>!events[k].critical)
const GRID=[4,6,8,10,12,14,16,18,20,24,28,32,36,40,45,50,60,70,80]
const operate={
 name:'operate',title:'Operation center',
 description:'Fleet of robotaxis, delivery bots and humanoid robots under technical supervision: weeks in seconds, incident and liability analysis, law check, releases, and how many systems one operator can watch. In 3D: world with "fleet". Guide: operations.',
 input:{type:'object',additionalProperties:false,required:['do'],properties:{do:{type:'string',enum:['run','act','report','capacity','settings'],description:'capacity: largest group for one operator'},id:{type:'string',description:'fleet-... of a run'},config:fleetSchema,hours:{type:'number',minimum:0,maximum:672,description:'simulated hours'},command:commandSchema,what:{type:'string',enum:reports,default:'incidents'},case:{type:'string',description:'for incident'},groups:{type:'array',items:{type:'integer',minimum:1},maxItems:20,description:'capacity: sizes'},exposure:{type:'integer',minimum:2000,maximum:200000,default:30000,description:'capacity: system hours'}}},
 example:{do:'run',config:{taxis:12,bots:10,humanoids:4,operators:2,group:13},hours:24},
 async run(a,ctx){
  if(a.do==='settings')return {text:join('Settings (name | default | range | meaning):',settings.map(s=>'  '+[s.key,s.value,range(s),s.label+(s.src?' ['+s.src+']':'')].join(' | ')),'Events to inject: '+natural.map(k=>k+' ('+events[k].name+')').join(', '),'Scenarios to inject: '+Object.entries(cases).map(([k,c])=>k+' ('+c.who+': '+c.name+')').join(', '),'Systems: T-01 taxi, B-01 bot, H-01 humanoid. goal: {"kind":"goal","sys":"T-01","to":<number of a place>}')}
  if(a.do==='capacity')return study_(a,ctx)
  if(a.do==='run'){
   const config=checkConfig(a.config),acts=[{hours:a.hours??24}],size=(config.taxis??defaults.taxis)+(config.bots??defaults.bots)+(config.humanoids??defaults.humanoids)
   if(size*(a.hours??24)>40000)throw new ToolError('Too much for one call: '+size+' systems for '+(a.hours??24)+' hours. Keep systems × hours below 40000 and go on with act.')
   const id='fleet-'+fingerprint({config,acts,v:version()});return long(ctx,{id:'job-'+fingerprint({t:'operate',id}),title:'fleet of '+size+' for '+acts[0].hours+' h',recipe:{tool:'operate',config,acts},work:async()=>{const r=await ask('fleet',{key:id,config,acts:[],next:acts[0]},{signal:ctx.signal,pin:id,silent:600000});put('fleet',{config,acts,version:version(),head:'fleet of '+size},id);return {text:join('Run '+id,stateText(r),'Next: operate {"do":"report","id":"'+id+'","what":"incidents"}'),refs:[id],data:r}}})
  }
  const w=a.id?get(a.id):null;if(!w||w.kind!=='fleet')throw new ToolError('Unknown run '+(a.id??'')+'. Start one: operate {"do":"run"}')
  if(w.version!==version())throw new ToolError('The simulator changed since '+w.id+' was made, so it would not play the same. Start a new run.')
  if(a.do==='report'){
   const r=await ask('fleetReport',{key:w.id,config:w.config,acts:w.acts,what:a.what,id:a.case},{signal:ctx.signal,pin:w.id,silent:600000})
   if(r.near)return {text:join(r.near.id+' was a near miss, not a contact, so there is no damage and nothing to pay.',[r.near.t,r.near.sys,r.near.name].join(' · '),'Smallest gap '+num(r.near.gap)+' m at '+num(r.near.kmh)+' km/h'+(r.near.ttc==null?'':', time to contact '+num(r.near.ttc)+' s')+', hardest braking '+num(r.near.dec)+' m/s²','It is stored for the tests of the next release: {"do":"report","what":"scenarios"}'),refs:[w.id],data:r}
   if(r.unknown)throw new ToolError(r.known.length?'No case '+r.unknown+'. Known: '+r.known.join(', '):'No contact in this run');return {text:join(say[a.what](r)),refs:[w.id],data:r}
  }
  const next={hours:a.hours??(a.command?0:1),...(a.command?{command:checkCommand(a.command)}:{})},r=await ask('fleet',{key:w.id,config:w.config,acts:w.acts,next},{signal:ctx.signal,pin:w.id,silent:600000})
  put('fleet',{config:w.config,acts:[...w.acts,next],version:w.version,head:w.head},w.id)
  return {text:join(r.did&&(r.did.ok?'Done: '+a.command.kind+(a.command.sys?' '+a.command.sys:'')+(r.did.mission?' → mission '+r.did.mission:'')+(r.did.case?r.did.end==='avoided'?' → avoided, no contact':' → '+r.did.end+' '+r.did.case:'')+(r.did.count!=null?' → '+r.did.count+' systems stop safely':''):'REFUSED: '+r.did.why+(a.hours?'. The '+a.hours+' h went on all the same':'')),stateText(r)),refs:[w.id],data:r}
 }}
function study_(a,ctx){
 const config=checkConfig(a.config),operators=config.operators??defaults.operators,mix={taxis:config.taxis??defaults.taxis,bots:config.bots??defaults.bots,humanoids:config.humanoids??defaults.humanoids},grid=[...new Set(a.groups??GRID)].sort((x,y)=>x-y)
 const rest=Object.fromEntries(Object.entries(config).filter(([k])=>!['taxis','bots','humanoids','operators','group','seed'].includes(k)))
 return long(ctx,{id:'job-'+fingerprint({t:'capacity',config,grid,s:a.exposure,v:version()}),title:'systems for one operator',recipe:{tool:'operate',do:'capacity',config,grid,exposure:a.exposure},work:async c=>{
  const levels=[];let bad=0,done=0,good=false;const width=poolSize()
  for(let i=0;i<grid.length&&bad<(good?2:6);i+=width){
   const part=await Promise.all(grid.slice(i,i+width).map(n=>ask('fleetLevel',{config:rest,n,operators,exposure:a.exposure,mix},{signal:ctx.signal,silent:600000})))
   for(const l of part){levels.push(l);if(Object.values(l.ok).every(Boolean)){bad=0;good=true}else bad++}done+=part.length;c?.progress?.(done,grid.length,'group of '+part.at(-1).n)
  }
  smooth(levels);for(const l of levels)delete l.pairs
  const all=capacity(levels),four=capacity(levels,['L1','L2','L3','L4']),id='capacity-'+fingerprint({config,grid,s:a.exposure,v:version()}),low=q=>q.p==null?'–':pct((q.fit??q).p)+' (≥ '+pct((q.fit??q).low)+')',high=q=>q.p==null?'–':pct(q.p)+' (≤ '+pct(q.high)+')'
  put('capacity',{levels,all,four,head:'capacity '+all.n},id)
  return {text:join('Largest group that keeps all five limits: '+(all.n||'none of the tested sizes')+(all.stop?.length?' ('+(all.n?'the next size breaks ':'broken: ')+all.stop.join(', ')+')':all.n?' (no larger size was tested)':'')+(all.from>grid[0]&&all.n?' · groups below '+all.from+' break a limit too':''),four.n!==all.n&&'Without the limit for hidden faults (L5): '+four.n+(four.stop?.length?', then '+four.stop.join(', '):''),
   num(a.exposure)+' system hours for each size in shifts of 8 h, '+operators+' operators. In brackets the unfavourable end of the 95 % range, which has to keep the limit; L1 and L5 from a curve over all sizes.','n | L1 red ≤ 10 s, goal 95 % | L2 amber ≤ 30 s, goal 95 % | L3 busy, at most 70 % | L4 wrong releases, at most 2 % | L5 hidden faults ≤ 120 s, goal 90 % | breaks',
   levels.map(l=>'  '+[l.n,low(l.red),low(l.amber),high(l.busy),high(l.wrong),low(l.silent),Object.entries(l.ok).filter(q=>!q[1]).map(q=>q[0]).join(' ')||'–'].join(' | ')),'Red requests are rare. Few system hours give a wide range: use exposure 80000 before you believe L1 or L5.',levels.length<8&&'Only '+levels.length+' sizes were tested. L1 and L5 come from a curve over the sizes, so with few sizes the range is wider and the answer can be a step too low. Test eight sizes or more around the answer.'),refs:[id],data:{all,four,levels}}
 }})
}
export default [operate]
