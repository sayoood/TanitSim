// Capture transport only. Keep planner precision, resolution and cadence separate.
export const canEncodeJPEG=typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&
 typeof OffscreenCanvas.prototype.transferToImageBitmap==='function'&&
 typeof OffscreenCanvas.prototype.convertToBlob==='function'
export const canParallelJPEG=canEncodeJPEG&&typeof Uint8Array.prototype.toBase64==='function'
export function jpegOptions(el,choice){
 el.add(new Option('Standard','serial'))
 const parallel=new Option('Parallel workers','workers')
 parallel.disabled=!canParallelJPEG
 el.add(parallel)
 el.value=choice
}
// The controller reserves the tick before awaiting the worker pool. Camera
// identities and data are frozen by the caller when it creates the packet.
function validJPEG(raw){
 return raw instanceof Uint8Array&&raw.length>=16&&raw[0]===255&&raw[1]===216&&raw[2]===255&&raw.at(-2)===255&&raw.at(-1)===217
}
export async function finishJPEGs(packet,signal,binary=false){
 const pending=packet.cameras.map(async c=>{
  const raw=await c.jpeg
  if(!validJPEG(raw))throw Error('Incomplete JPEG')
  return {...c,jpeg:binary?raw:'data:image/jpeg;base64,'+raw.toBase64()}
 })
 let abort
 const cancelled=new Promise((_,reject)=>{
  abort=()=>reject(Error('Cancelled'))
  if(signal.aborted)abort()
  else signal.addEventListener('abort',abort,{once:true})
 })
 try{
  return {...packet,cameras:await Promise.race([Promise.all(pending),cancelled])}
 }finally{signal.removeEventListener('abort',abort)}
}

// One pool per view. A bitmap belongs to exactly one job. After transfer
// ownership belongs to the worker. Errors drain only the failed worker.
export function jpegPool(){
 const workers=[],pending=new Map()
 let sequence=0,retries=0
 function evict(worker,error){
  const i=workers.indexOf(worker)
  if(i<0)return
  workers.splice(i,1)
  worker.terminate()
  for(const [id,job] of pending)if(job.worker===worker){
   clearTimeout(job.timer);pending.delete(id);job.reject(error)
  }
 }
 function spawn(){
  const worker=new Worker(new URL('./encode.js',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
   const job=pending.get(data?.id)
   if(!job||job.worker!==worker||!data.error&&!(data.buffer instanceof ArrayBuffer)){
    evict(worker,Error('Invalid JPEG worker response'));return
   }
   pending.delete(data.id);clearTimeout(job.timer)
   if(data.retried)retries++
   if(data.error)job.reject(Error(data.error))
   else{
    const raw=new Uint8Array(data.buffer)
    if(!validJPEG(raw))job.reject(Error('Incomplete worker JPEG'))
    else job.resolve(raw)
   }
  }
  worker.onerror=worker.onmessageerror=()=>evict(worker,Error('JPEG worker unavailable'))
  workers.push(worker)
 }
 function capture(canvas,quality=.91){
  return new Promise((resolve,reject)=>{
   if(workers.length<3)spawn()
   const id=sequence++,worker=workers[id%workers.length]
   const bitmap=canvas.transferToImageBitmap()
   const timer=setTimeout(()=>evict(worker,Error('JPEG encoding timed out')),18000)
   pending.set(id,{worker,timer,resolve,reject})
   try{worker.postMessage({id,bitmap,quality},[bitmap])}
   catch(e){evict(worker,e);bitmap.close()}
  })
 }
 return {capture,get retries(){return retries}}
}
