// TanitSim for AI agents: a server of the Model Context Protocol, without packages.
//   node agent/server.mjs                 over stdin and stdout, as Claude Code and other clients start it (.mcp.json)
//   node agent/server.mjs --http [port]   over HTTP on this computer: POST http://127.0.0.1:4180/mcp, with the page http://127.0.0.1:4180/agent.html
//   node agent/server.mjs --write-tools   after a change of a tool: writes its definition into agent/tools.json
// On stdout there is nothing but messages; everything else goes to stderr.
// This file stays small on purpose. A client gives up after some seconds (Claude Code after 30), so the first answers come
// from here and from tools.json; the simulator (app.mjs, about 100 modules) is loaded meanwhile, and a call waits for it.
console.log=console.error;console.info=console.error
import {createServer,serveStdio,ToolError} from './mcp.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {ahead} from './ahead.mjs'
const own=f=>new URL(f,import.meta.url)
let app=null,loading=null
/** Loads what is behind the tools, once. Every call waits here until it is there. */
export const load=()=>loading??=(async()=>{
 await ahead(['agent/app.mjs','agent/calm.json',...['sim.js','site.js','story.js','ncap.js','studio.js','rl-env.js','rl-core.js','agent-run.js'].map(f=>'src/'+f)])
 app=await import('./app.mjs')
 if(defs.length&&JSON.stringify(app.definitions())!==JSON.stringify(defs))console.error('agent/tools.json is older than the tools. Run: node agent/server.mjs --write-tools')
 app.compare().then(n=>{if(n.files.length)console.error('This program is a copy, and '+n.files.length+' files of the project folder are newer (tools/agent-local.mjs)')}).catch(()=>{})
 return app
})()
let defs;try{defs=JSON.parse(readFileSync(own('tools.json'),'utf8'))}catch{defs=[];defs=(await load()).definitions()}
export const tools=defs.map(d=>({...d,async run(args,ctx){const t=(await load()).tools.find(t=>t.name===d.name);if(!t)throw new ToolError('This tool is gone. Start the server again.');return t.run(args,ctx)}}))
export const instructions=`TanitSim is a driving simulator: 58 NCAP scenarios with full vehicle physics, towns with traffic, reinforcement learning tasks and five robot halls, a camera converter for real videos, and an operation center for robotaxis, delivery bots and humanoid robots (operate).
Work in this order: recall what is known, find names, measure, change one thing, measure again on the same cases, confirm once on held-out cases, remember the lesson with a test.
- Answers are short text. Every result has an id; pass ids on instead of repeating data. The same call gives the same numbers, known results come at once.
- Choose with split "dev". Use split "held-out" only at the end. Compare with "against": it pairs the cases and gives a 95 % range; a difference whose range includes 0 is not proven.
- A stack that brakes always is not good: harmless twins count false alarms, the score is safety x calm.
- Long work becomes a job: go on with something else, then job {"do":"wait"}.
- To see why something failed use inspect with the case name before you change numbers.
Guides: find {"what":"guides"}.`
const info={name:'tanitsim',title:'TanitSim',version:JSON.parse(readFileSync(own('../package.json'),'utf8')).version}
const resources={
 templates:[{uriTemplate:'tanitsim://guide/{name}',name:'guide',title:'Guide',mimeType:'text/markdown'},{uriTemplate:'tanitsim://record/{id}',name:'record',title:'A stored result as JSON',mimeType:'application/json'}],
 list:async()=>[{uri:'tanitsim://lessons',name:'lessons',title:'Lessons of earlier sessions',mimeType:'text/plain'},...(await load()).guides().map(g=>({uri:'tanitsim://guide/'+g.name,name:g.name,title:g.title,description:g.about,mimeType:'text/markdown'}))],
 async read(uri){
  const {all,get,guides,line}=await load()
  if(uri==='tanitsim://lessons')return {uri,mimeType:'text/plain',text:all().map(line).join('\n')||'No lessons yet.'}
  const g=/^tanitsim:\/\/guide\/([a-z-]+)$/.exec(uri);if(g){const it=guides().find(x=>x.name===g[1]);return it?{uri,mimeType:'text/markdown',text:it.text}:null}
  const r=/^tanitsim:\/\/record\/([a-z0-9-]+)$/.exec(uri),it=r&&get(r[1]);return it?{uri,mimeType:'application/json',text:JSON.stringify(it)}:null
 }
}
const arg=(name,description,required=true)=>({name,description,required})
const prompts=[
 {name:'improve-stack',title:'Improve a driving stack',description:'Find the weak points of a stack, improve it and prove it',arguments:[arg('stack','The stack, e.g. aeb+elk or a code- id'),arg('goal','What must get better',false)],text:a=>'Improve the driving stack "'+a.stack+'" in TanitSim'+(a.goal?' with this goal: '+a.goal:'')+'. Read the guide "improve" (find {"what":"guides","query":"improve"}) and follow it. End with a paired comparison on the held-out cases and one lesson with a test.'},
 {name:'train-policy',title:'Train a policy',description:'Train a network, judge it against the built-in pilot and keep what was learned',arguments:[arg('task','lane_keep, ebrake, race, hall:look ...')],text:a=>'Train a network for "'+a.task+'" in TanitSim. Read the guide "train" and follow it. Judge the result with evaluate against the built-in pilot or the shipped network, and remember one lesson.'},
 {name:'convert-drive',title:'Convert a real drive',description:'Turn a real video into the picture of an automotive imager',arguments:[arg('file','Path of the video'),arg('imager','Target imager',false)],text:a=>'Convert the video '+a.file+' to '+(a.imager??'the imager that suits it best')+' in TanitSim. Read the guide "convert" first. Predict before you convert, convert two seconds as a trial, then the whole video. Keep the file on this computer.'}
]
export const listeners=new Set()
export const server=createServer({info,instructions,tools,resources,prompts,jobs:{asTask:async id=>(await load()).jobs.asTask(id),stop:async id=>(await load()).jobs.stop(id)},onCall:c=>{app?.warm();app?.noteCall(c);for(const f of listeners)f(c)}})
const quiet=()=>{app?.jobs.shutdown();app?.shut()}
export async function end(){quiet();if(!app)return;const {close}=await import('./page.mjs');await Promise.race([close(),new Promise(r=>setTimeout(r,1500))])}
if(process.argv[1]?.replace(/\\/g,'/').endsWith('agent/server.mjs')){
 const http=process.argv.indexOf('--http'),failed=e=>{console.error(e);process.exit(1)}
 if(!process.allowedNodeEnvironmentFlags.has('--allow-net'))console.error('Note: Node '+process.version+' cannot keep controllers of agents away from the network. Newer versions can (tested with Node 26).')
 process.on('unhandledRejection',e=>console.error('unhandled',e))
 // Not awaited: web.mjs needs this module finished.
 if(process.argv.includes('--write-tools'))load().then(a=>{writeFileSync(own('tools.json'),JSON.stringify(a.definitions(),null,1)+'\n');console.error('agent/tools.json: '+a.tools.length+' tools');process.exit(0)}).catch(failed)
 else if(http>0)load().then(()=>import('./web.mjs')).then(w=>w.serveAgent(+(process.argv[http+1]??4180)||4180)).catch(failed)
 else{
  serveStdio(server,{onEnd:()=>{quiet();setTimeout(()=>process.exit(0),200)}})
  setImmediate(()=>load().then(a=>a.version()).catch(e=>console.error('The tools could not be loaded',e)))      // a call reports the same fault
 }
 for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>end().finally(()=>process.exit(0)))
}
