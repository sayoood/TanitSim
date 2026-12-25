// Optional, calibrated C1 front JPEG only. The detector never receives a
// world position, route, signal phase, actor list, model score or clock.
import {verifyTracker} from './track-check.js'
import {matchesCalibrated,isC1Calibration} from './calibrated.js'
import {cameraTransform,pixel} from './projection.js'

const W=960,H=512,X=252,Y=14,N=456,M=222
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const colours=['unknown','red','green','amber']
const bound=(r,g,b)=>r>164&&r-g>60&&r-b>55&&g<158?1:
 g>160&&g-r>30&&g-b>17?2:r>185&&g>=150&&r-g>19&&g-b>42?3:0
const neighbours=[-N,-1,1,N]
// Connected, compact, bright cells. Reject a lone bright object. The two
// heads must have the same aspect, comparable sizes and a plausible bearing.
function pair(p,mask,todo){
 for(let y=0;y<M;y++){
  let k=((y+Y)*W+X)*4
  for(let i=y*N;i<(y+1)*N;i++,k+=4)mask[i]=bound(p[k],p[k+1],p[k+2])
 }
 const points=[]
 for(let i=0;i<mask.length;i++){
  const id=mask[i]
  if(!id)continue
  let n=1,xmin=N,xmax=0,ymin=M,ymax=0
  mask[i]=0;todo[0]=i
  for(let j=0;j<n;j++){
   const k=todo[j],x=k%N,y=(k/N)|0
   xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
   for(const d of neighbours){
    if((!x&&d===-1)||(x===N-1&&d===1))continue
    if(mask[k+d]===id){mask[k+d]=0;todo[n++]=k+d}
   }
  }
  const w=xmax-xmin+1,h=ymax-ymin+1
  if(n<5||w<2||h<2||w>21||h>21||h/w<.54||h/w>1.85||n<w*h*.46)continue
  points.push({id,x:X+.5*(xmin+xmax+1),y:Y+.5*(ymin+ymax+1),size:(w+h)/2})
 }
 let best=null,quality=Infinity
 for(const a of points)for(const b of points){
  const gap=b.x-a.x
  if(gap<31||gap>165||a.id!==b.id||Math.max(a.size,b.size)>Math.min(a.size,b.size)*1.8)continue
  const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5,dy=Math.abs(b.y-a.y-.021*gap)
  if(dy>1.8+.033*gap||Math.abs(x-480)>gap*1.28+22)continue
  const ratio=(250-y+.021*(x-480))/gap,size=(a.size+b.size)*.5/gap
  const expected=[0,1.15,.94,1.05][a.id]
  if(Math.abs(ratio-expected)>.24||size<.049||size>.146)continue
  // The unlit part of a vertical signal housing should be dark.
  const housing=o=>{
   const yy=Math.round(o.y+(o.id===1?1:-1)*gap*.165)
   const k=4*(yy*W+Math.floor(o.x))
   return p[k]+p[k+1]+p[k+2]<410
  }
  if(!housing(a)||!housing(b))continue
  const q=dy/gap+Math.abs(ratio-expected)+Math.abs(size-.09)*3
  if(q<quality){quality=q;best={color:colours[a.id],heads:[a.x,a.y,b.x,b.y]}}
 }
 return best??{color:'unknown',heads:null}
}

// Look across the ego lane at a range of forward distances and line angles.
// Pixel coordinates are projected once from a level-road hypothesis.
function stripeGrid(cam){
 const tf=cameraTransform({x:0,z:0,h:0},cam),rows=[]
 for(let d=3.45;d<29;d+=Math.min(.11,d*d*.00055)){
  const rowsAtD=[]
  for(const slope of [0,.055,-.055,.11,-.11]){
   const indices=new Int32Array(23*3)
   let i=0
   for(let j=-11;j<=11;j++){
    const x=j*.1
    for(const delta of [0,-.55,.55]){
     const [u,v]=pixel(cam,tf(x,.025,-d-slope*x-delta))
     indices[i++]=(Math.floor(v)*W+Math.floor(u))*4
    }
   }
   rowsAtD.push(indices)
  }
  rows.push({d,rowsAtD})
 }
 return rows
}
function stripe(p,rows){
 for(const {d,rowsAtD} of rows){
  for(const indices of rowsAtD){
   let count=0
   for(let j=0;j<indices.length;j+=3){
    const i=indices[j],a=indices[j+1],b=indices[j+2]
    const g=p[i+1]
    if(g>136&&p[i]>130&&p[i+2]>113&&g-p[a+1]>40&&g-p[b+1]>32)count++
    else if(j/3-count>=6)break
   }
   if(count>=17)return Math.round((d+.14)*100)/100
  }
 }
 return null
}

export function detector(cam){
 if(cam?.name!=='CAM_F0'||!matchesCalibrated(cam)||!cam.K||!cam.distortion)throw Error('Requires calibrated C1 front camera')
 const mask=new Uint8Array(N*M),queue=new Int32Array(N*M),grid=stripeGrid(cam)
 return rgba=>{
  if(rgba.length!==4*W*H)throw Error('Wrong camera raster')
  const lamps=pair(rgba,mask,queue)
  return {...lamps,line:lamps.heads?stripe(rgba,grid):null}
 }
}

export function jpegReader(cam){
 const read=detector(cam),canvas=new OffscreenCanvas(W,H)
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
 if(!ctx)throw Error('Missing 2D context')
 return async bytes=>{
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
  try{
   if(bitmap.width!==W||bitmap.height!==H)throw Error('Wrong JPEG dimensions')
   ctx.drawImage(bitmap,0,0)
   return read(ctx.getImageData(0,0,W,H).data)
  }finally{bitmap.close()}
 }
}

// At 10 Hz, confirm two compatible range estimates. Continue the range
// estimate with speed alone during occlusion. Once braking, require three
// observed greens before handing both pedals back to C1.
export const signalVersion='front-stripe-3'
// Reference the last associated red pair. A green observation must come
// from the lower row of the same two housings. Never move a track to green.
function associated(anchor,heads,green=false){
 if(!anchor||!heads)return false
 const gap=anchor[2]-anchor[0],newGap=heads[2]-heads[0]
 if(Math.abs(gap-newGap)>2+.08*gap)return false
 for(const i of [0,2]){
  if(Math.abs(heads[i]-anchor[i])>3+.14*gap)return false
  if(Math.abs(heads[i+1]-anchor[i+1]-(green?.22*gap:0))>2+.077*gap)return false
 }
 return true
}
export function brakeStep(previous,observation,v,front,raw){
 if(!Number.isFinite(v)||!Number.isFinite(front))throw Error('Missing speed or front overhang')
 const {heads,color,line}=observation
 let {range=null,confirm=0,active=false,greens=0,miss=0,lastV=v,anchor=null}=previous??{}
 const travel=.05*(lastV+v)
 if(range!==null)range=Math.max(-1,range-travel)
 if(anchor&&travel>0){
  // Predict increasing head separation through brief occlusions. Pinhole
  // model for 3.7 m overhead spacing, C1 focal length and road vanishing point.
  const scale=1/(1-Math.min(.12,travel*(anchor[2]-anchor[0])/(3.7*772.5)))
  anchor=anchor.map((p,i)=>{
   const center=i%2?250:480
   return Math.round((center+(p-center)*scale)*1000)/1000
  })
 }
 const measured=color==='red'&&line!==null?line-front:null
 const linked=color==='red'&&associated(anchor,heads)
 if(active&&linked)anchor=heads
 if(measured!==null&&(!active||(linked&&Math.abs(measured-range)<1.3))){
  const matches=linked&&range!==null&&Math.abs(measured-range)<1.3
  anchor=heads
  confirm=matches?Math.min(3,confirm+1):1
  range=matches?.55*range+.45*measured:measured
  miss=0
 }else if(!active){
  if(++miss>=2||color==='green'){range=null;confirm=0;miss=0;anchor=null}
 }
 greens=active&&color==='green'&&associated(anchor,heads,true)?greens+1:0
 const release=greens>=3
 if(release){active=false;confirm=0;range=null;miss=0;greens=0;anchor=null}
 // Include half a metre of ranging allowance around the 3 m standstill gap.
 const left=range===null?Infinity:range-3.5
 if(!active&&measured!==null&&confirm>=2&&v>.1&&left<=.15*v+v*v/5.6)active=true
 const applied={...raw}
 let action=release?'release':confirm>=2?'approach':'observe'
 if(active){
  const hold=v<.18
  // Bound stopping distance using constant deceleration. C1 can always
  // request more brake. No speed command or steering is injected on green.
  const decel=clamp(v*v/(2*Math.max(.15,left-.05*v)),hold?.85:left<.45?2:.22,9.5)
  applied.throttle=0
  applied.brake=Math.max(raw.brake,clamp((decel-.13-.00115*v*v)/9.5,0,1))
  action=hold?'hold':'brake'
 }
 const state={range,confirm,active,greens,miss,lastV:v,anchor}
 const trace={version:signalVersion,color,heads,line,action,raw,state}
 return {applied,trace}
}
export function cameraBrake(cam,front){
 const read=jpegReader(cam)
 let previous=null,lastTick=null
 return {read,apply(obs,v,raw,tick){
  if(!Number.isSafeInteger(tick)||(lastTick===null?tick!==0:tick!==lastTick+6))throw Error('Missing or repeated signal frame')
  const entry=brakeStep(previous,obs,v,front,raw)
  lastTick=tick
  previous=entry.trace.state
  return entry
 }}
}
export function checkAssist(meta,front,carry=null){
 const enabled=meta.signalAssist===signalVersion
 const fail=()=>{throw Error('Inconsistent camera brake record')}
 if(meta.signalAssist!==undefined&&(!enabled||meta.mode!=='External · sync'||meta.syncTicks!==6||
   meta.scheduleOrigin!==0||(meta.part===1&&meta.frames[0]?.tick!==0)||
   meta.route?.driver!=='refe'||!isC1Calibration(meta.rig)||!meta.config?.repeaters||meta.config.refeMode!=='feedback'))fail()
 let previous=carry
 for(const f of meta.frames){
  for(const u of [f.result,f.prediction]){
   if(!u)continue
   const x=u.plan?.cameraBrake
   if(!enabled){if(x!==undefined)fail();continue}
   if(u.plan?.name!=='REFe P5C C1'||u.plan.tracker!=='arc-ddc-v2'||!x||x.version!==signalVersion||!colours.includes(x.color)||!x.state||!x.raw||
     (x.color==='unknown'?x.heads!==null:!Array.isArray(x.heads)||x.heads.length!==4||
        x.heads.some((v,i)=>!Number.isFinite(v)||v<0||v>=(i%2?H:W)))||
     (x.line!==null&&(!Number.isFinite(x.line)||x.line<3||x.line>30||!x.heads))||
     !['observe','approach','brake','hold','release'].includes(x.action))fail()
   const s=x.state
   if((s.confirm===0?s.anchor!==null:!Array.isArray(s.anchor)||s.anchor.length!==4||
        s.anchor.some((v,i)=>!Number.isFinite(v)||v<0||v>=(i%2?H:W)))||
      (s.range!==null&&(!Number.isFinite(s.range)||s.range< -1||s.range>30))||
      !Number.isInteger(s.confirm)||s.confirm<0||s.confirm>3||!Number.isInteger(s.miss)||s.miss<0||s.miss>1||
      !Number.isInteger(s.greens)||s.greens<0||s.greens>2||!Number.isFinite(s.lastV)||Math.abs(s.lastV)>52||
      (s.active&&(s.range===null||s.confirm<2)))fail()
   if(!['brake','throttle','steer'].every(k=>Number.isFinite(x.raw[k])&&x.raw[k]>=(k==='steer'?-1:0)&&x.raw[k]<=1))fail()
   const intervened=x.action==='brake'||x.action==='hold'
   if(x.raw.steer!==u.steer||x.state.active!==intervened||
      (intervened?(u.throttle!==0||u.brake<x.raw.brake):(u.brake!==x.raw.brake||u.throttle!==x.raw.throttle)))fail()
  }
  if(!enabled||!f.result)continue
  const u=f.result,x=u.plan.cameraBrake
  verifyTracker(f,{tick:f.tick,plans:[{...u,steer:x.raw.steer,throttle:x.raw.throttle,brake:x.raw.brake}]})
  if(previous||f.tick===0){
   const {trace,applied}=brakeStep(previous,x,f.ego.v,front,x.raw)
   if(trace.action!==x.action||JSON.stringify(trace.state)!==JSON.stringify(x.state)||
      Math.abs(applied.brake-u.brake)>1e-8||applied.throttle!==u.throttle)fail()
  }
  previous=x.state
 }
}
