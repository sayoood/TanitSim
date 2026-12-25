// Known-geometry checks of the GPU lidar in the real simulator. node sensors111-verify.mjs [outfile.json]
// Places targets of known size and reflectivity in the Central Boulevard scene and compares the point clouds with theory.
import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writeFile} from 'node:fs/promises'
const out=process.argv[2]
const L=await launch();const {page}=L
await page.evaluate(POSE_JS)
await page.evaluate(()=>window.sensorPose({zone:0,ticks:420,weather:{hour:12.6,clouds:0,fog:0,rain:0,snow:0}}))
const result=await page.evaluate(async()=>{
 const T=await import('three')
 const M=await import('./src/lidar-models.js'),{makeLidar}=await import('./src/lidar.js'),{rearOffset}=await import('./src/catalog.js')
 const v=lab.view,s=window.pose,w={...window.wx,fog:0,rain:0,snow:0,clouds:0},e=s.ego,rear=rearOffset(e)
 const lid=makeLidar(v)
 const mount={x:rear+.5,y:0,z:1.5,yaw:0,pitch:0,roll:0}
 lid.add({id:'roof',model:'at128p',mount,hz:10,mode:'strongest'})
 const worldOf=(x,y,z)=>{const f=x-rear,sh=Math.sin(e.h),ch=Math.cos(e.h);return new T.Vector3(e.x+f*sh-y*ch,z,e.z-f*ch-y*sh)}
 const boards=[]
 function board(x,y,z,width,height,rho,thick=.1){
  const m=new T.Mesh(new T.BoxGeometry(width,height,thick),new T.MeshBasicMaterial())
  m.material.color.setRGB(rho,rho,rho)
  m.position.copy(worldOf(x,y,z));m.rotation.y=-e.h
  v.scene.add(m);m.updateMatrixWorld(true);boards.push(m);m.userData.rasterId=0
  return m
 }
 const clear=()=>{for(const b of boards){v.scene.remove(b);b.geometry.dispose();b.material.dispose()}boards.length=0}
 let isolated=false
 const scan=async(ticks=1,ego={})=>{
  const list=[]
  for(let i=0;i<ticks;i++){
   s.tick+=1;Object.assign(e,ego)
   v.update(s,w)
   const hidden=[]
   if(isolated)for(const o of v.scene.children)if(!o.isLight&&!boards.includes(o)&&o.visible){o.visible=false;hidden.push(o)}
   try{list.push((await lid.scan(s,w)).roof)}finally{for(const o of hidden)o.visible=true}
  }
  return list
 }
 const stats=a=>{const n=a.length,m=a.reduce((x,y)=>x+y,0)/n;return {n,mean:m,std:Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/n)}}
 const res={}
 const savedV=e.v
 e.v=0
 // A. Wall at 25 m, 50 % reflectivity: range bias and noise.
 {
  const D=25;board(mount.x+D,0,3,16,8,.5,.2)
  const clouds=await scan(3)
  const r=[]
  for(const c of clouds)for(let i=0;i<c.n;i++){const x=c.xyz[3*i]-mount.x,y=c.xyz[3*i+1],z=c.xyz[3*i+2];if(Math.abs(x-D)<1.5&&Math.abs(y)<6&&z>.4&&z<5){r.push(Math.hypot(x,y,z-mount.z))}}
  // Expected range along each beam is D/cos(az)/cos(el); compare the x coordinate instead.
  const xs=[]
  for(const c of clouds)for(let i=0;i<c.n;i++){const x=c.xyz[3*i]-mount.x,y=c.xyz[3*i+1],z=c.xyz[3*i+2];if(Math.abs(x-D)<1.5&&Math.abs(y)<6&&z>.4&&z<5)xs.push(x)}
  const st=stats(xs),sigma=M.lidars.at128p.sigma
  res.wall={distance:D,points:xs.length,meanX:st.mean,biasCm:(st.mean-D)*100,stdCm:st.std*100,sigmaModelCm:sigma*100*(.6+.4/Math.sqrt(M.signal(M.lidars.at128p,.5,D)))}
  clear()
 }
 // B. Ring spacing on flat ground against theory.
 {
  const clouds=await scan(1),c=clouds[0],m=M.lidars.at128p
  const rows=new Map()
  for(let i=0;i<c.n;i++){
   const x=c.xyz[3*i]-mount.x,y=c.xyz[3*i+1],z=c.xyz[3*i+2]
   if(Math.abs(y)<.6&&z<.25&&z>-.2&&x>3&&x<45){const k=c.ring[i];if(!rows.has(k))rows.set(k,[]);rows.get(k).push(x)}
  }
  const h=mount.z+0.016,list=[]
  for(const [k,xs] of [...rows.entries()].sort((a,b)=>a[0]-b[0])){
   const el=m.elevations[k]*Math.PI/180,theory=h/Math.tan(-el),mean=xs.reduce((a,b)=>a+b,0)/xs.length
   list.push({ring:k,elDeg:m.elevations[k],n:xs.length,mean,theory,errCm:(mean-theory)*100})
  }
  const errs=list.map(r=>Math.abs(r.errCm)),far=list.filter(r=>r.theory<30)
  res.rings={count:list.length,meanAbsErrCm:errs.reduce((a,b)=>a+b,0)/errs.length,within30mAbsErrCm:far.length?far.map(r=>Math.abs(r.errCm)).reduce((a,b)=>a+b,0)/far.length:null,sample:list.filter((r,i)=>i%6===0).slice(0,8)}
 }
 // C. Detection against reflectivity and range: boards at five azimuths.
 {
  isolated=true
  const rhos=[.05,.1,.2,.5,.9],ranges=[40,80,120,160,200],table=[]
  for(const R of ranges){
   for(const [j,rho] of rhos.entries()){
    const az=(-40+20*j)*Math.PI/180
    // Board facing the sensor at distance R along the azimuth.
    const m=board(mount.x+Math.cos(az)*R,Math.sin(az)*R,mount.z,R*.04,R*.02,rho,.05)
    m.rotation.y=-e.h+az
   }
   const clouds=await scan(8)
   rhos.forEach((rho,j)=>{
    const az=(-40+20*j)*Math.PI/180,w0=R*.04,h0=R*.02
    // Beams that fall on the board: solid angle over the beam cell. Count points inside the board volume.
    const expected=(w0/R)*(h0/R)/((.1*Math.PI/180)*(.2*Math.PI/180))
    const cx=mount.x+Math.cos(az)*R,cy=Math.sin(az)*R
    let got=0
    for(const c of clouds)for(let i=0;i<c.n;i++){
     const x=c.xyz[3*i],y=c.xyz[3*i+1],z=c.xyz[3*i+2]
     // Position along the board plane (perpendicular to the viewing direction) and height.
     const dx=x-cx,dy=y-cy,u=-dx*Math.sin(az)+dy*Math.cos(az),n=dx*Math.cos(az)+dy*Math.sin(az)
     if(Math.abs(u)<w0/2+.05&&Math.abs(z-mount.z)<h0/2+.05&&Math.abs(n)<.6)got++
    }
    const S=M.signal(M.lidars.at128p,rho,R)*(1-.35*M.sunLevel(w))*Math.exp(-2*M.extinction(w)*R)
    table.push({range:R,rho,measured:got/(expected*clouds.length),predicted:M.detectProb(S),S:+S.toFixed(3)})
   })
   clear()
  }
  isolated=false
  res.detect=table
 }
 // D. Ego motion distortion: wall at 30 m with the car at 20 m/s.
 {
  isolated=true
  const D=30;board(mount.x+D,0,3,24,8,.5,.2)
  const clouds=await scan(1,{v:20,yaw:0})
  const c=clouds[0],t=[],x=[]
  for(let i=0;i<c.n;i++){const px=c.xyz[3*i]-mount.x,py=c.xyz[3*i+1],pz=c.xyz[3*i+2];if(Math.abs(px-D)<3&&Math.abs(py)<11&&pz>.4&&pz<5){t.push(c.time[i]);x.push(px)}}
  // Linear fit x = x0 + k t
  const n=t.length,mt=t.reduce((a,b)=>a+b)/n,mx=x.reduce((a,b)=>a+b)/n
  let sxy=0,sxx=0;for(let i=0;i<n;i++){sxy+=(t[i]-mt)*(x[i]-mx);sxx+=(t[i]-mt)**2}
  const slope=sxy/sxx
  const dk=M.deskew({n:c.n,xyz:c.xyz,time:c.time},20,0,.1)
  const xs=[];for(let i=0;i<c.n;i++){const px=c.xyz[3*i]-mount.x,py=c.xyz[3*i+1],pz=c.xyz[3*i+2];if(Math.abs(px-D)<3&&Math.abs(py)<11&&pz>.4&&pz<5)xs.push(dk[3*i]-mount.x)}
  res.motion={points:n,slopeMps:slope,expected:-20,xAtEnd:mx+slope*(.1-mt),deskewedStdCm:stats(xs).std*100,rawStdCm:stats(x).std*100}
  clear();e.v=0;isolated=false
 }
 res.gl=v.renderer.getContext().getError()
 e.v=savedV
 return res
})
console.log(JSON.stringify(result,null,1))
if(out)await writeFile(out,JSON.stringify(result,null,1))
await L.close()
