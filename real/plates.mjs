// What the page draws for every film picture, in neutral colours, with a small map of distance and road user. Used by real/detail.py.
// TANI_MODULES=<folder with playwright-core> node real/plates.mjs <clip> <out folder> <port> [every n-th=1] [views.json]
// views.json: list of {name, m: camera to world, 16 numbers} for painted views; without it every film picture
import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[,,clip,out,port,step='1',file]=process.argv,views=file?JSON.parse(fs.readFileSync(file)):null
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']}),p=await b.newPage({viewport:{width:1920,height:1144}});p.setDefaultTimeout(300000)
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));fs.mkdirSync(out,{recursive:true})
try{
 await p.goto(`http://127.0.0.1:${port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready)
 const n=await p.evaluate(async c=>{const {zones}=await import('/src/sim.js');await lab.reset(zones.findIndex(z=>z.site==='real:'+c),{egoModel:'q4',real:{replay:true}});window.rw=await import('/src/real-world.js');window.T3=await import('three');window.rd=await import('/src/real-detail.js');return lab.state.world.real.scene.camera.path.t.length},clip)
 await p.waitForFunction(()=>document.getElementById('indexing').hidden&&lab.view.stage.ready&&lab.view.stage.modelsReady);if((await p.evaluate(()=>lab.view.stage.whole())).includes('houses')&&fs.existsSync(new URL(`../public/real/${clip}/houses.bin`,import.meta.url)))throw Error('The houses and the ground did not arrive');await p.waitForTimeout(1500);console.log('picture',await p.evaluate(()=>{const c=lab.view.renderer.domElement;return c.width+' x '+c.height}));const t0=Date.now();let k=0
 for(let i=0;i<(views?views.length:n);i+=+step){
  const [png,map,car]=await p.evaluate(async ([i,at])=>{
   const s=lab.state,R=s.site.real,S=s.world.real.scene,st=lab.view.stage,t=at?S.camera.path.t[0]:S.camera.path.t[i];st.exact=true;R.t=t;R.replay=true;for(const k of Object.keys(R.edits))delete R.edits[k]
   // painted views have no moving road users
   if(at){R.edits.actors={};for(const a of S.actors)if(a.n&&!a.still)R.edits.actors[a.id]={hide:true};st.eye0??=st.eye;st.eye=(cam,sim,aspect)=>{st.eye0(cam,sim,aspect);const M=cam.matrixWorld.clone().fromArray(at);M.decompose(cam.position,cam.quaternion,cam.scale);cam.scale.set(1,1,1);cam.updateMatrixWorld()}}
   for(const c of s.cars)delete c.late
   rw.realTraffic(s,0);rw.replayEgo(s,0);for(const c of [...s.cars,...s.people])if(c.realId!=null){const a=S.actors.find(a=>a.id===c.realId),r=rw.recorded(a,t);if(r&&!a.still)Object.assign(c,{x:r.x,z:r.z,h:r.h,ground:r.y,way:r.s,v:r.v})}
   lab.configure({real:{look:'filmed',mix:1,glass:false,detail:false,neutral:true}});lab.chooseView('film');lab.render();lab.render() // twice: the first drawing after a jump still hides and shows by the eye of the picture before
   if(lab.view.renderer.getContext().isContextLost())throw Error('The graphics card lost the page: too many programs on it. Pictures would be black');const c=lab.view.renderer.domElement,png=c.toDataURL('image/png')
   // distance (logarithm, 0 = nothing) and road user, 384 x 216
   const rt=st.plateOf(lab.view.cam,1920,1080),px=new Uint16Array(1920*1080*4);lab.view.renderer.readRenderTargetPixels(rt,0,0,1920,1080,px,undefined,1);const cam=lab.view.cam,W4=cam.matrixWorld.elements,pr=cam.projectionMatrix.elements,land=s.world.land,H=T3.DataUtils.fromHalfFloat,find=rd.whose(st.users),ride=rd.riding(st.users.map(u=>({...u,carry:u.carry||u.soon}))),eye=[W4[12],W4[13],W4[14]],m=new Uint8Array(384*216*2),on=new Uint8Array(m.length);let any=false
   for(let y=0;y<216;y++)for(let x=0;x<384;x++){const o=((1079-(y*5+2))*1920+x*5+2)*4,a=H(px[o+3]),q=(y*384+x)*2,code=d=>Math.max(1,Math.min(255,Math.round(Math.log(Math.max(d,.5)/.5)/Math.log(400)*254)+1));let d=a<.6?1e9:H(px[o])/a;const g=H(px[o+1])
    // nothing is seen behind the measured road (same rule as in src/real-detail.js)
    const u=((x*5+2.5)/960-1)/pr[0],w=(1-(y*5+2.5)/540)/pr[5],v=[0,1,2].map(k=>W4[k]*u+W4[4+k]*w-W4[8+k]),mover=g>.5*a,car=ride(eye,v,1e9);if(car){any=true;on[q]=code(car[1]);on[q+1]=car[0]}if(a<.6)continue;if(!mover&&v[1]<-.012){const r=rd.meetRoad(land,eye,v,d);if(d>r*.86)d=r}
    m[q]=code(d);m[q+1]=mover?find(H(px[o+2])/g*255,eye,v,d):0}
   const pack=m=>{let bin='';for(let k=0;k<m.length;k+=32768)bin+=String.fromCharCode(...m.subarray(k,k+32768));return btoa(bin)};return [png,pack(m),any?pack(on):null]
  },[i,views?.[i].m??null])
  const name=views?views[i].name:String(i).padStart(4,'0');fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(png.slice(png.indexOf(',')+1),'base64'));fs.writeFileSync(path.join(out,name+'.map'),Buffer.from(map,'base64'));if(car)fs.writeFileSync(path.join(out,name+'.car'),Buffer.from(car,'base64')); // the simple shape of a carried car (src/real-detail.js riding)
  if(++k%100===0)console.log(k,Math.round((Date.now()-t0)/1000),'s')
 }
 console.log(k,'plates',Math.round((Date.now()-t0)/1000),'s')
}finally{await b.close()}
