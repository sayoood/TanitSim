// Robots of hall 4 drive with the real detector, the model of its errors, or perfect eyes, in the complete simulation with hands and feet:
//   node gym/eye/drive.mjs <address of a server with the project> <full address of a look policy> <detector|model|exact> <how many situations> <out.json> [seed] [robots]
import {createRequire} from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[host,policy,see,count,out,seed='5',robots='48']=process.argv.slice(2)
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu']}),p=await b.newPage();p.on('pageerror',e=>{console.log('ERR',e.message.slice(0,1500));process.exitCode=1;b.close()});await p.exposeFunction('say',t=>console.log(t))
await p.goto(host+'/gym/eye/eyes.html');await p.waitForFunction(()=>globalThis.ready,null,{timeout:60000})
const r=await p.evaluate(async([policy,see,count,seed,n])=>{const E=new Eyes();await E.start({W:512,H:320,n,seed,policy});return E.drive(count,{see,log:t=>say(t)})},[policy,see,+count,+seed,+robots]);await b.close()
const N=['follow','left','right','merge','crossing','turn right','turn left','zebra','pass','roundabout','ambulance'],per=N.map((name,i)=>{const q=r.filter(x=>x[0]===i),s=k=>q.reduce((a,x)=>a+x[k],0);return {name,tries:q.length,right:q.length?100*s(1)/q.length:null,off:q.length?100*s(4)/Math.max(1e-3,s(3)):null}}),have=per.filter(q=>q.tries),mean=k=>have.reduce((a,q)=>a+q[k],0)/have.length
const res={see,policy:policy.split('/').pop(),situations:r.length,right:mean('right'),off:mean('off'),error:Math.sqrt(have.reduce((a,q)=>a+q.right*(100-q.right)/q.tries,0))/have.length,per,why:[1,2,3,4,5].map(k=>r.filter(x=>!x[1]&&x[2]===k).length)};fs.writeFileSync(out,JSON.stringify(res,null,1));console.log(see,'right',res.right.toFixed(1)+' % ± '+res.error.toFixed(1),'off',res.off.toFixed(1)+' %');for(const q of per)console.log(q.name.padEnd(12),q.tries,q.right?.toFixed(0)+' %')
