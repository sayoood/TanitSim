// Modelled bodies of a filmed street (real/houses.py, src/real-houses.js): file format, and when a body shows.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parseHouses,showing} from '../src/real-houses.js'
/** A file with one triangle, as real/houses.py writes it. */
function file(tone){
 const head=JSON.stringify({corners:3,triangles:1,soft:0,page:64,pages:['a.jpg'],holes:[null],box:[[0,0,0]],...(tone?{tone:1}:{})}),pad=' '.repeat((4-head.length%4)%4),h=new TextEncoder().encode(head+pad)
 const parts=[new Float32Array([0,0,0,1,0,0,0,1,0]),new Float32Array([0,0,0,1,0,0,0,1,0]),new Int8Array(12).fill(5),new Int8Array(12).fill(7),new Uint8Array(12).fill(9),new Float32Array(6),new Uint32Array([1,2,3]),new Uint32Array([0,1,2]),...(tone?[new Uint8Array(12).fill(140)]:[])]
 const out=new Uint8Array(8+h.length+parts.reduce((s,p)=>s+p.byteLength,0)),d=new DataView(out.buffer);d.setUint32(0,0x31534f48,true);d.setUint32(4,h.length,true);out.set(h,8);let at=8+h.length;for(const p of parts){out.set(new Uint8Array(p.buffer),at);at+=p.byteLength}return out.buffer
}
test('a file with bodies is read, with and without factors on the colour',()=>{
 for(const tone of [true,false]){const f=parseHouses(file(tone));assert.equal(f.head.corners,3);assert.deepEqual([...f.index],[0,1,2]);assert.deepEqual([...f.rule],[1,2,3]);assert.equal(f.tone.length,12);assert.equal(f.tone[0],tone?140:128)}
 assert.throws(()=>parseHouses(new ArrayBuffer(64)))
})
test('within the way of the film a body stays away, outside it shows, without a jump',()=>{
 const limit=.5,aim=[0,0,1],at=a=>[Math.sin(a)*20,0,Math.cos(a)*20];assert.equal(showing(at(0),aim,limit),0);assert.equal(showing(at(.49),aim,limit),0);assert.equal(showing(at(.70),aim,limit),1);assert.equal(showing(at(3),aim,limit),1)
 let last=0;for(let a=.4;a<.8;a+=.005){const k=showing(at(a),aim,limit);assert.ok(k>=last&&k-last<.06);last=k}
})
test('what no picture of the film shows is always drawn',()=>{for(const p of [[0,0,1],[0,0,300],[5,1,-4]])assert.equal(showing(p,[0,0,0],0),1)})
test('nearer than the film ever came the body stands there alone, and takes over where the points leave',()=>{
 const near=(d,close)=>showing([0,0,d],[0,0,1],.5,close);assert.equal(near(41,40),0);assert.equal(near(37,40),1);assert.equal(near(6.2,6),0);assert.equal(near(5,6),1)
 // the filmed points of a place 40 m from the nearest picture are gone at .936 of it (real-splats.js, clearhouses.py): then the body must stand there completely
 assert.equal(near(40*.93,40*.99),1);assert.equal(near(40,40*.99),0)
})
test('the page uses the same distances as this function',()=>{const s=fs.readFileSync(new URL('../src/real-houses.js',import.meta.url),'utf8');assert.match(s,/close\*\(close>8\.\?\.94:\.86\)/);assert.match(s,/close>8\?\.06:\.14/)})
