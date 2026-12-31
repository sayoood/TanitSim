// Where things are: the program (read only for every tool) and the data of the agents.
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {readFile,stat} from 'node:fs/promises'
import {dirname,join,relative,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {readAhead,textOf} from './ahead.mjs'
export const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..')
// A copy on a fast disk (tools/agent-local.mjs) keeps its data in the project folder it was made for.
const mark=()=>{try{return JSON.parse(readFileSync(join(repo,'tanitsim-copy.json'),'utf8'))}catch{return null}}
export const copyOf=mark()
// A helper process may read only the program: there the question for the project folder is refused with an error. It keeps no data.
const there=f=>{try{return existsSync(f)}catch{return false}}
export const home=resolve(process.env.TANITSIM_AGENT_HOME||join(copyOf&&there(copyOf.for)?copyOf.for:repo,'agent-data'))
/** For a copy: modules that are different and newer in the project folder. The copy keeps the times of the files it was made from. */
export const newer={files:[]}
export async function compare(){
 if(!copyOf?.at)return newer
 const plain=t=>t.replace(/\r\n/g,'\n'),time=async f=>(await stat(f)).mtimeMs
 newer.files=(await Promise.all(readAhead().map(async f=>{
  const name=relative(repo,f),other=join(copyOf.for,name)
  try{return await time(other)>await time(f)+2000&&plain(await readFile(other,'utf8'))!==plain(textOf(f))?name.replace(/\\/g,'/'):null}catch{return null}
 }))).filter(Boolean);return newer
}
export const src=name=>pathToFileURL(join(repo,'src',name)).href
export const folder=(...parts)=>{const d=join(home,...parts);mkdirSync(d,{recursive:true});return d}
// Short name of any plain value. Equal recipes have equal names, on every computer.
const letters='abcdefghijkmnpqrstuvwxyz23456789'
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>[k,ordered(v[k])])):v
export const stable=v=>JSON.stringify(ordered(v))
export const fingerprint=(value,n=6)=>{const h=createHash('sha256').update(typeof value==='string'?value:stable(value)).digest();let s='';for(let i=0;i<n;i++)s+=letters[h[i]%32];return s}
// Version of the simulation: the contents of every module that a run without pictures can load. A result is only taken
// from the store when it was made by the same version.
let known=null
const read=f=>textOf(f)??readFileSync(f,'utf8')
export function version(){
 if(known)return known
 const seen=new Map(),todo=['sim.js','site.js','story.js','ncap.js','studio.js','rl-env.js','rl-core.js','agent-run.js','ops-live.js','ops-study.js','ops-incident.js','ops-proof.js'].map(f=>join(repo,'src',f))
 while(todo.length){
  const f=todo.pop();if(seen.has(f)||textOf(f)===undefined&&!existsSync(f))continue
  const text=read(f);seen.set(f,createHash('sha256').update(text.replace(/\r\n/g,'\n')).digest('hex'))
  for(const m of text.matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s*['"](\.[^'"]+)['"]|^import\s*['"](\.[^'"]+)['"]/gm))todo.push(resolve(dirname(f),m[1]??m[2]))
 }
 for(const f of ['stack.mjs','cases.mjs','calm.json','engine.mjs']){const p=join(repo,'agent',f);if(textOf(p)!==undefined||existsSync(p))seen.set(p,createHash('sha256').update(read(p).replace(/\r\n/g,'\n')).digest('hex'))}
 return known=fingerprint([...seen].map(([f,h])=>f.slice(repo.length).replace(/\\/g,'/')+' '+h).sort().join('\n'),8)
}
