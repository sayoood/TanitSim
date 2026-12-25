// TaniWorld writes flat, single-disk ZIPs with stored entries. Check the
// directory, local offsets and CRCs before trusting any direct Blob slices.
const text=new TextDecoder('utf-8',{fatal:true})
const table=Uint32Array.from({length:256},(_,i)=>{
 for(let bit=0;bit<8;bit++)i=i&1?(i>>>1)^0xedb88320:i>>>1
 return i
})
export function crc32(data){
 let crc=0xffffffff
 for(let i=0;i<data.length;i++)crc=table[(crc^data[i])&255]^(crc>>>8)
 return (crc^0xffffffff)>>>0
}
export async function inspectZip(blob){
 if(!blob||blob.size>280*1048576||blob.size<22)throw Error('Archive too large or incomplete')
 const bytes=new Uint8Array(await blob.arrayBuffer())
 const v=new DataView(bytes.buffer),u=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true)
 const end=bytes.length-22
 const bad=()=>{throw Error('Expected an intact TaniWorld ZIP')}
 if(d(end)!==0x06054b50||d(end+4)||u(end+8)!==u(end+10)||u(end+20))bad()
 const count=u(end+10),directory=d(end+16),entries=Object.create(null)
 if(!count||directory+d(end+12)!==end)bad()
 let cursor=directory,local=0
 for(let i=0;i<count;i++){
  if(cursor+46>end||d(cursor)!==0x02014b50||d(cursor+42)!==local||local+30>directory||d(local)!==0x04034b50)bad()
  const n=u(cursor+28),size=d(cursor+24),checksum=d(cursor+16)
  if(n>128||u(cursor+8)||u(cursor+10)||u(local+6)||u(local+8)||d(cursor+20)!==size||u(local+26)!==n||
   d(local+14)!==checksum||d(local+18)!==size||d(local+22)!==size)bad()
  const name=text.decode(bytes.subarray(cursor+46,cursor+46+n)),start=local+30+n+u(local+28)
  if(name!==text.decode(bytes.subarray(local+30,local+30+n))||entries[name]||start+size>directory)bad()
  if(name!=='manifest.json'&&!/^cameras\/[a-zA-Z0-9_]+\/[0-9]+\.jpg$/.test(name)&&!/^lidar\/[a-zA-Z0-9_]+\/[0-9]+\.pcd$/.test(name)&&!/^surround\/[a-zA-Z0-9_]+\/[a-zA-Z0-9_]+\/[0-9]+\.jpg$/.test(name)&&! /^(depth|instance)\/[a-zA-Z0-9_]+\/[0-9]+\.png$/.test(name))bad()
  const data=bytes.subarray(start,start+size)
  if(crc32(data)!==checksum)throw Error('CRC mismatch in '+name)
  entries[name]=data
  local=start+size
  cursor+=46+n+u(cursor+30)+u(cursor+32)
 }
 if(cursor!==end||local!==directory||!entries['manifest.json'])bad()
 const manifest=entries['manifest.json']
 const meta=JSON.parse(text.decode(manifest))
 return {meta,files:entries}
}

// Identify the UTF-8 byte range of each top-level frame object. Never
// convert JS character offsets to byte offsets. Quoted braces are data.
export function frameOffsets(bytes,count){
 let depth=0,frames=false,quote=false,start=-1,from=0
 const ranges=[]
 for(let i=0;i<bytes.length;i++){
  const c=bytes[i]
  if(quote){
   if(c===92){i++;continue}
   if(c===34){
    quote=false
    if(!frames&&depth===1&&i-from===6&&bytes[from]===102&&text.decode(bytes.subarray(from,i))==='frames'){
     let p=i+1
     while(bytes[p]<=32)p++
     if(bytes[p++]!==58)continue
     while(bytes[p]<=32)p++
     if(bytes[p]===91){frames=true;depth++;i=p}
    }
   }
   continue
  }
  if(c===34){from=i+1;quote=true;continue}
  if(c===123||c===91){
   if(frames&&depth===2&&c===123)start=i
   depth++
  }else if(c===125||c===93){
   depth--
   if(frames&&depth===2&&c===125){
    if(start<0||i-start>4*1048576)throw Error('Frame size unsupported')
    ranges.push([bytes.byteOffset+start,bytes.byteOffset+i+1]);start=-1
   }
   if(frames&&depth===1)break
  }
 }
 if(ranges.length!==count)throw Error('Missing frame index')
 return ranges
}

