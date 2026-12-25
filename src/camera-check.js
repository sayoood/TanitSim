// An optional stationary cold-start test. No test frame enters a run.
// Byte comparisons operate on the exact JPEG strings passed to the C1 bridge.
const samples=9,limit=15,required=4
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export const sensorOrder=['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
export function changedViews(previous,current){
 let mask=0
 for(const [i,name] of sensorOrder.entries()){
  if(typeof current[name]!=='string'||!current[name].startsWith('data:image/jpeg;base64,')||current[name].length<=23)
   throw Error('Missing JPEG for '+name)
  if(previous&&current[name]!==previous[name])mask|=1<<i
 }
 return mask
}
function consecutive(masks){
 const last=masks.findLastIndex(x=>x!==0)
 return masks.length-last
}
export async function checkCameras(draw,signal,progress,delay=wait){
 const started=performance.now(),masks=[]
 let previous
 for(let i=0;i<limit;i++){
  signal.throwIfAborted()
  progress(i+1,samples)
  if(i)await delay(240)
  signal.throwIfAborted()
  const current=draw()
  const mask=changedViews(previous,current)
  if(i)masks.push(mask)
  previous=current
  if(i+1>=samples&&consecutive(masks)>=required)break
 }
 signal.throwIfAborted()
 return {masks,previous,elapsedMs:Math.round(performance.now()-started)}
}
export function cameraReport(check,first){
 const {masks,elapsedMs}=check
 const firstMask=changedViews(check.previous,first)
 return {masks,elapsedMs,firstMask,matched:consecutive(masks)>=required&&firstMask===0}
}
export function validateCameraReport(meta){
 const r=meta.cameraCheck
 if(r===undefined)return
 const mask=n=>Number.isInteger(n)&&n>=0&&n<=15
 if(!r||meta.mode!=='External · sync'||meta.route?.driver!=='refe'||meta.syncJPEG!=='serial'||
    meta.part!==1||meta.scheduleOrigin!==0||meta.frames[0].tick!==0||
    meta.rig.length!==4||!sensorOrder.every((name,i)=>name===meta.rig[i].name&&meta.frames[0].paths?.[name])||
    !Number.isSafeInteger(r.elapsedMs)||r.elapsedMs<0||
    !Array.isArray(r.masks)||r.masks.length<samples-1||r.masks.length>=limit||
    !r.masks.every(mask)||!mask(r.firstMask)||
    r.matched!==(consecutive(r.masks)>=required&&r.firstMask===0)||
    (r.masks.length<limit-1&&consecutive(r.masks)<required)||
    r.masks.some((_,i)=>i>=samples-1&&consecutive(r.masks.slice(0,i))>=required))
   throw Error('Invalid stationary camera check')
}
