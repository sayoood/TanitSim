import {ToolError} from '../mcp.mjs'
import {going} from '../say.mjs'
import {start,wait,finished,asTask} from '../jobs.mjs'
export const stackSchema={type:['string','object'],description:'Who drives: "assist" (what each protocol asks for), functions joined with + from cruise, aeb, acc, elk, lka, isa, "pilot", a code-/model- id, "http://127.0.0.1:<port>/...", or {"assist":"aeb+elk","params":{"aeb.ttc":1.2}}, {"code":"code-...","base":"aeb+elk","params":{}} (own code on top of built-in functions)'}
/** The same in short, for all tools but test_stack: all definitions together have a budget. */
export const stackShort={type:['string','object'],description:'Who drives: "assist", functions like "aeb+elk", "pilot", a code-/model- id, {"assist":"aeb+elk","params":{"aeb.ttc":1.2}}; all forms: test_stack'}
export const scenariosSchema={type:'array',items:{type:'string'},minItems:1,maxItems:60,default:['all'],description:'Ids, groups or words: ["CPNA-25","bicyclist"]; also single cases: ["CCRs v=10,20,30"], ["CPNA-25 v=20:60:10 impact=25"]'}
export const seedSchema={type:'integer',minimum:1,maximum:999999,default:1}
const PATIENCE=+process.env.TANITSIM_AGENT_WAIT||50
/** Work that may take long: the answer comes at once when it is quick; otherwise the caller gets the name of the job. */
export async function long(ctx,{id,title,recipe,work}){
 const j=start({id,title,recipe,work});j.reply??=async()=>({resultType:'complete',content:content(j.result)})
 if(ctx.tasks&&!await wait(j,3,ctx))return {task:await asTask(j.id)}
 if(!await wait(j,ctx.patience??PATIENCE,ctx))return {text:'Still running ['+j.id+'] '+going(j)+'\nAsk again: job {"do":"wait","id":"'+j.id+'"}. Do something else meanwhile, or stop it with job {"do":"stop","id":"'+j.id+'"}.',refs:[j.id]}
 return ended(j)
}
export function ended(j){
 if(j.state==='completed')return j.result??{text:j.title+': completed'}
 throw j.fault&&!isPlain(j.fault)?j.fault:new ToolError(j.state==='cancelled'?'Stopped: '+j.title:j.error??j.title+' '+j.state)
}
// Messages that were written for the caller are passed on; a fault of the program keeps its trace.
const isPlain=e=>e.constructor===Error||e instanceof ToolError
const content=r=>[{type:'text',text:r?.text??'Done.'},...(r?.pictures??[]).map(p=>({type:'image',data:p.data,mimeType:p.type??'image/jpeg'}))]
export {finished}
