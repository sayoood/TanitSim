// Lidar models, scan patterns, link budget and point assembly. Pure logic, no three import.
// Frames: sensor and vehicle frames are x forward, y left, z up. Vehicle origin is the rear axle on the ground.
// Azimuth is measured from +x towards +y (left). All noise is a pure function of tick, sensor salt and beam.
// Numbers come from public data sheets (see docs/notes-111/sensors.md); entries marked `assumed` are not published.
const {PI,sin,cos,tan,atan2,sqrt,exp,log,min,max,abs,round,floor,ceil,hypot}=Math
const rad=d=>d*PI/180

// ---- deterministic randomness -------------------------------------------------------------
export function hash32(a,b=0,c=0,d=0){
 let h=Math.imul(a|0,0x9E3779B1)^Math.imul(b|0,0x85EBCA6B)^Math.imul(c|0,0xC2B2AE35)^Math.imul(d|0,0x27D4EB2F)
 h^=h>>>16;h=Math.imul(h,0x7FEB352D);h^=h>>>15;h=Math.imul(h,0x846CA68B);h^=h>>>16
 return h>>>0
}
export const unit=(a,b,c,d)=>(hash32(a,b,c,d)+.5)/4294967296
export function gauss(a,b,c,d){
 const u=unit(a,b,c,d*2),v=unit(a,b,c,d*2+1)
 return sqrt(-2*log(u))*cos(2*PI*v)
}
export function saltOf(id){let s=7;for(const ch of String(id))s=(Math.imul(s,131)+ch.charCodeAt(0))|0;return s>>>0}

// ---- channel tables -----------------------------------------------------------------------
const uniform=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1))
// Piecewise density tables for the two 128 channel rotating sensors. The vendors publish
// the exact angles only in the user manuals; these tables follow the stated total span and the
// stated minimum spacing and are marked as approximated.
function segments(list){
 const out=[]
 for(const [a,b,n,last] of list){
  for(let i=0;i<n;i++)out.push(a+(b-a)*i/(last?n-1:n))
 }
 return out
}
export const vlp16Elevations=[-15,1,-13,3,-11,5,-9,7,-7,9,-5,11,-3,13,-1,15]
export const vls128Elevations=segments([[-25,-15,12],[-15,-6,22],[-6,2,60],[2,10,22],[10,15,12,true]])
export const pandar128Elevations=segments([[-25,-14,16],[-14,-6,16],[-6,2,64],[2,8,20],[8,15,12,true]])
export const at128Elevations=uniform(-12.7,12.7,128)

// ---- models -------------------------------------------------------------------------------
// range10: range in metres at which a 10 % Lambertian target facing the sensor is detected with 90 % probability in clear air.
export const lidars={
 at128p:{
  id:'at128p',name:'Hesai AT128P',maker:'Hesai',kind:'mirror',wavelength:905,channels:128,
  az:[-60,60],el:[-12.7,12.7],azStep:.1,elevations:at128Elevations,columns:1200,rates:[10],rate:10,
  range10:200,rangeMax:250,rangeMin:.5,sigma:.03,accuracy:.05,divergence:[.1,.2],returns:['strongest','last','first','dual'],
  taps:5,intensity:'hesai',points:1536000,housing:{size:[.136,.114,.049],shape:'box'},
  source:['https://hesaitech.com/en/AT128','https://www.hesaitech.com/wp-content/uploads/2026/01/AT128P_User_Manual_A02-en-260110.pdf'],
  assumed:['divergence','sun background','mirror sweep is modelled linear in time']
 },
 ft120:{
  id:'ft120',name:'Hesai FT120',maker:'Hesai',kind:'flash',wavelength:940,channels:120,
  az:[-50,50],el:[-37.5,37.5],cols:160,rows:120,elevations:null,rates:[10],rate:10,
  range10:22,rangeMax:100,rangeMin:.1,sigma:.025,accuracy:.05,divergence:[.625,.625],returns:['strongest','last','first','dual'],
  taps:5,intensity:'hesai',points:192000,housing:{size:[.094,.066,.036],shape:'box'},
  source:['https://hesaitech.com/product/ft120','https://hesaitech.com/wp-content/uploads/FT120_User_Manual_F01-en-240920-1.pdf'],
  assumed:['wavelength','divergence = pixel pitch','sigma']
 },
 vlp16:{
  id:'vlp16',name:'Velodyne VLP-16',maker:'Velodyne',kind:'rotating',wavelength:903,channels:16,
  az:[-180,180],el:[-15,15],elevations:vlp16Elevations,rates:[5,10,20],rate:10,cycle:55.296e-6,shot:2.304e-6,
  range10:35,rangeMax:100,rangeMin:.5,sigma:.02,accuracy:.03,divergence:[.17,.17],returns:['strongest','last','dual'],
  intensity:'velodyne',points:300000,housing:{size:[.1033,.1033,.0717],shape:'puck'},
  source:['https://manualmachine.com/velodyne/vlp16/20041274-user-manual','https://autowareauto.readthedocs.io/en/release/vlp16__data_8hpp_source.html'],
  assumed:['range10 (100 m is quoted for bright targets)','divergence']
 },
 vls128:{
  id:'vls128',name:'Velodyne Alpha Prime VLS-128',maker:'Velodyne',kind:'rotating',wavelength:903,channels:128,
  az:[-180,180],el:[-25,15],elevations:vls128Elevations,rates:[5,10,20],rate:10,cycle:null,groups:16,
  range10:220,rangeMax:300,rangeMin:1,sigma:.02,accuracy:.03,divergence:[.1,.11],returns:['strongest','last','dual'],
  intensity:'velodyne',points:2400000,housing:{size:[.1655,.1655,.1],shape:'puck'},
  source:['https://cdn.shopify.com/s/files/1/1750/5061/files/VelodyneLidar_AlphaPrime_Datasheet.pdf'],
  assumed:['channel angles approximated from the stated 40 degree span and 0.11 degree minimum spacing','divergence','group timing']
 },
 pandar128:{
  id:'pandar128',name:'Hesai Pandar128',maker:'Hesai',kind:'rotating',wavelength:905,channels:128,
  az:[-180,180],el:[-25,15],elevations:pandar128Elevations,rates:[5,10,20],rate:10,cycle:null,groups:16,
  range10:200,rangeMax:230,rangeMin:.3,sigma:.02,accuracy:.05,divergence:[.1,.125],returns:['strongest','last','dual'],
  intensity:'hesai',points:2304000,housing:{size:[.115,.115,.1],shape:'puck'},
  source:['https://www.hesaitech.com/product/pandar128/'],
  assumed:['channel angles approximated','divergence','group timing']
 }
}
export const lidarIds=Object.keys(lidars)

// ---- scan pattern -------------------------------------------------------------------------
// Returns beams in firing order: az/el (rad, sensor frame), t (s from scan start), ring (rank by elevation).
export function scanPattern(model,{rate,startAz=180}={}){
 const m=typeof model==='string'?lidars[model]:model
 if(!m)throw Error('Unknown lidar model')
 const hz=rate??m.rate
 if(!m.rates.includes(hz))throw Error(m.name+' does not run at '+hz+' Hz')
 let n,az,el,t,ring
 if(m.kind==='flash'){
  n=m.cols*m.rows
  az=new Float32Array(n);el=new Float32Array(n);t=new Float32Array(n);ring=new Uint16Array(n)
  const sa=(m.az[1]-m.az[0])/m.cols,se=(m.el[1]-m.el[0])/m.rows
  for(let r=0;r<m.rows;r++)for(let c=0;c<m.cols;c++){
   const i=r*m.cols+c
   az[i]=rad(m.az[1]-(c+.5)*sa);el[i]=rad(m.el[1]-(r+.5)*se);t[i]=0;ring[i]=m.rows-1-r
  }
 }else if(m.kind==='mirror'){
  const cols=m.columns,ch=m.channels
  n=cols*ch
  az=new Float32Array(n);el=new Float32Array(n);t=new Float32Array(n);ring=new Uint16Array(n)
  const T=1/hz
  for(let c=0;c<cols;c++)for(let k=0;k<ch;k++){
   const i=c*ch+k
   az[i]=rad(m.az[1]-(c+.5)*m.azStep);el[i]=rad(m.elevations[k]);t[i]=(c+.5)/cols*T;ring[i]=k
  }
 }else{
  const ch=m.channels,N=m.cycle?round(1/(hz*m.cycle)):round(360/(.2*10/hz)) // firing cycles per revolution
  n=N*ch
  az=new Float32Array(n);el=new Float32Array(n);t=new Float32Array(n);ring=new Uint16Array(n)
  const T=1/hz,cyc=m.cycle??T/N
  // Elevation rank for the ring index; firing order follows the vendor sequence.
  const order=[...m.elevations.keys()].sort((a,b)=>m.elevations[a]-m.elevations[b]),rank=new Uint16Array(ch)
  order.forEach((k,r)=>rank[k]=r)
  let slot
  if(m.cycle)slot=k=>k*m.shot
  else{const g=m.groups,span=cyc*.72;slot=k=>((k*11)%g)*span/g} // vendor groups fire spread over the cycle
  for(let c=0;c<N;c++)for(let k=0;k<ch;k++){
   const i=c*ch+k,dt=c*cyc+slot(k)
   // Rotation is clockwise seen from above, so azimuth falls with time.
   let a=startAz-360*dt/T
   a=((a+180)%360+360)%360-180
   az[i]=rad(a);el[i]=rad(m.elevations[k]);t[i]=dt;ring[i]=rank[k]
  }
 }
 return {n,az,el,t,ring,rate:hz,period:1/hz,refTime:m.kind==='flash'?0:1/hz,model:m.id}
}
export const beamDir=(az,el)=>[cos(el)*cos(az),cos(el)*sin(az),sin(el)]

// Beam table in the layout of the GPU data texture: 4 floats per beam (az, el, t, ring).
export const BEAM_COLS=2048
export function beamTable(p){
 const rows=ceil(p.n/BEAM_COLS),data=new Float32Array(BEAM_COLS*rows*4)
 for(let i=0;i<p.n;i++){data[4*i]=p.az[i];data[4*i+1]=p.el[i];data[4*i+2]=p.t[i];data[4*i+3]=p.ring[i]}
 return {width:BEAM_COLS,height:rows,data}
}

// ---- render faces -------------------------------------------------------------------------
// Perspective faces (yaw about z, pitch 0) that cover every beam with a margin. Each face is an
// off-axis frustum: tangents l,r,b,t at unit distance.
export function planFaces(p,{pixelDeg,margin=1.6,maxFaceDeg=128,cap=2400}={}){
 let a0=Infinity,a1=-Infinity,full=false
 const azs=p.az
 // A 360 degree span has no gap; otherwise take the extremes.
 let spanMin=Infinity,spanMax=-Infinity
 for(let i=0;i<p.n;i+=max(1,floor(p.n/4096))){spanMin=min(spanMin,azs[i]);spanMax=max(spanMax,azs[i])}
 const span=(spanMax-spanMin)*180/PI
 full=span>330
 a0=full?-PI:spanMin;a1=full?PI:spanMax
 const nf=max(1,ceil((a1-a0)*180/PI/maxFaceDeg-1e-6))
 const faces=[]
 for(let j=0;j<nf;j++)faces.push({yaw:a0+(j+.5)*(a1-a0)/nf,l:Infinity,r:-Infinity,b:Infinity,t:-Infinity})
 const width=(a1-a0)/nf
 for(let i=0;i<p.n;i++){
  let j=floor((azs[i]-a0)/width);j=min(nf-1,max(0,j))
  const f=faces[j],d=beamDir(azs[i],p.el[i])
  const fw=d[0]*cos(f.yaw)+d[1]*sin(f.yaw)
  if(fw<=.05)continue
  const rx=d[0]*sin(f.yaw)-d[1]*cos(f.yaw) // camera right = f x up
  const u=rx/fw,v=d[2]/fw
  f.l=min(f.l,u);f.r=max(f.r,u);f.b=min(f.b,v);f.t=max(f.t,v)
 }
 const m=tan(rad(margin)),tp=tan(rad(pixelDeg))
 let x0=0,H=0
 for(const f of faces){
  f.l-=m;f.r+=m;f.b-=m;f.t+=m
  f.w=min(cap,max(8,ceil((f.r-f.l)/tp)));f.h=min(cap,max(8,ceil((f.t-f.b)/tp)))
  f.x0=x0;x0+=f.w;H=max(H,f.h)
 }
 return {faces,width:x0,height:H}
}
export const pixelDegFor=m=>{
 const azStep=m.kind==='flash'?.3:m.kind==='mirror'?m.azStep:(m.az[1]-m.az[0])/(m.cycle?1808:1800)
 return min(.35,max(.12,azStep*.9))
}

// ---- atmosphere and link budget -----------------------------------------------------------
// One-way extinction coefficient (1/m) at 905 nm from the weather object (rain, fog, snow in 0..1).
export function extinction(w={}){
 const rain=w.rain||0,fog=w.fog||0,snow=w.snow||0
 const R=rain*40,S=snow*10
 const V=3000*(1-min(1,fog))**3+30
 const aFog=fog>.001?3.912/V:0
 return 1e-4+aFog+(R>0?1.076e-3*R**.67:0)+(S>0?3.1e-3*S**.74:0)
}
// Sun background lowers the margin. Elevation from the hour as the renderer does.
export function sunLevel(w={}){
 const e=sin(((w.hour??12)-6)*PI/12),day=min(1,max(0,(e+.14)*3.1))
 return day*(1-min(1,w.clouds??0)*.7)*(w.sun??1)
}
const LOGK=3,DELTA=log(9)/3
export const detectProb=S=>S<=0?0:1/(1+exp(-LOGK*(log(S)+DELTA)))
// Normalized signal: 1 means a 10 % target at range10 in clear air (90 % detection).
export const signal=(m,rhoApp,r)=>rhoApp/.1*(m.range10/max(r,.05))**2
// Range at which a target of reflectivity rho reaches S=1, including atmosphere and sun.
export function rangeAt(m,rho,alpha=0,sun=0){
 let lo=.1,hi=1e4
 const gain=1-.35*sun
 for(let i=0;i<70;i++){
  const mid=(lo+hi)/2,S=gain*rho*exp(-2*alpha*mid)/.1*(m.range10/mid)**2
  if(S>1)lo=mid;else hi=mid
 }
 return min(m.rangeMax,(lo+hi)/2)
}
export function intensityByte(kind,rho){
 if(kind==='velodyne'){
  if(rho<=1)return round(max(0,rho)*100)
  return min(255,round(100+155*(1-exp(-(rho-1)/6))))
 }
 return min(255,round(max(0,rho)*255))
}

// ---- point assembly -----------------------------------------------------------------------
export const unpackCode=c=>({cls:floor(c/65536),id:c%65536})
export const unpackA=a=>({fill:(a%256)/255,cos:(floor(a/256)%256)/255,flags:floor(a/65536)})

// Rotation of a vehicle-frame mount: yaw (left+), pitch (up+, nose up), roll (right side down+).
export function mountRotation(mount){
 const y=rad(mount.yaw||0),p=-rad(mount.pitch||0),r=rad(mount.roll||0)
 const cy=cos(y),sy=sin(y),cp=cos(p),sp=sin(p),cr=cos(r),sr=sin(r)
 // R = Rz(yaw) Ry(pitch) Rx(roll), pitch about +y rotates +x towards -z for positive angle, so nose-up uses -pitch.
 return [
  [cy*cp,cy*sp*sr-sy*cr,cy*sp*cr+sy*sr],
  [sy*cp,sy*sp*sr+cy*cr,sy*sp*cr-cy*sr],
  [-sp,cp*sr,cp*cr]
 ]
}
const mul=(R,v)=>[R[0][0]*v[0]+R[0][1]*v[1]+R[0][2]*v[2],R[1][0]*v[0]+R[1][1]*v[1]+R[1][2]*v[2],R[2][0]*v[0]+R[2][1]*v[1]+R[2][2]*v[2]]

// Turns the two raw GPU returns per beam into a point cloud with the sensor's statistics.
// raw: [first,last] Float32Array (RGBA per beam: range, apparent reflectivity, class*65536+id, fill|cos|flags). ctx: {tick, salt, weather, mode, p (scan pattern), mount}
export function assemble(model,raw,ctx){
 const m=typeof model==='string'?lidars[model]:model,p=ctx.p,mount=ctx.mount,mode=ctx.mode||'strongest'
 const alpha=ctx.alpha??extinction(ctx.weather),sun=ctx.sun??sunLevel(ctx.weather),tick=ctx.tick|0,salt=ctx.salt|0
 const gain=1-.35*sun,rangeMax=ctx.rangeMax??m.rangeMax
 const R=mountRotation(mount),mp=[mount.x,mount.y,mount.z]
 const dual=mode==='dual',cap=p.n*(dual?2:1)+(ctx.backscatter===false?0:p.n>>4)
 const xyz=new Float32Array(3*cap),local=new Float32Array(3*cap),inten=new Uint8Array(cap),ring=new Uint16Array(cap),
  time=new Float32Array(cap),ret=new Uint8Array(cap),label=new Uint16Array(cap),cls=new Uint8Array(cap),range=new Float32Array(cap),snr=new Float32Array(cap)
 let n=0
 // Particles in the near field return only when the air is really loaded (visibility below about 1.3 km).
 const wetBack=ctx.backscatter===false?0:1-exp(-4*max(0,alpha-.003))
 const emit=(i,r,rho,code,kind,rt,cosT,fill,S)=>{
  const noise=m.sigma*(.6+.4/sqrt(max(S,.25)))/sqrt(max(.35,cosT))
  const rr=r+noise*gauss(tick,salt,i,1)
  if(rr<m.rangeMin||rr>rangeMax)return false
  const ar=p.az[i],er=p.el[i],ce=cos(er),d=[ce*cos(ar),ce*sin(ar),sin(er)]
  const sx=d[0]*rr,sy=d[1]*rr,sz=d[2]*rr
  const v=mul(R,[sx,sy,sz])
  local[3*n]=sx;local[3*n+1]=sy;local[3*n+2]=sz
  xyz[3*n]=v[0]+mp[0];xyz[3*n+1]=v[1]+mp[1];xyz[3*n+2]=v[2]+mp[2]
  const rhoN=max(0,rho*(1+(.035+.07/sqrt(max(S,.25)))*gauss(tick,salt,i,3)))
  inten[n]=intensityByte(m.intensity,rhoN)
  ring[n]=p.ring[i];time[n]=p.t[i];ret[n]=rt;label[n]=code.id;cls[n]=code.cls&15;range[n]=rr;snr[n]=S
  n++
  return true
 }
 for(let i=0;i<p.n;i++){
  const cand=[]
  // Backscatter from rain, fog and snow in front of the aperture. Weak, close, drawn per beam.
  if(wetBack>0&&unit(tick,salt,i,5)<wetBack){
   const rb=m.rangeMin+.3+unit(tick,salt,i,6)*7
   const u7=unit(tick,salt,i,7)
   cand.push({r:rb,rho:.02+.05*u7,S:.5+2.5*u7,code:{id:0,cls:15},cos:1,back:true})
  }
  for(let k=0;k<2;k++){
   const o=4*i,r=raw[k][o]
   if(!(r>0))continue
   if(k===1&&abs(r-raw[0][o])<.05)continue
   const rho=raw[k][o+1],code=raw[k][o+2],a=unpackA(raw[k][o+3])
   cand.push({r,rho,S:gain*signal(m,rho,r),code:unpackCode(code),cos:a.cos,fill:a.fill,flags:a.flags})
  }
  const det=[]
  for(const [j,c] of cand.entries()){
   if(c.r>rangeMax*1.02)continue
   // Sun photons add shot noise: weak returns are dropped more often.
   const pd=detectProb(c.S)
   if(unit(tick,salt,i,10+j)<pd)det.push(c)
  }
  if(!det.length)continue
  const first=det[0],last=det[det.length-1]
  let strongest=det[0]
  for(const c of det)if(c.S>strongest.S&&!c.back)strongest=c
  const pick=c=>emit(i,c.r,c.rho,c.code,0,0,c.cos,c.fill,c.S)
  const mk=[]
  if(mode==='first')mk.push([first,1])
  else if(mode==='last')mk.push([last,1])
  else if(mode==='dual'){mk.push([strongest,1]);if(last!==strongest)mk.push([last,2])}
  else mk.push([strongest,1])
  for(const [c,rt] of mk){
   emit(i,c.r,c.rho,c.code,0,rt,c.cos,c.fill,c.S)
  }
 }
 return {n,model:m.id,xyz:xyz.subarray(0,3*n),local:local.subarray(0,3*n),intensity:inten.subarray(0,n),ring:ring.subarray(0,n),time:time.subarray(0,n),
  ret:ret.subarray(0,n),label:label.subarray(0,n),cls:cls.subarray(0,n),range:range.subarray(0,n),snr:snr.subarray(0,n),
  meta:{model:m.id,tick,period:p.period,rate:p.rate,mount:{...mount},mode,alpha,sun}}
}

// Motion compensation: move each point into the vehicle frame at scan time `ref` (seconds).
// v: forward speed m/s, yawRate: rad/s left positive. Constant velocity and rate.
// A point shot at time t was seen from a pose that is (v dt, yaw*dt) ahead of the reference pose, dt=t-ref.
export function deskew(cloud,v,yawRate,ref=0){
 const out=new Float32Array(cloud.xyz.length)
 for(let i=0;i<cloud.n;i++){
  const dt=cloud.time[i]-ref,a=yawRate*dt,c=cos(a),s=sin(a)
  const x=cloud.xyz[3*i],y=cloud.xyz[3*i+1]
  out[3*i]=c*x-s*y+v*dt
  out[3*i+1]=s*x+c*y
  out[3*i+2]=cloud.xyz[3*i+2]
 }
 return out
}

// ---- mounting on the ego vehicles ---------------------------------------------------------
// Body numbers from catalog.js: [width, height, length], rear axle offset from the body centre.
const bodies={
 concept:{w:2.21,h:1.31,l:4.357,rear:1.4,roofX:.5,hood:.62},
 a6:{w:2.137,h:1.467,l:4.928,rear:1.475,roofX:.55,hood:.58},
 avant:{w:2.137,h:1.527,l:4.928,rear:1.475,roofX:.55,hood:.58},
 q4:{w:2.108,h:1.632,l:4.588,rear:1.324,roofX:.5,hood:.66}
}
export const bodyOf=model=>bodies[bodies[model]?model:'concept']
// Defaults: AT128P directly behind the upper windshield edge on the roof, FT120 in the front bumper.
export function defaultMounts(model){
 const b=bodyOf(model),front=b.rear+b.l/2
 return [
  {id:'roof',model:'at128p',mount:{x:b.rear+b.roofX,y:0,z:b.h-.012+.049/2,yaw:0,pitch:-.5,roll:0},hz:10,enabled:true,mode:'strongest'},
  {id:'bumper',model:'ft120',mount:{x:front-.06,y:0,z:b.hood-.04,yaw:0,pitch:0,roll:0},hz:10,enabled:true,mode:'strongest'}
 ]
}

// ---- cloud geometry helpers ---------------------------------------------------------------
export function vehicleToWorld(ego,rear,x,y,z){
 // ego.x,z is the body centre; forward = (sin h, -cos h), left = (-cos h, -sin h)
 const f=x-rear,s=sin(ego.h),c=cos(ego.h)
 return [ego.x+f*s-y*c,z,ego.z-f*c-y*s]
}
export function sensorHeight(model,mount){return mount.z}
