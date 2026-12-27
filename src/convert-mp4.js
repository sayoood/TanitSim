// Camera converter: reads and writes MP4 / MOV files without any library. The file stays on the computer; only the parts that are needed are read.
// read: list of all pictures with their exact time, colour marks (matrix, curve, range), rotation, maker's notes. write: one H.264 / HEVC / AV1 track.
const text=(v,o,n)=>String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+o,n))
const bytes=async(file,a,b)=>new DataView(await file.slice(a,b).arrayBuffer())
// boxes inside v between a and b: [{type, at (first byte of the content), end}]
export function boxes(v,a=0,b=v.byteLength){const out=[];while(a+8<=b){let n=v.getUint32(a),h=8;const type=text(v,a+4,4);if(n===1){n=Number(v.getBigUint64(a+8));h=16}else if(n===0)n=b-a;if(n<h||a+n>b)break;out.push({type,at:a+h,end:a+n});a+=n}return out}
const find=(v,box,path)=>path.split('/').reduce((b,t)=>b&&boxes(v,b.at,b.end).find(x=>x.type===t),box)
const hex=(n,k=2)=>n.toString(16).toUpperCase().padStart(k,'0')
const PRIM={1:'bt709',5:'bt470bg',6:'smpte170m',9:'bt2020',12:'smpte432'},TRC={1:'bt709',6:'smpte170m',13:'iec61966-2-1',14:'bt2020-10',16:'pq',18:'hlg'},MAT={0:'rgb',1:'bt709',5:'bt470bg',6:'smpte170m',9:'bt2020-ncl'}
// the name of the coding as WebCodecs wants it, from the box in the sample description
function coding(v,e){
 const kids=boxes(v,e.at+78,e.end),get=t=>kids.find(k=>k.type===t),raw=k=>new Uint8Array(v.buffer.slice(v.byteOffset+k.at,v.byteOffset+k.end));let k
 if((k=get('avcC')))return {codec:`avc1.${hex(v.getUint8(k.at+1))}${hex(v.getUint8(k.at+2))}${hex(v.getUint8(k.at+3))}`,description:raw(k),kids}
 if((k=get('hvcC'))){const p=v.getUint8(k.at+1),compat=v.getUint32(k.at+2);let c=0;for(let i=0;i<32;i++)if(compat&(1<<i))c|=1<<(31-i);const cons=[];for(let i=0;i<6;i++)cons.push(v.getUint8(k.at+6+i));while(cons.length&&!cons.at(-1))cons.pop();return {codec:`${e.type==='hev1'?'hev1':'hvc1'}.${['','A','B','C'][p>>6]}${p&31}.${(c>>>0).toString(16).toUpperCase()}.${p&32?'H':'L'}${v.getUint8(k.at+12)}${cons.map(x=>'.'+x.toString(16).toUpperCase()).join('')}`,description:raw(k),kids}}
 if((k=get('av1C'))){const a=v.getUint8(k.at+1),b=v.getUint8(k.at+2),ten=b&64?b&32?12:10:8;return {codec:`av01.${a>>5}.${String(a&31).padStart(2,'0')}${b&128?'H':'M'}.${String(ten).padStart(2,'0')}`,kids}}
 if((k=get('vpcC'))){const p=v.getUint8(k.at+4),l=v.getUint8(k.at+5),d=v.getUint8(k.at+6)>>4;return {codec:`vp09.${String(p).padStart(2,'0')}.${l}.${String(d).padStart(2,'0')}`,kids}}
 return null
}
export async function readMp4(file){
 let at=0,moov=null;for(let i=0;i<400&&at+8<=file.size;i++){const h=await bytes(file,at,Math.min(file.size,at+16));let n=h.getUint32(0);const type=text(h,4,4);if(!/^[a-zA-Z0-9 ©]{4}$/.test(type))break;if(n===1&&h.byteLength>=16)n=Number(h.getBigUint64(8));else if(n===0)n=file.size-at;if(n<8)break;if(type==='moov'){moov=await bytes(file,at,at+n);break}at+=n}
 if(!moov)throw Error('No MP4 or MOV file, or its table of contents is missing.');
 const v=moov,M=boxes(v)[0],traks=boxes(v,M.at,M.end).filter(b=>b.type==='trak');if(find(v,M,'mvex'))throw Error('Fragmented MP4: played through the browser instead.')
 for(const t of traks){
  const hd=find(v,t,'mdia/hdlr');if(!hd||text(v,hd.at+8,4)!=='vide')continue;const md=find(v,t,'mdia/mdhd'),big=v.getUint8(md.at)===1,scale=v.getUint32(md.at+(big?20:12)),stbl=find(v,t,'mdia/minf/stbl'),k=Object.fromEntries(boxes(v,stbl.at,stbl.end).map(b=>[b.type,b])),entry=boxes(v,k.stsd.at+8,k.stsd.end)[0],c=coding(v,entry);if(!c)throw Error('The coding "'+entry.type+'" of this file is not known here.')
  const tk=find(v,t,'tkhd'),tb=v.getUint8(tk.at)===1?52:40,m=[0,1,3,4].map(i=>v.getInt32(tk.at+tb+i*4)/65536),rotation=(Math.round(Math.atan2(m[1],m[0])*180/Math.PI)+360)%360,W=v.getUint16(entry.at+24),H=v.getUint16(entry.at+26),colr=c.kids.find(b=>b.type==='colr');let colour={}
  if(colr&&/nclx|nclc/.test(text(v,colr.at,4)))colour={primaries:PRIM[v.getUint16(colr.at+4)],transfer:TRC[v.getUint16(colr.at+6)],matrix:MAT[v.getUint16(colr.at+8)],full:text(v,colr.at,4)==='nclx'?!!(v.getUint8(colr.at+10)&128):false}
  const u=(b,i)=>v.getUint32(b.at+4*i),n=u(k.stsz,2),same=u(k.stsz,1),size=i=>same||u(k.stsz,3+i),co=k.co64??k.stco,off=i=>k.co64?Number(v.getBigUint64(co.at+8+8*i)):u(co,2+i),chunks=u(co,1),runs=[];for(let i=0;i<u(k.stsc,1);i++)runs.push([u(k.stsc,2+3*i)-1,u(k.stsc,3+3*i)])
  const list=[];let s=0;for(let ch=0,r=0;ch<chunks&&s<n;ch++){while(r+1<runs.length&&runs[r+1][0]<=ch)r++;let o=off(ch);for(let i=0;i<runs[r][1]&&s<n;i++,s++){const z=size(s);list.push({at:o,size:z,key:!k.stss,dts:0,pts:0});o+=z}}
  let d=0,i=0;for(let e=0;e<u(k.stts,1);e++){const c_=u(k.stts,2+2*e),q=u(k.stts,3+2*e);for(let j=0;j<c_&&i<list.length;j++,i++){list[i].dts=list[i].pts=d;d+=q}}
  if(k.ctts){i=0;for(let e=0;e<u(k.ctts,1);e++){const c_=u(k.ctts,2+2*e),q=v.getInt32(k.ctts.at+4*(3+2*e));for(let j=0;j<c_&&i<list.length;j++)list[i++].pts+=q}}
  if(k.stss)for(let e=0;e<u(k.stss,1);e++){const f=list[u(k.stss,2+e)-1];if(f)f.key=true}
  const all=list.map((f,i)=>i).sort((a,b)=>list[a].pts-list[b].pts),start=(list.find(f=>f.key)??list[0]).pts,lost=all.filter(q=>list[q].pts<start).length,order=all.slice(lost),t0=list[order[0]].pts
  // a video that was cut can begin with pictures that belong to a key picture before the cut. Nobody can decode them; they get numbers below 0 and are left out
  all.forEach((q,j)=>{list[q].show=j-lost;list[q].time=(list[q].pts-t0)/scale});const span=(list[order.at(-1)].pts-t0)/scale,total=list.reduce((a,f)=>a+f.size,0),fps=span>0?(order.length-1)/span:30
  return {kind:'mp4',codec:c.codec,description:c.description,width:W,height:H,rotation,colour,fps,count:order.length,duration:span+1/fps,bitrate:total*8/(span+1/fps),samples:list,order,scale,notes:notes(v,M),read:async i=>new Uint8Array(await file.slice(list[i].at,list[i].at+list[i].size).arrayBuffer())}
 }
 throw Error('There is no video track in this file.')
}
// names of maker and model, as phones write them. Position and names of people are not read
function notes(v,M){const o={},all=[];const walk=(b,d)=>{for(const x of boxes(v,b.at,b.end)){all.push(x);if(d<3&&/^(udta|ilst|moov)$/.test(x.type))walk(x,d+1);if(x.type==='meta'){const full=text(v,x.at+4,4)==='hdlr'||text(v,x.at+4,4)==='keys';walk({at:x.at+(full?0:4),end:x.end},d+1)}}};walk(M,0)
 for(const [t,k] of [['©mak','make'],['©mod','model']]){const b=all.find(x=>x.type.charCodeAt(0)===0xa9&&x.type.slice(1)===t.slice(1));if(b){const n=v.getUint16(b.at);if(n&&b.at+4+n<=b.end)o[k]=text(v,b.at+4,n)}}
 const keys=all.find(x=>x.type==='keys');if(keys){const names=[];let a=keys.at+8;while(a+8<=keys.end){const n=v.getUint32(a);if(n<8)break;names.push(text(v,a+8,n-8));a+=n}const list=all.find(x=>x.type==='ilst');if(list){let a=list.at;while(a+24<=list.end){const n=v.getUint32(a),i=v.getUint32(a+4)-1,name=names[i]??'';if(n<24)break;if(/\.(make|model|camera\.lens_model|focal_length\.35mm_equivalent)$/i.test(name))o[name.split('.').at(-1)==='35mm_equivalent'?'focal35':name.split('.').at(-1)]=text(v,a+24,Math.min(60,n-24)).replace(/[^\x20-\x7e]/g,'');a+=n}}}
 return o}

// ---------------------------------------------------------------- writing
const cat=list=>{const n=list.reduce((a,b)=>a+b.length,0),o=new Uint8Array(n);let p=0;for(const b of list){o.set(b,p);p+=b.length}return o}
const u32=(...a)=>{const o=new Uint8Array(4*a.length),d=new DataView(o.buffer);a.forEach((x,i)=>d.setUint32(4*i,x>>>0));return o},u16=(...a)=>{const o=new Uint8Array(2*a.length),d=new DataView(o.buffer);a.forEach((x,i)=>d.setUint16(2*i,x));return o},str=s=>Uint8Array.from(s,c=>c.charCodeAt(0))
const box=(type,...c)=>{const b=cat(c);return cat([u32(b.length+8),str(type),b])}
// collects pictures and gives a Blob. parts: {data: Uint8Array, key, duration (in 1/scale s)}
export function writer({width,height,fps,scale=90000}){
 const parts=[],list=[];let config=null,codec='avc1',size=0;const step=Math.round(scale/fps)
 return {
  add(chunk,meta){if(meta?.decoderConfig?.description&&!config){const d=meta.decoderConfig.description;config=new Uint8Array(ArrayBuffer.isView(d)?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d.slice(0));codec=meta.decoderConfig.codec.slice(0,4)}const b=new Uint8Array(chunk.byteLength);chunk.copyTo(b);parts.push(b);list.push({size:b.length,key:chunk.type==='key'});size+=b.length},
  get size(){return size},get count(){return list.length},
  finish(){
   const n=list.length,T=n*step,ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2'+(codec==='avc1'?'avc1':'iso6')+'mp41')),large=size+16>4e9,head=large?cat([u32(1),str('mdat'),u32(Math.floor((size+16)/2**32),(size+16)%2**32)]):cat([u32(size+8),str('mdat')]),first=ftyp.length+head.length,unit=u32(65536,0,0,0,65536,0,0,0,0x40000000)
   const entry=box(codec,u32(0),u16(0,1),u32(0,0,0,0),u16(width,height),u32(0x480000,0x480000,0),u16(1),new Uint8Array(32),u16(24,0xffff),box(codec==='avc1'?'avcC':codec==='av01'?'av1C':'hvcC',config??new Uint8Array(0)),box('colr',str('nclx'),u16(1,13,1),Uint8Array.of(0))),keys=list.flatMap((f,i)=>f.key?[i+1]:[]),offsets=[];
   // one block of pictures per second; its place in the file
   const per=Math.max(1,Math.round(fps));let p=first;for(let i=0;i<n;i++){if(i%per===0)offsets.push(p);p+=list[i].size}const rest=n%per,stsc=rest&&n>per?[[1,per,1],[offsets.length,rest,1]]:[[1,Math.min(per,n),1]]
   const wide=p>4e9,stbl=box('stbl',box('stsd',u32(0,1),entry),box('stts',u32(0,1,n,step)),box('stss',u32(0,keys.length,...keys)),box('stsc',u32(0,stsc.length,...stsc.flat())),box('stsz',u32(0,0,n),u32(...list.map(f=>f.size))),wide?box('co64',u32(0,offsets.length,...offsets.flatMap(o=>[Math.floor(o/2**32),o%2**32]))):box('stco',u32(0,offsets.length,...offsets)))
   const moov=box('moov',box('mvhd',u32(0,0,0,scale,T,65536),u16(256,0),u32(0,0),unit,u32(0,0,0,0,0,0,2)),box('trak',box('tkhd',u32(3,0,0,1,0,T,0,0),u16(0,0,0,0),unit,u32(width*65536,height*65536)),box('mdia',box('mdhd',u32(0,0,0,scale,T),u16(0x55c4,0)),box('hdlr',u32(0,0),str('vide'),u32(0,0,0),str('Video\0')),box('minf',box('vmhd',u32(1),u16(0,0,0,0)),box('dinf',box('dref',u32(0,1),box('url ',u32(1)))),stbl))))
   return new Blob([ftyp,head,...parts,moov],{type:'video/mp4'})
  }
 }
}
