// Honest comparison of two sets of results that were measured on the same cases.
export const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN
export function random(seed=1){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
/** Bootstrap of the mean difference b - a over pairs. `groups` keeps cases of one scenario together, because they are not
 *  independent: scenarios are drawn, and then cases within each one. Without the second draw the range of one or two
 *  scenarios had no width at all, and every small difference looked proven (tools/agent-stats-check.mjs).
 *  With fewer than SIX cases that differ the range always reaches zero: five that all point the same way happen by chance
 *  more often than once in twenty times. */
const SIX=6
export function paired(a,b,{groups=null,rounds=2000,seed=7,level=.95}={}){
 const d=b.map((x,i)=>x-a[i]),n=d.length,sets=groups?[...d.reduce((m,x,i)=>m.set(groups[i],[...(m.get(groups[i])??[]),x]),new Map()).values()]:d.map(x=>[x])
 if(!n)return {n:0,gain:NaN,low:NaN,high:NaN,better:0,worse:0,p:1}
 const r=random(seed),means=[]
 for(let k=0;k<rounds;k++){let s=0,c=0;for(let i=0;i<sets.length;i++){const g=sets[Math.floor(r()*sets.length)];if(g.length<2||!groups){for(const x of g)s+=x}else for(let j=0;j<g.length;j++)s+=g[Math.floor(r()*g.length)];c+=g.length}means.push(s/c)}
 means.sort((x,y)=>x-y)
 const better=d.filter(x=>x>1e-9).length,worse=d.filter(x=>x<-1e-9).length,q=(1-level)/2,few=better+worse<SIX,low=means[Math.floor(q*rounds)],high=means[Math.min(rounds-1,Math.floor((1-q)*rounds))]
 return {n,groups:sets.length,gain:mean(d),low:few?Math.min(0,low):low,high:few?Math.max(0,high):high,better,worse,p:signTest(better,worse)}
}
/** Exact two-sided sign test: how likely is such an uneven split when both are equally good? */
export function signTest(better,worse){
 const n=better+worse;if(!n)return 1
 let term=2**-n,sum=0;if(term===0){const z=(Math.abs(better-worse)-1)/Math.sqrt(n);return Math.min(1,Math.exp(-z*z/2))}
 for(let k=0;k<=Math.min(better,worse);k++){sum+=term;term*=(n-k)/(k+1)}
 return Math.min(1,2*sum)
}
/** Wilson interval for a share. */
export function share(k,n,z=1.96){if(!n)return [0,1];const p=k/n,m=1+z*z/n,c=(p+z*z/2/n)/m,h=z*Math.sqrt(p*(1-p)/n+z*z/4/n/n)/m;return [Math.max(0,c-h),Math.min(1,c+h)]}
