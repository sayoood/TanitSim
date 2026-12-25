// Minimal MCAP writer and reader (https://mcap.dev/spec). Uncompressed chunks, message indexes, chunk indexes, statistics, summary.
// Pure, no DOM. The writer hands finished byte blocks to sink(Uint8Array): fs.writeSync in Node, a Blob list in the browser.
const MAGIC=Uint8Array.of(0x89,0x4d,0x43,0x41,0x50,0x30,0x0d,0x0a)
const enc=new TextEncoder(),dec=new TextDecoder()
class Buf{
 constructor(n=1024){this.b=new Uint8Array(n);this.v=new DataView(this.b.buffer);this.n=0}
 need(k){if(this.n+k>this.b.length){let s=this.b.length*2;while(s<this.n+k)s*=2;const x=new Uint8Array(s);x.set(this.b.subarray(0,this.n));this.b=x;this.v=new DataView(x.buffer)}}
 u8(x){this.need(1);this.b[this.n++]=x}
 u16(x){this.need(2);this.v.setUint16(this.n,x,true);this.n+=2}
 u32(x){this.need(4);this.v.setUint32(this.n,x,true);this.n+=4}
 u64(x){this.need(8);this.v.setBigUint64(this.n,BigInt(x),true);this.n+=8}
 str(s){const e=enc.encode(s);this.u32(e.length);this.raw(e)}
 raw(a){this.need(a.length);this.b.set(a,this.n);this.n+=a.length}
 bytes(){return this.b.subarray(0,this.n)}
}
const record=(op,body)=>{const r=new Buf(body.length+9);r.u8(op);r.u64(body.length);r.raw(body);return r.bytes()}
export class McapWriter{
 constructor(sink,{profile='ros2',library='taniworld-mcap/1',chunkBytes=1<<20}={}){
  this.sink=sink;this.pos=0;this.chunkBytes=chunkBytes
  this.schemas=new Map();this.channels=new Map();this.chunks=[];this.counts=new Map()
  this.msgs=new Buf(chunkBytes+65536);this.index=new Map();this.start=null;this.end=0n;this.total=0n;this.seq=new Map();this.closed=false
  this.emit(MAGIC)
  const h=new Buf();h.str(profile);h.str(library);this.emit(record(0x01,h.bytes()))
 }
 emit(a){this.sink(a);this.pos+=a.length}
 schema(name,text,encoding='ros2msg'){
  let s=this.schemas.get(name)
  if(s)return s.id
  const id=this.schemas.size+1,b=new Buf()
  b.u16(id);b.str(name);b.str(encoding);const t=enc.encode(text);b.u32(t.length);b.raw(t)
  s={id,rec:record(0x03,b.bytes())};this.schemas.set(name,s)
  this.flush();this.emit(s.rec)
  return id
 }
 channel(topic,schemaName,text,metadata={}){
  let c=this.channels.get(topic)
  if(c)return c.id
  const sid=this.schema(schemaName,text),id=this.channels.size+1,b=new Buf()
  b.u16(id);b.u16(sid);b.str(topic);b.str('cdr')
  const m=new Buf();for(const [k,v] of Object.entries(metadata)){m.str(k);m.str(v)}
  b.u32(m.n);b.raw(m.bytes())
  c={id,rec:record(0x04,b.bytes())};this.channels.set(topic,c);this.counts.set(id,0n);this.seq.set(id,0)
  this.flush();this.emit(c.rec)
  return id
 }
 // time in integer nanoseconds (number or bigint)
 message(channelId,time,data,publish=time){
  const t=BigInt(time),b=this.msgs,off=b.n
  const seq=this.seq.get(channelId);this.seq.set(channelId,seq+1)
  b.u8(0x05);b.u64(2+4+8+8+data.length);b.u16(channelId);b.u32(seq);b.u64(t);b.u64(publish);b.raw(data)
  let list=this.index.get(channelId);if(!list)this.index.set(channelId,list=[])
  list.push([t,off])
  if(this.start===null||t<this.start)this.start=t
  if(t>this.end)this.end=t
  this.total++;this.counts.set(channelId,this.counts.get(channelId)+1n)
  if(b.n>=this.chunkBytes)this.flush()
 }
 flush(){
  const b=this.msgs
  if(!b.n)return
  const body=new Buf(b.n+64)
  body.u64(this.start);body.u64(this.end);body.u64(b.n);body.u32(0);body.str('');body.u64(b.n);body.raw(b.bytes())
  const chunkStart=this.pos
  this.emit(record(0x06,body.bytes()))
  const chunkLength=this.pos-chunkStart
  const offsets=new Map(),idxStart=this.pos
  for(const [cid,list] of this.index){
   offsets.set(cid,this.pos)
   const r=new Buf(),p=new Buf(list.length*16);for(const [t,o] of list){p.u64(t);p.u64(o)}
   r.u16(cid);r.u32(p.n);r.raw(p.bytes())
   this.emit(record(0x07,r.bytes()))
  }
  this.chunks.push({start:this.start,end:this.end,chunkStart,chunkLength,offsets,idxLength:this.pos-idxStart,size:b.n})
  this.msgs=new Buf(this.chunkBytes+65536);this.index=new Map();this.start=null;this.end=0n
 }
 close(){
  if(this.closed)return
  this.closed=true
  this.flush()
  this.emit(record(0x0f,Uint8Array.of(0,0,0,0)))
  const groups=[]
  const group=(op,items)=>{const s=this.pos;for(const r of items)this.emit(r);if(items.length)groups.push([op,s,this.pos-s])}
  const summaryStart=this.pos
  group(0x03,[...this.schemas.values()].map(s=>s.rec))
  group(0x04,[...this.channels.values()].map(c=>c.rec))
  let first=null,last=0n
  for(const c of this.chunks){if(first===null||c.start<first)first=c.start;if(c.end>last)last=c.end}
  const st=new Buf();st.u64(this.total);st.u16(this.schemas.size);st.u32(this.channels.size);st.u32(0);st.u32(0);st.u32(this.chunks.length);st.u64(first??0n);st.u64(last)
  const cm=new Buf();for(const [id,n] of this.counts){cm.u16(id);cm.u64(n)}
  st.u32(cm.n);st.raw(cm.bytes())
  group(0x0b,[record(0x0b,st.bytes())])
  group(0x08,this.chunks.map(c=>{
   const b=new Buf(),o=new Buf();for(const [id,off] of c.offsets){o.u16(id);o.u64(off)}
   b.u64(c.start);b.u64(c.end);b.u64(c.chunkStart);b.u64(c.chunkLength);b.u32(o.n);b.raw(o.bytes());b.u64(c.idxLength);b.str('');b.u64(c.size);b.u64(c.size)
   return record(0x08,b.bytes())
  }))
  const offStart=this.pos
  for(const [op,s,len] of groups){const b=new Buf();b.u8(op);b.u64(s);b.u64(len);this.emit(record(0x0e,b.bytes()))}
  const f=new Buf();f.u64(groups.length?summaryStart:0);f.u64(groups.length?offStart:0);f.u32(0)
  this.emit(record(0x02,f.bytes()))
  this.emit(MAGIC)
  return {messages:Number(this.total),bytes:this.pos,chunks:this.chunks.length}
 }
}
// ------------------------------------------------------------------------------------------ reader (tests, tools)
export function readMcap(bytes){
 const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(u.buffer,u.byteOffset,u.byteLength)
 for(let i=0;i<8;i++)if(u[i]!==MAGIC[i]||u[u.length-8+i]!==MAGIC[i])throw Error('Not an MCAP file')
 const out={header:null,schemas:new Map(),channels:new Map(),messages:[],stats:null,footer:null,chunks:0,hasSummary:false}
 const str=(p)=>{const n=v.getUint32(p,true);return [dec.decode(u.subarray(p+4,p+4+n)),p+4+n]}
 const parse=(p,end,inChunk)=>{
  while(p<end){
   const op=u[p],len=Number(v.getBigUint64(p+1,true)),b=p+9
   if(op===0x01){let q;[,q]=str(b);out.header={profile:str(b)[0],library:str(q)[0]}}
   else if(op===0x03){const id=v.getUint16(b,true);let [name,q]=str(b+2);let [encoding,q2]=str(q);const n=v.getUint32(q2,true);out.schemas.set(id,{id,name,encoding,data:dec.decode(u.subarray(q2+4,q2+4+n))})}
   else if(op===0x04){const id=v.getUint16(b,true),sid=v.getUint16(b+2,true);let [topic,q]=str(b+4);let [me,q2]=str(q);out.channels.set(id,{id,schema:sid,topic,messageEncoding:me})}
   else if(op===0x05){
    out.messages.push({channel:v.getUint16(b,true),sequence:v.getUint32(b+2,true),time:v.getBigUint64(b+6,true),publish:v.getBigUint64(b+14,true),data:u.slice(b+22,b+len)})
   }else if(op===0x06){
    out.chunks++
    const [comp,q]=str(b+28);if(comp!=='')throw Error('Compressed chunk '+comp)
    const n=Number(v.getBigUint64(q,true));parse(q+8,q+8+n,true)
   }else if(op===0x0b&&!inChunk){out.stats={messages:Number(v.getBigUint64(b,true)),schemas:v.getUint16(b+8,true),channels:v.getUint32(b+10,true),chunks:v.getUint32(b+22,true),start:v.getBigUint64(b+26,true),end:v.getBigUint64(b+34,true)};out.hasSummary=true}
   else if(op===0x02){out.footer={summaryStart:Number(v.getBigUint64(b,true)),summaryOffsetStart:Number(v.getBigUint64(b+8,true))}}
   p=b+len
  }
 }
 parse(8,u.length-8,false)
 return out
}
