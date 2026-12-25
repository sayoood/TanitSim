// The camera model: one set of numbers for eye pictures, recorded cameras and the view on the screen
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {LOOK_PRESETS,LOOK_AMOUNTS,readLook,lookOf,onScreen,cameraSettings,warpPoint,unwarpPoint,warpBox} from '../src/camera-look.js'
import {lensModel,cameraTransform} from '../src/projection.js'
import {calibrate} from '../src/data.js'
const size={width:1920,height:1080,fov:1.05}
test('settings from outside become valid ones',()=>{
 for(const x of [null,undefined,5,'x',{preset:'constructor'},{preset:'__proto__',amounts:3},{preset:'dash',amounts:{noise:'9e9',lens:-4,blur:NaN}}]){const l=readLook(x);assert.ok(Object.hasOwn(LOOK_PRESETS,l.preset));for(const k in LOOK_AMOUNTS)assert.ok(l.amounts[k]>=0&&l.amounts[k]<=3)}
 assert.equal(readLook({preset:'dash',amounts:{noise:9}}).amounts.noise,3);assert.equal(lookOf({preset:'off'},size).on,false)
})
test('the lens is exact in both directions and never folds',()=>{
 for(const preset of Object.keys(LOOK_PRESETS))for(const lens of [0,.5,1,2]){const L=lookOf({preset,amounts:{lens}},size);let last=-1;for(let i=0;i<=20;i++){const x=i/20,[u,v]=unwarpPoint(L,x,x*.8),[a,b]=warpPoint(L,u,v);assert.ok(Math.hypot(a-x,b-x*.8)<1e-9,preset);const r=Math.hypot(u,v);assert.ok(r>last,'radius grows');last=r}
  assert.ok(Math.max(...L.source.map((s,k)=>Math.abs(s)))>=L.out[0]-1e-9)}
 const L=lookOf({preset:'dash'},size),b=warpBox(L,[-.5,-.5,.5,.5]);assert.ok(b[0]<b[2]&&b[1]<b[3])
})
test('on the screen the corners stay in the corners',()=>{
 for(const preset of ['dash','front2','hdr8']){const L=onScreen({preset},{width:1920,height:1080,tx:.9,ty:.506}),[a,b]=L.out,k=Math.tan(L.a*Math.hypot(a,b))/(L.a*Math.hypot(a,b));assert.ok(Math.abs(a*k-.9)<1e-9&&Math.abs(b*k-.506)<1e-9,preset);assert.equal(L.cover,1)}
})
test('noise follows the sensor: more in the dark, less for a large well, none when it is off',()=>{
 const n=(preset,dark,noise=1)=>{const L=lookOf({preset,amounts:{noise}},{...size,dark});return Math.sqrt(.18*L.shot+L.floor)};for(const p of ['imx490','hdr8','front2','dash'])assert.ok(n(p,1)>n(p,0)*1.5,p);assert.ok(n('dash',0)>3*n('imx490',0));assert.equal(n('dash',0,0),0);assert.ok(Math.abs(n('dash',0,2)/n('dash',0)-2)<1e-9)
 // the sensor with published measurements: 0.54 electrons read noise, 120,000 electrons well: 20 log10(sqrt(120000)) = 50.8 dB at white
 const p=LOOK_PRESETS.imx490,L=lookOf({preset:'imx490'},{width:2880,height:1860,fov:1.05}),snr=-20*Math.log10(Math.sqrt(L.shot+L.floor));assert.ok(Math.abs(snr-10*Math.log10(p.well))<.1,'SNR '+snr.toFixed(1)+' dB')
})
test('a preset for a recorded camera stays inside the lens that labels and exports know',()=>{
 for(const preset of Object.keys(LOOK_PRESETS))for(const fov of [30,60,100,140]){const c={name:'x',width:1280,height:720,fps:10,fov,right:0,up:1.4,forward:0,yaw:0,pitch:0,roll:0,optics:true},{limited,...o}=cameraSettings({preset},c);Object.assign(c,o);const l=lensModel(c);assert.ok(l.cornerK>=-.12&&l.cornerK<=.2&&l.cover>=1);const q=calibrate(c);assert.equal(q.look.preset,preset);assert.ok(o.sigma>=0&&o.vignette>=0);if(preset==='dash'&&fov===140)assert.ok(limited)}
})
test('every preset says where its numbers come from',()=>{const doc=fs.readFileSync(new URL('../docs/notes-117/automotive-cameras.md',import.meta.url),'utf8');for(const [k,p] of Object.entries(LOOK_PRESETS)){assert.ok(p.name&&p.note,k);if(k!=='off'&&k!=='imx490')assert.match(p.note,/estimate|simulator/i,k)}assert.match(doc,/IMX490/)})
