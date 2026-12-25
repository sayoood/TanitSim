// Geometry of the surround view: camera mounts, equidistant fisheye model, top view mapping, guide lines,
// ultrasonic distance arcs. Pure logic. Car frame: origin at the body centre on the ground, x forward, y left, z up.
// Rig convention for mounts as in rig.js: right/up/forward from the body centre, yaw right positive (degrees), pitch up positive.
import {bodyOf} from './lidar-models.js'
const {PI,sin,cos,tan,atan2,hypot,min,max,sqrt,abs}=Math
const rad=d=>d*PI/180

// Real mounting places: grille badge, tailgate handle, both mirrors. Dimensions from catalog.js through bodyOf().
export function surroundMounts(model='q4'){
 const b=bodyOf(model),half=b.w/2
 const mirror={x:model==='q4'?.74:model==='concept'?.5:.62,y:half-.06}
 const front=b.l/2-.03,rear=-(b.l/2-.03)
 const pitchSide=-62
 return [
  {name:'SV_FRONT',forward:front,right:0,up:model==='q4'?.74:.64,yaw:0,pitch:-24,roll:0},
  {name:'SV_LEFT',forward:mirror.x,right:-mirror.y,up:model==='q4'?1.0:.92,yaw:-90,pitch:pitchSide,roll:0},
  {name:'SV_REAR',forward:rear,right:0,up:b.h*.62,yaw:180,pitch:-32,roll:0},
  {name:'SV_RIGHT',forward:mirror.x,right:mirror.y,up:model==='q4'?1.0:.92,yaw:90,pitch:pitchSide,roll:0}
 ]
}
export const surroundDefaults=model=>({
 model,
 cameras:surroundMounts(model),
 camera:{width:960,height:720,fov:190,face:512,far:140,vignette:.35,noise:.4,blur:.5},
 view:{mode:'top',range:8,width:720,height:960,centerShift:0,bowlRadius:14,bowlFlat:5,height3d:5.5,tilt3d:42,yaw3d:180,fov3d:62,distance3d:7.5},
 stitch:{seam:40,blend:14,balance:.85,exposure:1,fade:.12},
 guides:{trajectory:true,distance:true,ultrasonic:true,lines:[.5,1,2]},
 raw:false
})

// ---- camera frames --------------------------------------------------------------------------
// Basis (right,up,forward) of a camera in the car frame and its position.
export function cameraFrame(c){
 const yl=-rad(c.yaw),p=rad(c.pitch),r=rad(c.roll||0)
 const f=[cos(p)*cos(yl),cos(p)*sin(yl),sin(p)]
 let right=[f[1],-f[0],0];const n=hypot(right[0],right[1])||1;right=[right[0]/n,right[1]/n,0]
 let up=[right[1]*f[2]-right[2]*f[1],right[2]*f[0]-right[0]*f[2],right[0]*f[1]-right[1]*f[0]]
 // Roll about the optical axis, counter-clockwise seen from behind the camera.
 const cr=cos(r),sr=sin(r)
 const R=right.map((v,i)=>cr*v+sr*up[i]),U=up.map((v,i)=>cr*up[i]-sr*right[i])
 return {pos:[c.forward,-c.right,c.up],right:R,up:U,forward:f}
}
export const fisheyeFocal=c=>(c.width/2)/(rad(c.fov)/2)
// Equidistant fisheye: pixel radius = f * theta. Returns [u,v,theta] (v down) or null if behind the image circle.
export function fisheyePixel(cam,frame,p){
 const d=[p[0]-frame.pos[0],p[1]-frame.pos[1],p[2]-frame.pos[2]]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const x=dot(d,frame.right),y=dot(d,frame.up),z=dot(d,frame.forward)
 const th=atan2(hypot(x,y),z),k=fisheyeFocal(cam)*th/(hypot(x,y)||1)
 const u=cam.width/2+x*k,v=cam.height/2-y*k
 return [u,v,th]
}
export function fisheyeRay(cam,frame,u,v){
 const f=fisheyeFocal(cam),x=u-cam.width/2,y=cam.height/2-v,r=hypot(x,y),th=r/f
 const s=r>0?sin(th)/r:0,c=cos(th)
 const a=x*s,b=y*s
 return [0,1,2].map(i=>frame.right[i]*a+frame.up[i]*b+frame.forward[i]*c)
}

// ---- top view mapping -----------------------------------------------------------------------
export function topMapping(body,view){
 const {width:W,height:H,range,centerShift=0}=view
 const hl=body.l/2+range,hw=body.w/2+range
 // Uniform scale so that both extents fit.
 const scale=min(W/(2*hw),H/(2*hl))
 const cx=W/2,cy=H/2+centerShift*scale
 return {scale,cx,cy,width:W,height:H,
  toPixel:(x,y)=>[cx-y*scale,cy-x*scale],
  toGround:(u,v)=>[(cy-v)/scale,(cx-u)/scale],halfLength:hl,halfWidth:hw}
}

// ---- guide lines ----------------------------------------------------------------------------
// Dynamic trajectory from the road-wheel angle (left positive, radians). Lines of the two tyres,
// from the bumper out to `length` metres along the arc, in the car frame. gear: 1 forward, -1 reverse.
export function trajectory(body,steerLeft,gear,{length=5,wheelbase=2.8,rear=body.rear,track=1.6,margin=.1,step=.25}={}){
 const kappa=tan(steerLeft)/wheelbase
 const dir=gear<0?-1:1
 // Rear axle centre is at x=-rear from the body centre; the arc is the path of that point.
 const s0=dir>0?body.l/2+rear:body.l/2-rear
 const half=track/2+margin
 const left=[],right=[],mid=[]
 for(let s=0;s<=length+1e-9;s+=step){
  const t=dir*(s0+s)
  // Heading and position of the rear axle centre after travelling t from the rear axle.
  const psi=kappa*t
  const px=abs(kappa)<1e-6?t:sin(psi)/kappa,py=abs(kappa)<1e-6?0:(1-cos(psi))/kappa
  // Body centre frame: rear axle is `rear` behind the centre.
  const X=px-rear,Y=py
  left.push([X-sin(psi)*half,Y+cos(psi)*half]);right.push([X+sin(psi)*half,Y-cos(psi)*half]);mid.push([X,Y])
 }
 // Distance class per point for the colour ramp: green, yellow, red towards the end.
 return {left,right,mid,kappa,s0,dir,radius:abs(kappa)<1e-6?Infinity:1/abs(kappa)}
}
export const trajectoryColor=(s,length=5)=>s<length*.34?'#35e06f':s<length*.67?'#ffd23a':'#ff4d3d'

// Distance from a point to an oriented rectangle (box centre, heading, half sizes), car frame. 0 inside.
export function distanceToBox(p,box){
 const c=cos(box.h),s=sin(box.h),dx=p[0]-box.x,dy=p[1]-box.y
 const lx=dx*c+dy*s,ly=-dx*s+dy*c
 const qx=max(abs(lx)-box.hl,0),qy=max(abs(ly)-box.hw,0)
 return hypot(qx,qy)
}
// Ultrasonic parking sensors: 4 on each bumper, 2 per side at the doors. Each reports the nearest obstacle in a +/-30 deg cone.
export function ultrasonicSensors(body){
 const out=[],fx=body.l/2-.05,hw=body.w/2-.2
 for(const end of [1,-1])for(const k of [-1.5,-.5,.5,1.5])out.push({x:end*fx,y:k*hw/1.5*(1),a:end>0?0:PI,zone:end>0?'front':'rear',fov:rad(60)})
 for(const side of [1,-1])for(const k of [.6,-.6])out.push({x:k*body.l/2,y:side*(body.w/2-.2),a:side*PI/2,zone:side>0?'left':'right',fov:rad(50)})
 return out
}
// obstacles: [{x,y,h,hl,hw}] in the car frame (box centre, heading from +x counter-clockwise, half length, half width)
export function ultrasonicReadings(body,obstacles,{maxRange=3}={}){
 const sensors=ultrasonicSensors(body)
 return sensors.map(s=>{
  let best=Infinity,bestPoint=null
  for(const o of obstacles){
   // Sample the box outline and keep points inside the sensor cone.
   const c=cos(o.h),sn=sin(o.h),n=14
   const pts=[]
   for(let i=0;i<=n;i++){
    const t=i/n*2-1
    pts.push([t*o.hl,o.hw],[t*o.hl,-o.hw],[o.hl,t*o.hw],[-o.hl,t*o.hw])
   }
   for(const [lx,ly] of pts){
    const X=o.x+lx*c-ly*sn,Y=o.y+lx*sn+ly*c
    const dx=X-s.x,dy=Y-s.y,d=hypot(dx,dy)
    if(d>maxRange||d<.02)continue
    let da=atan2(dy,dx)-s.a;da=atan2(sin(da),cos(da))
    if(abs(da)>s.fov/2)continue
    if(d<best){best=d;bestPoint=[X,Y]}
   }
  }
  return {...s,distance:best,point:bestPoint}
 })
}
export const pdcColor=d=>d<.3?'#ff3b30':d<.6?'#ff9f0a':d<1.1?'#ffd60a':'#32d74b'
