// Tools for lessons: recall, remember.
import {ToolError} from '../mcp.mjs'
import {get} from '../store.mjs'
import {add,all,check,harm,line,recall,retire} from '../lessons.mjs'
import {fingerprint,version} from '../home.mjs'
import {long} from './shared.mjs'
import {join,signed} from '../say.mjs'
const back={
 name:'recall',title:'Recall lessons',reads:true,repeatable:true,always:true,
 description:'Memory: lessons from earlier sessions that fit a task, tested ones first. Call it once before a new kind of work. Lessons marked ✓ were confirmed by the simulator on held-out cases; notes are unproven.',
 input:{type:'object',additionalProperties:false,required:['task'],properties:{task:{type:'string',description:'What you are about to do, in a few words'},limit:{type:'integer',minimum:1,maximum:20,default:5}}},
 example:{task:'tune AEB for pedestrians'},
 run(a){const l=recall(a.task,{limit:a.limit}),n=all().length;return {text:l.length?join(l.map(line),n>l.length&&(n-l.length)+' other lessons do not fit as well.'):n?'None of the '+n+' lessons fits. Start fresh.':'No lessons yet. Save what you learn with remember.',refs:l.map(x=>x.id)}}
}
const keep={
 name:'remember',title:'Keep, check or retire a lesson',repeatable:true,
 description:'Memory: add one lesson that helps later sessions, check it with its test, or retire it. With a test {"better": stack, "than": stack, "scenarios": [...]} or {"models":[better, worse]} the simulator itself confirms or refutes it at once on held-out cases. Say what to do and when, not what happened.',
 input:{type:'object',additionalProperties:false,required:['do'],properties:{do:{type:'string',enum:['add','check','retire']},text:{type:'string',minLength:12,maxLength:300,description:'add: one sentence, at most 300 characters. retire: the reason'},scope:{type:'string',maxLength:120,description:'When it holds, e.g. "AEB, crossing pedestrians, 20-60 km/h"'},tags:{type:'array',items:{type:'string'},maxItems:8},evidence:{type:'array',items:{type:'string'},maxItems:8,description:'Ids of runs'},test:{type:'object',description:'See above. Optional "measure": "all" | "safety" | "calm"'},id:{type:'string',description:'check, retire: the lesson; check without id tests all that are open or old'}}},
 example:{do:'add',text:'Start emergency lane keeping earlier: elk.margin 0.4 instead of 0.15.',scope:'lane departure',test:{better:{assist:'assist',params:{'elk.margin':.4}},than:'assist',scenarios:['Lane departure']}},
 async run(a,ctx){
  if(a.do==='add'){
   if(!a.text)throw new ToolError('Give the lesson as text')
   let r;try{r=add({text:a.text,scope:a.scope,tags:a.tags,evidence:a.evidence,test:a.test??null,by:ctx.client?.name})}catch(e){throw new ToolError(e.message)}
   if(r.known)return {text:'There is already a lesson like this: '+line(r.lesson),refs:[r.lesson.id]}
   if(!r.lesson.test)return {text:join('Kept as an unproven note: '+r.lesson.id,'With a test the simulator can confirm it.'),refs:[r.lesson.id]}
   return tested([r.lesson],ctx)
  }
  if(a.do==='retire'){const l=lesson(a.id);retire(l,a.text??'');return {text:'Retired '+l.id+'. It is not shown any more, but stays in the store.',refs:[l.id]}}
  const list=a.id?[lesson(a.id)]:all().filter(l=>l.test&&l.state!=='retired'&&(l.state==='open'||l.version!==version()));if(!list.length)return {text:'Nothing to check: every lesson with a test is up to date.'}
  if(!list[0].test)throw new ToolError(list[0].id+' has no test. Add it again with one.')
  return tested(list.slice(0,20),ctx)
 }}
const lesson=id=>{const l=get(id??'');if(l?.kind!=='lesson')throw new ToolError('Unknown lesson '+(id??'(id is missing)'));return l}
const tested=(list,ctx)=>long(ctx,{id:'job-'+fingerprint({t:'lesson',l:list.map(l=>[l.id,l.checks.length]),v:version()}),title:'check '+list.length+' lesson(s)',recipe:{tool:'remember',ids:list.map(l=>l.id)},async work(c){
 const out=[];for(const l of list){const r=await check(l,c),k=r.check,h=harm(r.lesson);out.push({confirmed:'Confirmed',refuted:'REFUTED',open:'Not decided'}[r.state]+' '+l.id+': '+signed(100*k.gain)+' points in 100, 95 % range '+signed(100*k.low)+' to '+signed(100*k.high)+', on '+k.n+' held-out cases'+(r.state==='refuted'?'. It is kept as a warning.':r.state==='open'?(k.low===0&&k.high===0?'. These cases end alike with both: name more scenarios.':'. The effect may be too small for these cases.'):'')+(h?'. '+h[0].toUpperCase()+h.slice(1):''))}
 return {text:out.join('\n'),refs:list.map(l=>l.id)}
}})
export default [back,keep]
