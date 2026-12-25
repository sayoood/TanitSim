// Training pictures for the detector of hall 4, taken by the eye camera of the hall in Chrome:
//   node gym/eye/collect.mjs <address of a server with the project> <folder> <how many> <seed> [full address of a look policy] [head: 0 free, 2 all six places in turn, 4 as a driving school] [share of the robots that only meet the ambulance: it is rare otherwise]
// Writes packs: <seed>-<k>.bin (picture 512 x 320, then two older grey pictures 256 x 160 above each other, as JPEG) and <seed>-<k>.json (truth, place in the file).
import {createRequire} from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[host,out,count,seed,policy,head,rare]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu']}),p=await b.newPage();p.on('pageerror',e=>{console.log('ERR',e.message.slice(0,1500));process.exitCode=1});let pack=0,list=[],parts=[],at=0
const flush=()=>{if(!list.length)return;const f=out+'/'+seed+'-'+String(pack++).padStart(3,'0');fs.writeFileSync(f+'.bin',Buffer.concat(parts));fs.writeFileSync(f+'.json',JSON.stringify(list));list=[];parts=[];at=0},t0=Date.now()
await p.exposeFunction('save',(l,done)=>{for(const [m,a,c] of l){const x=Buffer.from(a,'base64'),y=Buffer.from(c,'base64');m.at=[at,x.length,y.length];at+=x.length+y.length;parts.push(x,y);list.push(m)}if(list.length>=2000){flush();console.log(done,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')}})
await p.goto(host+'/gym/eye/eyes.html');await p.waitForFunction(()=>globalThis.ready,null,{timeout:60000})
console.log(await p.evaluate(async([count,seed,policy,head,rare])=>{let s=seed*7919+1;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296},b64=u=>{let r='';for(let i=0;i<u.length;i+=32768)r+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(r)};const E=globalThis.E=new Eyes();await E.start({W:512,H:320,n:48,seed,policy});E.x.tl_head(head);for(let i=0;i<48;i++)if((i*.618)%1<rare)E.x.tl_only(i,10,-1,-1,1);return E.collect(count,(l,d)=>save(l.map(([m,a,c])=>[m,b64(a),b64(c)]),d),{rnd})},[+count,+seed,policy||null,+(head??0),+(rare??0)]));flush();await b.close()
