// Road surfaces and road signs of build 0.120.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {siteWorld} from '../src/site.js'
import {LOOKS,roadLook,junctionLook,lookGLSL} from '../src/road-look.js'
import * as signs from '../src/site-signs.js'
const w=siteWorld('land'),{net}=w,roads=net.roads.filter(r=>r.junction==='-1')
const jpegSize=f=>{const b=readFileSync(new URL('../public/'+f,import.meta.url));for(let i=2;i<b.length;){if(b[i]!==255){i++;continue}const m=b[i+1];if(m>=0xc0&&m<=0xc3)return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)];i+=2+b.readUInt16BE(i+2)}}
test('eight wearing courses lie on the roads, one street has one surface, and the tiles are there',()=>{
 assert.deepEqual(jpegSize('site-road.jpg'),[1024,8192]);assert.equal(LOOKS.length,9);assert.equal(lookGLSL.match(/\[8\]\(/g).length,7)
 const km={},street={};for(const r of roads){const k=roadLook(r);km[k]=(km[k]??0)+r.length;if(r.type?.[0]?.type!=='motorway'&&!r.trail){const n=r.name+r.district;assert.equal(street[n]??=k,k,r.name)}}
 for(let k=1;k<=8;k++)assert.ok(km[k]>1500,LOOKS[k]+' '+(km[k]??0).toFixed(0)+' m')
 for(const r of roads)if(r.material&&r.material!=='asphalt'||r.trail)assert.equal(roadLook(r),0,r.name)
 for(const j of net.junctions)if(j.shape){const k=junctionLook(j);assert.ok(k>=0&&k<9)}
})
test('concrete lies only on motorways',()=>{for(const r of roads)if(LOOKS[roadLook(r)]==='concrete')assert.equal(r.type[0].type,'motorway',r.name)})
test('priority that turns has a plate at each arm with exactly two thick lines, roundabouts have sign 215',()=>{
 const all=roads.flatMap(r=>(r.signals??[]).map(g=>[r,g])),plates=all.filter(([,g])=>g.name==='bendPlate'),round=all.filter(([,g])=>g.name==='roundabout')
 assert.ok(plates.length>=20);assert.ok(round.length>=25)
 for(const [r,g] of plates){const a=g.text.split(',');assert.equal(a.filter(t=>t.endsWith('*')).length,2,r.name);assert.ok(a.some(t=>parseFloat(t)===180),r.name+' own arm at the foot');const top=r.signals.find(q=>q.id===g.id.slice(0,-1));assert.ok(top&&g.zOffset+.45<=top.zOffset+1e-9);assert.equal(a.some(t=>t==='180*'),top.name==='priority',r.name+' '+g.text)}
 for(const [r,g] of round)assert.ok(!/^Kreisel/.test(r.name)&&g.type==='215')
})
test('every sign that stands on the map has a drawing',()=>{
 const calls=[],g=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?()=>({width:10}):/Gradient/.test(k)?()=>({addColorStop(){}}):(...a)=>{calls.push(k)},set:(t,k,v)=>(t[k]=v,true)}),seen=new Set()
 for(const r of roads)for(const s of r.signals??[]){if(s.dynamic)continue;const c=String(s.country??'DE').toLowerCase(),key=c+s.name;if(seen.has(key))continue;seen.add(key);calls.length=0
  const shape=signs.drawSign(g,s.name,600,600,{value:s.value,text:s.text},c)
  assert.ok(shape&&calls.length>2,key)}
 assert.ok(seen.size>25)
})
