// Where things are: the program (read only for every tool) and the data of the agents.
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {textOf} from './ahead.mjs'
export const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..')
export const home=resolve(process.env.TANITSIM_AGENT_HOME||join(repo,'agent-data'))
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
 const seen=new Map(),todo=['sim.js','site.js','story.js','ncap.js','studio.js','rl-env.js','rl-core.js','agent-run.js'].map(f=>join(repo,'src',f))
 while(todo.length){
  const f=todo.pop();if(seen.has(f)||textOf(f)===undefined&&!existsSync(f))continue
  const text=read(f);seen.set(f,createHash('sha256').update(text.replace(/\r\n/g,'\n')).digest('hex'))
  for(const m of text.matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s*['"](\.[^'"]+)['"]|^import\s*['"](\.[^'"]+)['"]/gm))todo.push(resolve(dirname(f),m[1]??m[2]))
 }
 for(const f of ['stack.mjs','cases.mjs','calm.json','engine.mjs']){const p=join(repo,'agent',f);if(textOf(p)!==undefined||existsSync(p))seen.set(p,createHash('sha256').update(read(p).replace(/\r\n/g,'\n')).digest('hex'))}
 return known=fingerprint([...seen].map(([f,h])=>f.slice(repo.length).replace(/\\/g,'/')+' '+h).sort().join('\n'),8)
}
