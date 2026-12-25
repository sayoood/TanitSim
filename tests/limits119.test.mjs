// Limits of the points of a filmed street: from which side and distance a point is drawn. The file below was written by real/export.py.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parseWorld} from '../src/real-splats.js'
const file='VFNSMUgAAAB7ImNvdW50IjogMywgInNoIjogdHJ1ZSwgImxpbWl0cyI6IHRydWUsICJvYmplY3RzIjogZmFsc2UsICJzdHlsZXMiOiBbXX0AAAAAAAAAAAAAoMAAAIBAAADAQAAAAAAAQACAmZn/////AAAAAAAA//8AAHp6enp6enp6egAAAAAACCAAAAggAAAIIICAgOaAgIDmgICA5gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACBAH8AfwAAAAAAOQCAeQAAAAA='
test('limits written by the pipeline are read as the page needs them',()=>{
 const w=parseWorld(Uint8Array.from(Buffer.from(file,'base64')).buffer);assert.equal(w.n,3)
 const found=[];for(let i=0;i<3;i++)found.push({x:Math.round(w.points[i*3]),aim:[...w.aim.slice(i*3,i*3+3)].map(v=>Math.round(v/127)),cone:w.range[i*2]?(w.range[i*2]-1)/254*180:null,near:w.range[i*2+1]?.25*2**((w.range[i*2+1]-1)/24):0})
 found.sort((a,b)=>a.x-b.x)
 // map: east, north, up; page: east, up, south
 assert.equal(found[0].cone,null);assert.equal(found[0].near,0)
 assert.deepEqual(found[1].aim.map(v=>v+0),[0,0,-1]);assert.ok(Math.abs(found[1].cone-40)<.5);assert.equal(found[1].near,0)
 assert.deepEqual(found[2].aim.map(v=>v+0),[0,1,0]);assert.ok(Math.abs(found[2].cone-90)<.5);assert.ok(Math.abs(found[2].near-8)<.2)
})
test('a world without limits is read as before',()=>{const b=Uint8Array.from(Buffer.from(file,'base64')),t=new TextDecoder().decode(b.slice(8,80)).replace('"limits": true','"limits":false');b.set(new TextEncoder().encode(t),8);const w=parseWorld(b.buffer);assert.equal(w.aim,null);assert.equal(w.n,3)})
test('the page hides a point outside its limits',()=>{const s=fs.readFileSync(new URL('../src/real-splats.js',import.meta.url),'utf8');assert.match(s,/smoothstep\(cone-\.0698,cone\+\.0698/);assert.match(s,/smoothstep\(\.85,1\.1,far/)})
