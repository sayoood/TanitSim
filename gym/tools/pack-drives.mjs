// drives.json -> drives.bin for the engine: 25 Hz int16 tracks. Four places are never used for training.
// The drives of the simulator seldom need full throttle, hard braking or large wheel angles (3 to 10 % of the time), so 36 exercise
// tracks are added to the training part: random but smooth motion over the whole range of wheel and pedals.
import {readFileSync,writeFileSync} from 'fs'
const [,,src,out]=process.argv,all=JSON.parse(readFileSync(src)),test=[9,19,25,31],skip=[21]
const use=all.filter(d=>!skip.includes(d.zone)),tr=use.filter(d=>!test.includes(d.zone)),te=use.filter(d=>test.includes(d.zone)),L=tr[0].wheel.length,HZ=25
export function exercise(seed){
 let s=seed*2654435761>>>0;const U=(a=0,b=1)=>{s=s+0x6D2B79F5>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return a+(b-a)*((t^t>>>14)>>>0)/4294967296}
 const go=(a,i,to,secs)=>{const n=Math.max(2,Math.round(secs*HZ)),from=i?a[i-1]:0;for(let k=1;k<=n&&i<L;k++,i++){const u=k/n;a[i]=from+(to-from)*u*u*u*(10-15*u+6*u*u)}return i},hold=(a,i,secs)=>{for(let k=0;k<secs*HZ&&i<L;k++,i++)a[i]=i?a[i-1]:0;return i}
 const wheel=Array(L).fill(0),throttle=Array(L).fill(0),brake=Array(L).fill(0),v=Array(L),wide=U(.5,2.4)
 for(let i=hold(wheel,0,U(0,1.5));i<L;){const to=U(-wide,wide),d=Math.abs(to-wheel[i-1]);i=hold(wheel,go(wheel,i,to,Math.max(.3,1.875*d/U(1,5.5))),U()<.4?U(0,2.5):0)}
 for(let i=hold(throttle,0,U(.2,1.2));i<L;){
  // press the throttle once or a few times, change to the brake, press it, change back
  for(let k=U()<.5?1:3;k--&&i<L;)i=hold(throttle,go(throttle,i,U()<.3?1:U(.05,1),U(.2,.9)),U(.2,3))
  i=go(throttle,i,0,U(.18,.5));if(U()<.2){i=hold(throttle,i,U(.3,2));continue}
  i=hold(throttle,i,U(.12,.6));for(let k=U()<.6?1:2;k--&&i<L;)i=hold(brake,go(brake,i,U()<.25?U(.7,1):U(.05,.8),U(.18,.8)),U(.2,2.5));i=go(brake,i,0,U(.18,.5));for(let j=0;j<L;j++)if(j<i&&j>0&&throttle[j]===undefined)throttle[j]=0
  const w=U(.12,.6);i=hold(brake,i,w)}
 let q=U(0,30);for(let i=0;i<L;i++)v[i]=q=Math.max(0,Math.min(45,q+(throttle[i]*3-brake[i]*8-.3)/HZ))
 return {zone:-1,name:'Exercise',seed,density:0,wheel,throttle,brake,v}
}
const straight=tr.filter(d=>d.stat.maxWheel<.02),curvy=tr.filter(d=>d.stat.maxWheel>=.02),train=[...curvy,...curvy.filter(d=>d.stat.rms>.4),...straight.filter((_,i)=>i%2===0),...Array.from({length:36},(_,i)=>exercise(i+1))],list=[...train,...te]
const b=Buffer.alloc(32+list.length*L*8);b.write('TGD1',0,'latin1');[list.length,L,HZ,train.length].forEach((v,i)=>b.writeInt32LE(v,4+4*i))
const q=(v,s)=>Math.max(-32767,Math.min(32767,Math.round(v*s)))
list.forEach((d,k)=>{for(let i=0;i<L;i++){const o=32+(k*L+i)*8,br=d.brake[i],th=d.throttle[i]*(1-Math.min(1,br/.04));b.writeInt16LE(q(d.wheel[i],8192),o);b.writeInt16LE(q(th,32767),o+2);b.writeInt16LE(q(br,32767),o+4);b.writeInt16LE(q(Math.abs(d.v[i]),256),o+6)}})
writeFileSync(out,b);writeFileSync(out.replace('.bin','-list.json'),JSON.stringify({train:train.length,list:list.map(d=>({zone:d.zone,name:d.name,seed:d.seed,density:d.density}))}))
console.log('train',train.length,'test',te.length,'length',L/HZ,'s',b.length,'bytes')
