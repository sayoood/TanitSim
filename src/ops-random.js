// Random numbers of the operation center. The state is a plain number, so a copy of the center goes on in the same way.
const {log,sqrt,cos,PI,exp,floor}=Math
export class Rng{
 constructor(seed=1){this.a=seed*2654435761|0}
 u(){let t=this.a=(this.a+0x6D2B79F5)|0;t=Math.imul(t^t>>>15,1|t);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
 range(a,b){return a+(b-a)*this.u()}
 int(n){return floor(this.u()*n)}
 pick(list){return list[this.int(list.length)]}
 normal(){return sqrt(-2*log(1-this.u()))*cos(2*PI*this.u())}
 // median and spread (sigma of the logarithm)
 lognormal(median,sigma){return median*exp(sigma*this.normal())}
 exp(rate){return rate>0?-log(1-this.u())/rate:Infinity}
 weighted(list,weight){let s=0;for(const q of list)s+=weight(q);let u=this.u()*s;for(const q of list){u-=weight(q);if(u<=0)return q}return list.at(-1)}
}
const PRIMES=[2,3,5,7,11,13,17]
// Halton sequence: fills a space evenly. i from 1, k the dimension.
export function halton(i,k){let f=1,r=0;const b=PRIMES[k%PRIMES.length];while(i>0){f/=b;r+=f*(i%b);i=floor(i/b)}return r}
export function hash(text){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return (h>>>0).toString(16).padStart(8,'0')}
export const quantile=(list,q)=>{if(!list.length)return NaN;const s=[...list].sort((a,b)=>a-b),i=(s.length-1)*q,k=floor(i);return s[k]+(s[Math.min(s.length-1,k+1)]-s[k])*(i-k)}
