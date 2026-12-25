// The engine is selected per request. A second tab cannot change an active run.
import {format,learnWire} from './observation-wire.js'
import {since} from './build.js'
import {interval,isSyncRecording} from './cadence.js'
export const modelDigest='f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4'
export const engines=Object.freeze({
 auto:'Bridge default',reference:'Native FP32','fp32-fused':'Fused FP32 · experimental','trt-fp16':'TensorRT FP16','trt-graph':'FP16 + CUDA graph','trt-review':'FP16 + FP32 review'
})
export const kernelDigest='9cc027cfc28f79a1500bbd7414622444828b2e2538d056130f02e85bbee859c8'
export const adapterDigest='eceb612f41a883dfb1287bff7fef9e874739dc4c67205bb7c67dc8361b3c3373'
export const syncOnly=m=>m==='fp32-fused'||m==='trt-review'
export const engineDigest='1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd'
const base='http://127.0.0.1:8787'
export function stepURL(mode){
 if(!Object.hasOwn(engines,mode))throw Error('Unknown REFe engine')
 return base+'/step'+(mode==='auto'?'':'/'+mode)
}
export function checkEngine(mode,plan,stamp){
 if(mode!=='fp32-fused'&&(plan?.profile==='fp32-fused'||plan?.kernel_sha256!=null||plan?.adapter_sha256!=null))
  throw Error('Unexpected REFe fusion provenance')
 if(mode==='auto'){
  if(plan?.profile==='trt-review'||plan?.review!=null)throw Error('Choose FP32 review explicitly')
  return
 }
 if(mode==='trt-review'){
  const r=plan?.review
  const valid=i=>Number.isSafeInteger(i)&&i>=0&&i<64
  if(plan?.profile!==mode||!r||!valid(r.mixed_index)||!valid(r.second_index)||r.mixed_index===r.second_index||
    r.threshold!==.0001||!Number.isFinite(r.margin)||r.margin<0||r.margin>1||
    r.triggered!==(r.margin<=r.threshold)||!Number.isFinite(r.separation_m)||r.separation_m<0||r.separation_m>3000||
    !Number.isFinite(r.mixed_ms)||r.mixed_ms<0||r.mixed_ms>plan.inference_ms||
    !Number.isFinite(r.mixed_score)||r.mixed_score<r.margin||r.mixed_score>1||
    r.engine_sha256!==engineDigest||r.device!=='NVIDIA GeForce RTX 4060'||r.version!=='10.16.1.11'||r.graph!==true||
    !r.triggered&&(r.mixed_index!==plan.index||r.mixed_score!==plan.predicted_score))throw Error('Invalid REFe precision review')
  const profile=r.triggered?'reference':'trt-graph'
  return checkEngine(profile,{...plan,profile,review:undefined},stamp)
 }
 if(!Object.hasOwn(engines,mode)||plan?.review!=null||plan?.name!=='REFe P5C C1'||plan.profile!==mode||
    plan.t_us!==stamp||plan.scale!==1||!Number.isSafeInteger(plan.index)||plan.index<0||plan.index>=64||
    !Number.isSafeInteger(stamp)||stamp<0||plan.checkpoint!==modelDigest||
    !Number.isFinite(plan.inference_ms)||plan.inference_ms<0||
    !Number.isFinite(plan.predicted_score)||plan.predicted_score<0||plan.predicted_score>1||
    !Array.isArray(plan.trajectory)||plan.trajectory.length!==20||
    plan.trajectory.some(p=>!Array.isArray(p)||p.length!==3||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<1000))||
    (mode==='fp32-fused'?plan.dtype!=='torch.float32'||plan.backend!=='PyTorch + CUDA'||plan.graph!==false||
     plan.version!=='2.11.0+cu128'||plan.device!=='NVIDIA GeForce RTX 4060'||plan.engine_sha256!=null||
     plan.kernel_sha256!==kernelDigest||plan.adapter_sha256!==adapterDigest:
    mode==='reference'?plan.dtype!=='torch.float32'||plan.backend!=='PyTorch'||plan.graph!==false||plan.engine_sha256!=null:
    plan.dtype!=='mixed-fp16-fp32'||plan.backend!=='TensorRT'||plan.engine_sha256!==engineDigest||
    plan.version!=='10.16.1.11'||plan.device!=='NVIDIA GeForce RTX 4060'||plan.graph!==(mode==='trt-graph')))throw Error('Unexpected REFe engine or clock')
}
export function checkRecordedEngine(meta,f,validate){
 const mode=meta.engine
 if(since(meta,85)&&f.result!=null&&['Manual + shadow','External · sync','External · live'].includes(meta.mode)){
  const {transport,wireBytes}=f.result
  if(![format,'json'].includes(transport)||!Number.isSafeInteger(wireBytes)||wireBytes<=0||wireBytes>12*1024*1024)
   throw Error('Invalid REFe transport')
 }
 for(const v of [f.result,f.prediction]){
  if(mode!=='fp32-fused'&&(v?.plan?.profile==='fp32-fused'||v?.plan?.kernel_sha256!=null||v?.plan?.adapter_sha256!=null))throw Error('Invalid fusion provenance')
  if(mode==='trt-review')continue
  if(v?.plan?.profile==='trt-review'||v?.plan?.review!=null)throw Error('Invalid review provenance')
 }
 if(mode==null){
  if(since(meta,29)&&['External · live','External · sync','Manual + shadow'].includes(meta.mode))
   throw Error('Missing engine selection')
  return
 }
 if(mode==='auto')return
 if(!Object.hasOwn(engines,mode))throw Error('Invalid recording engine')
 const policy={'Manual + shadow':'shadow','External · sync':'sync','External · live':'live'}[meta.mode]
 const bad=()=>{throw Error('Invalid REFe request or controls')}
 if(syncOnly(mode)&&policy!=='sync')bad()
 if(!policy||typeof validate!=='function'||(f.request==='received')!==(f.result!=null))bad()
 if(f.request!=null&&!['received','busy','pendingAtStop','failedOrCancelled'].includes(f.request))bad()
 if(f.result!=null&&(f.result.tick!==f.tick||f.result.policy!==policy))bad()
 for(const r of [f.result,f.prediction])if(r!=null){
  if(!Number.isSafeInteger(r.tick)||r.tick>f.tick||r.tick<0||
     (r.policy!=null&&r.policy!==policy)||f.tick-r.tick>(policy==='live'?24:isSyncRecording(meta)?interval(meta.syncTicks)-1:5))bad()
  validate(r,r.tick)
  checkEngine(mode,r.plan,Math.round(r.tick*1e6/60))
 }
 if(policy!=='live'&&f.result!=null){
  const p=f.prediction
  if(!p||['tick','steer','throttle','brake'].some(k=>p[k]!==f.result[k])||
     JSON.stringify(p.plan)!==JSON.stringify(f.result.plan))bad()
 }
}
export async function prepareEngine(mode,calibration){
 if(!['trt-fp16','trt-graph','trt-review'].includes(mode))throw Error('Choose a TensorRT engine')
 const response=await fetch(base+'/prepare',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({mode,calibration}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!response.ok)throw Error('Warm-up unavailable')
 const result=await response.json()
 if(result.profile!==mode||result.engine_sha256!==engineDigest||result.checkpoint!==modelDigest||
  result.graph!==(mode!=='trt-fp16'))throw Error('Unexpected REFe engine')
}
export function enginePicker(box,initial,onChange,locked=false,rigProvider=null,allowReview=true){
 const el=document.createElement('label')
 el.className='field'
 el.innerHTML='<span>REFe engine</span><select id="engineChoice"></select>'
 const pick=el.lastElementChild
 for(const [id,title] of Object.entries(engines)){
  const option=new Option(title,id)
  option.disabled=syncOnly(id)&&!allowReview
  pick.add(option)
 }
 pick.value=initial
 pick.disabled=locked
 const status=document.createElement('p')
 status.setAttribute('role','status')
 status.className='engineNote'
 box.replaceChildren(el,status)
 const warm=document.createElement('button')
 warm.id='warmEngine'
 warm.className='secondary'
 warm.textContent='Warm up engine'
 warm.hidden=true
 let busy=false
 if(rigProvider){
  box.append(warm)
  warm.onclick=async()=>{
   if(busy||locked||warm.disabled||warm.hidden)return
   const engine=pick.value
   busy=pick.disabled=warm.disabled=true
   status.textContent='Preparing the C1 cameras and engine…'
   try{
    const rows=rigProvider()
    const rig=rows[0].distortion?'calibrated':'pinhole'
    await prepareEngine(engine,rows)
    status.textContent='Warm-up complete · C1 '+rig+'. Repeat after a camera change. Mixed precision can change decisions.'
    status.classList.remove('warn')
   }catch{
    status.textContent='Warm-up failed. Check Start REFe and try again.'
    status.classList.add('warn')
   }finally{
    busy=pick.disabled=warm.disabled=false
   }
  }
 }
 let available=null,ready=false,defaultMode=''
 function show(){
  const m=pick.value
  const label=engines[defaultMode]||(['preview','bf16','custom','fixture'].includes(defaultMode)?defaultMode:'custom policy')
  const ok=m==='auto'||available?.includes(m)
  warm.hidden=!rigProvider||!m.startsWith('trt')||locked
  warm.disabled=!ready||!ok||busy
  const advice=m==='fp32-fused'?'Sync only. Experimental FP32 on RTX 4060. About 1.1 s per step.':m==='trt-review'?'Sync only. Close scores trigger a slower FP32 pass. Other decisions can still differ.':m.startsWith('trt')?'Mixed precision can change decisions. Start in sync mode.':m==='reference'?'Four full-resolution cameras. Use sync mode.':''
  status.textContent=(!ready?'Checking the local bridge…':!available?'Start REFe on this PC.':!ok?'Unavailable on this bridge. No fallback.':m==='auto'?'Bridge default · '+label+'.':'Ready.')+' '+advice+(locked?' Finish this run to switch.':'')
  status.classList.toggle('warn',ready&&(!available||!ok))
 }
 pick.onchange=()=>{onChange(pick.value);show()}
 show()
 fetch(base+'/runtime',{method:'POST',body:'{}',headers:{'Content-Type':'application/json'},credentials:'omit',
  redirect:'error',signal:AbortSignal.timeout(3200)}).then(async r=>{
   if(!r.ok)return
   const data=await r.json()
   if(!Array.isArray(data.available)||typeof data.default!=='string')return
   learnWire(r)
   available=data.available;defaultMode=data.default
 }).catch(()=>{}).finally(()=>{ready=true;show()})
 return pick
}
