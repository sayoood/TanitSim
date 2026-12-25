// The displays on the walls of halls 2 and 3: every state draws, also with a policy from the library, and shows the stored numbers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {ENGINE_KB} from '../src/rig-board.js'

// a canvas that writes down every text and refuses numbers that are not finite
const said=[]
function pen(){
 const own={measureText:s=>({width:String(s).length*20}),createLinearGradient:()=>({addColorStop(){}}),fillText:(s,...a)=>{said.push(String(s));for(const v of a)if(v!==undefined)assert.ok(Number.isFinite(v),'text "'+s+'" at '+a)}}
 return new Proxy(own,{get:(o,k)=>k in o?o[k]:(...a)=>{for(const v of a)if(typeof v==='number')assert.ok(Number.isFinite(v),String(k)+' '+a)},set:(o,k,v)=>{o[k]=v;return true}})
}
globalThis.document={createElement:()=>({width:0,height:0,getContext:pen})}
const {RigBoards,look}=await import('../src/rig-board.js'),{trained,library}=await import('../src/rig-log.js'),{readPolicy,INFO}=await import('../src/rig-core.js')
const make=hall=>new RigBoards(hall,{glass:map=>new T.MeshBasicMaterial({map}),frame:new T.MeshBasicMaterial(),glow:new T.MeshBasicMaterial()})
const policy=f=>{const b=readFileSync(new URL('../public/'+f,import.meta.url));return readPolicy(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))}
// robot i: getting in, getting out, driving or fallen
const info=kind=>i=>{const q=new Float32Array(INFO);q[3]=.6;q[5]=(i%12)/11;q[6]=kind==='drive'?0:i%2?-1:1;q[8]=20;q[10]=280;q[11]=90;q[13]=kind==='fallen'?1:0;q[15]=140;q[20]=2;q[21]=1;q[22]=1;q[23]=i%3;return q}
const robots=kind=>({n:12,info:info(kind),places:Array.from({length:12},(_,i)=>({x:i%4*4,z:-4*Math.floor(i/4)}))})
const log=[1,2,3,4,5].map(i=>({s:i*12,rate:i/6,fail:40/i,reward:i}))
const draw=(w,d)=>{said.length=0;w.update({name:'Get in and out',note:'Open the door',learn:0,steps:0,...d},{now:5000,all:true});const bad=said.find(s=>/NaN|undefined|Infinity|null/.test(s));assert.equal(bad,undefined,[d.hall,d.state,d.shown,d.entry?.name,bad].join(' '))}

test('every state draws in both halls, also without robots and without a log',()=>{
 let n=0;for(const hall of [2,3]){const p=policy(`rig-policy-${hall}.bin`);for(const state of ['idle','boot','run','paused','stop'])for(const shown of ['trained','half','beginner','own'])for(const r of [null,robots('door'),robots('drive'),robots('fallen')])for(const l of [[],log]){const w=make(hall),run=l.length>0;draw(w,{hall,state,shown,log:l,learn:run?2048:0,speed:run?6e4:undefined,steps:run?18e6:0,seconds:l.at(-1)?.s,bytes:run?1e8:undefined,policy:r?p:null,robots:r});n++;w.dispose()}}
 assert.equal(n,320)
})
test('every policy of the library draws with its own training, not with that of another policy',()=>{
 for(const e of library.filter(m=>m.hall!==1)){const w=make(e.hall);draw(w,{hall:e.hall,state:'idle',shown:'library',entry:e,log:[],policy:policy(e.file),robots:robots('door')});assert.ok(e.run?.curve.length>1,e.name+' has a log');assert.ok(said.includes(Math.round(e.run.steps*.02/3600).toLocaleString('en-US')),e.name+' practice');w.dispose()}
})
test('the walls show the stored numbers of the training',()=>{
 for(const hall of [2,3]){const w=make(hall),t=trained[hall];draw(w,{hall,state:'idle',shown:'trained',log:[],policy:policy(`rig-policy-${hall}.bin`),robots:robots('door')});const e=t.curve.at(-1);for(const v of [Math.round(t.steps*.02/3600).toLocaleString('en-US'),Math.round(t.speed*.02).toLocaleString('en-US'),t.robots.toLocaleString('en-US')])assert.ok(said.includes(v),hall+': '+v);assert.ok(said.includes(e[1].toFixed(e[1]>99.5||e[1]<.05?0:1)+' %'));w.dispose()}
})
test('robots are counted by what they do',()=>{
 const a=look({robots:robots('door')}),b=look({robots:robots('drive')}),c=look({robots:robots('fallen')});assert.equal(a.at.reduce((x,y)=>x+y,0),12);assert.equal(b.at[9],12);assert.equal(c.fallen,12);assert.deepEqual(a.done,[24,12,12])
})
test('the wall shows the real size of the engine',()=>assert.equal(ENGINE_KB,Math.round(readFileSync(new URL('../public/rig-engine.wasm',import.meta.url)).length/1000)))
