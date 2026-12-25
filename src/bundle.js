// Session exports consist of standard uncompressed TAR entries. The browser
// can concatenate and slice the original ZIP Blobs without a 4 GiB JS buffer.
const decode=new TextDecoder(),encode=new TextEncoder()
const step=512
const octal=(num,width)=>num.toString(8).padStart(width-1,'0')+'\0'
function checksum(data){
 let n=0
 for(let i=0;i<step;i++)n+=i>=148&&i<156?32:data[i]
 return n
}
export function bundle(parts){
 if(!parts.length)throw Error('No parts')
 const blocks=[]
 for(const {blob,part,id} of parts){
  if(!Number.isSafeInteger(part)||part<1||part>999999||!blob.size||blob.size>280*1048576)throw Error('Invalid part')
  const h=new Uint8Array(step),write=(i,s)=>h.set(encode.encode(s),i)
  write(0,'part-'+String(part).padStart(6,'0')+'.zip')
  write(100,octal(420,8));write(108,octal(0,8));write(116,octal(0,8))
  write(124,octal(blob.size,12));write(136,octal(Math.floor(id/1000),12))
  write(156,'0');write(257,'ustar\0'+'00');write(148,octal(checksum(h),7)+' ')
  blocks.push(h,blob,new Uint8Array((step-blob.size%step)%step))
 }
 blocks.push(new Uint8Array(1024))
 return new Blob(blocks,{type:'application/x-tar'})
}
export async function splitBundle(file){
 if(file.size>5*1024**3||file.size%step)throw Error('Invalid session size')
 let pos=0
 const parts=[]
 while(pos<=file.size-1024){
  const h=new Uint8Array(await file.slice(pos,pos+step).arrayBuffer())
  if(h.every(v=>v===0)){
   const tail=new Uint8Array(await file.slice(pos+step,pos+1024).arrayBuffer())
   if(tail.every(v=>v===0)&&parts.length&&pos+1024===file.size)return parts
   break
  }
  const field=(i,n)=>decode.decode(h.subarray(i,i+n)).split('\0')[0].trim()
  const size=Number('0o'+field(124,12))
  if(field(257,6)!=='ustar'||field(156,1)!=='0'||!/^[p]art-[0-9]{6}\.zip$/.test(field(0,100))||
     checksum(h)!==Number('0o'+field(148,8))||!(size>0&&size<=280*1048576)||parts.length>=4096)throw Error('Invalid TaniWorld TAR')
  pos+=step
  parts.push(file.slice(pos,pos+size,'application/zip'))
  pos+=Math.ceil(size/step)*step
 }
 throw Error('Incomplete TaniWorld TAR')
}
export function exportGroup(parts){
 const blob=bundle(parts),a=document.createElement('a')
 a.href=URL.createObjectURL(blob)
 a.download='TaniWorld-'+parts[0].session+'.tar'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),120000)
}
export function groupRuns(runs){
 const groups=new Map()
 for(const run of runs){
  const key=run.session?'s'+run.session:'r'+run.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(run)
 }
 return Array.from(groups.values(),list=>list.sort((a,b)=>a.part-b.part)).sort((a,b)=>b[0].id-a[0].id)
}

