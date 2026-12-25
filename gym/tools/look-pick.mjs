// Finds good examples for the film of hall 4: the same situation with many numbers (seeds), and what the robot does in it.
//   node look-pick.mjs <look policy> <out.json> [tries] [only this shot]      best seed for each shot
// Everything is set up exactly as in the film (48 robots, place 20, first number of the thread 77, steps from the very beginning), so the film shows the same drive.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import * as C from '../../src/look-core.js'
const R=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),f=n=>{const b=fs.readFileSync(n);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},p=C.readPolicy(f(process.argv[2])),body=C.readBody(f(R+'/public/look-body.bin')),tries=+(process.argv[4]??60)
const wasm=await WebAssembly.compile(f(R+'/public/look-engine.wasm')),parts={model:f(R+'/public/rig-model.bin'),plans:f(R+'/public/rig-plans.bin')},n=48,at=20
async function begin(){const e=await C.engine(wasm,parts),x=e.x;x.tg_show_init(e.model,e.plans,n/4,body.h1,body.h2,p.h1,p.h2,77);const set=(a,b,c,q,act)=>{const m=act(q);e.f32(a,m.length).set(m);e.f32(b,q.mean.length).set(q.mean);e.f32(c,q.scale.length).set(q.scale)};set(x.tg_show_params(),x.tg_show_mean(),x.tg_show_scale(),body,C.bodyActor);set(x.tl_show_params(),x.tl_show_mean(),x.tl_show_scale(),p,C.actor);x.tl_head(0);return e}
// what a good example shows: it looks at the places that matter, somebody is there, it waits, then goes, and it ends well
// (places: 0 left window, 1 left mirror, 2 road, 3 cabin mirror, 4 right mirror, 5 right window)
const WANT={'c-left':{nav:1,rule:-1,secs:15,sides:[0,1,3],go:[5,9.5]},'d-give':{nav:4,rule:1,secs:16,sides:[0,1,4,5],go:[5,11.5]},'e-turn':{nav:5,rule:2,secs:17,sides:[3,4,5],go:[6,11.5],wait:true},'f-rescue':{nav:10,rule:-1,secs:17,sides:[1,3,4],go:[4,11]},place:{nav:1,rule:-1,secs:9,sides:[0,1,3],go:[3,8]}},only=process.argv[5],out=only?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):{}
for(const [id,w] of Object.entries(WANT).filter(([id])=>!only||id===only)){let best=null,good=0
 for(let s=0;s<tries;s++){const seed=1000+s*37+id.length*1000,e=await begin(),x=e.x,o={looks:[0,0,0,0,0,0],go:null,end:null,known:0,last:2,held:0,scene:null,path:'',still:0};x.tl_seed(at,seed);x.tl_only(at,w.nav,w.rule,w.sky??0,1)
  for(let k=0;k<w.secs*50&&!o.end;k++){x.tg_show_step(0);const r=e.f32(x.tg_info(),n*C.ROW).subarray(at*C.ROW,(at+1)*C.ROW),v=C.view(r);o.scene??=v.scene;if(v.scene!==o.scene){o.end={t:k/50,ok:v.last>0};break}const z=C.zone(v.yaw);if(z!==o.last){o.last=z;o.held=0}else if(++o.held===8){o.looks[z]++;o.path+=z}if(v.go&&o.go===null)o.go=k/50;if(!v.go)o.go=null;if(!v.go&&v.v<.8)o.still++;for(let m=0;m<C.MEM;m++){const c=r.subarray(C.INFO+C.LOOK+C.CARS*8+4*m,C.INFO+C.LOOK+C.CARS*8+4*m+4);if(c[3]&&c[2]>.4&&c[0]<4)o.known++}}
  if(!o.end?.ok||o.go===null)continue;good++;const sides=w.sides.reduce((a,j)=>a+Math.min(3,o.looks[j]),0),l=o.looks[0]+o.looks[1],r=o.looks[4]+o.looks[5];if(w.both&&(!l||!r))continue
  const time=o.go<w.go[0]?w.go[0]-o.go:o.go>w.go[1]?o.go-w.go[1]:0,score=(w.wait?Math.min(3,o.still/50)*1.5:0)+sides*1.2+Math.min(4,o.known/60)-time*1.5-(w.both?0:.5*(w.sides[0]>2?l:r));if(!best||score>best.score)best={seed,score:+score.toFixed(1),go:o.go,end:o.end.t,path:o.path,known:o.known,stands:o.still/50}}
 console.log(id,'done right and in time:',good,'of',tries,JSON.stringify(best));out[id]=best?.seed}
fs.writeFileSync(process.argv[3],JSON.stringify(out))
