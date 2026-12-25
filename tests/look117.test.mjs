// Hall 4: robots learn to drive and where to look. The most important question: does a robot know only what its eyes have seen?
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as C from '../src/look-core.js'
import {cars} from '../src/cars-catalog.js'
const R=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),raw=n=>fs.readFileSync(path.join(R,n)),buf=n=>{const b=raw(n);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},D=180/Math.PI,AT=C.INFO+C.LOOK+C.CARS*8
const wasm=await WebAssembly.compile(buf('public/look-engine.wasm')),parts={model:buf('public/rig-model.bin'),plans:buf('public/rig-plans.bin')},body=C.readBody(buf(fs.existsSync(path.join(R,'public/look-body.bin'))?'public/look-body.bin':'public/rig-policy-3.bin')),policy=C.readPolicy(buf('public/look-policy.bin'))
async function hall(blocks,{seed=1,head=0,p=policy,module=wasm}={}){
 const e=await C.engine(module,parts),n=blocks*4,nb=e.x.tg_show_init(e.model,e.plans,blocks,body.h1,body.h2,p.h1,p.h2,seed),set=(x,y,z,q,act)=>{const m=act(q);e.f32(x,m.length).set(m);e.f32(y,q.mean.length).set(q.mean);e.f32(z,q.scale.length).set(q.scale)}
 set(e.x.tg_show_params(),e.x.tg_show_mean(),e.x.tg_show_scale(),body,C.bodyActor);set(e.x.tl_show_params(),e.x.tl_show_mean(),e.x.tl_show_scale(),p,C.actor);e.x.tl_head(head);return {e,n,nb,step:()=>e.x.tg_show_step(0),row:i=>e.f32(e.x.tg_info(),n*C.ROW).subarray(i*C.ROW,(i+1)*C.ROW)}
}
// all situations over some time: tries and right ones, by situation and rule; places looked at before the start
async function school(blocks,seconds,o={}){
 const h=await hall(blocks,o),q={};if(o.only)for(let i=0;i<h.n;i++)h.e.x.tl_only(i,o.only[0],o.only[1]??-1,o.only[2]??-1,1);const last=Array(h.n).fill(null);let n=0,ok=0
 for(let s=0;s<seconds*50;s++){h.step();for(let i=0;i<h.n;i++){const v=C.view(h.row(i)),b=last[i];if(b&&b.scene!==v.scene){const k=b.nav+':'+b.rule,t=q[k]??={n:0,ok:0,go:0,at:Array(6).fill(0),off:0,secs:0};t.n++;n++;if(v.last>0)t.ok++,ok++;if(b.go){t.go++;t.off+=b.off;t.secs+=b.t;for(let j=0;j<6;j++)if(b.looked>>j&1)t.at[j]++}}last[i]={scene:v.scene,nav:v.nav,rule:b&&b.scene===v.scene?b.rule:v.rule,go:v.go,looked:v.looked,off:v.off,t:v.t}}}
 return {q,n,ok}
}
test('engine, constants and policy files belong together',async()=>{
 for(const f of ['look-engine.wasm','look-engine-base.wasm']){const m=await WebAssembly.compile(buf('public/'+f)),e=await C.engine(m,parts);assert.ok(e.x.tg_width()===4);assert.equal(WebAssembly.Module.imports(m).filter(i=>i.kind!=='memory').length,0,f+' needs nothing but memory')}
 for(const f of fs.readdirSync(path.join(R,'public')).filter(f=>/^look-policy.*\.bin$/.test(f))){const p=C.readPolicy(buf('public/'+f));assert.equal(p.params.length,C.paramCount(p.h1,p.h2,p.c1,p.c2),f);assert.deepEqual(new Uint8Array(C.writePolicy(p)),new Uint8Array(buf('public/'+f)),f+' stays the same when read and written')}
})
// Half length and half width of the kinds of road users; MIRROR: middle and half width of the glass as the driver sees it, how much smaller things look in it, shift of the picture (gym/engine/look_env.h), place on the car
const SIZE=[,[2.3,.93],[6.2,1.3],[.95,.35],[.4,.4],[1.15,.45],[3.1,1.15]],MIRROR=[[49,5,2.6,.77,.6,1],[-70,2.5,4.2,-.72,.6,-1],[-42,9.5,1,0,.576,-.054]],VIEW=35,wrap=a=>((a+540)%360+360)%360-180
// is any point of its outline in the view, directly (0) or in the left, right or cabin mirror (1, 2, 3)? more: degrees for the turning of the head since the last look and for the small errors of the eye
function seenBy(dx,dy,kind,yaw,more,turned){
 const [L,B]=SIZE[kind];for(const view of [0,1,2,3])for(let q=0;q<48;q++){const u=q/12,e=u%1*2-1,[a,b]=u<1?[L*e,B]:u<2?[L*e,-B]:u<3?[L,B*e]:[-L,B*e];for(const [x,y] of turned?[[a,b],[b,a]]:[[a,b]]){
  if(!view){const X=dx+x-.09,Y=dy+y-.385,far=Math.hypot(X,Y);if(Math.abs(wrap(Math.atan2(Y,X)*D-yaw))<VIEW+2+more+Math.min(8,40/far))return 0;continue}
  const [at,half,small,shift,mx,my]=MIRROR[view-1],X=dx+x-mx,Y=dy+y-my,far=Math.hypot(X,Y),d=wrap((view===1?-180:180)-Math.atan2(Y,X)*D),h=d/small-shift*half,err=Math.min(4,25/far)/small+.5;if(X<2&&Math.abs(h)<half+err&&Math.abs(wrap(at+h-yaw))<VIEW+2+more+err)return view}}
 return -1
}
test('a robot only gets to know road users that lie in its view or in a mirror it can see',async()=>{
 const h=await hall(8,{seed:3}),n=[0,0,0,0],kinds=new Set();h.e.x.tl_errors(0);      // this is about the view: without the errors of the detector
  for(let s=0;s<90*50;s++){h.step();for(let i=0;i<h.n;i++){const r=h.row(i),v=C.view(r);if(v.t<.25||Math.abs(v.t*10-Math.round(v.t*10))>.01)continue
  for(let k=0;k<C.MEM;k++){const m=r.subarray(AT+4*k,AT+4+4*k);if(!m[3]||m[2]>.021)continue;const w=seenBy(m[0],m[1],m[3],v.yaw*D,Math.abs(v.yawv)*.022*D,true);assert.ok(w>=0,`robot ${i} at ${s/50} s looks to ${(v.yaw*D).toFixed(0)} degrees and knows a ${C.kinds[m[3]]} ${m[0].toFixed(1)} m ahead, ${m[1].toFixed(1)} m left, ${C.situations[v.nav]}, t ${v.t.toFixed(2)}, heading ${(v.psi*D).toFixed(0)}`);n[w]++;kinds.add(m[3])}}}
 assert.ok(n[0]>2000&&n[1]>50&&n[3]>50,`${n[0]} direct, ${n[1]} left, ${n[2]} right, ${n[3]} cabin mirror`);assert.equal(kinds.size,6,'all kinds of road users are met')
})
test('with the head fixed on the road only the edge of the cabin mirror shows a little of what is behind',async()=>{
 const h=await hall(6,{seed:5,head:1});h.e.x.tl_errors(0);let seen=0,behind=0;for(let i=0;i<h.n;i++)h.e.x.tl_only(i,i%2+1,-1,-1,1)
 for(let s=0;s<40*50;s++){h.step();for(let i=0;i<h.n;i++){const r=h.row(i),v=C.view(r);assert.ok(Math.abs(v.yaw)<.35||v.t<.6||s<60);if(s<60)continue;for(let k=0;k<C.MEM;k++){const m=r.subarray(AT+4*k,AT+4+4*k);if(!m[3]||m[2]>.021)continue;seen++;if(m[0]<-4.6){behind++;assert.equal(seenBy(m[0],m[1],m[3],v.yaw*D,Math.abs(v.yawv)*.022*D,true),3,`car ${m[0].toFixed(1)} m ahead, ${m[1].toFixed(1)} m left, head ${(v.yaw*D).toFixed(1)}`)}}}}
 assert.ok(seen>500&&behind<seen*.2,`${behind} of ${seen} from behind`)
})
test('the robots see with the measured errors of the detector: some things are missed',async()=>{
 const run=async k=>{const h=await hall(8,{seed:3});h.e.x.tl_errors(k);let n=0,wrong=0;for(let s=0;s<40*50;s++){h.step();for(let i=0;i<h.n;i++){const r=h.row(i),v=C.view(r);if(v.t<.25||Math.abs(v.t*10-Math.round(v.t*10))>.01)continue;for(let q=0;q<C.MEM;q++){const m=r.subarray(AT+4*q,AT+4+4*q);if(!m[3]||m[2]>.021)continue;n++;if(seenBy(m[0],m[1],m[3],v.yaw*D,Math.abs(v.yawv)*.022*D,true)<0)wrong++}}}return [n,wrong]}
 const [exact,none]=await run(0),[real,some]=await run(1);assert.equal(none,0);assert.ok(some<real*.1,`${some} of ${real} beside the view`);assert.ok(real<exact*.97,`${real} sightings with mistakes, ${exact} without`)
})
test('the neck keeps its limits and the car follows wheel and pedals',async()=>{
 const h=await hall(8,{seed:7});let a=0,b=0,c=0,most=0,before=[];for(let s=0;s<60*50;s++){h.step();for(let i=0;i<h.n;i++){const r=h.row(i),v=C.view(r),q=before[i];assert.ok(Math.abs(v.yaw)<=110.1/D&&Math.abs(v.yawv)<=5.001);most=Math.max(most,Math.abs(v.yaw));if(q&&q.scene===v.scene&&v.v>2){const k=Math.atan2(Math.sin(v.psi-q.psi),Math.cos(v.psi-q.psi))/.02/v.v,w=-v.wheel;a+=k*w;b+=k*k;c+=w*w;const dv=(v.v-q.v)/.02;assert.ok(dv<4.8&&dv>-9.8,'acceleration '+dv.toFixed(1))}before[i]=v}}
 assert.ok(a/Math.sqrt(b*c)>.8,'turning of the car follows the wheel, correlation '+(a/Math.sqrt(b*c)).toFixed(2));assert.ok(most>.9,'the head really turns')
})
test('same seed, same drive',async()=>{const f=async()=>{const h=await hall(2,{seed:11});for(let s=0;s<500;s++)h.step();return Array.from(h.row(3))};assert.deepEqual(await f(),await f())})
test('trained robots do the situations with their whole body, and look where the situation asks for it',async()=>{
 const t0=performance.now(),{q,n,ok}=await school(16,150,{seed:2}),sec=(performance.now()-t0)/1000,all=k=>Object.entries(q).filter(([s])=>k(...s.split(':').map(Number))).reduce((a,[,v])=>({n:a.n+v.n,ok:a.ok+v.ok,go:a.go+v.go,at:a.at.map((x,j)=>x+v.at[j])}),{n:0,ok:0,go:0,at:[0,0,0,0,0]}),share=(t,...z)=>z.reduce((a,j)=>a+t.at[j],0)/Math.max(1,t.go)
 assert.ok(n>500,'situations '+n);// eyes with the lasting mistakes of the real detector, eleven situations, five kinds of weather: 78 % in long runs (evidence/gym117)
 assert.ok(ok/n>.72,'right '+(100*ok/n).toFixed(1)+' %')
 const left=all(n=>n===1||n===3),right=all(n=>n===2),give=all((n,r)=>n===4&&r===1),equal=all((n,r)=>n===4&&r===5),free=all((n,r)=>n===4&&(r===2||r===4))
 assert.ok(share(left,0,1)>.7,'left lane: looks left '+share(left,0,1).toFixed(2));// to the right a look brings little: with the head fixed this situation goes equally well (84 against 85 %), so the robots look there only sometimes
 assert.ok(share(right,3,4)>.25,'right lane: looks right '+share(right,3,4).toFixed(2));assert.ok(share(left,3,4)<share(right,3,4)-.2&&share(right,0,1)<share(left,0,1)-.3,'left and right are not mixed up')
 assert.ok(share(give,0,1,3,4)>share(free,0,1,3,4)+.5,`looks to the sides when it has to give way ${share(give,0,1,3,4).toFixed(2)}, with priority or green light ${share(free,0,1,3,4).toFixed(2)}`);assert.ok(share(equal,3,4)>share(free,3,4)+.4&&share(equal,3,4)>share(equal,0,1)+.3,`right before left: right side ${share(equal,3,4).toFixed(2)}, left side ${share(equal,0,1).toFixed(2)}`)
 assert.ok(64*150/sec>100,'robots in real time on one thread: '+(64*150/sec).toFixed(0))
})
test('who is told about every car does not look, and the hall can show it',async()=>{
 const h=await hall(4,{seed:6,head:3});for(let i=0;i<h.n;i++)h.e.x.tl_only(i,1,-1,-1,1);let known=0;for(let s=0;s<20*50;s++){h.step();if(s<60)continue;for(let i=0;i<h.n;i++){const r=h.row(i);assert.ok(Math.abs(C.view(r).yaw)<.05);for(let k=0;k<C.MEM;k++){const m=r.subarray(AT+4*k,AT+4+4*k);if(m[3]&&m[0]<-6)known++}}}assert.ok(known>500,'cars behind it are known: '+known)
})
test('looking is worth it: the same task with the head fixed goes wrong more often',async()=>{
 const f=C.readPolicy(buf('public/look-policy-fixed.bin')),only=q=>Object.entries(q).filter(([s])=>[1,3,4,5].includes(+s.split(':')[0])).reduce((a,[,v])=>({n:a.n+v.n,ok:a.ok+v.ok}),{n:0,ok:0}),a=only((await school(16,220,{seed:4})).q),b=only((await school(16,220,{seed:4,head:1,p:f})).q)
 // lane to the left, merge, crossing, turn right: there the danger comes from the side
 assert.ok(a.n>300&&a.ok/a.n>b.ok/b.n+.03,`free ${(100*a.ok/a.n).toFixed(1)} %, fixed ${(100*b.ok/b.n).toFixed(1)} % of ${a.n}`);console.log(`free ${(100*a.ok/a.n).toFixed(1)} %, fixed ${(100*b.ok/b.n).toFixed(1)} % of ${a.n}`)
})
test('learning works in the WebAssembly engine',async()=>{
 // only "follow the car ahead": a beginner brakes too late, and learns it within seconds
 const e=await C.engine(wasm),x=e.x,np=x.tg_init(64,64,48,32,64,48,3,0,0);x.tg_adam_init(np);x.tl_lead(3,.01,0);const om=new Float64Array(C.ALL),ov=new Float64Array(C.ALL).fill(1),N=36;let on=1,first=0,last=0
 for(let it=0;it<N;it++){const mean=e.f32(x.tg_mean(),C.ALL),scale=e.f32(x.tg_scale(),C.ALL);for(let i=0;i<C.ALL;i++){mean[i]=om[i];scale[i]=1/Math.sqrt(ov[i]+1e-4)}const st=[...e.f64(x.tg_collect(),C.NS+7)],n=64*4*64,s=e.f64(x.tg_os(),C.ALL),q=e.f64(x.tg_os2(),C.ALL),am=st[C.NS+5]/n,asd=1/Math.sqrt(st[C.NS+6]/n-am*am+1e-8),r=st[3]/Math.max(1,st[2]);if(it<6)first+=r/6;if(it>=N-6)last+=r/6
  for(let ep=0;ep<3;ep++){x.tg_shuffle();for(let m=0;m<4;m++){const v=[...e.f64(x.tg_gradient(m,4,am,asd,n/4),4)];assert.ok(Number.isFinite(v[0]));x.tg_adam(x.tg_params(),x.tg_grad(),7e-4,48,32,-.5)}}
  const c=st[C.NS+4],cap=Math.min(on,4e6),t=cap+c;for(let i=0;i<C.ALL;i++){const m=s[i]/c,v=q[i]/c-m*m,d=m-om[i];ov[i]=(ov[i]*cap+v*c+d*d*cap*c/t)/t;om[i]+=d*c/t}on=t}
 assert.ok(last>first+.12,`done right ${(100*first).toFixed(1)} % -> ${(100*last).toFixed(1)} %`)
})
test('the mirrors of the 3D model show the directions of the engine',async()=>{
 const {GLASS,EYE_RIG,NORMALS,CURVE}=await import('../src/look-geometry.js'),unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},az=(i,dx)=>{const p=[GLASS[i][0],GLASS[i][1]+dx,GLASS[i][2]],d=unit(p.map((x,k)=>x-EYE_RIG[k])),n=unit(NORMALS[i].map((x,k)=>x+(p[k]-GLASS[i][k])*CURVE)),q=d[0]*n[0]+d[1]*n[1]+d[2]*n[2],r=d.map((x,k)=>x-2*q*n[k]);return [Math.atan2(d[1],d[0])*D,Math.atan2(r[1],r[0])*D]}
 const [l,ld]=az(0,0),[r,rd]=az(1,0);assert.ok(Math.abs(l-49)<6&&Math.abs(r+70)<4,`${l.toFixed(1)} ${r.toFixed(1)}`);assert.ok(ld>155&&ld<180&&rd<-155&&rd>-180,`${ld.toFixed(1)} ${rd.toFixed(1)}`);const w=(i,h)=>{const d=az(i,-h)[1]-az(i,h)[1];return Math.abs(((d+540)%360)-180)};assert.ok(w(0,.08)>18&&w(0,.08)<36,'left mirror shows '+w(0,.08).toFixed(0)+' degrees');assert.ok(w(1,.08)>14&&w(1,.08)<32,'right mirror shows '+w(1,.08).toFixed(0)+' degrees')
})
const openFile=f=>{const b=buf(f),n=new DataView(b).getUint32(0,true);return {b,h:JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o:4+n}},mean=l=>l.reduce((a,x)=>a+x,0)/l.length
test('cars of the street: file is complete, sizes are those of the traffic, and all of them, the coach too, look forward',()=>{
 const {b,h,o}=openFile('public/look-traffic.bin');assert.equal(h.meshes.length,20);let end=0,lamps=0
 for(const m of h.meshes){const v=m.vertices,p=new Int16Array(b.slice(o+m.at,o+m.at+6*v)),c=new Uint8Array(b,o+m.at+9*v,v),lo=[9,9,9],hi=[-9,-9,-9],front=[],rear=[];for(let i=0;i<3*v;i++){lo[i%3]=Math.min(lo[i%3],p[i]/2048);hi[i%3]=Math.max(hi[i%3],p[i]/2048)}for(let i=0;i<v;i++)if(c[i]===6)front.push(p[3*i]/2048);else if(c[i]===7)rear.push(p[3*i]/2048)
  const L=hi[0]-lo[0],want=/coach/.test(m.name)?11.8:/van/.test(m.name)?5.92:4.6;assert.ok(Math.abs(L-want)<.25,m.name+' length '+L.toFixed(2));assert.ok(lo[2]>-.06&&lo[2]<.12,m.name+' stands on the road');const fine=/-hi$/.test(m.name);if(fine&&front.length){lamps++;assert.ok(mean(front)>want*.25,`${m.name}: head lamps at ${mean(front).toFixed(2)} m`)}if(fine&&rear.length){lamps++;assert.ok(mean(rear)<-want*.25,`${m.name}: tail lamps at ${mean(rear).toFixed(2)} m`)}if(m.name==='coach-hi')assert.ok(rear.length>20&&!front.length,'the coach shows its tail lamps to the back')
  let k=10*v;k+=-k&3;const ix=new Uint16Array(b.slice(o+m.at+k,o+m.at+k+6*m.triangles));assert.ok(ix.every(i=>i<v),m.name);end=Math.max(end,m.at+k+6*m.triangles)}
 assert.ok(o+end<=b.byteLength);assert.ok(lamps>=10,'lamps are marked')
 // the same model in the main simulator is turned when it is loaded
 const c=cars.find(q=>q.key==='coach');assert.ok(c.turned&&c.lamps.front.every(q=>q[2]<-5)&&c.lamps.rear.every(q=>q[2]>5))
})
test('cyclists look forward, pedal and turn their wheels; people walk',()=>{
 const {b,h,o}=openFile('public/look-people.bin');let end=0;for(const m of h.meshes){let e=9*m.vertices;e+=-e&3;e+=6*m.triangles;e+=-e&3;end=Math.max(end,o+m.at+e)}const F=new Int16Array(b.slice(end,end+8*h.frames)),at=(m,ph,i)=>{const q=4*(m.first+ph*m.vertices+i);return [F[q]/8192,F[q+1]/8192,F[q+2]/8192]},kinds={}
 assert.ok(end+8*h.frames<=b.byteLength)
 for(const m of h.meshes){(kinds[m.kind]??=new Set()).add(m.name.split('-')[0]);const col=new Uint8Array(b,o+m.at+4*m.vertices,4*m.vertices),front=[],rear=[],head=[],hip=[];let move=0,top=0;for(let i=0;i<m.vertices;i++)top=Math.max(top,at(m,0,i)[2]);for(let i=0;i<m.vertices;i++){const p=at(m,0,i),c=h.classes[col[4*i+3]];if(p[2]>top-.2)head.push(p[0]);else if(p[2]>.8&&p[2]<1)hip.push(p[0]);if(c==='front')front.push(p[0]);if(c==='rear')rear.push(p[0]);if(m.phases>1){const q=at(m,m.phases>>1,i);move=Math.max(move,Math.hypot(...p.map((x,k)=>x-q[k])))}}
  assert.ok(top>1.3&&top<2.1,`${m.name} is ${top.toFixed(2)} m high`);if(m.kind==='bicycle'&&/-hi/.test(m.name)){if(front.length)assert.ok(mean(front)>.4&&mean(rear)<-.4,`${m.name}: front lamp ${mean(front).toFixed(2)}, rear lamp ${mean(rear).toFixed(2)}`);else assert.ok(mean(head)>mean(hip)+.1,`${m.name}: the racing cyclist leans forward, head ${mean(head).toFixed(2)}, hip ${mean(hip).toFixed(2)}`)}if(m.kind==='bicycle'||m.kind==='walk')assert.ok(m.phases>=8&&move>.2,`${m.name} moves ${move.toFixed(2)} m between two phases`)}
 assert.ok(kinds.bicycle.size>=4&&kinds.walk.size>=6,JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([k,v])=>[k,v.size]))))
})
test('the page is complete and the server gives it out',async t=>{
 const html=raw('look.html').toString();for(const [,f] of html.matchAll(/(?:src|href)="((?:src|public)\/[^"]+)"/g))assert.ok(fs.existsSync(path.join(R,f)),f);for(const f of ['gym.html','rig.html'])assert.match(raw(f).toString(),/href="look\.html"/,f)
 const js=raw('src/look-main.js').toString();for(const [,id] of js.matchAll(/\$\('([A-Za-z]+)'\)/g))assert.ok(html.includes(`id="${id}"`),'element '+id)
 const s=raw('server.mjs').toString();assert.match(s,/look\\\.html/)
})
