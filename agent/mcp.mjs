// Model Context Protocol without packages. One function takes a message and gives the answer; stdio and HTTP only carry it.
//
// Two generations of the protocol are served side by side:
//   2026-07-28 and later   no session. Every request names its version and the abilities of the client in _meta.
//   2025-11-25 and earlier the client opens with "initialize".
// The server keeps no state per connection. What must outlive a call (runs, worlds, jobs, lessons) has an id that the caller passes back.
import {check,closest,defaults} from './schema.mjs'
export const MODERN=['2026-07-28'],LEGACY=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'],SUPPORTED=[...MODERN,...LEGACY]
const P='io.modelcontextprotocol/',TASKS=P+'tasks'
export const keys={version:P+'protocolVersion',client:P+'clientInfo',can:P+'clientCapabilities',server:P+'serverInfo',tasks:TASKS,format:'com.tanitsim/format'}
export class RpcError extends Error{constructor(code,message,data){super(message);this.code=code;this.data=data}}
// An error the model can repair by itself: it becomes a tool result with isError, not a protocol error.
export class ToolError extends Error{}
const fail=(code,message,data)=>{throw new RpcError(code,message,data)}
export function createServer({info,instructions,tools,resources,prompts,jobs,onCall}){
 const byName=new Map(tools.map(t=>[t.name,t])),forever={ttlMs:3600000,cacheScope:'public'}
 // The list is always in the same order, so that a client can keep it in its prompt cache.
 const listed=tools.map(t=>({name:t.name,title:t.title,description:t.description,inputSchema:t.input,annotations:{readOnlyHint:!!t.reads,destructiveHint:!!t.destroys,idempotentHint:!!t.repeatable,openWorldHint:!!t.outside},...(t.always?{_meta:{'anthropic/alwaysLoad':true}}:{})}))
 const capabilities=modern=>({tools:{},resources:{},prompts:{},...(modern?{extensions:{[TASKS]:{}}}:{})})
 async function call(params,ctx){
  const tool=byName.get(params?.name)
  if(!tool){const near=closest(params?.name??'',[...byName.keys()]);fail(-32602,'Unknown tool: '+params?.name+(near.length?'. Did you mean '+near[0]+'?':''))}
  const args=params.arguments??{},wrong=check(tool.input,args)
  if(wrong.length)return {content:[{type:'text',text:'Not started. '+wrong.slice(0,4).join('. ')+'.'+(tool.example?' Example: '+JSON.stringify(tool.example):'')}],isError:true}
  const t0=performance.now(),full=defaults(tool.input,args);let out
  try{out=await tool.run(full,ctx)}
  catch(e){
   if(ctx.signal?.aborted)throw e
   if(!(e instanceof ToolError))console.error('['+tool.name+']',e)
   out={text:e instanceof ToolError?e.message:'The tool failed: '+e.message+'. This is a fault of the server, not of your arguments; try another way or report it.',isError:true}
  }
  if(out.task)return out
  const text=out.text??'',content=[]
  if(text)content.push({type:'text',text})
  for(const p of out.pictures??[])content.push({type:'image',data:p.data,mimeType:p.type??'image/jpeg'})
  for(const l of out.links??[])content.push({type:'resource_link',...l})
  const result={content,...(out.isError?{isError:true}:{}),...(ctx.json&&out.data!==undefined?{structuredContent:out.data}:{})}
  await onCall?.({tool:tool.name,args,ms:Math.round(performance.now()-t0),chars:text.length,pictures:out.pictures?.length??0,error:!!out.isError,refs:out.refs??[],head:text.split('\n')[0].slice(0,200),...(/\nDifference /.test(text)?{head2:text.split('\n').find(l=>l.startsWith('Difference ')).slice(0,260)}:{}),client:ctx.client?.name})
  return result
 }
 const methods={
  'tools/list':()=>({tools:listed,...forever}),
  'tools/call':call,
  'resources/list':async()=>({resources:await resources.list(),ttlMs:2000,cacheScope:'private'}),
  'resources/templates/list':()=>({resourceTemplates:resources.templates,...forever}),
  'resources/read':async(p,ctx)=>{const got=await resources.read(String(p?.uri??''));if(!got)fail(ctx.modern?-32602:-32002,'Resource not found: '+p?.uri);return {contents:[got],ttlMs:0,cacheScope:'private'}},
  'prompts/list':()=>({prompts:prompts.map(({name,title,description,arguments:a})=>({name,title,description,arguments:a})),...forever}),
  'prompts/get':p=>{
   const it=prompts.find(x=>x.name===p?.name);if(!it)fail(-32602,'Unknown prompt: '+p?.name)
   for(const a of it.arguments??[])if(a.required&&!p.arguments?.[a.name])fail(-32602,'The prompt needs '+a.name)
   return {description:it.description,messages:[{role:'user',content:{type:'text',text:it.text(p.arguments??{})}}]}
  },
  'tasks/get':async p=>{const t=await jobs.asTask(p?.taskId);if(!t)fail(-32602,'Unknown or expired task: '+p?.taskId);return t},
  'tasks/cancel':async p=>{if(!await jobs.asTask(p?.taskId))fail(-32602,'Unknown or expired task: '+p?.taskId);await jobs.stop(p.taskId);return {}},
  'tasks/update':async p=>{if(!await jobs.asTask(p?.taskId))fail(-32602,'Unknown or expired task: '+p?.taskId);return {}}
 }
 // Answers one message. `ctx` holds what belongs to the request: {signal, notify, legacy}. Notifications give null.
 async function handle(msg,ctx={}){
  const id=msg?.id,reply=body=>({jsonrpc:'2.0',...(id!==undefined?{id}:{}),...body})
  if(!msg||typeof msg!=='object'||Array.isArray(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string'||id!==undefined&&typeof id!=='string'&&!Number.isInteger(id))return {jsonrpc:'2.0',error:{code:-32600,message:'Expected one JSON-RPC 2.0 request with a text or integer id'}}
  if(id===undefined)return null
  try{
   const meta=msg.params?._meta??{},asked=meta[keys.version],modern=asked!==undefined||msg.method==='server/discover'
   if(modern){
    if(typeof asked!=='string')fail(-32602,'Missing '+keys.version+' in _meta')
    if(!MODERN.includes(asked))fail(-32022,'Unsupported protocol version',{supported:SUPPORTED,requested:asked})
    if(typeof meta[keys.can]!=='object'||!meta[keys.can])fail(-32602,'Missing '+keys.can+' in _meta')
   }else if(msg.method==='initialize'){
    const v=msg.params?.protocolVersion
    return reply({result:{protocolVersion:LEGACY.includes(v)?v:LEGACY[0],capabilities:capabilities(false),serverInfo:info,instructions}})
   }else if(msg.method==='ping')return reply({result:{}})
   else if(!ctx.legacy)fail(-32602,'Missing '+keys.version+' in _meta. Older clients must open with initialize. Supported: '+SUPPORTED.join(', '))
   if(msg.method==='server/discover')return reply({result:{resultType:'complete',supportedVersions:SUPPORTED,capabilities:capabilities(true),instructions,...forever,_meta:{[keys.server]:info}}})
   const run=methods[msg.method]
   if(!run||!modern&&msg.method.startsWith('tasks/'))fail(-32601,'Method not found: '+msg.method)
   // Progress belongs to the open call. After the answer, also after the answer "this is a task now", clients no longer know the token and count the message as an error.
   const token=meta.progressToken;let answered=false,out
   try{out=await run(msg.params,{...ctx,modern,client:meta[keys.client]??ctx.client,json:meta[keys.format]==='json',tasks:modern&&!!meta[keys.can]?.extensions?.[TASKS],
    progress:token===undefined||!ctx.notify?null:(done,total,message)=>answered||ctx.notify({jsonrpc:'2.0',method:'notifications/progress',params:{progressToken:token,progress:done,...(total?{total}:{}),...(message?{message}:{})}})})}finally{answered=true}
   if(ctx.signal?.aborted)return null
   if(!modern)return reply({result:out})
   const {task,...rest}=out
   return reply({result:{resultType:task?'task':'complete',...(task??rest),_meta:{...rest._meta,[keys.server]:info}}})
  }catch(e){
   if(ctx.signal?.aborted)return null
   if(!(e instanceof RpcError))console.error(e)
   return reply({error:{code:e instanceof RpcError?e.code:-32603,message:e.message,...(e.data?{data:e.data}:{})}})
  }
 }
 return {handle,tools:listed,info,instructions}
}
// ---------------------------------------------------------------- stdio: one message per line
export function serveStdio(server,{input=process.stdin,output=process.stdout,onEnd}={}){
 const open=new Map(),write=m=>{if(m)output.write(JSON.stringify(m)+'\n')};let rest='',legacy=false,client
 input.setEncoding('utf8')
 input.on('data',async piece=>{
  rest+=piece;const lines=rest.split('\n');rest=lines.pop()
  for(const line of lines){
   if(!line.trim())continue
   let msg;try{msg=JSON.parse(line)}catch{write({jsonrpc:'2.0',error:{code:-32700,message:'Parse error: one JSON message per line'}});continue}
   if(msg.method==='initialize'){legacy=true;client=msg.params?.clientInfo}
   if(msg.method==='notifications/cancelled'){open.get(msg.params?.requestId)?.abort();continue}
   const stop=new AbortController();if(msg.id!==undefined)open.set(msg.id,stop)
   server.handle(msg,{signal:stop.signal,notify:write,legacy,client}).then(a=>{open.delete(msg.id);if(!stop.signal.aborted)write(a)})
  }
 })
 input.on('end',()=>onEnd?.())
}
// ---------------------------------------------------------------- HTTP on one address, POST only
const plain=v=>{const m=/^=\?base64\?(.*)\?=$/.exec(v??'');return m?Buffer.from(m[1],'base64').toString('utf8'):v}
export const local=o=>{try{return ['127.0.0.1','localhost','[::1]'].includes(new URL(o).hostname)}catch{return false}}
export async function serveHttp(server,req,res){
 const send=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(body?JSON.stringify(body):undefined)}
 const error=(http,code,message,id,data)=>send(http,{jsonrpc:'2.0',...(id!==undefined?{id}:{}),error:{code,message,...(data?{data}:{})}})
 // Another web page must not reach this server through the browser of the user.
 if(req.headers.origin!==undefined&&!local(req.headers.origin)||!local('http://'+req.headers.host))return error(403,-32600,'Only pages and programs of this computer may connect')
 if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});return res.end()}
 let text='';for await(const part of req){text+=part;if(text.length>4e6)return error(413,-32600,'The request is larger than 4 MB')}
 let msg;try{msg=JSON.parse(text)}catch{return error(400,-32700,'Parse error')}
 const id=msg?.id,asked=msg?.params?._meta?.[keys.version],header=req.headers['mcp-protocol-version'],modern=asked!==undefined||msg?.method==='server/discover'||MODERN.includes(header)
 if(modern){
  const name=msg.params?.name??msg.params?.uri,needs=['tools/call','resources/read','prompts/get'].includes(msg.method)
  for(const [label,got,want] of [['MCP-Protocol-Version',header,asked],['Mcp-Method',req.headers['mcp-method'],msg.method],...(needs?[['Mcp-Name',plain(req.headers['mcp-name']),name]]:[])])
   if(got!==want)return error(400,-32020,'Header mismatch: '+label+' is '+JSON.stringify(got??null)+', the body says '+JSON.stringify(want??null),id)
 }else if(header!==undefined&&!LEGACY.includes(header))return error(400,-32022,'Unsupported protocol version',id,{supported:SUPPORTED,requested:header})
 const stop=new AbortController();res.on('close',()=>{if(!res.writableEnded)stop.abort()})
 let stream=false
 const notify=m=>{if(!stream){stream=true;res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Accel-Buffering':'no'})}res.write('event: message\ndata: '+JSON.stringify(m)+'\n\n')}
 const answer=await server.handle(msg,{signal:stop.signal,notify,legacy:!modern})
 if(stop.signal.aborted)return
 if(!answer){res.writeHead(202);return res.end()}
 if(stream){notify(answer);return res.end()}
 const code=answer.error?.code
 send(modern&&code===-32601?404:modern&&[-32602,-32022,-32021,-32600].includes(code)&&!answer.result?400:200,answer)
}
