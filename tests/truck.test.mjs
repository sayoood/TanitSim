// Hall 5: engine, files and geometry of the truck hall in Node, without a browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as C from '../src/truck-core.js'
import {readPolicy as readCar,actor as carActor} from '../src/look-core.js'
import * as G from '../src/truck-geometry.js'
import {fleetOf,layout} from '../src/truck-layout.js'
const file=n=>{const b=fs.readFileSync(new URL('../public/'+n,import.meta.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)},module=await WebAssembly.compile(fs.readFileSync(new URL('../public/truck-engine-base.wasm',import.meta.url)))
const body=()=>C.readBody(file(fs.existsSync(new URL('../public/truck-body.bin',import.meta.url))?'truck-body.bin':'look-body.bin')),brain=()=>C.readPolicy(file(fs.existsSync(new URL('../public/truck-policy.bin',import.meta.url))?'truck-policy.bin':'look-policy.bin'))
async function hall(blocks,fleet){
 const e=await C.engine(module),x=e.x,[head,at]=C.unpack(file('truck-cabs.bin')),all=file('truck-cabs.bin'),part=([o,n])=>all.slice(at+o,at+o+n),b=body(),p=brain(),nb=x.tg_show_init(e.put(part(head.cabs[0].model)),e.put(part(head.cabs[0].plans)),blocks,b.h1,b.h2,p.h1,p.h2,7)
 for(let k=1;k<9;k++)assert.equal(x.tl_cab(e.put(part(head.cabs[k].model)),e.put(part(head.cabs[k].plans))),k);const set=(at_,v)=>e.f32(at_,v.length).set(v);x.tl_second(C.longer(p));set(x.tg_show_params(),C.bodyActor(b));set(x.tg_show_mean(),b.mean);set(x.tg_show_scale(),b.scale);set(x.tl_show_params(),C.actor(p));set(x.tl_show_mean(),p.mean);set(x.tl_show_scale(),p.scale);fleet.forEach((v,k)=>x.tl_vehicle(k,v));x.tl_head(0)
 return {e,x,nb,n:blocks*4,row:i=>e.f32(x.tg_info()+4*i*C.ROW,C.ROW)}
}
test('older brains fit: the new inputs have weight 0',()=>{
 const a=readCar(file('look-policy.bin')),b=C.readPolicy(file('look-policy.bin')),x=new Float32Array(C.OBS).map((_,i)=>Math.sin(i*1.7)),run=(p,w,n)=>{let r=0;const h=Array.from({length:p.h1},(_,j)=>{let s=0;for(let i=0;i<n;i++)s+=w[r+j*n+i]*(x[i]-p.mean[i])*p.scale[i];return s});return h},ha=run(a,carActor(a),227),hb=run(b,C.actor(b),C.OBS)
 for(let j=0;j<a.h1;j++)assert.ok(Math.abs(ha[j]-hb[j])<1e-4);const w=C.writePolicy(b);assert.deepEqual(C.readPolicy(w).params,b.params);assert.throws(()=>C.readPolicy(file('look-body.bin')))
})
test('nine driver places: numbers of the files are the formulas of the page',()=>{
 const [head]=C.unpack(file('truck-cabs.bin'));assert.equal(head.cabs.length,9);head.cabs.forEach((c,k)=>{const w=G.cabAt(k/8).wheel;assert.ok(Math.abs(c.lam-k/8)<1e-6&&Math.abs(c.R-w.R)<1e-4&&Math.abs(c.tilt-w.tilt)<1e-3&&Math.abs(c.centre[0]-w.x)<1e-4,k+' '+JSON.stringify(c)+JSON.stringify(w))})
 const [rig]=C.unpack(file('truck-rig.bin'));for(const s of ['van','truck']){const q=rig.info[s],a=G.cabAt(q.lam);assert.ok(Math.abs(q.W-a.W)<1e-3&&Math.abs(q.MID-a.MID)<1e-3&&Math.abs(q.LIFT-a.LIFT)<1e-3);for(const [n,m] of [['l',0],['r',1],['lw',3],['rw',4]]){const f=G.mirrorAt(m,q.lam),v=q.mirrors[n];for(let i=0;i<3;i++){assert.ok(Math.abs(v[i]-f.c[i])<.02,s+n+' centre '+v+' '+f.c);assert.ok(Math.abs(v[3+i]-f.n[i])<.01,s+n+' normal')}}}
})
test('mirrors show the road beside and behind the vehicle',()=>{
 for(const l of [.25,.5,.75,1])for(const [m,want] of [[0,169.93],[1,-172.5],[3,150.1],[4,-153]]){const d=G.reflect(m,l,G.mirrorAt(m,l).c),a=Math.atan2(d[1],d[0])*180/Math.PI;assert.ok(Math.abs(a-want)<.1,`mirror ${m} at ${l}: ${a}`)}
})
test('the whole family drives in one hall',async()=>{
 const fleet=[0,2,4,6,8,10,12,14,16],h=await hall(9,fleet),{x}=h;let bad=0;for(let t=0;t<1500;t++){x.tg_show_step(0);if(t%50===0)for(let i=0;i<h.n;i++)for(const v of h.row(i))if(!Number.isFinite(v))bad++}
 assert.equal(bad,0);let moved=0,tried=0,fell=0;for(let i=0;i<h.n;i++){const v=C.view(h.row(i));assert.equal(v.which,fleet[i>>2]);assert.equal(v.cab,G.cabOf(v.which));assert.ok(Math.abs(v.eye-G.eyeOf(v.which)[2])<1e-3);assert.equal(v.LT>0,v.which>7);if(v.v>1)moved++;tried+=v.right+v.wrong;if(v.fallen)fell++}
 assert.ok(moved>h.n*.3,'moving '+moved);assert.ok(tried>h.n*.8,'tries '+tried);assert.ok(fell<=1,'fallen '+fell)
})
test('the shipped driver drives the car, the road train and a bus it never practised with',async()=>{
 // 16 robots in each vehicle for 100 s, both networks and all contacts. The long tests are in docs/notes-truck; the limits here only find a broken or exchanged file
 const fleet=[0,0,0,0,16,16,16,16,18,18,18,18],h=await hall(12,fleet),{x}=h,falls=[0,0,0],down=new Uint8Array(h.n);for(let t=0;t<5000;t++){x.tg_show_step(0);if(t%5===0)for(let i=0;i<h.n;i++){const f=C.view(h.row(i)).fallen?1:0;if(f&&!down[i])falls[i>>4]++;down[i]=f}}
 for(let g=0;g<3;g++){let r=0,w=0;for(let i=16*g;i<16*g+16;i++){const v=C.view(h.row(i));r+=v.right;w+=v.wrong}const say=`vehicle ${fleet[4*g]}: ${r} right, ${w} wrong, ${falls[g]} lost wheels`;assert.ok(r+w>40,say);assert.ok(r/(r+w)>.65,say);assert.ok(falls[g]<=2,say)}
})
test('changing the vehicle of a group',async()=>{
 const h=await hall(2,[0,16]),{x}=h;for(let t=0;t<100;t++)x.tg_show_step(0);assert.equal(C.view(h.row(5)).which,16);x.tl_vehicle(0,20);x.tl_vehicle(1,18);for(let t=0;t<100;t++)x.tg_show_step(0);assert.equal(C.view(h.row(0)).which,20);assert.equal(C.view(h.row(0)).cab,8);assert.equal(C.view(h.row(4)).which,18);for(let i=0;i<8;i++)assert.ok([...h.row(i)].every(Number.isFinite))
})
test('wheel and brake of the truck feel like those of a real one',()=>{
 // measured in Volvo trucks, converted with .78**4 (torque) and .78**3 (force); sources: gym/tools/truck-real.py. Read from the model that the page loads and from the laws in the engine
 const [head,at]=C.unpack(file('truck-cabs.bin')),all=file('truck-cabs.bin'),floats=k=>{const [o,n]=head.cabs[k].model,b=all.slice(at+o,at+o+n),v=new DataView(b),ni=v.getInt32(4,true),nf=v.getInt32(8,true);return new Float32Array(b.slice(12+4*ni,12+4*(ni+nf)))}
 const near=(a,b)=>Math.abs(a-b)<1e-5,read=k=>{const F=floats(k),R=.135+.0255*k/8,w=F.findIndex((x,i)=>near(x,R)&&near(F[i+1],.015)),p=F.findIndex((x,i)=>near(F[i+1],-.025)&&near(F[i+3],.025)&&near(F[i+5],-.02)&&near(F[i+7],.04));assert.ok(w>=0&&p>=0);return {spring:F[w+3],friction:F[w+5],throttle:F[p],brake:F[p+4]}}
 const src=fs.readFileSync(new URL('../gym/engine/car_env.h',import.meta.url),'utf8'),L=src.match(/WHEEL\[6\] = \{([^}]+)\}, BRAKE_AT = ([\d.]+)f/),[a0,a1,b0,b1,c0,c1]=L[1].split(',').map(parseFloat),end=parseFloat(L[2]),mean=2.25
 const wheel=(q,h,deg,v,s)=>{const a=deg*Math.PI/180,k=q.spring+mean*Math.min(a0+(a1-a0)*h+v*(b0+(b1-b0)*h),1.4)/(1+a*(c0+(c1-c0)*h));return (k*a+s*q.friction)/.78**4},brake=(q,h,mm)=>{const a=Math.min(mm/1000*.78/.195,.436332);return q.brake*(1+h*Math.min((a/end)**2,1))*(a+.02)/.195/.78**3}
 const t=read(8),c=read(0),ok=(x,lo,hi,n)=>assert.ok(x>=lo&&x<=hi,n+': '+x.toFixed(2));for(const [d,m] of [[10,2.4],[20,3.5],[30,4.1],[50,4.85]])ok(wheel(t,1,d,22.2,1),.8*m,1.2*m,'wheel '+d);for(const [d,m] of [[30,2],[50,2.7]])ok(wheel(t,1,d,22.2,-1),m-.6,m+.6,'wheel back '+d)
 ok(wheel(t,1,126,3,1),6.5,9,'tight turn');for(const [s,m] of [[22,57],[42,115],[62,190],[82,338],[109,435]])ok(brake(t,1,s),.78*m,1.22*m,'brake '+s);ok(t.throttle*(.436332+.025)/.195/.78**3,17.8,44.5,'throttle');assert.ok(near(c.spring,.22)&&near(c.friction,.025)&&near(c.throttle,7)&&near(c.brake,15.55),'the car keeps its forces')
 for(let k=0;k<9;k++){const q=read(k),f=G.forcesAt(k/8);ok(f.tight/wheel(q,k/8,2.2*180/Math.PI,3,1),.999,1.001,'wall, wheel '+k);ok(f.brake/brake(q,k/8,109.1),.999,1.001,'wall, brake '+k)}
})
test('layout: groups of four behind each other, vehicles grow from left to right',()=>{
 for(const n of [12,36,72]){const f=fleetOf(n),l=layout(n);assert.equal(f.length,n/4);assert.equal(l.st.length,n);assert.equal(f[0],0);assert.equal(f[Math.min(f.length,9)-1],16);for(let i=0;i<n;i++)for(let j=0;j<i;j++)assert.ok(Math.hypot(l.st[i].x-l.st[j].x,l.st[i].z-l.st[j].z)>4.7)}
})
test('shop signs can be read on every wall that is seen from the road',async()=>{
 // the two lines of the shader that decide how the picture of a house is turned, run as JavaScript. Halls 4 and 5 use the same text
 const {scenery}=await import('../src/look-scenery.js'),su=scenery.match(/float su=(alongX\?.*?),u=abs\(su\);/)?.[1],turn=scenery.match(/if\((su\*.*?)\)fu=1\.-fu;/)?.[1];assert.ok(su&&turn,'the lines are there')
 const js=s=>s.replace(/(\d)\.(?!\d)/g,'$1'),place=Function('alongX','p','B','s','return '+js(su)),flip=Function('alongX','d','su','return '+js(turn)),L=40;let walls=0
 for(const nav of [4,5,6,7,8,9])for(let i=0;i<(nav===9?8:nav>6?2:4);i++){const front=i<2,left=!(i&1),up=i<6
  const b=nav===9?i<4?[front?-1e3:L+40.8,front?L-9:1e3,left?7.5:-1e3,left?1e3:-6.5]:[left?L-9:L+22.4,left?L+9.4:L+40.8,up?27:-1e3,up?1e3:-23.5]:nav>6?[-1e3,1e3,left?7.5:-1e3,left?1e3:-6.5]:[front?-1e3:L+11.5,front?L-3.6:1e3,left?7.5:-1e3,left?1e3:-6.5],B={x:b[0],y:b[1],z:b[2],w:b[3]}
  for(const [alongX,at,look] of [[true,B.z,1],[true,B.w,-1],[false,B.x,1],[false,B.y,-1]]){if(Math.abs(at)>900)continue;const lo=alongX?B.x:B.z,hi=alongX?B.y:B.w
   for(const q of [Math.max(lo,-60)+2,Math.min(hi,120)-2]){const p=alongX?{x:q,y:at}:{x:at,y:q},d=alongX?{x:0,y:look}:{x:look,y:0},from=place(alongX,p,B,{line:L})
    // u grows away from the corner; the right hand of somebody who looks along d points to (d.y, -d.x)
    const grows=Math.sign(from)*(flip(alongX,d,from)?-1:1),right=alongX?d.y:-d.x;assert.equal(grows,right,`situation ${nav}, block ${i}, ${alongX?'along the road':'side street'}, at ${q}`);walls++}}}
 assert.ok(walls>90,`${walls} places`)
})
