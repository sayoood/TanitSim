// Pure logic for the Unitree humanoids (no three): which pose does a robot have, given its actor state.
// The data are closed-loop recordings of Unitree's own walking policies (see robot-motion.js), not an invented animation.
// MuJoCo frame everywhere here: x forward, y left, z up; the actor frame has the origin on the ground below the pelvis.
// actor = {v, stride, robot:'g1'|'h1', mode:'walk'|'stand'|'fall'|'stumble', w?, phase?, turn?, fallTime?, fallDir?}
//   v        speed in m/s, stride = metres travelled (the gait phase follows it, so the feet do not slide)
//   w        yaw rate rad/s (optional, makes the legs step round a curve), turn = metres of stepping on the spot (optional)
//   phase    optional gait phase in cycles; the caller integrates ds / cycleLength(...) when the speed changes
import {MOTION} from './robot-motion.js'

const M=MOTION,N=M.N,PERIOD=M.period
const B64=new Uint8Array(128);'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c,i)=>B64[c.charCodeAt(0)]=i)
function unpack(s){
 const n=s.length*3/4-(s.endsWith('==')?2:s.endsWith('=')?1:0),out=new Int16Array(n>>1)
 let acc=0,bits=0,j=0,lo=-1
 for(let i=0;i<s.length;i++){
  const c=s.charCodeAt(i);if(c===61)break
  acc=(acc<<6)|B64[c];bits+=6
  if(bits>=8){bits-=8;const b=(acc>>bits)&255;if(lo<0)lo=b;else{out[j++]=((b<<8)|lo)<<16>>16;lo=-1}}
 }
 return out
}
const cache={}
function robotData(id){
 const r=cache[id];if(r)return r
 const d=M[id];if(!d)throw new Error('unknown robot '+id)
 const nj=d.nj,ch=nj+6
 const cells=d.cells.map(row=>row.map(c=>c&&{u:c.u,w:c.w,sp:Math.hypot(c.u[0],c.u[1]),a:unpack(c.d)}))
 const stand={J:Float64Array.from(d.stand.J),Z:d.stand.Z}
 const falls={}
 for(const k in d.falls){const f=d.falls[k];falls[k]={n:f.n,hz:f.hz,tlimp:f.tlimp,force:f.force,a:unpack(f.d)}}
 // measured speed of every row at wz=0 (the policy tracks the command to about 5 %)
 const i0=M.wz.indexOf(0),rowSpeed=[0,...M.vx.slice(1).map((_,k)=>cells[k+1][i0].sp)]
 return cache[id]={nj,ch,cells,stand,falls,rowSpeed,d}
}
const clamp=(x,a,b)=>x<a?a:x>b?b:x

// the (at most four) recorded cells around (v, w) with their weights; cell null = the static standing pose
function locate(R,v,w){
 const sp=R.rowSpeed,nv=sp.length;v=clamp(v,0,sp[nv-1])
 let k=0;while(k<nv-2&&v>sp[k+1])k++
 const fv=(v-sp[k])/(sp[k+1]-sp[k]),out=[]
 for(const [row,wr] of [[k,1-fv],[k+1,fv]]){
  if(wr<1e-6)continue
  const cs=R.cells[row],ws=M.wz,meas=cs.map((c,i)=>c?c.w:(row===0&&ws[i]===0?0:ws[i]*.9))
  const ww=clamp(w,meas[0],meas[meas.length-1])
  let c=0;while(c<meas.length-2&&ww>meas[c+1])c++
  const fw=(ww-meas[c])/(meas[c+1]-meas[c])
  if(1-fw>1e-6)out.push([cs[c],wr*(1-fw)])
  if(fw>1e-6)out.push([cs[c+1],wr*fw])
 }
 return out
}
// metres of travel for one full gait period of the located cells (the policy clock is 0.8 s)
export function cycleLength(robot,v,w=0){
 const R=robotData(robot);let L=0,S=0
 for(const [c,wt] of locate(R,v,w)){L+=wt*(c?c.sp:0);S+=wt}
 return Math.max(.14,L/S*PERIOD)
}
// gait phase (cycles) of a steadily walking actor
export function gaitPhase(actor){
 if(actor.phase!==undefined)return actor.phase
 const s=(actor.stride||0)+(actor.turn||0),L=cycleLength(actor.robot||'g1',Math.max(actor.v||0,.0),actor.w||0)
 return s/L
}
export const robotSpeeds=robot=>{const R=robotData(robot);return {min:R.rowSpeed[1],max:R.rowSpeed[R.rowSpeed.length-1],rows:R.rowSpeed.slice(),yaw:M.wz.slice(),period:PERIOD,frames:N}}
// collision boxes [width, height, length] of the standing robot (the real G1 is 1.32 m, the H1 1.80 m tall)
export const dimensions=robot=>({g1:[.5,1.32,.32],h1:[.62,1.8,.38],go2:[.31,.4,.7]}[robot]||[.5,1.3,.32])
export const jointNames=robot=>robotData(robot).d.joints.slice()

function cellAt(R,c,ph,out){
 // linear interpolation between the 60 Hz frames of the closed loop
 const f=((ph%1)+1)%1*N,i=Math.floor(f),t=f-i,i1=(i+1)%N,ch=R.ch,a=c.a
 for(let k=0;k<ch;k++)out[k]=(a[i*ch+k]*(1-t)+a[i1*ch+k]*t)
}
const SC=1e-4
// -> {joints:Float64Array(nj) rad, base:{x,y,z,yaw,pitch,roll,q?}, arms:{shL,shR,elL,elR,waist}, phase, mode}
export function robotPose(actor,raw){
 const id=actor.robot||'g1',R=robotData(id),nj=R.nj,mode=actor.mode||'walk'
 const joints=new Float64Array(nj),base={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,q:null},arms={shL:0,shR:0,elL:0,elR:0,waist:0}
 if(mode==='fall'||mode==='stumble'){
  const f=R.falls[mode==='stumble'?'stumble':(actor.fallDir&&R.falls[actor.fallDir]?actor.fallDir:'front')]||R.falls.front
  const t=clamp((actor.fallTime||0)*f.hz,0,f.n-1),i=Math.floor(t),u=t-i,i1=Math.min(i+1,f.n-1),ch=nj+7,a=f.a
  const g=k=>(a[i*ch+k]*(1-u)+a[i1*ch+k]*u)*SC
  for(let k=0;k<nj;k++)joints[k]=g(k)
  base.x=g(nj);base.y=g(nj+1);base.z=g(nj+2)
  const q=[g(nj+3),g(nj+4),g(nj+5),g(nj+6)],n=Math.hypot(...q)||1
  base.q=q.map(x=>x/n);base.fallLen=(f.n-1)/f.hz
  if(mode==='fall')base.limp=clamp(((actor.fallTime||0)-f.tlimp)/.4,0,1)
  arms.shL=arms.shR=0;arms.elL=arms.elR=0
  return {joints,base,arms,phase:0,mode}
 }
 const v=mode==='stand'?0:Math.max(actor.v||0,0),w=mode==='stand'?0:(actor.w||0)
 const cells=locate(R,v,w),ph=gaitPhase({...actor,robot:id,v}),tmp=new Float64Array(R.ch),acc=new Float64Array(R.ch)
 let ws=0,ux=0,uy=0
 for(const [c,wt] of cells){
  ws+=wt
  if(c){ux+=wt*c.u[0];uy+=wt*c.u[1]}
  if(!c){for(let k=0;k<nj;k++)acc[k]+=wt*R.stand.J[k]*1e4;acc[nj]+=wt*R.stand.Z*1e4;continue}
  cellAt(R,c,ph,tmp);for(let k=0;k<R.ch;k++)acc[k]+=wt*tmp[k]
 }
 for(let k=0;k<R.ch;k++)acc[k]/=ws||1
 for(let k=0;k<nj;k++)joints[k]=acc[k]*SC
 base.z=acc[nj]*SC;base.pitch=acc[nj+1]*SC;base.roll=acc[nj+2]*SC;base.yaw=acc[nj+3]*SC;
 // the policies drift sideways a little (H1 up to 6 deg); yaw the body so that its mean motion follows the heading and the feet do not skate
 if(ux>.05*ws)base.yaw-=Math.atan2(uy,ux)*Math.min(1,Math.hypot(ux,uy)/ws/.2);
 base.x=acc[nj+4]*SC;base.y=acc[nj+5]*SC
 // arm swing follows the opposite leg (a human-like reflex, not part of the policy: the policies lock the arms)
 const hp=id==='g1'?[0,6]:[2,7],sw=k=>joints[hp[k]]-R.stand.J[hp[k]]
 const gain=id==='g1'?.85:1.5
 arms.shL=gain*sw(1);arms.shR=gain*sw(0)
 arms.elL=-.3*arms.shL;arms.elR=-.3*arms.shR
 arms.waist=-.55*base.yaw
 const res={joints,base,arms,phase:ph,mode}
 if(!raw){
  // seat the robot: the stance feet sink a few mm in the contact model of the recording; stand is seated exactly
  if(mode==='stand')base.z-=lowestSole(id,res)
  else base.z+=seat(id)*Math.min(1,ws?v/.2:0)
 }
 return res
}

const seats={}
function seat(id){
 if(seats[id]!==undefined)return seats[id]
 let s=0;const v=.6;for(let i=0;i<M.N;i++)s-=lowestSole(id,robotPose({robot:id,v,stride:i/M.N*cycleLength(id,v)},true))
 return seats[id]=s/M.N
}
// ---- forward kinematics (actor frame) for tests and foot placement ----
const qmul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]]
const qrot=(q,v)=>{const [w,x,y,z]=q,tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return [v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx]}
const qaxis=(ax,a)=>{const s=Math.sin(a/2);return [Math.cos(a/2),ax[0]*s,ax[1]*s,ax[2]*s]}
export const rpyToQuat=(yaw,pitch,roll)=>qmul(qmul(qaxis([0,0,1],yaw),qaxis([0,1,0],pitch)),qaxis([1,0,0],roll))
// sole points of both feet {L:[[x,y,z]...],R:[...]} in the actor frame, heights above the ground (sphere radius already removed)
export function soles(robot,pose){
 const R=robotData(robot),sk=R.d.skel,b=pose.base
 const qb=b.q||rpyToQuat(b.yaw,b.pitch,b.roll),pb=[b.x,b.y,b.z]
 const T=[]  // per joint: [position, quaternion] of the body frame in the actor frame
 for(let i=0;i<sk.length;i++){
  const s=sk[i],par=s.p<0?[pb,qb]:T[s.p],q0=qmul(par[1],s.q)
  T.push([qrot(par[1],s.pos).map((x,k)=>x+par[0][k]),qmul(q0,qaxis(s.ax,pose.joints[i]))])
 }
 const feet=[R.d.joints.indexOf(R.d.joints.find(n=>/left_ankle(_roll)?_joint/.test(n)&&!/pitch/.test(n))),R.d.joints.indexOf(R.d.joints.find(n=>/right_ankle(_roll)?_joint/.test(n)&&!/pitch/.test(n)))]
 const sr=R.d.soleR,out={L:[],R:[]}
 for(const [side,fi] of [['L',feet[0]],['R',feet[1]]]){
  for(const p of R.d.sole){
   const pp=side==='L'?p:[p[0],-p[1],p[2]],r=qrot(T[fi][1],pp)
   out[side].push([r[0]+T[fi][0][0],r[1]+T[fi][0][1],r[2]+T[fi][0][2]-sr])
  }
 }
 return out
}
// lowest sole height of the pose (negative = sunk into the ground): used to seat a standing pose on the ground
export const lowestSole=(robot,pose)=>{const s=soles(robot,pose);return Math.min(...s.L.map(p=>p[2]),...s.R.map(p=>p[2]))}
export const frames=N
