// The memory on disk: one file of lines that only grows. Every run is kept as a recipe and its result; nothing is
// rewritten, a newer line with the same id takes the place of the older one. Several servers may use the same folder.
import {appendFileSync,closeSync,existsSync,fstatSync,openSync,readSync} from 'node:fs'
import {join} from 'node:path'
import {EventEmitter} from 'node:events'
import {fingerprint,folder,home} from './home.mjs'
import {closest} from './schema.mjs'
class Lines extends EventEmitter{
 constructor(name){super();this.file=join(home,name);this.at=0;this.rest=Buffer.alloc(0)}
 // Reads what was added since the last look, also by another process.
 read(){
  if(!existsSync(this.file))return
  let f;try{f=openSync(this.file,'r')}catch(e){if(e.code==='ENOENT')return;throw e}      // new in a cloud drive: listed, but not readable yet
  try{
   const size=fstatSync(f).size;if(size<=this.at)return
   const b=Buffer.alloc(size-this.at);let n=0;while(n<b.length){const k=readSync(f,b,n,b.length-n,this.at+n);if(!k)break;n+=k}
   this.at+=n;let all=Buffer.concat([this.rest,b.subarray(0,n)]),i
   while((i=all.indexOf(10))>=0){const line=all.subarray(0,i).toString('utf8');all=all.subarray(i+1);if(line.trim())try{this.emit('line',JSON.parse(line))}catch{/* a line that was cut off by a crash */}}
   this.rest=all
  }finally{closeSync(f)}
 }
 add(row){folder();this.read();appendFileSync(this.file,JSON.stringify(row)+'\n');this.read();return row}
}
const byId=new Map(),order=[],calls=[],records=new Lines('records.jsonl'),callLog=new Lines('calls.jsonl')
records.on('line',r=>{if(!byId.has(r.id))order.push(r.id);byId.set(r.id,r)})
callLog.on('line',c=>{calls.push(c);if(calls.length>5000)calls.shift()})
/** Store a record {kind, ...}. The id comes from the recipe when there is one, so the same work has the same name. */
export function put(kind,record,id=null){
 id??=record.recipe?kind+'-'+fingerprint({kind,...record.recipe}):kind+'-'+fingerprint({kind,t:Date.now(),r:Math.random()})
 return records.add({id,kind,at:new Date().toISOString(),...record})
}
export function get(id){records.read();return byId.get(id)??null}
export function find({kind=null,query='',limit=20,test=null}={}){
 records.read()
 const words=String(query).toLowerCase().split(/\s+/).filter(Boolean),out=[]
 for(let i=order.length-1;i>=0&&out.length<limit;i--){
  const r=byId.get(order[i]);if(kind&&r.kind!==kind||test&&!test(r))continue
  if(words.length){const text=(r.id+' '+(r.head??'')+' '+JSON.stringify(r.recipe??{})+' '+(r.note??'')).toLowerCase();if(!words.every(w=>text.includes(w)))continue}
  out.push(r)
 }
 return out
}
export function near(id){records.read();return closest(id,order.slice(-400))}
export const noteCall=c=>callLog.add({at:new Date().toISOString(),...c})
export const recentCalls=(n=100)=>{callLog.read();return calls.slice(-n)}
export const recordCount=()=>{records.read();return order.length}
