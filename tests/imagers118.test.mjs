import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {IMAGERS,USES,electrons,headroom,describe,sizes,reach,card} from '../src/imagers.js'
import {LOOK_PRESETS,readLook,lookOf,cameraSettings,flickers,known} from '../src/camera-look.js'
import {share,openFor,RATE,ON,LED,setLed} from '../src/led-flicker.js'
import {camera,lensPreset,imagerRig,calibrate} from '../src/data.js'
import {readRig,rigProfile,rigCost} from '../src/rig.js'
const text=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8')
test('every imager has its published numbers, says what is estimated, and has a source',()=>{
 const doc=text('docs/notes-118/imagers.md');assert.ok(Object.keys(IMAGERS).length>=13);assert.ok(new Set(Object.values(IMAGERS).map(m=>m.maker)).size>=4)
 for(const [k,m] of Object.entries(IMAGERS)){assert.ok(m.px[0]>=1280&&m.px[1]>=960&&m.pitch>=2&&m.pitch<=3&&m.dr>=100&&m.dr<=150&&USES[m.use],k);assert.ok((m.lfm??0)<=m.dr);assert.match(describe(m),/Published:.*Estimated:/);assert.ok(doc.includes(m.part),k+' has no source');const p=LOOK_PRESETS[k];assert.equal(p.width,m.px[0]);assert.ok(p.name.includes(m.part)&&p.name.includes(m.maker))
  const c=card(m);assert.ok(c.estimated.includes('lens'));assert.equal(c.estimated.includes('range_db'),!!m.drEst);assert.equal(c.estimated.includes('electrons'),k!=='imx490')}
})
test('picture sizes are even, fit into the recorder, and keep the shape of the imager',()=>{
 for(const [k,m] of Object.entries(IMAGERS)){const all=sizes(m);assert.ok(all.length>=3,k);for(const s of all){assert.ok(s.width%2===0&&s.height%2===0&&s.width<=m.px[0]&&s.height<=m.px[1],k);assert.ok(Math.abs(s.width/s.height/(m.px[0]/m.px[1])-1)<.02,k)}for(let i=1;i<all.length;i++)assert.ok(all[i].width<all[i-1].width)}
 assert.deepEqual(sizes(IMAGERS.ar0823).map(s=>s.width),[3840,1920,1280,960]);assert.deepEqual(sizes(IMAGERS.imx735)[0],{k:1,width:5776,height:3016,full:true});assert.equal(sizes(IMAGERS.ar0147)[0].full,true)
})
test('reach follows the geometry of a camera',()=>{
 const r=reach(IMAGERS.ar0823,{width:3840,fov:60});assert.ok(Math.abs(r.focal-3840*.0021/(2*Math.tan(Math.PI/6)))<1e-9);assert.ok(Math.abs(r.person-3840/(2*Math.tan(Math.PI/6))*.0175)<1e-9);assert.equal(r.person,r.personFull)
 assert.ok(reach(IMAGERS.ar0823,{width:1920,fov:60}).person*2-r.person<1e-9);assert.ok(reach(IMAGERS.auto4ac,{width:1280,fov:60}).person<r.person/2.9)
})
test('brightness range: what is above one exposure is kept for highlights, and the mode against LED flicker can cost some of it',()=>{
 const m=IMAGERS.imx490,{well,read}=electrons(m);assert.equal(well,120000);assert.ok(Math.abs(20*Math.log10(headroom(m)*well/read)-m.dr)<.01)
 assert.ok(headroom(IMAGERS.imx735,true)<headroom(IMAGERS.imx735,false)/5);assert.equal(headroom(IMAGERS.ar0823,true),headroom(IMAGERS.ar0823,false))
 const size={width:1280,height:720,fov:1};assert.equal(lookOf({preset:'dash'},size).head,1);assert.equal(lookOf({preset:'ar0823'},size).head,0,'never burns out');assert.equal(lookOf({preset:'robot'},size).head,0,'the eye of the robots is as before');const a=lookOf({preset:'imx735'},size).head,b=lookOf({preset:'imx735',led:false},size).head;assert.ok(a>1&&a<64&&b===0)
})
test('LED lamps: steady with the mode, sometimes dark without it, and right on average',()=>{
 for(const [open,name] of [[openFor(0)*RATE,'day'],[openFor(1)*RATE,'night']]){let sum=0,dark=0;const N=4000;for(let i=0;i<N;i++){const s=share(i/N,open);sum+=s;dark+=s<.05}assert.ok(Math.abs(sum/N-1)<.01,name);if(name==='day')assert.ok(dark/N>.5&&dark/N<1-ON);else assert.equal(dark,0)}
 assert.equal(share(.3,0),1);setLed(1.23,0,true);assert.ok(LED.value.y>0);setLed(0,0,false);assert.equal(LED.value.y,0)
 assert.equal(flickers({preset:'off'}),false);assert.equal(flickers({preset:'robot'}),false);assert.equal(flickers({preset:'dash'}),true);assert.equal(flickers({preset:'ar0820'}),true);assert.equal(flickers({preset:'ar0233'}),false);assert.equal(flickers({preset:'ar0233',led:false}),true);assert.equal(readLook({preset:'dash',led:false}).led,undefined)
})
test('a rig keeps its imagers when it is saved and loaded, and refuses unknown ones',()=>{
 const rig=imagerRig();assert.equal(rig.length,6);assert.equal(new Set(rig.map(c=>c.look.preset)).size,5);rig[4].look={...rig[4].look,led:false};const big={...rig[0],width:5776,height:3016},back=readRig(JSON.parse(rigProfile(rig)));assert.deepEqual(back,rig);assert.ok(rigCost(rig).tickMiB<64);assert.deepEqual(readRig(JSON.parse(rigProfile([big]))),[big]);assert.ok(rigCost([big]).tickMiB<128)
 const bad=JSON.parse(rigProfile(rig));bad.rig[0].look.preset='constructor';assert.throws(()=>readRig(bad));bad.rig[0].look={preset:'dash',amounts:{noise:'x'}};assert.throws(()=>readRig(bad))
 const old=JSON.parse(rigProfile([camera()]));assert.equal('look' in readRig(old)[0],false);assert.ok(known('hdr8')&&!known('toString'));assert.equal(readLook({preset:'hdr8'}).preset,'imx728')
})
test('a recording tells which imager each camera had',()=>{
 const c=imagerRig()[1],q=calibrate(c);assert.equal(q.imager.part,'AR0823AT');assert.deepEqual(q.imager.pixels,[3840,2160]);assert.ok(q.imager.estimated.includes('electrons'));assert.equal(calibrate({...camera(),...lensPreset}).imager,undefined)
 const o=cameraSettings({preset:'ar0233',led:false},{width:1024,height:640,fov:60});assert.equal(o.look.led,false)
})
test('both kinds of traffic lights use the lamp light of the camera, and it is reset after every picture',()=>{
 for(const f of ['src/signal-head.js','src/signals112.js']){const s=text(f);assert.match(s,/uLed=LED/);assert.match(s,/diffuseColor\.rgb\*=vLed/)}
 assert.match(text('src/optics.js'),/try\{draw\(w,width,height,rt\)\}finally\{setLed\(0,0,false\)\}/)
})
