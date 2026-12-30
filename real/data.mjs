// Virtual camera data from a filmed street: pictures of all cameras of a car, with exact labels, for the original drive and for changed drives.
// TANI_MODULES=<folder with playwright-core> node real/data.mjs <clip> <out folder> <port> <plan.json> [scenario,scenario]
// plan.json: {quality?: of the jpg, cameras:[{name,w,h,fov,right,up,forward,yaw,pitch}], scenarios:[{name, look?, mix?, seed?, edits?, from, to, step, shift?}]}
//   leave: [angle, metres], overrides how far around this camera the models lead (without it src/real-view.js decides: side, rear and very wide cameras 80 m)
//   filmed: true for a camera and for a scenario: moving road users are the real ones of the film there (narrow front cameras, light of the film). Everywhere else they are models of the same class and colour. Each label says which: drawn
//   fov: degrees from left to right; right, up, forward: metres from the middle of the car on the road; shift: metres to the left of the filmed way
// For each picture: .jpg, .bin (deflate: 960 x h/2 cells of distance in cm, road user, ground class, support by the film), and one line in frames.jsonl
import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs';import {deflateRawSync} from 'node:zlib'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[,,clip,out,port,planFile,only]=process.argv,plan=JSON.parse(fs.readFileSync(planFile)),list=plan.scenarios.filter(s=>!only||only.split(',').includes(s.name))
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']}),p=await b.newPage({viewport:{width:1920,height:1144}});p.setDefaultTimeout(400000);p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)))
try{
 await p.goto(`http://127.0.0.1:${port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready)
 await p.evaluate(async c=>{const {zones}=await import('/src/sim.js');window.rw=await import('/src/real-world.js');window.sm=await import('/src/sim.js');window.site=await import('/src/site.js');window.T3=await import('three');window.rd=await import('/src/real-detail.js');const {loadQ4}=await import('/src/q4.js');await loadQ4();/* a missing car model stops here, with its name */await lab.reset(zones.findIndex(z=>z.site==='real:'+c),{egoModel:'q4',real:{replay:true}})},clip)
 await p.waitForFunction(()=>document.getElementById('indexing').hidden&&lab.view.stage.ready&&lab.view.stage.modelsReady);{const m=await p.evaluate(()=>lab.view.stage.whole());if(m.length)throw Error('The street is not complete, missing: '+m)}await p.waitForTimeout(1500)
 for(const sc of list){
  const dir=path.join(out,sc.name);fs.mkdirSync(dir,{recursive:true});const lines=[],t0=Date.now();let n=0
  const setup=await p.evaluate(async sc=>{
   const {zones}=await import('/src/sim.js'),{LOOKS}=await import('/src/real-view.js');lab.configure({real:{look:'filmed',mix:1}});await lab.reset(lab.zone??zones.findIndex(z=>z.site==='real:'+lab.state.world.real.id),{egoModel:'q4',real:{replay:true}});const s=lab.state,R=s.site.real
   if(sc.seed!=null){const v=rw.vary(s,sc.seed,Object.keys(LOOKS).filter(k=>!LOOKS[k].style||lab.view.stage.splat.world.head.styles.includes(LOOKS[k].style)));Object.assign(R.edits,v.edits);window.weather={...v.weather}}else window.weather={look:sc.look??'filmed',mix:sc.mix??1}
   Object.assign(R.edits,sc.edits??{});Object.assign(window.weather,sc.weather??{});
   // a changed drive is really driven, step by step: slower cars fall back, people walk, and the pilot reacts to them. The original drive jumps from moment to moment
   window.driven=sc.seed!=null||!!sc.edits;if(driven){R.t=sc.from??0;rw.realTraffic(s,0);rw.replayEgo(s,0);window.wheel=0}
   return {weather:window.weather,edits:R.edits,duration:s.world.real.scene.duration}},sc)
  for(let t=sc.from??0;t<=Math.min(sc.to??1e9,setup.duration-.05);t+=sc.step??.5){
   for(const [ci,cam] of plan.cameras.entries()){
    const r=await p.evaluate(async ([t,ci,q,shift,own])=>{
     const s=lab.state,R=s.site.real,S=s.world.real.scene,st=lab.view.stage,{sin,cos,PI,hypot}=Math;st.exact=true;st.ownShade=false;st.asFilmed=!!(own&&q.filmed)
     if(ci===0&&driven){for(let k=0;k<900&&R.t<t-1e-3;k++){if(rw.blocked(s)){site.takeWheel(s);window.wheel=R.t}sm.step(s,R.replay?{steer:0,throttle:0,brake:0}:sm.pilot(s))}}
     else if(ci===0){R.t=t;R.replay=true;for(const c of s.cars)delete c.late;rw.realTraffic(s,0);rw.replayEgo(s,0);for(const c of [...s.cars,...s.people])if(c.realId!=null&&!R.edits.actors?.[c.realId]){const a=S.actors.find(a=>a.id===c.realId),r=rw.recorded(a,t);if(r&&!a.still)Object.assign(c,{x:r.x,z:r.z,h:r.h,ground:r.y,way:r.s,v:r.v})}}
     lab.configure({real:{...window.weather,glass:false,neutral:true,detail:true,stones:true}})
     // the camera sits on the car: place and direction from the pose of the car
     const e=s.ego,E=new T3.Euler(e.body?.pitch??0,-e.h,e.body?.roll??0,'YXZ'),Q=new T3.Quaternion().setFromEuler(E),pos=new T3.Vector3((q.right??0)-shift,q.up,-q.forward).applyQuaternion(Q).add(new T3.Vector3(e.x,e.body?.y??0,e.z)),turn=new T3.Quaternion().setFromEuler(new T3.Euler((q.pitch??0)*PI/180,-(q.yaw??0)*PI/180,0,'YXZ'))
     st.eye0??=st.eye;st.eye=(c,sim,aspect)=>{c.position.copy(pos);c.quaternion.copy(Q).multiply(turn);c.aspect=aspect;c.fov=2*Math.atan(Math.tan(q.fov*PI/360)/aspect)*180/PI;c.near=.05;c.updateProjectionMatrix();c.updateMatrixWorld()}
     const away=R.apart;R.apart=away||q.forward<1||Math.abs(q.yaw??0)>25||shift!==0;st.leave=q.leave??null;lab.chooseView('film');lab.render();lab.render();for(let i=0;i<60&&st.lacking(s);i++){await new Promise(r=>setTimeout(r,40));lab.render()}if(st.detail){await st.detail.settle(lab.view.cam);lab.render()}if(lab.view.renderer.getContext().isContextLost())throw Error('The graphics card lost the page: too many programs on it. Pictures would be black');const cv=lab.view.renderer.domElement,jpg=cv.toDataURL('image/jpeg',q.quality??.96)
     // labels from the same scene: distance, road user, ground, and how well the film supports the pixel
     const W=960,H2=Math.round(960*cv.height/cv.width),cam=lab.view.cam,rt=st.plateOf(cam,W,H2),px=new Uint16Array(W*H2*4);lab.view.renderer.readRenderTargetPixels(rt,0,0,W,H2,px,undefined,1);const f=T3.DataUtils.fromHalfFloat,M=cam.matrixWorld.elements,pr=cam.projectionMatrix.elements,land=s.world.land,dist=new Uint16Array(W*H2),user=new Uint8Array(W*H2),kind=new Uint8Array(W*H2);const boxes={},find=rd.whose(st.users),num=new Map(),label=c=>{const a=c.realId!=null?S.actors.find(a=>a.id===c.realId):null;if(a?.n)return a.n;if(!num.has(c.id))num.set(c.id,200+num.size%55);return num.get(c.id)}
     // road users that are drawn as models (added ones, and filmed ones seen from a side the film never saw)
     const rgba=await lab.view.standins(s,W,H2),who=new Map([...s.cars,...s.people,...(s.objects??[])].map(c=>[c.id+1,label(c)]))
     // Parked cars and standing people consist partly of points of the still street, which carry no number: what lies inside their 3D box belongs to them
     const idle=[];for(const [type,arr] of [['vehicle',s.cars],['person',s.people]])for(const c of arr){const a=c.realId!=null?S.actors.find(a=>a.id===c.realId):null;if(!a?.still||a.none||c.hidden||!st.natural(c))continue;const D=Math.hypot(c.x-M[12],c.z-M[14]);if(D<150)idle.push({n:label(c),x:c.x,z:c.z,y:c.ground??0,s:sin(c.h),c:cos(c.h),l:(c.l??(type==='person'?.6:4.5))/2+.15+.004*D,w:(c.w??(type==='person'?.6:1.8))/2+.15+.004*D,h:(c.height??c.H??(type==='person'?1.75:1.5))+.15})}
     for(let y=0;y<H2;y++)for(let x=0;x<W;x++){const o=((H2-1-y)*W+x)*4,a=f(px[o+3]),i=y*W+x,cm=rgba[o]*256+rgba[o+1],code=rgba[o+2]*256+rgba[o+3],nearer=cm>0&&who.has(code)&&(a<.6||cm/100<f(px[o])/a);if(a<.6&&!nearer)continue;let d=nearer?cm/100:f(px[o])/a;const g=nearer?a:f(px[o+1]),mv=nearer||g>.5*a,u=((x+.5)/(W/2)-1)/pr[0],w=(1-(y+.5)/(H2/2))/pr[5],v=[0,1,2].map(k=>M[k]*u+M[4+k]*w-M[8+k]);let k=1
      if(!mv&&v[1]<-.012){const r=rd.meetRoad(land,[M[12],M[13],M[14]],v,d),X=M[12]+v[0]*d,Z=M[14]+v[2]*d;if(d>r*.86||r<400&&land.kind(X,Z)&&M[13]+v[1]*d-land.height(X,Z)<.4){d=r;k=2}}
      if(mv){const id=nearer?who.get(code):find(f(px[o+2])/g*255,[M[12],M[13],M[14]],v,d);user[i]=id;k=3}
      else if(k===1)for(const q of idle){const X=M[12]+v[0]*d-q.x,Z=M[14]+v[2]*d-q.z,Y=M[13]+v[1]*d-q.y;if(Y>.12&&Y<q.h&&Math.abs(X*q.s-Z*q.c)<q.l&&Math.abs(X*q.c+Z*q.s)<q.w){user[i]=q.n;k=3;break}}
      dist[i]=Math.min(65535,Math.round(d*100));kind[i]=k}
     // 3D boxes of all road users in the axes of the camera (right, down, forward), and their outline in the picture
     const inv=cam.matrixWorldInverse.copy(cam.matrixWorld).invert(),fx=cv.width/2*pr[0],fy=cv.height/2*pr[5],users=[]
     for(const [type,arr] of [['vehicle',s.cars],['person',s.people]])for(const c of arr){if(c.hidden||c.sides?.none&&c.still)continue; // none: a second reading of a parked car that stands there already
     const L=c.l??(type==='person'?.6:4.5),B=c.w??(type==='person'?.6:1.8),Hh=c.height??c.H??(type==='person'?1.75:1.5),y0=c.ground??0,P=[];for(const a of [-1,1])for(const b2 of [-1,1])for(const h of [0,1]){const X=new T3.Vector3(c.x+sin(c.h)*a*L/2+cos(c.h)*b2*B/2,y0+h*Hh,c.z-cos(c.h)*a*L/2+sin(c.h)*b2*B/2).applyMatrix4(inv);P.push([X.x,-X.y,-X.z])}
      const front=P.filter(q=>q[2]>.3);if(front.length<8)continue;const U=P.map(q=>[cv.width/2+fx*q[0]/q[2],cv.height/2+fy*q[1]/q[2]]),bx=[Math.min(...U.map(u=>u[0])),Math.min(...U.map(u=>u[1])),Math.max(...U.map(u=>u[0])),Math.max(...U.map(u=>u[1]))];if(bx[2]<0||bx[3]<0||bx[0]>cv.width||bx[1]>cv.height)continue
      const a=c.realId!=null?S.actors.find(a=>a.id===c.realId):null;users.push({id:c.realId??'new-'+(c.id??users.length),type:c.kind??a?.kind??type,n:label(c),drawn:st.natural(c)?'points':'model',filmed:c.realId!=null,corners:P.map(q=>q.map(v=>+v.toFixed(3))),box:bx.map(v=>+v.toFixed(1)),speed:+(c.v??0).toFixed(2)})}
     // a pixel belongs to a road user only inside the outline of its 3D box. Where soft points of two cars overlap, single pixels carry the number of a third one far away, and would stretch its box across the road.
     // Such a pixel goes to the user that stands there at this distance, or to the street
     {const kx=cv.width/W,area=new Map(users.map(u=>{const b=u.box.map(v=>v/kx),mx=.08*(b[2]-b[0])+3,my=.08*(b[3]-b[1])+3,z=u.corners.map(c=>c[2]);return [u.n,{b:[b[0]-mx,b[1]-my,b[2]+mx,b[3]+my],z0:Math.min(...z),z1:Math.max(...z)}]})),inside=(a,x,y)=>x>=a.b[0]&&x<=a.b[2]&&y>=a.b[1]&&y<=a.b[3]
      for(let i=0;i<user.length;i++){let id=user[i];if(!id)continue;const x=i%W,y=(i-x)/W,own=area.get(id);if(own&&!inside(own,x,y)){const d=dist[i]/100;let best=.08*d+1;id=0;for(const [n,a] of area)if(inside(a,x,y)){const gap=Math.max(a.z0-d,d-a.z1,0);if(gap<best){best=gap;id=n}}user[i]=id;if(!id){kind[i]=1;continue}}
       const q=boxes[id]??=[x,y,x,y,0];q[0]=Math.min(q[0],x);q[1]=Math.min(q[1],y);q[2]=Math.max(q[2],x);q[3]=Math.max(q[3],y);q[4]++}}
     R.apart=away;st.leave=null;const buf=new Uint8Array(dist.byteLength+user.length*2);buf.set(new Uint8Array(dist.buffer));buf.set(user,dist.byteLength);buf.set(kind,dist.byteLength+user.length);let bin='';for(let k=0;k<buf.length;k+=32768)bin+=String.fromCharCode(...buf.subarray(k,k+32768))
     return {jpg,bin:btoa(bin),W,H:H2,w:cv.width,h:cv.height,k:[fx,fy,cv.width/2,cv.height/2],pose:Array.from(M,v=>+v.toFixed(5)),ego:{x:e.x,y:e.body?.y??0,z:e.z,h:e.h,v:e.v,...(driven?{driver:R.replay?'film':'pilot'}:{})},users,seen:Object.fromEntries(Object.entries(boxes).map(([k,v])=>[k,v.map(q=>q)])),lights:R.edits.lights??null}
    },[t,ci,{...cam,quality:plan.quality},sc.shift??0,sc.filmed??false])
    const name=String(n).padStart(4,'0')+'-'+cam.name;fs.writeFileSync(path.join(dir,name+'.jpg'),Buffer.from(r.jpg.slice(r.jpg.indexOf(',')+1),'base64'));fs.writeFileSync(path.join(dir,name+'.bin'),deflateRawSync(Buffer.from(r.bin,'base64')));delete r.jpg;delete r.bin;lines.push(JSON.stringify({file:name,t:+t.toFixed(3),camera:cam.name,...r}))
   }
   n++
  }
  fs.writeFileSync(path.join(dir,'frames.jsonl'),lines.join('\n')+'\n');fs.writeFileSync(path.join(dir,'scenario.json'),JSON.stringify({schema:'tani.virtual/1',clip,scenario:sc,...setup,cameras:plan.cameras,note:'Virtual pictures made from a filmed street. Parts outside the film are invented.'},null,1));console.log(sc.name,lines.length,'pictures',Math.round((Date.now()-t0)/1000),'s')
 }
}finally{await b.close()}
