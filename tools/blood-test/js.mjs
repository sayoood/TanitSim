// The five tasks in JavaScript, plain numbers (64 bit inside), as TaniWorld would write them
const {floor,abs,min,sqrt}=Math
const lim=(x,a,b)=>x<a?a:x>b?b:x,sat=x=>{const y=x*x;return x*(27+y)/(27+9*y)},sn=a=>{const x=a-floor(a*.15915494+.5)*6.2831855,y=x*(1.2732395-.40528473*abs(x));return y*(.775+.225*abs(y))},cs=x=>sn(x+1.5707964)
const F=new Float32Array(1),I=new Int32Array(F.buffer)
const grain=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return (h&65535)/65535}
const noise=(x,y)=>{const ix=floor(x),iy=floor(y);let u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);const a=grain(ix,iy),b=grain(ix+1,iy),c=grain(ix,iy+1),d=grain(ix+1,iy+1),p=a+(b-a)*u,q=c+(d-c)*u;return p+(q-p)*v}
const layer=(w,o,bo,inp,io,n,out,oo,m,last)=>{for(let j=0;j<m;j++){let s=w[bo+j];const r=o+j*n;for(let i=0;i<n;i++)s+=w[r+i]*inp[io+i];out[oo+j]=last?s:sat(lim(s,-3,3))}}
export const js={
 k_order(x,y,z,key,key2,one,two,ex,ey,ez){const n=x.length,c0=new Uint32Array(256),c1=new Uint32Array(256)
  for(let i=0;i<n;i++){const dx=x[i]-ex,dy=y[i]-ey,dz=z[i]-ez;F[0]=dx*dx+dy*dy+dz*dz+1e-9;let q=(I[0]-0x3DB851EC)>>12;q=q<0?0:q>65534?65534:q;const t=65534-q;key[i]=t;c0[t&255]++;c1[t>>8]++}
  let s=0,r=0;for(let k=0;k<256;k++){let a=c0[k];c0[k]=s;s+=a;a=c1[k];c1[k]=r;r+=a}
  for(let i=0;i<n;i++){const t=key[i],d=c0[t&255]++;two[d]=i;key2[d]=t}
  for(let i=0;i<n;i++)one[c1[key2[i]>>8]++]=two[i]},
 k_terrain(a,b,w,h,rounds){for(let j=0;j<h;j++)for(let i=0;i<w;i++){let s=0,g=16,f=.01;for(let o=0;o<5;o++){s+=noise(i*f,j*f)*g;g*=.5;f*=2}a[j*w+i]=s}
  for(let r=0;r<rounds;r++){for(let j=1;j+1<h;j++)for(let i=1;i+1<w;i++){const k=j*w+i;b[k]=a[k]*.5+(a[k-1]+a[k+1]+a[k-w]+a[k+w])*.125}for(let j=1;j+1<h;j++)for(let i=1;i+1<w;i++)a[j*w+i]=b[j*w+i]}},
 k_cars(s,steps){for(let i=0,n=s.length/6;i<n;i++){const o=i*6;let x=s[o],y=s[o+1],h=s[o+2],v=s[o+3],u=s[o+4],r=s[o+5];const want=12+i%17
  for(let k=0;k<steps;k++){const goal=sn(x*.02)*20,steer=lim((goal-y)*.02-h*.8-r*.1,-.5,.5),a=lim((want-v)*.8,-6,3),vx=v>2?v:2,af=steer-(u+1.3*r)/vx,ar=(1.5*r-u)/vx,ff=8000*sat(lim(9*af,-3,3)),fr=8000*sat(lim(9*ar,-3,3)),c=cs(steer),t=sn(steer),ch=cs(h),sh=sn(h),du=(ff*c+fr)/1600-v*r,dr=(1.3*ff*c-1.5*fr)/2600,dv=a-ff*t/1600+u*r
   x+=(v*ch-u*sh)*.01;y+=(v*sh+u*ch)*.01;h+=r*.01;v+=dv*.01;u+=du*.01;r+=dr*.01}
  s[o]=x;s[o+1]=y;s[o+2]=h;s[o+3]=v;s[o+4]=u;s[o+5]=r}},
 k_policy(w,inp,out){const p=new Float32Array(128),q=new Float32Array(128);for(let k=0,n=inp.length/48;k<n;k++){layer(w,0,6144,inp,k*48,48,p,0,128,false);layer(w,6272,22656,p,0,128,q,0,128,false);layer(w,22784,23808,q,0,128,out,k*8,8,true)}},
 k_contacts(b,head,list,side){const n=b.length/6,cells=head.length;head.fill(0);const cell=i=>(b[i*6+1]*.125|0)*side+(b[i*6]*.125|0)
  for(let i=0;i<n;i++)head[cell(i)+1]++;for(let i=1;i<cells;i++)head[i]+=head[i-1];for(let i=n;i-->0;){const c=cell(i)+1;head[c]--;list[head[c]]=i}
  const apart=(dx,dy,a,o)=>{const c=abs(b[a+2]*b[o+2]+b[a+3]*b[o+3]),s=abs(b[a+2]*b[o+3]-b[a+3]*b[o+2]);return abs(dx*b[a+2]+dy*b[a+3])>b[a+4]+b[o+4]*c+b[o+5]*s||abs(dy*b[a+2]-dx*b[a+3])>b[a+5]+b[o+4]*s+b[o+5]*c}
  let hits=0,mix=0;for(let cy=0;cy<side;cy++)for(let cx=0;cx<side;cx++){const c=cy*side+cx,end=c+2<cells?head[c+2]:n
   for(let p=head[c+1];p<end;p++){const i=list[p],a=i*6;for(let ny=cy?cy-1:0;ny<min(cy+2,side);ny++)for(let nx=cx?cx-1:0;nx<min(cx+2,side);nx++){const d=ny*side+nx,stop=d+2<cells?head[d+2]:n
    for(let q=head[d+1];q<stop;q++){const j=list[q];if(j<=i)continue;const o=j*6,dx=b[o]-b[a],dy=b[o+1]-b[a+1];if(dx*dx+dy*dy>49||apart(dx,dy,a,o)||apart(dx,dy,o,a))continue;hits++;mix=Math.imul(mix,31)+i*7+j|0}}}}
  return (hits*65536+(mix&65535))>>>0}}
