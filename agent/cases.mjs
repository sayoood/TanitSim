// Which cases a test runs. The grid of the protocols is split once and for all: two thirds may be used to develop a
// stack, one third is held out to confirm it. The split hangs on the name of the case, so nobody can move it.
import {readFileSync} from 'node:fs'
import {fingerprint,src,stable} from './home.mjs'
import {closest} from './schema.mjs'
const {ncapScenarios,ncapScenario,ncapGroups}=await import(src('ncap.js'))
const calm=JSON.parse(readFileSync(new URL('./calm.json',import.meta.url),'utf8'))
export {ncapScenarios,ncapGroups,calm}
const num=v=>typeof v==='number'?+v.toFixed(3):v
/** Name of a case, for example "CPNA-25 v=40 impact=25". */
export const caseName=c=>c.model?c.id??'scenario':c.id+Object.entries({...ncapScenario(c.id).defaults,...(c.params??{})}).map(([k,v])=>' '+k+'='+num(v)).join('')+(c.twin?c.twin.shift?' shift='+c.twin.shift:' beside='+c.twin.impact:'')
const nominal=new Set(ncapScenarios.map(d=>caseName({id:d.id})))
export const splitOf=c=>nominal.has(caseName(c))?'dev':parseInt(fingerprint(caseName(c),4),36)%3===0?'held-out':'dev'
/** Reads the name back: "CPNA-25 v=40 impact=25". */
export function parseCase(text){
 const [id,...rest]=String(text).trim().split(/\s+/),d=ncapScenario(id)
 if(!d){const near=closest(id,ncapScenarios.map(x=>x.id));throw Error('Unknown scenario '+id+(near.length?'. Did you mean '+near.join(' or ')+'?':''))}
 const c={id:d.id,params:{}}
 for(const w of rest){const [k,v]=w.split('='),n=Number(v);if(v===undefined)throw Error('Write parameters as name=value, not '+w)
  if(k==='shift')c.twin={shift:n};else if(k==='beside')c.twin={impact:n};else c.params[k]=v!==''&&Number.isFinite(n)?n:v}
 return checked(c)
}
/** Numbers as a list "10,20,30" or "10:80:5" (from, to, step). */
export function values(v){const r=/^(-?[\d.]+):(-?[\d.]+):([\d.]+)$/.exec(v);return r?Array.from({length:Math.min(200,Math.floor((r[2]-r[1])/r[3]+1e-9)+1)},(_,i)=>+(+r[1]+i*r[3]).toFixed(4)):v.split(',')}
/** Several cases in one line: "CCRs v=10,20,30" or "CCRs v=10:80:5" (from, to, step). */
export function parseCases(text){
 const [id,...rest]=String(text).trim().split(/\s+/);let out=[id]
 for(const w of rest){const [k,v='']=w.split('='),vals=values(v);out=out.flatMap(o=>vals.map(x=>o+' '+k+(w.includes('=')?'='+x:'')));if(out.length>400)throw Error('"'+text+'" gives more than 400 cases')}
 return out.map(parseCase)
}
let grid=null
/** Does this case belong to the held-out part of the protocol grid? */
export const isHeldOut=c=>{if(c.model||c.twin)return false;grid??=new Set(ncapScenarios.flatMap(d=>d.grid().map(params=>caseName({id:d.id,params}))));const n=caseName(c);return grid.has(n)&&splitOf(c)==='held-out'}
/** Refuses parameters that the scenario does not have or that lie outside its range. */
export function checked(c){
 const d=ncapScenario(c.id),known=[...new Set([...d.parameters.map(p=>p.key??p.name??p.id),...Object.keys(d.defaults)])]
 for(const [k,v] of Object.entries(c.params??{})){
  if(!known.includes(k)&&!d.grid().some(g=>k in g))throw Error(c.id+' has no parameter '+k+'. It has '+(known.join(', ')||'none'))
  const p=d.parameters.find(p=>(p.key??p.name??p.id)===k)
  if(p&&typeof v==='number'&&Number.isFinite(p.min)&&(v<p.min||v>p.max)&&!d.grid().some(g=>g[k]===v))throw Error(c.id+': '+k+' goes from '+p.min+' to '+p.max+(p.unit?' '+p.unit:'')+', not '+v)
 }
 return c
}
/** Scenario ids for a list of ids, groups or words. */
export function resolveScenarios(list=['all']){
 const out=new Set()
 for(const raw of [].concat(list)){
  const w=String(raw).toLowerCase().trim()
  if(w==='all'||w===''){ncapScenarios.forEach(d=>out.add(d.id));continue}
  const exact=ncapScenarios.find(d=>d.id.toLowerCase()===w);if(exact){out.add(exact.id);continue}
  const words=w.split(/[\s,:]+/).filter(Boolean),hits=ncapScenarios.filter(d=>words.every(x=>(d.id+' '+d.name+' '+d.group+' '+d.summary).toLowerCase().includes(x)))
  if(!hits.length){const near=closest(raw,[...ncapScenarios.map(d=>d.id),...ncapGroups]);throw Error('No scenario fits "'+raw+'"'+(near.length?'. Did you mean '+near.map(x=>'"'+x+'"').join(' or ')+'?':'')+' Groups: '+ncapGroups.join('; '))}
  hits.forEach(d=>out.add(d.id))
 }
 return [...out]
}
// Evenly spread over the scenarios, always the same choice for the same numbers.
function thin(list,limit){
 if(!limit||list.length<=limit)return list
 const by=new Map();for(const c of list)by.set(c.id,[...(by.get(c.id)??[]),c])
 for(const a of by.values())a.sort((x,y)=>fingerprint(caseName(x),8)<fingerprint(caseName(y),8)?-1:1)
 const out=[],queues=[...by.values()];for(let i=0;out.length<limit;i++)for(const q of queues)if(q[i]&&out.length<limit)out.push(q[i])
 return out
}
/** set: nominal (one case per scenario) or grid; split: dev, held-out; calm: the harmless twins. */
export function select({scenarios=['all'],set='nominal',split='dev',limit=0,harmless=false}={}){
 const ids=resolveScenarios(scenarios),inSplit=c=>split==='all'||splitOf(c)===split
 const danger=set==='nominal'?ids.map(id=>({id,params:{}})):ids.flatMap(id=>ncapScenario(id).grid().map(params=>({id,params}))).filter(inSplit)
 const quiet=harmless?calm.filter(c=>ids.includes(c.id)).filter(inSplit):[]
 return {danger:thin(danger,limit),calm:thin(quiet,limit?Math.max(8,Math.round(limit/2)):set==='nominal'?40:0)}
}
export const recipeOf=c=>JSON.parse(stable(c))
