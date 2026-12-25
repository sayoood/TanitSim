// The displays on the walls of the robot hall: place, content and origin of the numbers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// a canvas that writes down every text and refuses numbers that are not finite
const said=[]
function pen(){
 const own={measureText:s=>({width:String(s).length*20}),createLinearGradient:()=>({addColorStop(){}}),fillText:(s,...a)=>{said.push(String(s));for(const v of a)if(v!==undefined)assert.ok(Number.isFinite(v),'text "'+s+'" at '+a)}}
 return new Proxy(own,{get:(o,k)=>k in o?o[k]:(...a)=>{for(const v of a)if(typeof v==='number')assert.ok(Number.isFinite(v),String(k)+' '+a)},set:(o,k,v)=>{o[k]=v;return true}})
}
globalThis.document={createElement:()=>({width:0,height:0,getContext:pen})}
const {Dashboards,goals,order}=await import('../src/gym-board.js'),{trained,engines}=await import('../src/gym-log.js'),{readPolicy}=await import('../src/gym-core.js')
const make=()=>new Dashboards({glass:map=>new T.MeshBasicMaterial({map}),frame:new T.MeshBasicMaterial(),glow:new T.MeshBasicMaterial()})
const buffer=n=>{const b=readFileSync(new URL('../public/gym-policy-'+n+'.bin',import.meta.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const info=lost=>()=>[.4,.3,0,.41,.32,0,2.9,18,17,40,0,3,0,lost?-1:1,120,14]
const robots=lost=>({n:12,info:info(lost),places:Array.from({length:12},(_,i)=>({x:i%4*2,z:-2*Math.floor(i/4)})),film:()=>'Test road',top:3.4})

test('displays hang on the end wall and along both long walls, never in front of a gate',()=>{
 const w=make(),root=new T.Group(),box={x0:-27,x1:27,z0:-60,z1:40},gates=[[-38,2.5],[18,2.5]];w.place(root,{...box,gates})
 const s=root.children.filter(o=>o.geometry.type==='PlaneGeometry').map(o=>({x:o.position.x,y:o.position.y,z:o.position.z,w:o.geometry.parameters.width,h:o.geometry.parameters.height,ry:o.rotation.y}))
 const end=s.filter(q=>!q.ry),left=s.filter(q=>q.ry>0),right=s.filter(q=>q.ry<0)
 assert.equal(end.length,5);assert.ok(left.length>=9&&left.length===right.length,left.length+' and '+right.length)
 for(const q of [...left,...right]){assert.ok(q.z-q.w/2>box.z0&&q.z+q.w/2<box.z1);for(const [g,r] of gates)assert.ok(Math.abs(q.z-g)>=q.w/2+r-1e-6,'display at '+q.z+' covers the gate at '+g)}
 for(const l of [left,right]){const z=l.map(q=>q.z).sort((a,b)=>a-b);for(let i=1;i<z.length;i++)assert.ok(z[i]-z[i-1]>=l[0].w+.9)}
 for(const q of end)assert.ok(q.x-q.w/2>box.x0&&q.x+q.w/2<box.x1&&q.y-q.h/2>1.4)
 assert.equal(new Set(order).size,6);w.dispose()
})
test('every goal and every state draws on every display, also without robots, without a log and with all wheels lost',()=>{
 const log=[1,2,3,4,5].map(i=>({s:i*12,steer:60/i,throttle:30/i,brake:20/i,lost:100/i,reward:i/2}))
 let n=0;for(let goal=0;goal<goals.length;goal++)for(const state of ['idle','boot','run','paused','stop'])for(const shown of ['trained','half','beginner','own'])for(const r of [null,robots(false),robots(true)])for(const l of [[],log]){
  const w=make();said.length=0;w.update({goal,...goals[goal],state,shown,log:l,learn:l.length?2048:0,speed:l.length?3e5:undefined,steps:l.length?18e6:undefined,seconds:l.at(-1)?.s,bytes:l.length?1e8:undefined,planned:240,policy:r?readPolicy(buffer(goal)):null,robots:r},{now:5000,all:true})
  const bad=said.find(s=>/NaN|undefined|Infinity|null/.test(s));assert.equal(bad,undefined,[goal,state,shown,!!r,l.length,bad].join(' '));assert.ok(said.includes(goals[goal].name));n++;w.dispose()
 }
 assert.equal(n,600)
})
test('only displays in view are drawn, one for each picture',()=>{
 const w=make(),d={goal:0,...goals[0],state:'idle',shown:'trained',log:[],learn:0,robots:robots(false),policy:readPolicy(buffer(0))};let k=0;for(const p of Object.values(w.panels)){const f=p.draw;p.draw=(...a)=>{k++;f(...a)}}
 for(let i=0;i<7;i++)w.update(d,{now:i*16});assert.equal(k,7,'the first pictures')
 k=0;for(let i=7;i<200;i++)w.update(d,{now:i*16});assert.equal(k,0,'nobody looks at them')
 k=0;for(let i=200;i<263;i++){for(const p of Object.values(w.panels))p.seen=performance.now();w.update(d,{now:i*16})}assert.ok(k>4&&k<=17,k+' new pictures in one second, at most one every 60 ms');w.dispose()
})
test('the numbers on the walls are those of the stored training and of the measurement',()=>{
 const rows=readFileSync(new URL('../evidence/gym113/training-full.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse),end=rows.at(-1),t=trained['Full drive'],done=readFileSync(new URL('../evidence/gym113/training-full.txt',import.meta.url),'utf8').match(/done: ([\d.]+) s, .*?, (\d+) control steps\/s/)
 assert.deepEqual(Object.keys(trained),goals.map(g=>g.name));assert.equal(t.steps,end.steps);assert.equal(t.seconds,+done[1]);assert.equal(t.speed,+done[2]);assert.ok(Math.abs(t.curve.at(-1)[1]-end.steer)<.01)
 const L=JSON.parse(readFileSync(new URL('../evidence/gym113/limits.json',import.meta.url),'utf8'));assert.equal(engines.bars[0].v,L.size.find(q=>q.robots===4096).rate);assert.equal(engines.bars[1].v,Math.round(Math.max(...L.warp.map(q=>q.control_steps??0))))
 for(let g=0;g<goals.length;g++)assert.equal(readPolicy(buffer(g)).goal,g)
})
