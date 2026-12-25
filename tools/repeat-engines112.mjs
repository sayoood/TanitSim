// The same drives in Node, Chrome, Edge and Firefox: are the results identical?
//   node tools/repeat-engines112.mjs            the simulation as it is
//   node tools/repeat-engines112.mjs portable   with sine, tangent, hypot ... built from + - * / and sqrt only
// Also counts, for each function of Math, how many of 20,000 inputs differ from Node. No library needed.
import http from 'node:http'
import {readFile,mkdtemp,rm} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {spawn,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join,extname} from 'node:path'
const root=fileURLToPath(new URL('../',import.meta.url)),jobs=[[0,7],[3,11],[25,7],[27,3],[30,5]],secs=60,portable=process.argv[2]==='portable'
const opts={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4'}
// Classic polynomial kernels (after fdlibm). IEEE 754 fixes the result of + - * / sqrt, so every engine gives the same bits.
function portableMath(){
 const {sqrt,round,abs,floor}=Math,PI=Math.PI
 const ks=x=>{const z=x*x;return x+z*x*(-1.66666666666666324348e-01+z*(8.33333333332248946124e-03+z*(-1.98412698298579493134e-04+z*(2.75573137070700676789e-06+z*(-2.50507602534068634195e-08+z*1.58969099521155010221e-10)))))}
 const kc=x=>{const z=x*x;return 1-(z/2-z*z*(4.16666666666666019037e-02+z*(-1.38888888888741095749e-03+z*(2.48015872894767294178e-05+z*(-2.75573143513906633035e-07+z*(2.08757232129817482790e-09+z*-1.13596475577881948265e-11))))))}
 const red=x=>{const n=round(x*.6366197723675814);return [((n%4)+4)%4,(x-n*1.57079632673412561417)-n*6.07710050650619224932e-11]}
 const sin=x=>{const [q,r]=red(x);return q===0?ks(r):q===1?kc(r):q===2?-ks(r):-kc(r)}
 const cos=x=>{const [q,r]=red(x);return q===0?kc(r):q===1?-ks(r):q===2?-kc(r):ks(r)}
 const aT=[3.33333333333329318027e-01,-1.99999999998764832476e-01,1.42857142725034663711e-01,-1.11111104054623557880e-01,9.09088713343650656196e-02,-7.69187620504482999495e-02,6.66107313738753120669e-02,-5.83357013379057348645e-02,4.97687799461593236017e-02,-3.65315727442169155270e-02,1.62858201153657823623e-02]
 const ka=x=>{const z=x*x;let s=0;for(let i=10;i>=0;i--)s=aT[i]+z*s;return x-x*z*s}
 const atan=x=>{if(x!==x)return x;const a=abs(x);const r=a<.4375?ka(a):a<.6875?4.63647609000806093515e-01+ka((2*a-1)/(2+a)):a<1.1875?7.85398163397448278999e-01+ka((a-1)/(a+1)):a<2.4375?9.82793723247329054082e-01+ka((a-1.5)/(1+1.5*a)):a===Infinity?PI/2:1.57079632679489655800+ka(-1/a);return x<0?-r:r}
 const atan2=(y,x)=>{if(x!==x||y!==y)return NaN;if(y===0)return x>0||Object.is(x,0)?y:(Object.is(y,-0)?-PI:PI);if(x===0)return y>0?PI/2:-PI/2;const a=atan(abs(y/x));const r=x>0?a:PI-a;return y>0?r:-r}
 const exp=x=>{if(x!==x)return x;if(x>709.78)return Infinity;if(x<-745.13)return 0;const k=round(x*1.44269504088896338700),r=(x-k*6.93147180369123816490e-01)-k*1.90821492927058770002e-10;let s=1;for(let i=18;i>0;i--)s=1+r*s/i;let p=1,n=abs(k),b=k<0?.5:2;while(n){if(n&1)p*=b;b*=b;n>>=1}return s*p}
 const log=x=>{if(x<0||x!==x)return NaN;if(x===0)return -Infinity;if(x===Infinity)return x;let k=0;while(x>=1.4142135623730951){x/=2;k++}while(x<.7071067811865476){x*=2;k--}const f=(x-1)/(x+1),z=f*f;let s=0;for(let i=27;i>0;i-=2)s=1/i+z*s;return k*6.93147180369123816490e-01+(2*f*s+k*1.90821492927058770002e-10)}
 const hypot=(...v)=>{let s=0;for(const a of v)s+=a*a;return sqrt(s)}
 const tanh=x=>{if(x>22)return 1;if(x<-22)return -1;const e=exp(2*x);return (e-1)/(e+1)}
 const pow=(b,e)=>{if(e===floor(e)&&abs(e)<1024){let n=abs(e),p=1;while(n){if(n&1)p*=b;b*=b;n=floor(n/2)}return e<0?1/p:p}if(e===.5)return sqrt(b);return b===0?0:exp(e*log(b))}
 Object.assign(Math,{sin,cos,tan:x=>sin(x)/cos(x),atan,atan2,exp,log,hypot,tanh,pow,asin:x=>atan2(x,sqrt(1-x*x)),acos:x=>atan2(sqrt(1-x*x),x)})
}
function table(){ // 20,000 fixed inputs for each function, results as text of the exact number
 const inp=[];let a=1;for(let i=0;i<20000;i++){a=(a*48271)%2147483647;inp.push(a/2147483647*20-10)}
 const f={sin:x=>Math.sin(x),cos:x=>Math.cos(x),tan:x=>Math.tan(x),atan:x=>Math.atan(x),atan2:(x,y)=>Math.atan2(x,y),exp:x=>Math.exp(x),log:x=>Math.log(Math.abs(x)),hypot:(x,y)=>Math.hypot(x,y),tanh:x=>Math.tanh(x),pow:x=>Math.pow(Math.abs(x),1.7),'x**2':x=>x**2,'x**4':x=>x**4,'x**1.7':x=>Math.abs(x)**1.7,sqrt:x=>Math.sqrt(Math.abs(x))}
 return Object.fromEntries(Object.entries(f).map(([k,g])=>[k,inp.map((x,i)=>g(x,inp[(i+1)%inp.length]))]))
}
function drive(sim,zone,seed,secs,opts){
 const s=sim.createSim(zone,{...opts,seed}),out=[]
 for(let i=0;i<60*secs;i++){sim.step(s,sim.pilot(s));if(i%60===0)out.push([s.ego.x,s.ego.z,s.ego.h,s.ego.v,...s.cars.flatMap(c=>[c.x,c.z,c.v]),...s.people.flatMap(p=>[p.x,p.z])].join())}
 return out.join('\n')
}
const sha=t=>createHash('sha256').update(t).digest('hex').slice(0,16)
const page=`<!doctype html><script type="module">
const portableMath=${portableMath.toString()},table=${table.toString()},drive=${drive.toString()}
try{${portable?'portableMath();':''}const t=table(),sim=await import('/src/sim.js'),t0=performance.now(),r=[];for(const [z,s] of ${JSON.stringify(jobs)})r.push(drive(sim,z,s,${secs},${JSON.stringify(opts)}))
await fetch('/result',{method:'POST',body:JSON.stringify({agent:navigator.userAgent,r,t,ms:performance.now()-t0})})}
catch(e){await fetch('/result',{method:'POST',body:JSON.stringify({error:String(e.stack)})})}
</script>`
let got
const server=http.createServer(async(q,a)=>{
 if(q.url==='/result'){let b='';for await(const c of q)b+=c;a.end();return got(JSON.parse(b))}
 if(q.url==='/'){a.setHeader('content-type','text/html');return a.end(page)}
 if(!/^\/(src|vendor)\/[\w./-]+\.(js|json)$/.test(q.url)||q.url.includes('..')){a.statusCode=404;return a.end()}
 try{const d=await readFile(join(root,q.url));a.setHeader('content-type',extname(q.url)==='.js'?'text/javascript':'application/json');a.end(d)}catch{a.statusCode=404;a.end()}
}).listen(0,'127.0.0.1')
await new Promise(r=>server.on('listening',r))
if(portable)portableMath()
const mine=table(),sim=await import('../src/sim.js'),t0=performance.now()
const node=jobs.map(([z,s])=>drive(sim,z,s,secs,opts))
console.log(portable?'Own mathematical functions':'Functions of the engine','| Node',process.version,'V8',process.versions.v8,((performance.now()-t0)/1000).toFixed(1)+' s')
for(const [name,exe] of [['Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe'],['Edge','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'],['Firefox','C:/Program Files/Mozilla Firefox/firefox.exe']]){
 if(!existsSync(exe)){console.log(name,'is not installed here');continue}
 const dir=await mkdtemp(join(tmpdir(),'tani-engine-')),url='http://127.0.0.1:'+server.address().port+'/'
 const wait=new Promise((ok,no)=>{got=ok;setTimeout(()=>no(Error('no answer in 120 s')),120000).unref()})
 const p=spawn(exe,name==='Firefox'?['--headless','--profile',dir,url]:['--headless=new','--disable-gpu','--no-first-run','--user-data-dir='+dir,url],{stdio:'ignore'})
 try{
  const {agent,r,t,ms,error}=await wait;if(error)throw Error(error)
  console.log(name,agent.match(/(Edg|Chrome|Firefox)\/[\d.]+/g).at(-1),(ms/1000).toFixed(1)+' s')
  console.log('  inputs with another last digit:',Object.entries(t).map(([k,v])=>k+' '+v.filter((x,i)=>x!==mine[k][i]).length).join(', '))
  r.forEach((x,i)=>{const a=x.split('\n'),b=node[i].split('\n'),k=a.findIndex((l,j)=>l!==b[j]),end=Math.hypot(...[0,1].map(c=>+a.at(-1).split(',')[c]-+b.at(-1).split(',')[c]))
   console.log(' ',sim.zones[jobs[i][0]].name.padEnd(18),'seed',jobs[i][1],sha(x),k<0?'identical to Node':'different from second '+k+', own car '+end.toFixed(3)+' m apart after '+secs+' s')})
 }catch(e){console.log(name,e.message)}
 // Chrome starts itself again, so close every process that uses this profile folder.
 spawnSync('powershell',['-NoProfile','-Command',`Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'chrome.exe','msedge.exe','firefox.exe' -and $_.CommandLine -like '*${dir.split(/[\\/]/).at(-1)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],{stdio:'ignore'})
 await new Promise(r=>setTimeout(r,1500));await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:500}).catch(()=>console.log('left over',dir))
}
server.closeAllConnections();server.close();process.exit(0)
