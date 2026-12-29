// Reads the modules of the program ahead, many at once, and hands them to Node from memory.
// Why: Node reads one module after the other. On a normal disk nobody notices. In the folder of a cloud drive every
// file can take half a second, each time, and the 100 modules of the simulator then take almost a minute. Many files
// at once take hardly longer than one. A module that is not found here is loaded by Node as always.
import * as node from 'node:module'
import {readFile} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
process.env.UV_THREADPOOL_SIZE??='32'      // Node reads four files at a time otherwise; helper processes inherit it
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..'),texts=new Map(),asked=new Map()
const LINK=/\bfrom\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]|\bimport\(src\('([^']+)'\)\)/gm
const read=f=>{if(!asked.has(f))asked.set(f,readFile(f,'utf8').then(t=>{texts.set(f,t);return t},()=>null));return asked.get(f)}
/** The text of a file that was read ahead, or undefined. */
export const textOf=f=>texts.get(f)
/** The paths of all files that were read ahead. */
export const readAhead=()=>[...texts.keys()]
/** Reads these files (paths inside the program) and everything they import. */
export async function ahead(files){
 if(!node.registerHooks)return 0      // before Node 22.15: everything works, only slower on such a drive
 hook();const seen=new Set()
 const walk=async f=>{
  if(seen.has(f))return;seen.add(f)
  const text=await read(f);if(text===null||!/\.m?js$/.test(f))return
  await Promise.all([...text.matchAll(LINK)].map(m=>walk(m[3]?join(repo,'src',m[3]):resolve(dirname(f),m[1]??m[2]))))
 }
 await Promise.all(files.map(f=>walk(join(repo,f))));return seen.size
}
let hooked=false
function hook(){
 if(hooked)return;hooked=true
 const file=u=>u.startsWith('file:')&&!/[?#]/.test(u)?fileURLToPath(u):null,known=u=>{const f=file(u);return f!==null&&/\.m?js$/.test(f)&&texts.has(f)}
 node.registerHooks({
  resolve(id,context,next){
   if(/^\.{1,2}\/|^file:/.test(id)&&context.parentURL?.startsWith('file:')){const u=new URL(id,context.parentURL).href;if(known(u))return {url:u,format:'module',shortCircuit:true}}
   return next(id,context)
  },
  load:(url,context,next)=>known(url)?{format:'module',source:texts.get(file(url)),shortCircuit:true}:next(url,context)
 })
}
