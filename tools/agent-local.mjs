// Makes a copy of the program on a fast local disk, for the agent server, and brings an older copy up to date.
//   node tools/agent-local.mjs <copy folder> [--for=<project folder>]
// Why: in the folder of a cloud drive every file can take half a second or more. Pictures, conversions and trainings read
// hundreds of files. The copy starts at once; results and lessons stay in agent-data of the project folder (--for,
// default: the folder this tool runs in). The server of the copy says when files of the project folder are newer.
// Only the folders and files named here are copied. Never keys, real drives, or anything else that lies beside them.
import {copyFile,mkdir,readdir,readFile,rm,stat,utimes,writeFile} from 'node:fs/promises'
import {existsSync,readdirSync} from 'node:fs'
import {dirname,join,relative,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
process.env.UV_THREADPOOL_SIZE??='32'
const PARTS=['agent','src','public','vendor','tools','gym/bin','node_modules/playwright-core','node_modules/fflate','server.mjs','photo-pass.mjs','package.json','agent.html','camera.html'],NOT=/^public\/real(\/|$)|\.(pdb|log|lib)$/
export const MARK='tanitsim-copy.json'
/** All files of the parts, as paths with /. */
async function listed(root,parts){
 const out=[],walk=async f=>{if(NOT.test(f))return;const s=await stat(join(root,f)).catch(()=>null);if(!s)return;if(!s.isDirectory())return void out.push({f,size:s.size,time:s.mtimeMs});await Promise.all((await readdir(join(root,f))).map(n=>walk(f+'/'+n)))}
 await Promise.all(parts.map(walk));return out
}
export async function copy(from,to,{project=from,parts=PARTS,say=()=>{}}={}){
 from=resolve(from);to=resolve(to);project=resolve(project);const inside=(a,b)=>{const r=relative(a,b);return !r||!r.startsWith('..')&&!/^[A-Za-z]:/.test(r)}
 if(inside(from,to)||inside(to,from)||inside(project,to))throw Error('The copy must lie outside of the program folder')
 if(!existsSync(join(project,'agent')))throw Error('No TanitSim in '+project)
 if(existsSync(to)&&readdirSync(to).length&&!existsSync(join(to,MARK)))throw Error(to+' is not empty and not a copy made by this tool. Choose another folder.')
 await mkdir(to,{recursive:true});await writeFile(join(to,MARK),JSON.stringify({from,for:project,at:null},null,1))
 const [here,there]=await Promise.all([listed(from,parts),listed(to,parts)]),old=new Map(there.map(x=>[x.f,x])),wanted=new Set(here.map(x=>x.f)),todo=here.filter(x=>{const o=old.get(x.f);return !o||o.size!==x.size||Math.abs(o.time-x.time)>2000}),gone=there.filter(x=>!wanted.has(x.f))
 let done=0,bytes=0;const next=async()=>{for(let x;x=todo[done++];){const b=join(to,x.f);await mkdir(dirname(b),{recursive:true});for(let i=1;;i++)try{await copyFile(join(from,x.f),b);break}catch(e){if(i===4)throw e;await new Promise(r=>setTimeout(r,500*i))}      // a cloud drive sometimes needs a second try
  await utimes(b,x.time/1000,x.time/1000);if((await stat(b)).size!==x.size)throw Error('Not complete: '+x.f);bytes+=x.size;if(done%200===0)say(done+' of '+todo.length)}}
 await Promise.all(Array.from({length:32},next));for(const x of gone)await rm(join(to,x.f))
 await writeFile(join(to,MARK),JSON.stringify({from,for:project,at:new Date().toISOString()},null,1))
 const missing=['public/streetRough.png','node_modules/playwright-core/package.json','gym/bin'].filter(f=>!existsSync(join(to,f)))
 return {files:here.length,copied:todo.length,removed:gone.length,mb:Math.round(bytes/1e6),missing}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [to]=process.argv.slice(2).filter(a=>!a.startsWith('--')),project=process.argv.find(a=>a.startsWith('--for='))?.slice(6),from=resolve(dirname(fileURLToPath(import.meta.url)),'..'),t=Date.now()
 if(!to){console.log('Give the folder for the copy, for example: node tools/agent-local.mjs C:/TanitSim-agent');process.exit(1)}
 try{
  const r=await copy(from,to,{project,say:t=>console.log(t)});console.log(r.files+' files, '+r.copied+' copied ('+r.mb+' MB), '+r.removed+' removed, '+Math.round((Date.now()-t)/1000)+' s')
  if(r.missing.length)console.log('Not in this folder and so not in the copy: '+r.missing.join(', ')+' (docs/agent.md)')
  console.log('Server: node '+join(resolve(to),'agent','server.mjs'))
 }catch(e){console.error(e.message);process.exit(1)}
}
