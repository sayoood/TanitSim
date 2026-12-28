// A test robot for filmed streets: it stands in every lane every few metres, looks forwards, back and to both sides, and looks for faults a driver would see:
// holes (places below the horizon where nothing is drawn), a road that is not where the car drives (distance of the picture against the measured ground),
// solid bodies that reach into the lane, and steps in the ground.   Idea: the test cyclist of a browser city that finds stuck places by itself.
//   node real/robot.mjs <clip> <out.json> [port=4277] [every=8] [shots=<folder for pictures of the worst places>]        needs a running server and a graphics card
import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[,,clip,out,...rest]=process.argv,o={port:4277,every:8,shots:'',...Object.fromEntries(rest.map(a=>a.split('=')))}
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']}),p=await b.newPage({viewport:{width:1280,height:800}});p.setDefaultTimeout(600000);p.setDefaultNavigationTimeout(600000);p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,400)))
await p.goto(`http://127.0.0.1:${o.port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready)
await p.evaluate(async c=>{const {zones}=await import('/src/sim.js');await lab.reset(zones.findIndex(z=>z.site==='real:'+c),{egoModel:'q4',real:{replay:true,start:1}})},clip)
await p.waitForFunction(()=>document.getElementById('indexing').hidden&&lab.view.stage.ready&&lab.view.stage.modelsReady);{const m=await p.evaluate(()=>lab.view.stage.whole());if(m.length)throw Error('The street is not complete, missing: '+m)}await p.waitForTimeout(1500)
const r=await p.evaluate(async every=>{
 const T=await import('three'),s=lab.state,st=lab.view.stage,land=s.world.land,net=s.world.net,f=T.DataUtils.fromHalfFloat,W=320,H=180,cam=new T.PerspectiveCamera(50,W/H,.1,400),found=[],px=new Uint16Array(W*H*4),far=[];st.exact=true;lab.render()
 // road users out of the way: the street itself is on trial
 for(let i=1;i<256;i++)st.splat.place(i,null)
 for(const [li,l] of net.lanes.entries()){const P=Array.from(l.X,(x,i)=>({x,z:l.Z[i],h:l.H[i]})),step=Math.max(1,Math.round(every/(l.length/Math.max(1,P.length-1))));for(let i=0;i<P.length;i+=step){const {x,z,h}=P[i],y=land.height(x,z);const e={lane:li,road:l.road?.name??'',x:+x.toFixed(1),z:+z.toFixed(1),h:+h.toFixed(2)}
  // ground: no steps along and across the lane
  let bump=0;for(const [a,c] of [[1,0],[2,0],[0,.8],[0,-.8]])bump=Math.max(bump,Math.abs(land.height(x+a*Math.sin(h)+c*Math.cos(h),z-a*Math.cos(h)+c*Math.sin(h))-y)/(a||.8));e.slope=+bump.toFixed(3)
  for(const [name,t] of [['front',0],['back',Math.PI],['left',-Math.PI/2],['right',Math.PI/2]]){
   cam.position.set(x,y+1.3,z);cam.rotation.set(-.07,-(h+t),0,'YXZ');cam.updateMatrixWorld();st.splat.sortExact(cam.position);const rt=st.plateOf(cam,W,H);lab.view.renderer.readRenderTargetPixels(rt,0,0,W,H,px,undefined,1);const M=cam.matrixWorld.elements,k=Math.tan(cam.fov*Math.PI/360);let n=0,open=0,road=0,off=[]
   for(let v=0;v<H;v+=2)for(let u=0;u<W;u+=2){const a=((u+.5)/W*2-1)*k*W/H,c=((v+.5)/H*2-1)*k,dx=M[0]*a+M[4]*c-M[8],dy=M[1]*a+M[5]*c-M[9],dz=M[2]*a+M[6]*c-M[10];if(dy>-.05)continue;const j=(v*W+u)*4,al=f(px[j+3]);n++;if(al<.8){open++;continue}
    // the road within 25 m: distance along the view against the ground
    const d=f(px[j])/al,gx=x+dx*d,gz=z+dz*d,gy=y+1.3+dy*d,e2=1.3/-dy;if(e2<25&&Math.abs(a)<.35){road++;off.push(Math.abs(gy-land.height(gx,gz)))}}
   off.sort((a,b)=>a-b);e[name]={open:+(open/n).toFixed(4),off:off.length?+off[off.length>>1].toFixed(3):null,bad:off.length?+(off.filter(v=>v>.25).length/off.length).toFixed(3):null}
  }
  found.push(e)}}
 return found},+o.every)
const views=['front','back','left','right'],mean=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length),sum={places:r.length,pictures:r.length*4,steps:r.filter(e=>e.slope>.35).length}
for(const v of views)sum[v]={open:+mean(r.map(e=>e[v].open)).toFixed(4),holes:r.filter(e=>e[v].open>.02).length,road:+mean(r.map(e=>e[v].off).filter(a=>a!=null)).toFixed(3)}
const worst=r.flatMap(e=>views.map(v=>({...e,view:v,open:e[v].open,bad:e[v].bad}))).sort((a,b)=>b.open-a.open).slice(0,16).map(({lane,road,x,z,h,view,open,bad})=>({lane,road,x,z,h,view,open,bad}))
fs.writeFileSync(out,JSON.stringify({sum,worst,all:r}));console.log(JSON.stringify(sum));for(const w of worst.slice(0,8))console.log(JSON.stringify(w));await b.close()
