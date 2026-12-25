// IMU (inertial sensor) and GNSS (GPS) simulation from the vehicle state of the simulator.
// No import of three: runs in Node, in the page and in web workers. Everything random comes from a seed.
//
//   const ins=createIns(sim,{seed:7,imu:{grade:'automotive'},gnss:{grade:'rtk',hz:10}})
//   step(sim,cmd); const s=ins.sample(sim)
//   s={t,imu:{accel,gyro,orientation,accelCov,gyroCov,orientationCov},gnss:null|{lat,lon,alt,cov,status,vel,sats,...},truth:{...}}
//
// Axes (ROS REP-103): vehicle x forward, y left, z up. World ENU: x east, y north, z up.
// accel is SPECIFIC FORCE in m/s^2 (a car at rest reads +9.80665 on z). gyro is rad/s. orientation is the
// quaternion [x,y,z,w] of the SENSOR frame in ENU. Sensor-frame = vehicle frame turned by the mounting angles.
// The simulator itself uses X east, Y up, Z south, heading h clockwise from north (see body.js, ride.js).
import {bodyBasis,localPoint} from './ride.js'
import {rearOffset} from './catalog.js'
import {crossings} from './spans.js'
import {solidsNear} from './site.js'
import {town} from './sim.js'
import {spec} from './body.js'

const {sin,cos,sqrt,hypot,atan2,asin,abs,min,max,PI,floor,round,log,exp}=Math
export const gravity=9.80665
const D2R=PI/180,H=3600
// ------------------------------------------------------------------------------------------ random
// mulberry32 on a 32-bit hash of (seed, stream name). Gaussian by Box-Muller, both values used.
function hash(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h}
export function rng(seed,stream=''){
 let a=(hash(String(stream))^Math.imul((seed|0)+0x9e3779b9,0x85ebca6b))>>>0,spare=null
 const u=()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
 const g=()=>{
  if(spare!=null){const s=spare;spare=null;return s}
  let x=u();if(x<1e-12)x=1e-12
  const r=sqrt(-2*log(x)),f=2*PI*u();spare=r*sin(f);return r*cos(f)
 }
 return {u,g}
}
// ------------------------------------------------------------------------------------------ geodesy
// WGS84. enu(origin,lat,lon,alt) and geodetic(origin,e,n,u) are exact (ECEF), not a flat-earth shortcut.
const A=6378137,F=1/298.257223563,E2=F*(2-F)
const ecef=(lat,lon,h)=>{
 const s=sin(lat),c=cos(lat),N=A/sqrt(1-E2*s*s)
 return [(N+h)*c*cos(lon),(N+h)*c*sin(lon),(N*(1-E2)+h)*s]
}
export function geodetic(origin,e,n,u){
 const la=origin.lat*D2R,lo=origin.lon*D2R,sl=sin(la),cl=cos(la),so=sin(lo),co=cos(lo),o=ecef(la,lo,origin.alt)
 const X=o[0]-so*e-sl*co*n+cl*co*u,Y=o[1]+co*e-sl*so*n+cl*so*u,Z=o[2]+cl*n+sl*u
 // Bowring iteration, three rounds are far below a micrometre.
 const p=hypot(X,Y);let lat=atan2(Z,p*(1-E2)),h=0
 for(let i=0;i<4;i++){const s=sin(lat),N=A/sqrt(1-E2*s*s);h=p/cos(lat)-N;lat=atan2(Z,p*(1-E2*N/(N+h)))}
 return {lat:lat/D2R,lon:atan2(Y,X)/D2R,alt:h}
}
export function enu(origin,lat,lon,alt){
 const la=origin.lat*D2R,lo=origin.lon*D2R,sl=sin(la),cl=cos(la),so=sin(lo),co=cos(lo),o=ecef(la,lo,origin.alt),p=ecef(lat*D2R,lon*D2R,alt)
 const dx=p[0]-o[0],dy=p[1]-o[1],dz=p[2]-o[2]
 return [-so*dx+co*dy,-sl*co*dx-sl*so*dy+cl*dz,cl*co*dx+cl*so*dy+sl*dz]
}
// A geographic anchor per world. The worlds are invented places, the anchors only make the numbers plausible.
// Source of the places: public map positions, rounded. Height above the ellipsoid.
export const origins={
 first:{lat:48.85837,lon:2.29448,alt:35,name:'World 1, Paris area'},
 de:{lat:49.37890,lon:10.18620,alt:420,name:'Little Germany, Rothenburg ob der Tauber area'},
 us:{lat:39.76830,lon:-86.15800,alt:220,name:'Little America, Indianapolis area'},
 cn:{lat:31.23040,lon:121.47370,alt:6,name:'Little China, Shanghai area'},
 ring:{lat:48.76400,lon:11.42500,alt:370,name:'Ring, Ingolstadt area'},
 race:{lat:50.33560,lon:6.94750,alt:600,name:'Tanit Ring, Eifel area'},
 offroad:{lat:47.57000,lon:12.05000,alt:700,name:'Off-road Park, Tyrol area'},
 ncap:{lat:48.76400,lon:11.42500,alt:370,name:'NCAP City, Ingolstadt area'},
 service:{lat:48.76400,lon:11.42500,alt:370,name:'Service Area, Ingolstadt area'},
 map:{lat:48.13740,lon:11.57550,alt:520,name:'My Map, Munich area'}
}
export function originFor(sim){
 if(sim?.site)return origins[sim.site.region]??origins.ring
 return origins.first
}
// ------------------------------------------------------------------------------------------ linear algebra
// Matrices are row major [r00,r01,r02,r10,...]. Vectors are plain arrays.
const mulv=(M,v)=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[3]*v[0]+M[4]*v[1]+M[5]*v[2],M[6]*v[0]+M[7]*v[1]+M[8]*v[2]]
const mulTv=(M,v)=>[M[0]*v[0]+M[3]*v[1]+M[6]*v[2],M[1]*v[0]+M[4]*v[1]+M[7]*v[2],M[2]*v[0]+M[5]*v[1]+M[8]*v[2]]
const mulm=(A,B)=>{const o=new Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)o[3*i+j]=A[3*i]*B[j]+A[3*i+1]*B[3+j]+A[3*i+2]*B[6+j];return o}
const tr=M=>[M[0],M[3],M[6],M[1],M[4],M[7],M[2],M[5],M[8]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
// Rotation by Z yaw, Y pitch, X roll (intrinsic order of ROS rpy: R=Rz(yaw)Ry(pitch)Rx(roll)).
export function rpy(yaw=0,pitch=0,roll=0){
 const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll)
 return [cy*cp,cy*sp*sr-sy*cr,cy*sp*cr+sy*sr,sy*cp,sy*sp*sr+cy*cr,sy*sp*cr-cy*sr,-sp,cp*sr,cp*cr]
}
export function matToQuat(M){
 const t=M[0]+M[4]+M[8];let x,y,z,w
 if(t>0){const s=sqrt(t+1)*2;w=s/4;x=(M[7]-M[5])/s;y=(M[2]-M[6])/s;z=(M[3]-M[1])/s}
 else if(M[0]>M[4]&&M[0]>M[8]){const s=sqrt(1+M[0]-M[4]-M[8])*2;w=(M[7]-M[5])/s;x=s/4;y=(M[1]+M[3])/s;z=(M[2]+M[6])/s}
 else if(M[4]>M[8]){const s=sqrt(1+M[4]-M[0]-M[8])*2;w=(M[2]-M[6])/s;x=(M[1]+M[3])/s;y=s/4;z=(M[5]+M[7])/s}
 else{const s=sqrt(1+M[8]-M[0]-M[4])*2;w=(M[3]-M[1])/s;x=(M[2]+M[6])/s;y=(M[5]+M[7])/s;z=s/4}
 const l=hypot(x,y,z,w);return [x/l,y/l,z/l,w/l]
}
export function quatToMat([x,y,z,w]){
 return [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]
}
export const quatMul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]
// Rotation vector (rad) of unit quaternion q, and the exponential map.
export function quatLog(q){
 let [x,y,z,w]=q;if(w<0){x=-x;y=-y;z=-z;w=-w}
 const s=hypot(x,y,z);if(s<1e-12)return [2*x,2*y,2*z]
 const k=2*atan2(s,w)/s;return [x*k,y*k,z*k]
}
export function quatExp(v){
 const a=hypot(v[0],v[1],v[2]);if(a<1e-12)return [v[0]/2,v[1]/2,v[2]/2,1]
 const s=sin(a/2)/a;return [v[0]*s,v[1]*s,v[2]*s,cos(a/2)]
}
const conj=q=>[-q[0],-q[1],-q[2],q[3]]
// World three.js axes (X east, Y up, Z south) to ENU.
const toEnu=v=>[v[0],-v[2],v[1]]
// ------------------------------------------------------------------------------------------ IMU error models
// Parameters per grade. Units in the table: noise density N in (unit)/sqrt(Hz), bias instability BI (the flat
// bottom of the Allan deviation), turn-on bias sigma, scale error sigma, cross-axis sigma, range, bits.
// Accel in m/s^2, gyro in rad/s. ug = 9.80665e-6 m/s^2, dph = degree per hour = 4.848e-6 rad/s.
// SOURCES, checked by web search on 2026-12-22 (search result texts, not the full PDFs; page numbers not read):
//  consumer   Bosch BMI088 product flyer BST-BMI088-FL000 and data sheet BST-BMI088-DS001: accel noise 230 ug/sqrt(Hz) (typ), gyro 0.014 deg/s/sqrt(Hz),
//             zero offset over life +-30 mg (accel) and +-1 deg/s (gyro). Turn-on sigma = offset / 3. BI 60 ug / 12 dph are NOT from the sheet (assumed).
//  automotive Analog Devices ADIS16470 data sheet: gyro ARW 0.34 deg/sqrt(h) and accel VRW 0.037 m/s/sqrt(h) (Rev. A table; not seen in Rev. C), gyro in-run bias stability 8 dph, accel 13 ug (Rev. C).
//  tactical   Analog Devices ADIS16505-x: gyro bias stability 2.3 dph and ARW 0.13 deg/sqrt(h) are listed for the ADIS16505-1 variant. Accel VRW 0.02 m/s/sqrt(h) and BI 5 ug are ASSUMED (not found).
// The model: measured = (I + S + M) * (true) + bias + white noise, then saturation and quantisation.
//  bias(t) = turn-on constant + first order Gauss-Markov with sigma_GM = BI / 0.437 and correlation time tau
//  (a Gauss-Markov process shows an Allan deviation minimum-plateau of 0.437 sigma_GM, Brown and Hwang, Introduction to Random Signals and Applied Kalman Filtering).
//  white noise per output sample sigma = N / sqrt(dt) (an averaging sensor sampled at 1/dt).
const ug=gravity*1e-6,dph=D2R/H
export const imuGrades={
 consumer:{accel:{N:230*ug,BI:60*ug,turnOn:10e-3*gravity,scale:.005,cross:.005,range:16*gravity,bits:16,tau:100},
  gyro:{N:.014*D2R,BI:12*dph,turnOn:.3*D2R,scale:.005,cross:.005,range:2000*D2R,bits:16,tau:100},
  orientation:{roll:.5*D2R,yaw:3*D2R,tau:60}},
 automotive:{accel:{N:.037/60,BI:13*ug,turnOn:8e-3*gravity,scale:.0025,cross:.002,range:8*gravity,bits:20,tau:300},
  gyro:{N:.34/60*D2R,BI:8*dph,turnOn:.2*D2R,scale:.001,cross:.001,range:450*D2R,bits:20,tau:300},
  orientation:{roll:.15*D2R,yaw:.8*D2R,tau:120}},
 tactical:{accel:{N:.02/60,BI:5*ug,turnOn:2e-3*gravity,scale:.0005,cross:.0005,range:10*gravity,bits:24,tau:600},
  gyro:{N:.13/60*D2R,BI:2.3*dph,turnOn:.05*D2R,scale:.0003,cross:.0003,range:450*D2R,bits:24,tau:600},
  orientation:{roll:.05*D2R,yaw:.3*D2R,tau:300}}
}
// ------------------------------------------------------------------------------------------ GNSS error models
// sigma per axis (m): white = independent each fix; gm = first order Gauss-Markov (atmosphere, orbit, slowly varying
// multipath), tau seconds. vert = factor for the vertical axis. vel = sigma of Doppler velocity per axis (m/s).
// latency = time from the instant of measurement to the arrival of the message (s). sats = healthy satellites in open sky.
// SOURCES, web search 2026-12-22 (search result texts, not the PDFs):
//  RTK        u-blox ZED-F9P data sheet: RTK horizontal accuracy 0.01 m + 1 ppm CEP (confirmed). The float figure (0.12 / 0.25 m) is an assumption.
//  automotive u-blox ZED-F9P data sheet lists 1.5 m CEP for non-RTK PVT (confirmed for the F9P). 1.5 m CEP for the ZED-F9R could NOT be confirmed.
//  consumer   u-blox MAX-M10S data sheet UBX-20035208: 1.5 m CEP (multi-constellation, footnote: assumes an airborne 4 g platform). The 2.5 m CEP used here (NEO-M8 class) could NOT be confirmed; it is kept as a smartphone-in-a-car assumption.
// Latency of a few tens to 100 ms and the white / correlated split are assumptions.
export const gnssGrades={
 consumer:{white:.8,gm:1.8,tau:120,vert:1.8,vel:.05,latency:.12,sats:[9,14],mask:5,mp:3.5,name:'consumer single frequency'},
 automotive:{white:.5,gm:1.0,tau:180,vert:1.6,vel:.03,latency:.06,sats:[14,24],mask:5,mp:2.5,name:'automotive dual frequency with SBAS'},
 rtk:{white:.008,gm:.004,tau:30,vert:1.8,vel:.02,latency:.05,sats:[18,32],mask:10,mp:1.2,name:'RTK fixed',float:{white:.12,gm:.25,tau:60}}
}
export const imuGradeNames=Object.keys(imuGrades),gnssGradeNames=Object.keys(gnssGrades)
// ------------------------------------------------------------------------------------------ environment (sky view)
// 1 = open sky, 0 = indoors. Cheap and from world data only:
//  garage: 0 (indoors). first world: under one of the three bridges over the motorway 0.1; in the town part 0.5 (house rows).
//  second world: from the buildings near the car: per 12 azimuth sectors the highest roof angle seen within 70 m,
//  sky = mean(1 - sin(angle)) (the share of the hemisphere above the roofs).
export function skyView(sim,cache){
 const e=sim.ego
 if(sim.garage)return {sky:0,kind:'indoor'}
 if(sim.site&&sim.world){
  if(cache&&cache.x!=null&&hypot(cache.x-e.x,cache.z-e.z)<3)return cache.value
  const sec=new Float64Array(12)
  for(const b of solidsNear(sim.world,e.x,e.z,70)){
   if(b.kind!=='building'||!(b.height>2))continue
   const dx=b.x-e.x,dz=b.z-e.z,d=max(1,hypot(dx,dz)-.5*sqrt((b.w??6)*(b.l??6))),el=atan2(b.height-1.5,d)
   const a=atan2(dx,-dz),k=((floor((a+PI)/(2*PI)*12)%12)+12)%12
   if(el>sec[k])sec[k]=el
  }
  let s=0;for(let i=0;i<12;i++)s+=1-sin(sec[i])
  s/=12
  const value={sky:s,kind:s<.12?'indoor':s<.55?'canyon':'open'}
  if(cache){cache.x=e.x;cache.z=e.z;cache.value=value}
  return value
 }
 const st=e.s
 if(st!=null){
  for(const c of crossings)if(abs(st-c)<9&&abs(e.d??0)<14)return {sky:.1,kind:'bridge'}
  if(town(st))return {sky:.5,kind:'canyon'}
 }
 return {sky:1,kind:'open'}
}
// ------------------------------------------------------------------------------------------ the instrument
function quant(v,range,bits){
 const lsb=2*range/2**bits
 return round(min(range,max(-range,v))/lsb)*lsb
}
const gmStep=(x,sigma,tau,dt,g)=>{const p=exp(-dt/tau);return p*x+sigma*sqrt(1-p*p)*g}
function axisSet(rand,par,noise,tag){
 // Fixed per run: turn-on bias, scale error, cross-axis misalignment matrix.
 if(!noise)return {bias0:[0,0,0],M:[1,0,0,0,1,0,0,0,1],gm:[0,0,0]}
 const bias0=[rand.g()*par.turnOn,rand.g()*par.turnOn,rand.g()*par.turnOn]
 const M=[1+rand.g()*par.scale,rand.g()*par.cross,rand.g()*par.cross,rand.g()*par.cross,1+rand.g()*par.scale,rand.g()*par.cross,rand.g()*par.cross,rand.g()*par.cross,1+rand.g()*par.scale]
 // Start inside the stationary distribution of the Gauss-Markov bias.
 const s=par.BI/.437
 return {bias0,M,gm:[rand.g()*s,rand.g()*s,rand.g()*s]}
}
export function createIns(sim,options={}){
 const o=options
 const noise=o.noise!==false
 const seed=o.seed??sim?.cfg?.seed??1
 const dt=o.dt??1/60
 const origin={...(o.origin??originFor(sim))}
 const gradeI=o.imu?.grade??'automotive',gradeG=o.gnss?.grade??'automotive'
 const imuP=structuredClone(imuGrades[gradeI]);if(!imuP)throw Error('Unknown IMU grade '+gradeI)
 const gp={...gnssGrades[gradeG]};if(!gnssGrades[gradeG])throw Error('Unknown GNSS grade '+gradeG)
 if(o.imu?.params)for(const k of ['accel','gyro','orientation'])Object.assign(imuP[k],o.imu.params[k]??{})
 if(o.gnss?.params)Object.assign(gp,o.gnss.params)
 const egoRef=sim?.ego??{}
 const rear=rearOffset(egoRef)
 // Mounting in the vehicle frame: origin on the road under the rear axle, x forward, y left, z up (same as lidar mounts).
 const mount={x:rear,y:0,z:.45,yaw:0,pitch:0,roll:0,...(o.imu?.mount??o.mount??{})}
 const ant={x:rear-.3,y:0,z:1.5,...(o.gnss?.mount??{})}
 const Rm=rpy(mount.yaw*D2R,mount.pitch*D2R,mount.roll*D2R) // sensor axes expressed in vehicle axes
 const hz=o.gnss?.hz??10
 const gnssEvery=max(1,round(1/(hz*dt)))
 const rI=rng(seed,'imu'),rG=rng(seed,'gnss'),rO=rng(seed,'orient')
 const A_=axisSet(rI,imuP.accel,noise),G_=axisSet(rI,imuP.gyro,noise)
 // orientation error: slowly varying small rotation vector (roll, pitch, yaw) as an AHRS output would have
 const orr=imuP.orientation,ori=noise?[rO.g()*orr.roll,rO.g()*orr.roll,rO.g()*orr.yaw]:[0,0,0]
 // GNSS state
 const gmE=[0,0,0]
 if(noise)for(let i=0;i<3;i++)gmE[i]=rG.g()*gp.gm*(i===2?gp.vert:1)
 const hist=[] // delayed truth for latency: {t, p:[e,n,u], v:[e,n,u]} of the antenna
 const cache={}
 const state={prev:null,prevOrg:null,prevVel:null,prevQ:null,prevTick:-1,prevSim:null,sky:{sky:1,kind:'open'},outageSince:null,lastDead:-1e9}
 const api={options:{...o,noise,seed,dt,hz,imuGrade:gradeI,gnssGrade:gradeG},origin,mount,antenna:ant,params:{imu:imuP,gnss:gp},
  geodetic:(e,n,u)=>geodetic(origin,e,n,u),enu:(lat,lon,alt)=>enu(origin,lat,lon,alt),
  state,reset(){state.prev=null;state.prevVel=null;state.prevQ=null;hist.length=0}}
 // ---- pose of the vehicle and of a point of the vehicle, ENU
 function pose(e){
  const b=bodyBasis(e)
  const f=toEnu([-b.back[0],-b.back[1],-b.back[2]]),l=toEnu([-b.right[0],-b.right[1],-b.right[2]]),u=toEnu(b.up)
  return [f[0],l[0],u[0],f[1],l[1],u[1],f[2],l[2],u[2]] // columns = vehicle axes in ENU
 }
 const point=(e,p)=>toEnu(localPoint(e,-p.y,p.z,rear-p.x))
 api.sample=function sample(sim2){
  const e=sim2.ego
  const t=sim2.time??sim2.tick*dt
  let Rv=pose(e),Pimu=point(e,mount),Pant=point(e,ant),Porg=point(e,{x:0,y:0,z:0})
  // discontinuity: another sim, time running backwards, or a jump larger than 200 m/s
  let jump=false
  if(state.prev&&(state.prevSim!==sim2||sim2.tick<state.prevTick||hypot(Pimu[0]-state.prev[0],Pimu[1]-state.prev[1],Pimu[2]-state.prev[2])>200*dt))jump=true
  if(jump){state.prev=null;state.prevVel=null;state.prevQ=null;hist.length=0}
  state.prevSim=sim2
  const q=matToQuat(Rv)
  // world velocity of the IMU point
  let vel
  const B=e.body
  if(B&&B.v&&B.w){
   // rigid body: physical velocity of the centre of mass and its turn rate (world, simulator axes). Contact pushes of
   // the collision code move the position but are no motion of the car, so they must not become acceleration.
   const com=comOf(e)
   const rr=[Pimu[0]-com[0],Pimu[1]-com[1],Pimu[2]-com[2]] // ENU
   const w=toEnu(B.w),v=toEnu(B.v),c=cross(w,rr)
   vel=[v[0]+c[0],v[1]+c[1],v[2]+c[2]]
  }else if(state.prev){
   vel=[(Pimu[0]-state.prev[0])/dt,(Pimu[1]-state.prev[1])/dt,(Pimu[2]-state.prev[2])/dt]
  }else{
   // first sample: speed along the heading, as the simulator moves a flat start
   const sp=e.v??0,ff=[Rv[0],Rv[3],Rv[6]]
   vel=[sp*ff[0],sp*ff[1],sp*ff[2]]
  }
  const warm=state.prevVel==null
  const prevVel=state.prevVel??vel
  const aW=[(vel[0]-prevVel[0])/dt,(vel[1]-prevVel[1])/dt,(vel[2]-prevVel[2])/dt]
  // specific force in vehicle axes, at the IMU point: f = R^T (a - g), g = (0,0,-9.80665)
  const fV=mulTv(Rv,[aW[0],aW[1],aW[2]+gravity])
  // angular rate: relative rotation between the previous and this orientation, in vehicle axes
  const wV=state.prevQ?quatLog(quatMul(conj(state.prevQ),q)).map(x=>x/dt):[0,0,0]
  // truth in sensor axes
  const fS=mulTv(Rm,fV),wS=mulTv(Rm,wV)
  // ---- error model
  const aOut=[0,0,0],gOut=[0,0,0]
  if(noise){
   const sa=imuP.accel,sg=imuP.gyro
   for(let i=0;i<3;i++){
    A_.gm[i]=gmStep(A_.gm[i],sa.BI/.437,sa.tau,dt,rI.g())
    G_.gm[i]=gmStep(G_.gm[i],sg.BI/.437,sg.tau,dt,rI.g())
   }
   const ma=mulv(A_.M,fS),mg=mulv(G_.M,wS)
   for(let i=0;i<3;i++){
    aOut[i]=quant(ma[i]+A_.bias0[i]+A_.gm[i]+rI.g()*sa.N/sqrt(dt),sa.range,sa.bits)
    gOut[i]=quant(mg[i]+G_.bias0[i]+G_.gm[i]+rI.g()*sg.N/sqrt(dt),sg.range,sg.bits)
   }
  }else{for(let i=0;i<3;i++){aOut[i]=fS[i];gOut[i]=wS[i]}}
  // orientation of the sensor in ENU, with a slowly varying error (AHRS output)
  const qs=quatMul(q,matToQuat(Rm))
  let qOut=qs
  if(noise){
   for(let i=0;i<3;i++)ori[i]=gmStep(ori[i],i<2?orr.roll:orr.yaw,orr.tau,dt,rO.g())
   qOut=quatMul(quatExp(ori),qs)
  }
  const cvA=noise?[sq(imuP.accel.N/sqrt(dt))+sq(imuP.accel.BI/.437)+sq(imuP.accel.turnOn)]:[0]
  const cvG=noise?[sq(imuP.gyro.N/sqrt(dt))+sq(imuP.gyro.BI/.437)+sq(imuP.gyro.turnOn)]:[0]
  const cvO=noise?[sq(orr.roll),sq(orr.yaw)]:[0,0]
  const diag=(a,b=a,c=a)=>[a,0,0,0,b,0,0,0,c]
  const imu={accel:aOut,gyro:gOut,orientation:qOut,
   accelCov:diag(cvA[0]),gyroCov:diag(cvG[0]),orientationCov:diag(cvO[0],cvO[0],cvO[1])}
  // ---- GNSS
  const vOrg=velAt(e,Porg,Pimu,vel,wV,Rv),vAnt=velAt(e,Pant,Pimu,vel,wV,Rv)
  hist.push({t,p:Pant,v:vAnt})
  const keep=ceilSteps((gp.latency??0)/dt)+3
  while(hist.length>keep)hist.shift()
  let gnss=null,gnssTruth=null
  const tick=sim2.tick??0
  if(tick%gnssEvery===0){
   state.sky=skyView(sim2,cache)
   gnss=gnssEpoch(t,state.sky)
  }
  const out={t,imu,gnss,truth:{
   tick,pos:Porg,vel:vOrg,antenna:Pant,imuPos:Pimu,lla:geodetic(origin,Porg[0],Porg[1],Porg[2]),
   velImu:vel,accelWorld:aW,specificForce:fS,gyro:wS,orientation:qs,
   bearing:atan2(Rv[0],Rv[3]),yaw:atan2(Rv[3],Rv[0]),pitch:asin(max(-1,min(1,-Rv[6]))),roll:atan2(Rv[7],Rv[8]),speed:hypot(vOrg[0],vOrg[1],vOrg[2]),
   sky:state.sky.sky,env:state.sky.kind,contact:!!sim2.contact,discontinuity:jump,warmup:warm,gnss:gnssTruth}}
  state.prev=Pimu;state.prevOrg=Porg;state.prevVel=vel;state.prevQ=q;state.prevTick=tick
  return out

  function gnssEpoch(t,sky){
   const base=gp.sats,openSats=base[0]+(base[1]-base[0])*rG.u()
   const vis=sky.sky
   // outage: indoors, or almost no sky; and 2 s of reacquisition after any outage
   const dead=vis<.12
   if(dead)state.lastDead=t
   const re=!dead&&t-(state.lastDead??-1e9)<(gradeG==='rtk'?8:2.5)
   gnssTruth={sky:vis,outage:dead||re,reason:dead?sky.kind:re?'reacquisition':''}
   if(dead||re)return null
   // delayed measurement instant
   const tm=t-(gp.latency??0)
   // linear interpolation between the two stored steps around the measurement instant
   let h=hist[0]
   for(let i=hist.length-1;i>=0;i--)if(hist[i].t<=tm+1e-9){
    h=hist[i];const n=hist[i+1]
    if(n&&n.t>h.t){const k=(tm-h.t)/(n.t-h.t);h={t:tm,p:h.p.map((x,j)=>x+k*(n.p[j]-x)),v:h.v.map((x,j)=>x+k*(n.v[j]-x))}}
    break
   }
   let white=gp.white,gm=gp.gm,tau=gp.tau,mode=gradeG==='rtk'?'rtk-fixed':'single',status=0
   const mpx=1+(1-vis)*(gp.mp-1)*1.5 // multipath: bigger errors the less sky is seen (consumer, half sky: white x2.9, correlated x1.7)
   if(gradeG==='rtk'){
    if(vis<.65){mode='rtk-float';white=gp.float.white;gm=gp.float.gm;tau=gp.float.tau;status=2}
    else status=2
    if(vis<.3){mode='single';white=.8;gm=1.5;tau=120;status=0}
   }else if(gradeG==='automotive')status=1
   const sats=max(4,round(openSats*(.25+.75*vis)))
   const dts=gnssEvery*dt
   const err=[0,0,0],sigma=[0,0,0]
   for(let i=0;i<3;i++){
    const vz=i===2?gp.vert:1,wm=white*vz*mpx,gs=gm*vz*sqrt(mpx)
    if(noise){
     gmE[i]=gmStep(gmE[i],gs,tau,dts,rG.g())
     err[i]=gmE[i]+rG.g()*wm
    }
    sigma[i]=noise?sqrt(wm*wm+gs*gs):0
   }
   const ve=[0,0,0]
   if(noise)for(let i=0;i<3;i++)ve[i]=rG.g()*gp.vel*(i===2?1.6:1)*mpx
   const pe=[h.p[0]+err[0],h.p[1]+err[1],h.p[2]+err[2]]
   const ll=geodetic(origin,pe[0],pe[1],pe[2])
   gnssTruth.mode=mode;gnssTruth.err=err
   return {lat:ll.lat,lon:ll.lon,alt:ll.alt,cov:[sigma[0]**2,0,0,0,sigma[1]**2,0,0,0,sigma[2]**2],status,mode,vel:[h.v[0]+ve[0],h.v[1]+ve[1],h.v[2]+ve[2]],sats,
    hdop:+(max(.6,.8+3*(1-vis))).toFixed(2),stamp:h.t,latency:gp.latency??0}
  }
 }
 return api
}
const sq=x=>x*x,ceilSteps=x=>Math.ceil(x)
// Velocity of another point on the rigid vehicle: v + w x r (all in ENU; w from vehicle axes).
function velAt(e,Pa,Pi,vI,wV,Rv){
 const w=mulv(Rv,wV),r=[Pa[0]-Pi[0],Pa[1]-Pi[1],Pa[2]-Pi[2]],c=cross(w,r)
 return [vI[0]+c[0],vI[1]+c[1],vI[2]+c[2]]
}
// Centre of mass of the rigid body in ENU. body.js: x = e.x, z = e.z, height above the ground plane y = B.y + cg * up.y.
function comOf(e){
 const B=e.body,b=bodyBasis(e),cg=spec(e).cg
 return toEnu([e.x,B.y+cg*b.up[1],e.z])
}
// ------------------------------------------------------------------------------------------ files
export const insConvention='IMU and GNSS of the vehicle, ROS REP-103 axes: x forward, y left, z up; world ENU (x east, y north, z up). frames[].ins holds one row per 60 Hz tick since the previous recorded frame. t seconds, a specific force m/s^2 (rest reads +9.80665 on z), w rad/s, q orientation [x,y,z,w] of the IMU in ENU, p truth position of the rear axle on the road in ENU metres relative to the world origin, b truth compass bearing (rad, clockwise from north), g a GNSS fix (lat, lon degrees WGS84, alt m, v east/north/up m/s, s one sigma east/north/up m, st NavSatStatus -1/0/1/2, n satellites, m mode). g is missing between fixes and during outages. meta.ins gives origin, mounting, grades and seed.'
const rd=(x,n)=>Math.round(x*10**n)/10**n
export function insRecord(s){
 const o={t:rd(s.t,4),a:s.imu.accel.map(x=>rd(x,5)),w:s.imu.gyro.map(x=>rd(x,6)),q:s.imu.orientation.map(x=>rd(x,6)),p:s.truth.pos.map(x=>rd(x,3)),b:rd(s.truth.bearing,5)}
 const g=s.gnss
 if(g)o.g={lat:rd(g.lat,9),lon:rd(g.lon,9),alt:rd(g.alt,3),v:g.vel.map(x=>rd(x,3)),s:[g.cov[0],g.cov[4],g.cov[8]].map(x=>rd(Math.sqrt(x),3)),st:g.status,n:g.sats,m:g.mode}
 return o
}
export const csvHeader='t,ax,ay,az,gx,gy,gz,qx,qy,qz,qw,fix_lat,fix_lon,fix_alt,fix_ve,fix_vn,fix_vu,sigma_e,sigma_n,sigma_u,status,sats,truth_e,truth_n,truth_u,truth_bearing,truth_pitch,truth_roll,truth_sky,contact'
export function insCsv(rows){
 const L=[csvHeader]
 for(const s of rows){
  const g=s.gnss,t=s.truth,f=(x,n=6)=>x==null?'':x.toFixed(n)
  L.push([f(s.t,4),...s.imu.accel.map(x=>f(x,5)),...s.imu.gyro.map(x=>f(x,6)),...s.imu.orientation.map(x=>f(x,6)),
   g?f(g.lat,9):'',g?f(g.lon,9):'',g?f(g.alt,3):'',...(g?g.vel.map(x=>f(x,3)):['','','']),...(g?[g.cov[0],g.cov[4],g.cov[8]].map(x=>f(Math.sqrt(x),3)):['','','']),g?g.status:'',g?g.sats:'',
   ...t.pos.map(x=>f(x,3)),f(t.bearing,5),f(t.pitch,5),f(t.roll,5),f(t.sky,2),t.contact?1:0].join(','))
 }
 return L.join('\n')+'\n'
}
// Replay: the recorded rows of the frame with this tick (the last row is the sample of that very tick), or null.
export function insReplayRow(meta,tick){
 if(!meta?.ins||!Array.isArray(meta.frames))return null
 const k=meta.frames.findIndex(x=>x.tick===tick),r=k<0?null:meta.frames[k].ins?.at(-1)
 if(!r||r.g)return r??null
 // The receiver is slower than the pictures: show its last fix with its age, at most two seconds back.
 let back=0;for(let i=k;i>=0&&back<=120;i--){const l=meta.frames[i].ins??[];for(let j=l.length-(i===k?2:1);j>=0;j--)if(++back<=120&&l[j].g)return {...r,g:l[j].g,age:back/60}}
 return r
}
export function insReplayText(r){
 if(!r)return 'IMU + GPS: no row for this frame'
 const n=(a,d)=>a.map(x=>x.toFixed(d).padStart(7)).join(' ')
 return 'IMU accel '+n(r.a,2)+' m/s²\n    turn  '+n(r.w.map(x=>x*180/Math.PI),1)+' °/s\n'+(r.g?'GPS '+r.g.lat.toFixed(7)+', '+r.g.lon.toFixed(7)+' · '+r.g.alt.toFixed(1)+' m · ±'+r.g.s[0].toFixed(2)+' m · '+r.g.n+' sat · '+r.g.m+(r.age?' · '+r.age.toFixed(2)+' s ago':''):'GPS no fix')+'\ntruth '+n(r.p,1)+' m ENU · bearing '+(r.b*180/Math.PI).toFixed(0)+'°'
}
