// Writes down what the detector answers and what was really there, while the robots drive with it (one line per tenth of a second; read by gym/eye/lasting.py):
//   node gym/eye/follow.mjs <address of a server with the project> <full address of a look policy> <steps of 0.1 s> <out.jsonl> [seed] [robots]
import {createRequire} from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[host,policy,steps,out,seed='5',robots='24']=process.argv.slice(2)
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu']}),p=await b.newPage();p.on('pageerror',e=>{console.log('ERR',e.message.slice(0,1500));process.exitCode=1;b.close()});await p.exposeFunction('say',t=>console.log(t))
await p.goto(host+'/gym/eye/eyes.html');await p.waitForFunction(()=>globalThis.ready,null,{timeout:60000})
fs.writeFileSync(out,'');let n=0;await p.exposeFunction('save',l=>{fs.appendFileSync(out,l+'\n');if(++n%25===0)console.log(n)})
await p.evaluate(async([policy,steps,seed,n])=>{const E=new Eyes();await E.start({W:512,H:320,n,seed,policy});await E.follow(steps,save)},[policy,+steps,+seed,+robots]);await b.close()
