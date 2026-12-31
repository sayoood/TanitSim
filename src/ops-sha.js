// SHA-256, short and without waiting (the browser function is asynchronous). Used for the chain of the recorder and for signed commands.
const K=new Uint32Array(64);{let n=0;const frac=x=>(x-Math.floor(x))*4294967296;for(let i=2;n<64;i++){let p=true;for(let j=2;j*j<=i;j++)if(i%j===0){p=false;break}if(p)K[n++]=frac(Math.cbrt(i))}}
const W=new Uint32Array(64),enc=new TextEncoder()
export function sha256(text){
 const m=enc.encode(text),n=m.length,b=new Uint8Array(((n+8>>6)+1)*64);b.set(m);b[n]=128
 const d=new DataView(b.buffer);d.setUint32(b.length-8,Math.floor(n/536870912));d.setUint32(b.length-4,n<<3>>>0)
 const H=Uint32Array.of(0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19)
 for(let o=0;o<b.length;o+=64){
  for(let i=0;i<16;i++)W[i]=d.getUint32(o+i*4)
  for(let i=16;i<64;i++){const x=W[i-15],y=W[i-2];W[i]=W[i-16]+W[i-7]+((x>>>7|x<<25)^(x>>>18|x<<14)^x>>>3)+((y>>>17|y<<15)^(y>>>19|y<<13)^y>>>10)}
  let [a,B,c,e0,e,f,g,h]=H
  for(let i=0;i<64;i++){const t=h+((e>>>6|e<<26)^(e>>>11|e<<21)^(e>>>25|e<<7))+(e&f^~e&g)+K[i]+W[i]|0,u=((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+(a&B^a&c^B&c)|0;h=g;g=f;f=e;e=e0+t|0;e0=c;c=B;B=a;a=t+u|0}
  H[0]+=a;H[1]+=B;H[2]+=c;H[3]+=e0;H[4]+=e;H[5]+=f;H[6]+=g;H[7]+=h
 }
 return Array.from(H,x=>x.toString(16).padStart(8,'0')).join('')
}
