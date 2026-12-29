// Tools for looking things up and keeping them: find, inspect, save, export.
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {basename,dirname,extname,isAbsolute,join as path} from 'node:path'
import {ToolError} from '../mcp.mjs'
import {copyOf,fingerprint,folder,newer,repo,version} from '../home.mjs'
import {find as search,get,near,put,recentCalls} from '../store.mjs'
import {caseName,calm,ncapGroups,ncapScenarios,parseCase} from '../cases.mjs'
import {ASSISTS,KNOBS,label} from '../stack.mjs'
import {again,peek,ready} from '../suite.mjs'
import {ask} from '../pool.mjs'
import {HALLS,available} from '../halls.mjs'
import {LAB,model as network} from '../learn.mjs'
import {all as lessons,line,recall} from '../lessons.mjs'
import {lookup,readTraining} from '../jobs.mjs'
import {TASKS,trainingText} from './learning.mjs'
import {normal} from './driving.mjs'
import {stackSchema} from './shared.mjs'
import {fit,join,num,pct,rowText,signed} from '../say.mjs'
const {places,parkingTasks}=await import('../../src/agent-run.js'),IM=await import('../../src/convert-imagers.js')
export const guides=()=>readdirSync(path(repo,'agent','guides')).filter(f=>f.endsWith('.md')).map(f=>{const text=readFileSync(path(repo,'agent','guides',f),'utf8');return {name:f.slice(0,-3),title:text.split('\n')[0].replace(/^#\s*/,''),about:text.split('\n').find((l,i)=>i>0&&l.trim())??'',text}})
const paramText=d=>d.parameters.map(p=>(p.key??p.name??p.id)+(p.options||p.values?' '+(p.options??p.values).map(o=>o.value??o[0]??o).join('|'):p.max>p.min?' '+p.min+'–'+p.max+(p.unit?' '+p.unit:''):'')).join(', ')
const runs=()=>search({limit:1e6,test:r=>!['cases','look','peek','job','lesson'].includes(r.kind)}).length
// Every shelf: rows of [name, words]. One line per thing.
const SHELVES={
 scenarios:()=>ncapScenarios.map(d=>[d.id,d.name+' · '+d.group+' · '+(paramText(d)||'no parameters')]),
 places:()=>places.map(p=>[p.name,p.region+(p.tag?' · '+p.tag:'')]).concat([['Parking tasks of the Tanit Garage',parkingTasks.join(', ')]]),
 tasks:()=>[...Object.entries(TASKS).map(([k,v])=>[k,'lab task · '+v]),...Object.entries(HALLS).map(([k,h])=>[h.train?'hall:'+k:k,h.title+(h.train?' · options '+Object.keys(h.options).join(', '):' · evaluate only')+(available().includes(k)?'':' · program missing on this computer')])],
 models:()=>[...Object.entries(LAB).map(([k,[t]])=>[k,'shipped network for '+t]),...Object.entries(HALLS).map(([k,h])=>[h.models.join(', '),'hall '+k+', best '+h.best]),...search({kind:'model',limit:30}).map(m=>[m.id,m.head+' · '+m.at.slice(0,16).replace('T',' ')])],
 imagers:()=>[...Object.entries(IM.IMAGERS).map(([k,m])=>[k,m.maker+' '+m.name+' · '+IM.megapixels(m)+' MP, '+m.pitch+' µm, '+m.db+' dB']),['Lenses',Object.keys(IM.LENSES).join(', ')],['Cameras a video comes from',Object.entries(IM.SOURCES).map(([k,s])=>k+' ('+s.name+')').join(', ')],['Light',Object.keys(IM.SCENES).join(', ')]],
 stacks:()=>[['assist','what each protocol asks for: aeb+elk, aeb+lka, cruise+door or the setting of the scenario'],...ASSISTS.map(a=>[a,'built-in function, joined with +']),['pilot','the built-in pilot of free drives'],...Object.entries(KNOBS).map(([k,[d,lo,hi,t]])=>[k,'parameter · '+t+' · '+lo+' to '+hi+', default '+d]),...search({kind:'code',limit:20}).map(c=>[c.id,'controller · '+c.head])],
 runs:()=>search({limit:400,test:r=>!['cases','look','peek'].includes(r.kind)}).map(r=>[r.id,(r.head??r.kind)+' · '+r.at.slice(5,16).replace('T',' ')]),
 guides:()=>guides().map(g=>[g.name,g.title+' · '+g.about]),
 // How the tools themselves are doing: which calls fail, and with which words. Whoever improves this server starts here.
 callstats:()=>{const by=new Map();for(const c of recentCalls(5000)){const u=by.get(c.tool)??{n:0,bad:0,chars:0,ms:[],last:''};u.n++;u.chars+=c.chars;u.ms.push(c.ms);if(c.error){u.bad++;u.last=c.head}by.set(c.tool,u)}return [...by].sort((a,b)=>b[1].n-a[1].n).map(([t,u])=>[t,u.n+' calls · '+u.bad+' refused or failed · about '+Math.round(u.chars/4/u.n)+' tokens each · middle time '+u.ms.sort((a,b)=>a-b)[u.ms.length>>1]+' ms'+(u.last?' · last error: '+u.last.slice(0,110):'')])}
}
const lookFor={
 name:'find',title:'Find',reads:true,repeatable:true,always:true,
 description:'Search TanitSim: scenarios (NCAP), places, training tasks and halls, models, camera imagers, stacks and their parameters, earlier runs, guides, statistics of the tool calls. Without arguments: an overview. Start here.',
 input:{type:'object',additionalProperties:false,properties:{what:{type:'string',enum:[...Object.keys(SHELVES),'lessons']},query:{type:'string',description:'Words that must fit, e.g. "pedestrian night"; a guide by its name gives its text'},limit:{type:'integer',minimum:1,maximum:80,default:20}}},
 example:{what:'scenarios',query:'bicyclist'},
 run(a){
  if(!a.what&&!a.query)return {text:join('TanitSim: '+ncapScenarios.length+' NCAP scenarios ('+ncapGroups.map(g=>g.replace('Frontal: ','')).join('; ')+') with '+calm.length+' harmless twins, '+places.length+' places, '+Object.keys(TASKS).length+' lab tasks, '+available().length+' halls ready, '+Object.keys(IM.IMAGERS).length+' imagers.','Store: '+runs()+' runs, '+lessons().length+' lessons (recall {"task":"your goal"}).',newer.files.length&&'This program is a copy, and '+newer.files.length+' files of the project folder are newer. '+(path(copyOf.from)===path(copyOf.for)?'Bring':'It is made from '+copyOf.from+'; bring that folder to the newest state first. Then bring')+' the copy up to date and start the server again: node "'+path(copyOf.from,'tools','agent-local.mjs')+'" "'+repo+'" --for="'+copyOf.for+'"',
   'Shelves: '+[...Object.keys(SHELVES),'lessons'].join(', ')+'. Example: find {"what":"scenarios","query":"pedestrian"}','Guides (find {"what":"guides","query":"<name>"}): '+guides().map(g=>g.name).join(', '))}
  const words=(a.query??'').toLowerCase().split(/\s+/).filter(Boolean),hit=([n,t])=>words.every(w=>(n+' '+t).toLowerCase().includes(w))
  if(a.what==='guides'||!a.what){const g=guides().find(g=>g.name===(a.query??'').trim().toLowerCase());if(g)return {text:g.text,refs:[]}
   // the words inside the guides: the lines that hold them
   if(a.what&&words.length){const l=guides().flatMap(g=>g.text.split('\n').filter(t=>words.every(w=>(g.name+' '+t).toLowerCase().includes(w))).slice(0,3).map(t=>g.name+' · '+t.replace(/^[-|\s\d.]+/,'').slice(0,300)));if(l.length)return {text:l.slice(0,a.limit).join('\n')}}}
  if(a.what==='lessons'){const l=recall(a.query??'',{limit:a.limit});return {text:l.length?l.map(line).join('\n'):'No lesson fits.',refs:l.map(x=>x.id)}}
  if(a.what==='scenarios'&&words.length===1){const d=ncapScenarios.find(d=>d.id.toLowerCase()===words[0]);if(d)return {text:join(d.id+': '+d.name+' ('+d.group+')',d.summary,'Parameters: '+(paramText(d)||'none')+'. Protocol grid: '+d.grid().length+' cases. Default: '+caseName({id:d.id}),'Harmless twins: '+calm.filter(c=>c.id===d.id).length)}}
  const shelves=a.what?[a.what]:Object.keys(SHELVES),out=[];let left=a.limit,total=0
  for(const s of shelves){const rows=SHELVES[s]().filter(hit);total+=rows.length;const some=rows.slice(0,left);left-=some.length;if(some.length)out.push((a.what?'':s+':\n')+some.map(([n,t])=>n+' · '+(t.length>170&&!words.length?t.slice(0,168)+'…':t)).join('\n'))}
  if(!total){const soft=shelves.flatMap(s=>SHELVES[s]().filter(([n,t])=>words.some(w=>(n+' '+t).toLowerCase().includes(w))).slice(0,3).map(([n])=>n)).slice(0,6);return {text:'Nothing fits "'+(a.query??'')+'"'+(a.what?' in '+a.what:'')+'.'+(soft.length?' Close: '+soft.join(', '):' Use fewer words.')}}
  return {text:fit(join(out,total>a.limit&&'… '+(total-a.limit)+' more. Add words to the query or raise the limit.'))}
 }}
// ---------------------------------------------------------------- why did it go wrong?
export async function traced(name,stack,ctx={}){
 const c=name.startsWith?.('scenario-')?ownCase(name):parseCase(name),it=await ready(stack),[row]=[await ask('cases',{cases:[c],stack:it.stack,options:{physics:'full',trace:true,...it.more}},{signal:ctx.signal,net:!!it.stack.url})].map(r=>r[0])
 if(row.error)throw new ToolError(row.error);return {c,it,row,held:peek(c)}
}
export function ownCase(id){const r=get(id);if(r?.kind!=='scenario')throw new ToolError('No scenario '+id+' in the store');return {id,model:r.model}}
function storyOf({c,it,row,held}){
 const F=row.frames,name=row.with&&row.with!==c.id?row.with:F.find(f=>f.others.length)?.others[0]?.[0],rel=F.map(f=>{const o=f.others.find(x=>x[0]===name);if(!o)return null;const [x,z,h,v]=f.ego,dx=o[1]-x,dz=o[2]-z;return {t:f.t,v:v*3.6,ahead:dx*Math.sin(h)-dz*Math.cos(h),left:-(dx*Math.cos(h)+dz*Math.sin(h)),ov:Math.abs(o[4])*3.6,turn:-Math.atan2(Math.sin(h-F[0].ego[2]),Math.cos(h-F[0].ego[2]))*180/Math.PI,note:f.note}}).filter(Boolean)
 const drop=F.findIndex((f,i)=>i>2&&(F[i-2].ego[3]-f.ego[3])/(F[i].t-F[i-2].t)>3),first=drop>0?F[drop-1].t:null,n=Math.min(9,rel.length),end=row.t??rel.at(-1)?.t??0,part=rel.filter(r=>r.t<=end+.15&&r.t>=end-5),step=Math.max(1,Math.floor(part.length/n)),at=t=>rel.reduce((m,r)=>Math.abs(r.t-t)<Math.abs(m.t-t)?r:m,rel[0])
 const seen=first!==null&&rel.length?at(first):null
 return join(caseName(c)+' with '+label(it.stack)+': '+rowText('result',row).slice(9)+' · '+num(row.points)+' point(s)'+(row.basis?' ('+row.basis+')':''),
  'Start '+row.v0+' km/h, end '+row.vEnd+' km/h, '+row.seconds+' s. Hardest braking '+row.brake+' m/s2'+(first!==null?', begins at t='+first+' s'+(seen&&seen.ahead>0?' with '+name+' '+seen.ahead.toFixed(1)+' m ahead'+(seen.v>1?' ('+(seen.ahead/(seen.v/3.6)).toFixed(1)+' s at this speed)':''):''):', no hard braking')+'. Shortest time to collision '+(row.ttc??'–')+' s',
  row.criteria.length>0&&'Criteria: '+row.criteria.map(k=>(k.pass?'ok ':'FAILED ')+k.label+(typeof k.value==='number'?' = '+k.value:'')).join('; '),
  part.length>1&&['Position of '+name+' seen from the car (t s | car km/h | car turned to the left, degrees | m ahead | m left | its km/h'+(F.some(f=>f.note)?' | note':'')+'):',...part.filter((_,i)=>i%step===0||i===part.length-1).slice(-n-1).map(r=>'  '+[r.t.toFixed(1),r.v.toFixed(0),r.turn.toFixed(0).replace('-0','0'),r.ahead.toFixed(1),r.left.toFixed(1),r.ov.toFixed(0),...(r.note?[r.note]:[])].join(' | '))],
  part.length<2&&F.length>1&&['Way of the car (t s | km/h | turned to the left, degrees | m left of the lane centre'+(F.some(f=>f.note)?' | note':'')+'):',...F.filter((_,i)=>i%Math.max(1,Math.ceil(F.length/12))===0||i===F.length-1).map(f=>'  '+[f.t.toFixed(1),(f.ego[3]*3.6).toFixed(0),(-Math.atan2(Math.sin(f.ego[2]-F[0].ego[2]),Math.cos(f.ego[2]-F[0].ego[2]))*180/Math.PI).toFixed(1).replace('-0.0','0.0'),f.lane??'–',...(f.note?[f.note]:[])].join(' | '))],
  held&&'This is a held-out case. Do not tune with it: later proofs say that it was seen.')
}
const settings=r=>r?.recipe?Object.entries(r.recipe).filter(([k])=>!['version','cases','tool'].includes(k)).map(([k,v])=>k+' '+(k==='stack'&&v&&typeof v==='object'?label(v):typeof v==='object'?JSON.stringify(v):v)).join(', '):''
async function recordText(r,ctx){
 const old=r.recipe?.version&&r.recipe.version!==version()?'Made with an older version of the simulator.':null
 if(r.kind==='suite'){
  if(old)return join(r.id+' · '+r.head,'Score '+(100*r.summary.score).toFixed(1)+', safe '+pct(r.summary.safety)+', calm '+pct(r.summary.calm),old)
  if(r.recipe.split==='held-out')return join(r.id+' · '+r.head,'Safe '+pct(r.summary.safety)+', calm '+pct(r.summary.calm)+', score '+(100*r.summary.score).toFixed(1)+' on '+r.summary.cases+' held-out cases. The single cases stay closed, otherwise they could not prove anything.')
  const s=await again(r,ctx),by={};s.sel.danger.forEach((c,i)=>{const b=by[c.id]??=[0,0,[]];b[1]++;if(s.rows[i].points<1){b[0]++;b[2].push([c,s.rows[i]])}})
  const bad=Object.entries(by).filter(([,b])=>b[0]).sort((x,y)=>y[1][0]/y[1][1]-x[1][0]/x[1][1])
  return join(r.id+' · '+r.head,'Safe '+pct(r.summary.safety)+', calm '+pct(r.summary.calm)+', score '+(100*r.summary.score).toFixed(1),bad.length?['Not full points, by scenario:',...bad.slice(0,14).map(([id,b])=>'  '+id+' '+b[0]+' of '+b[1]+', e.g. '+rowText(caseName(b[2][0][0]),b[2][0][1]))]:'Every case has full points.')
 }
 if(r.kind==='code')return join(r.id+' · '+r.head,'```js',r.text,'```')
 if(r.kind==='lesson')return join(line(r),r.evidence.length?'Evidence: '+r.evidence.join(', '):null,r.test?'Test: '+JSON.stringify(r.test):'No test, so it stays a note.',...r.checks.map(k=>'  '+k.at.slice(0,16).replace('T',' ')+' '+k.state+': '+signed(100*k.gain)+' ('+signed(100*k.low)+' to '+signed(100*k.high)+') on '+k.n+' held-out cases'),r.why)
 if(r.kind==='drive'){const d=r.result;return join(r.id+' · '+r.head+' · '+settings({recipe:r.recipe.o}),d.metres+' m, '+d.seconds+' s, mean '+d.mean_kmh+' km/h, contacts '+d.contacts+', TTC '+(d.min_ttc??'>3')+' s, gap '+(d.min_gap??'–')+' m, brake '+d.max_brake+', jerk '+d.jerk_rms,...d.events.slice(0,40).map(([t,x])=>'  '+t+' s '+x),old)}
 if(r.kind==='world')return join(r.id+' · '+r.head+' · '+JSON.stringify(r.o),...r.acts.slice(-12).map((x,i)=>'  '+(Math.max(0,r.acts.length-12)+i+1)+'. '+JSON.stringify(x)),old)
 if(r.kind==='scenario')return join(r.id+' · '+r.head,'Road users: '+r.model.entities.map(e=>e.name).join(', ')+'; '+(r.model.duration??20)+' s. Test it: test_stack {"scenarios":["'+r.id+'"]}')
 if(r.kind==='search')return join(r.id+' · '+r.head,settings(r),'Failure rate '+pct(r.rate)+', worst: '+(r.worst.join('; ')||'none'),old)
 if(r.kind==='tune')return join(r.id+' · '+r.head,settings(r),'Development: score '+(100*r.dev.before.score).toFixed(1)+' → '+(100*r.dev.after.score).toFixed(1),r.proof&&'Held-out: '+(100*r.proof.before.score).toFixed(1)+' → '+(100*r.proof.after.score).toFixed(1)+(r.confirmed?', confirmed':', NOT confirmed'),old)
 if(r.kind==='model')return join(r.id+' · '+r.head,trainingText(readTraining(r.job),lookup(r.job)),settings(r))
 if(r.kind==='job')return join(r.id+' · '+r.head,r.error,r.refs?.length&&'Results: '+r.refs.join(', '))
 return join(r.id+' · '+(r.head??r.kind),settings(r),r.main!==undefined&&'Result '+num(+r.main.toFixed(2))+', '+r.tries+' tries'+(r.from!==undefined?', start seeds '+r.from+' to '+(r.from+r.tries-1):''),r.values&&Object.entries(r.values).filter(([,v])=>v!==null).map(([k,v])=>k+' '+v).join(' · '),r.reasons&&'Ends: '+Object.entries(r.reasons).map(([k,v])=>k+' '+v).join(', '),r.gain!==undefined&&'Difference '+signed(100*r.gain)+' ('+signed(100*r.low)+' to '+signed(100*r.high)+')',r.file&&'File: '+r.file,old)
}
// A network that came with the program, or the built-in pilot of a task.
async function shipped(name){
 if(!LAB[name]&&!Object.values(HALLS).some(h=>h.models.includes(name))&&!/^(pilot|nothing):/.test(name))return null
 let m;try{m=await network(name)}catch(e){throw new ToolError(e.message)}
 return join(name+(m.hall?' · hall '+m.hall+' · '+HALLS[m.hall].title:' · '+(typeof m.policy==='string'?'built in':'network')+' for '+m.task+' ('+TASKS[m.task]+')'),Object.keys(m.env??{}).length>0&&'Trained with '+JSON.stringify(m.env).slice(0,400),'Judge it: evaluate {"model":"'+name+'"}')
}
function differences(a,b){const f=(o,p='',out={})=>{for(const [k,v] of Object.entries(o??{}))v&&typeof v==='object'&&!Array.isArray(v)?f(v,p+k+'.',out):out[p+k]=typeof v==='object'?JSON.stringify(v):v;return out},x=f(a),y=f(b);return [...new Set([...Object.keys(x),...Object.keys(y)])].filter(k=>x[k]!==y[k]&&k!=='version').map(k=>k+': '+(x[k]??'–')+' → '+(y[k]??'–'))}
const inspect={
 name:'inspect',title:'Look into a result',reads:true,repeatable:true,
 description:'Explain one result: why a case failed (time line, braking, criteria), what is in a suite, search, tuning, drive, controller, model, job or lesson, or what differs between two ids.',
 input:{type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',description:'An id from an earlier answer, or a case such as "CPNA-25 v=40 impact=25"'},stack:{...stackSchema,default:'assist',description:'For a case: who drives'},compare:{type:'string',description:'Second id: shows the difference in settings and results'}}},
 example:{id:'CCFtap v=20',stack:'aeb+elk'},
 async run(a,ctx){
  const one=async id=>{const r=get(id);if(r)return recordText(r,ctx);const t=/^train-/.test(id)?readTraining(id):null;if(t)return trainingText(t,lookup(id));return shipped(id)}
  const known=await one(a.id)
  if(!known){
   let c;try{c=a.id.startsWith('scenario-')?ownCase(a.id):parseCase(a.id)}catch(e){const n=/^[a-z]+-[a-z0-9]{4,}$/.test(a.id)?near(a.id):[];throw new ToolError(n.length?'Unknown id '+a.id+'. Did you mean '+n.join(' or ')+'?':e.message)}
   void c;const t=await traced(a.id,normal(a.stack),ctx);return {text:join(storyOf(t),'See it: look {"id":"'+caseName(t.c)+'","stack":'+JSON.stringify(a.stack)+',"t":'+(t.row.t??Math.round(t.row.seconds/2))+'}'),refs:[],data:{...t.row,frames:undefined,commands:undefined,model:undefined}}
  }
  if(!a.compare)return {text:fit(known),refs:[a.id]}
  const r=get(a.id),q=get(a.compare),other=await one(a.compare);if(!other)throw new ToolError('Unknown id '+a.compare)
  const d=differences(r?.recipe,q?.recipe),e=r?.kind===q?.kind?differences(r?.summary??r?.result??{},q?.summary??q?.result??{}).filter(s=>!s.startsWith('events')&&!s.startsWith('groups')):[]
  return {text:fit(join('Settings that differ ('+a.id+' → '+a.compare+'): '+(d.join('; ')||'none'),e.length&&'Results: '+e.slice(0,16).join('; '))),refs:[a.id,a.compare]}
 }}
// ---------------------------------------------------------------- keep and give out
const SAMPLE={t:0,v:10,accel:0,yaw_rate:0,steer:0,length:4.6,width:1.9,wheelbase:2.8,lane:{offset:0,heading:0,width:3.5,limit:13.9,path:[[3,0],[6,0],[10,0],[15,0],[22,0],[30,0],[40,0],[55,0]]},route:null,objects:[{id:1,kind:'car',x:30,y:0,vx:0,vy:0,heading:0,length:4.4,width:1.8}],base:{accel:0,steer:0},params:{}}
const save={
 name:'save',title:'Save a controller or scenario',repeatable:true,
 description:'Store an own driving controller (JavaScript) or an own scenario (OpenSCENARIO XML 1.x, OpenSCENARIO DSL 2 or JSON) and get an id for test_stack, search, tune, drive. Checked at once. The guide "controller" shows the interface.',
 input:{type:'object',additionalProperties:false,required:['what'],properties:{what:{type:'string',enum:['controller','scenario']},text:{type:'string',maxLength:400000,description:'controller: function drive(o, memory){ return {accel, steer} }, called 20 times a second'},file:{type:'string',description:'Instead of text: a file on this computer'},title:{type:'string',maxLength:120}}},
 example:{what:'controller',title:'brake early',text:'function drive(o){const near=o.objects.find(p=>p.x>0&&p.x<o.v*2&&Math.abs(p.y)<1.5);return near?{accel:-8,steer:o.base.steer}:o.base}'},
 async run(a,ctx){
  if(!a.text&&!a.file)throw new ToolError('Give text or file')
  let text=a.text;if(a.file){if(!/\.(m?js|txt|xosc|xml|osc|json)$/i.test(a.file)||!existsSync(a.file))throw new ToolError('No readable file '+a.file+' (.js, .xosc, .osc, .json)');text=readFileSync(a.file,'utf8')}
  try{
   if(a.what==='controller'){await ask('file',{what:'readCode',text,sample:SAMPLE},{signal:ctx.signal,silent:20000});const r=put('code',{text,recipe:{text},head:a.title??text.split('\n').find(l=>l.trim())?.slice(0,80)});return {text:join('Saved '+r.id+'. Alone, o.base only keeps lane and speed. On top of the built-in functions it keeps emergency braking and lane keeping:','test_stack {"stack":{"code":"'+r.id+'","base":"aeb+elk"},"against":"aeb+elk"}'),refs:[r.id]}}
   const s=await ask('file',{what:'readScenario',text},{signal:ctx.signal}),r=put('scenario',{model:s.model,recipe:{model:s.model},head:a.title??s.name??'scenario'});return {text:join('Saved '+r.id+': '+(a.title??s.name)+', '+s.seconds+' s, with '+(s.entities.join(', ')||'nobody else'),s.notes.length&&'Notes: '+s.notes.join('; '),'Test it: test_stack {"stack":"aeb","scenarios":["'+r.id+'"]}'),refs:[r.id]}
  }catch(e){throw new ToolError('Not saved. '+e.message)}
 }}
/** The commands and the start of a run that can be repeated: a case, a drive or a world. */
export async function recording(id,stack,ctx){
 const r=get(id)
 if(r?.kind==='drive'){if(r.recipe.version!==version())throw new ToolError('The simulator changed since '+id+' was made. Drive again.');const it=await ready(r.recipe.stack),d=await ask('drive',{o:r.recipe.o,stack:it.stack,...it.more,trace:true},{signal:ctx?.signal});return {o:r.recipe.o,commands:d.commands,title:r.head,name:id,track:d.track}}
 if(r?.kind==='world'){if(r.version!==version())throw new ToolError('The simulator changed since '+id+' was opened. Open a new world.');const w=await ask('world',{key:id,o:r.o,acts:r.acts,trace:true},{signal:ctx?.signal,pin:id});return {o:r.o,commands:w.commands,title:r.head,name:id}}
 if(r&&r.kind!=='scenario')throw new ToolError(id+' is a '+r.kind+'; there is no single run in it. Name a case ("CPNA-25 v=40"), a drive or a world.')
 let t;try{t=await traced(id,normal(stack??'assist'),ctx)}catch(e){throw new ToolError(e.message)}
 return {model:t.row.model,seed:t.c.seed??1,commands:t.row.commands,title:caseName(t.c)+' · '+label(t.it.stack),name:caseName(t.c),row:t.row,contact:t.row.t}
}
const FORMATS={openscenario:'xosc',openscenario2:'osc',opendrive:'xodr',csv:'csv',json:'json',mcap:'mcap'}
/** A path given by an agent: right ending, existing folder, and never over a file that is there. */
function place(f,end){
 if(!isAbsolute(f))throw new ToolError('Give the full path, for example '+path(folder('exports'),'name.'+end));if(extname(f).toLowerCase()!=='.'+end)throw new ToolError('This format has the ending .'+end)
 if(!existsSync(dirname(f)))throw new ToolError('No folder '+dirname(f));if(existsSync(f))throw new ToolError(f+' exists already. Nothing is overwritten: choose another name.')
}
const giveOut={
 name:'export',title:'Export files',repeatable:true,
 description:'Write a file for other tools: a scenario as OpenSCENARIO XML or DSL, the map as OpenDRIVE, a run as CSV, JSON or MCAP (ROS 2 messages for Foxglove). Answers with the path.',
 input:{type:'object',additionalProperties:false,required:['id','format'],properties:{id:{type:'string',description:'A case ("CCRs v=50"), a scenario-, drive-, world- or model- id'},format:{type:'string',enum:Object.keys(FORMATS)},stack:{...stackSchema,default:'assist',description:'Who drives, for csv, json and mcap of a case'},version:{type:'string',enum:['1.2','1.3','1.4','1.7','1.8','1.9'],description:'OpenSCENARIO 1.2–1.4 (default 1.4), OpenDRIVE 1.7–1.9 (default 1.9)'},file:{type:'string',description:'Full path of a new file. Default: a name in the folder of the exports'}}},
 example:{id:'CPNCO-50 v=40',format:'openscenario'},
 async run(a,ctx){
  if(a.file)place(a.file,FORMATS[a.format]);const file=a.file??path(folder('exports'),a.id.replace(/[^A-Za-z0-9.=-]+/g,'_')+'-'+fingerprint({a,v:version()},4)+'.'+FORMATS[a.format]),say=(b,x)=>{writeFileSync(file,b);return {text:join('Wrote '+file+' ('+(b.length/1000).toFixed(1)+' kB)',x),refs:[a.id],data:{file}}},r=get(a.id)
  if(r?.kind==='model'&&a.format==='json')return say(readFileSync(r.file))
  if(['openscenario','openscenario2','opendrive'].includes(a.format)){
   if(r&&r.kind!=='scenario')throw new ToolError('This format needs a case or a scenario, not a '+r.kind);const c=a.id.startsWith('scenario-')?ownCase(a.id):parsed(a.id)
   const text=o=>ask('file',{model:c.model,...o},{signal:ctx.signal}).then(t=>Buffer.from(t));if(a.format==='opendrive')return say(await text({what:'mapText',version:a.version}))
   const road=file.replace(/\.\w+$/,'.xodr');if(a.file)place(road,'xodr');writeFileSync(road,await text({what:'mapText'}));return say(await text({what:'scenarioText',c,format:a.format,version:a.version,map:basename(road)}),'The roads lie beside it: '+basename(road)+' (OpenDRIVE). Keep both files together.')}
  const run=await recording(a.id,a.stack,ctx)
  if(a.format==='json')return say(Buffer.from(JSON.stringify(run)),'Start, 60 commands per second and '+(run.row?'the trace':'the track')+'.')
  if(a.format==='mcap'){const m=await ask('file',{what:'mcap',model:run.model,o:run.o,seed:run.seed,commands:run.commands},{signal:ctx.signal});return say(Buffer.from(m.base64,'base64'),m.seconds+' s, topics '+m.topics.join(', '))}
  if(!run.row)return say(Buffer.from('time_s,x_m,z_m,heading_rad,speed_mps\n'+run.track.map(r=>r.join(',')).join('\n')+'\n'))
  return say(Buffer.from('time_s,name,x_m,z_m,heading_rad,speed_mps,left_of_lane_centre_m,note\n'+run.row.frames.flatMap(f=>[[f.t,'Ego',...f.ego,f.lane??'',f.note?'"'+f.note.replace(/"/g,'""')+'"':''],...f.others.map(o=>[f.t,...o,'',''])]).map(r=>r.join(',')).join('\n')+'\n'),'Ten rows a second for every road user.')
 }}
const parsed=id=>{try{return parseCase(id)}catch(e){throw new ToolError(e.message)}}
export default [lookFor,inspect,save,giveOut]
