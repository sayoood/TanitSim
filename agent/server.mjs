// TanitSim for AI agents: a server of the Model Context Protocol, without packages.
//   node agent/server.mjs                 over stdin and stdout, as Claude Code and other clients start it (.mcp.json)
//   node agent/server.mjs --http [port]   over HTTP on this computer: POST http://127.0.0.1:4180/mcp, with the page http://127.0.0.1:4180/agent.html
// On stdout there is nothing but messages; everything else goes to stderr.
console.log=console.error;console.info=console.error
import {createServer,serveStdio} from './mcp.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {repo,version} from './home.mjs'
import {get,noteCall} from './store.mjs'
import {all,line} from './lessons.mjs'
import * as jobs from './jobs.mjs'
import {shut,warm} from './pool.mjs'
import driving from './tools/driving.mjs'
import learning from './tools/learning.mjs'
import library,{guides} from './tools/library.mjs'
import media from './tools/media.mjs'
import memory from './tools/memory.mjs'
const [findIt,inspect,save,give]=library,[test,search,tune,drive,world]=driving,[train,evaluate,job]=learning,[look,convert]=media,[recall,remember]=memory
export const tools=[findIt,recall,test,search,tune,inspect,drive,world,train,evaluate,job,save,give,convert,look,remember]
export const instructions=`TanitSim is a driving simulator: 58 NCAP scenarios with full vehicle physics, towns with traffic, reinforcement learning tasks and five robot halls, and a camera converter for real videos.
Work in this order: recall what is known, find names, measure, change one thing, measure again on the same cases, confirm once on held-out cases, remember the lesson with a test.
- Answers are short text. Every result has an id; pass ids on instead of repeating data. The same call gives the same numbers, known results come at once.
- Choose with split "dev". Use split "held-out" only at the end. Compare with "against": it pairs the cases and gives a 95 % range; a difference whose range includes 0 is not proven.
- A stack that brakes always is not good: harmless twins count false alarms, the score is safety x calm.
- Long work becomes a job: go on with something else, then job {"do":"wait"}.
- To see why something failed use inspect with the case name before you change numbers.
Guides: find {"what":"guides"}.`
const info={name:'tanitsim',title:'TanitSim',version:JSON.parse(readFileSync(join(repo,'package.json'),'utf8')).version}
const resources={
 templates:[{uriTemplate:'tanitsim://guide/{name}',name:'guide',title:'Guide',mimeType:'text/markdown'},{uriTemplate:'tanitsim://record/{id}',name:'record',title:'A stored result as JSON',mimeType:'application/json'}],
 list:()=>[{uri:'tanitsim://lessons',name:'lessons',title:'Lessons of earlier sessions',mimeType:'text/plain'},...guides().map(g=>({uri:'tanitsim://guide/'+g.name,name:g.name,title:g.title,description:g.about,mimeType:'text/markdown'}))],
 read(uri){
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
export const server=createServer({info,instructions,tools,resources,prompts,jobs,onCall:c=>{warm();noteCall(c);for(const f of listeners)f(c)}})
export async function end(){jobs.shutdown();shut();const {close}=await import('./page.mjs');await Promise.race([close(),new Promise(r=>setTimeout(r,1500))])}
if(process.argv[1]?.replace(/\\/g,'/').endsWith('agent/server.mjs')){
 const http=process.argv.indexOf('--http')
 if(!process.allowedNodeEnvironmentFlags.has('--allow-net'))console.error('Note: Node '+process.version+' cannot keep controllers of agents away from the network. Newer versions can (tested with Node 26).')
 process.on('unhandledRejection',e=>console.error('unhandled',e))
 if(http>0)import('./web.mjs').then(w=>w.serveAgent(+(process.argv[http+1]??4180)||4180)).catch(e=>{console.error(e.message);process.exit(1)})      // not awaited: web.mjs needs this module finished
 else serveStdio(server,{onEnd:()=>{shut();jobs.shutdown();setTimeout(()=>process.exit(0),200)}})
 for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>end().finally(()=>process.exit(0)))
 version()
}
