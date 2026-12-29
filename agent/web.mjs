// The server with a page: POST /mcp for agents, agent.html for people, and the whole simulator beside it. Only on this computer.
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {serve} from '../server.mjs'
import {local,serveHttp} from './mcp.mjs'
import {home,repo,version} from './home.mjs'
// Until server.mjs knows the page.
const own={'/agent.html':'text/html'}
/** The server of the program with more addresses in front. extra(req,res) answers true when it took the request. */
export async function host(port,extra){
 const server=serve(port);await once(server,'listening');const [base]=server.listeners('request');server.removeAllListeners('request')
 server.on('request',async(q,s)=>{
  try{
   if(!local('http://'+q.headers.host)){s.writeHead(403);return s.end()}
   if(await extra?.(q,s))return
   if(q.method!=='GET'){s.writeHead(405);return s.end()}
   const path=q.url.split('?')[0];if(own[path]){s.writeHead(200,{'Content-Type':own[path]+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});return s.end(readFileSync(join(repo,path)))}
   base(q,s)
  }catch(e){console.error(e);if(!s.headersSent)s.writeHead(500);s.end()}
 })
 return server
}
export async function serveAgent(port){
 const {server:mcp,tools,listeners}=await import('./server.mjs'),jobs=await import('./jobs.mjs'),store=await import('./store.mjs'),{all}=await import('./lessons.mjs'),{recording}=await import('./tools/library.mjs'),{again}=await import('./suite.mjs'),{caseName}=await import('./cases.mjs')
 const watchers=new Set(),send=(s,o)=>s.write('data: '+JSON.stringify(o)+'\n\n');listeners.add(c=>{for(const s of watchers)send(s,{call:{at:new Date().toISOString(),...c}})})
 const job=j=>({id:j.id,title:j.title,state:j.state,progress:j.progress,at:j.created,created:j.created,error:j.error,training:/^train-/.test(j.id)}),json=(s,o,code=200)=>{s.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});s.end(JSON.stringify(o))}
 const state=()=>({home,version:version(),tools:tools.map(t=>({name:t.name,title:t.title,description:t.description})),calls:store.recentCalls(60),jobs:jobs.list(8).map(job),lessons:all().map(({id,text,scope,state,checks,evidence,at,test,version:v})=>({id,text,scope,state,checks,evidence,at,test,old:v!==version()})),records:store.recordCount()})
 let last='';const tick=setInterval(()=>{if(!watchers.size)return;const now=JSON.stringify(jobs.running().map(job));if(now!==last){last=now;for(const s of watchers)send(s,{jobs:jobs.list(8).map(job)})}},1000);tick.unref()
 const server=await host(port,async(q,s)=>{
  const u=new URL(q.url,'http://127.0.0.1')
  if(u.pathname==='/mcp'){await serveHttp(mcp,q,s);return true}
  if(!u.pathname.startsWith('/agent/'))return false
  if(q.headers.origin!==undefined&&!local(q.headers.origin)||q.method!=='GET'){s.writeHead(403);s.end();return true}
  if(u.pathname==='/agent/state')json(s,state())
  else if(u.pathname==='/agent/events'){s.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});s.write(': hello\n\n');watchers.add(s);s.on('close',()=>watchers.delete(s))}
  else if(u.pathname==='/agent/training'){const t=jobs.readTraining(u.searchParams.get('id')??'');json(s,t?{id:t.id,title:t.job.title,hall:t.job.recipe.hall??null,state:t.state,rows:t.rows}:null)}
  else if(u.pathname==='/agent/record')json(s,store.get(u.searchParams.get('id')??''))
  // The single cases of a suite. Those of held-out suites stay closed, here as well.
  else if(u.pathname==='/agent/suite'){const r=store.get(u.searchParams.get('id')??'');if(r?.kind!=='suite'||r.recipe.split==='held-out')json(s,{error:'No open suite of this name'},400);else{const x=await again(r,{});json(s,{stack:x.stack,cases:[...x.sel.danger,...x.sel.calm].map((c,i)=>({name:caseName(c),id:c.id??'own',twin:!!c.twin,points:x.rows[i].points,hit:x.rows[i].hit??null,alarm:x.rows[i].alarm??false}))})}}
  else if(u.pathname==='/agent/run'){try{const stack=u.searchParams.get('stack'),r=await recording(u.searchParams.get('id')??'',stack?JSON.parse(stack):undefined,{});const {row,track,...rest}=r;json(s,{...rest,row:row&&{points:row.points,colour:row.colour,hit:row.hit,t:row.t,ttc:row.ttc,gap:row.gap,brake:row.brake,alarm:row.alarm,frames:row.frames}})}catch(e){json(s,{error:e.message},400)}}
  else{s.writeHead(404);s.end()}
  return true
 })
 console.error('TanitSim for agents\n  MCP address  http://127.0.0.1:'+port+'/mcp\n  Page         http://127.0.0.1:'+port+'/agent.html\n  Data         '+home);return server
}
