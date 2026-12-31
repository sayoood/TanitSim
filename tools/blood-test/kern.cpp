// Five tasks of TaniWorld, the same steps as kern/main.blood. Arrays come as (pointer, length) like in Blood.
#include <stdint.h>
#include <stddef.h>
#ifdef __wasm_simd128__
#include <wasm_simd128.h>
#endif
#ifdef _MSC_VER
extern "C" int _fltused=0x9875;
#endif
#define OUT extern "C" __attribute__((visibility("default")))
typedef float f32; typedef uint32_t u32; typedef uint64_t u64; typedef uint16_t u16; typedef int32_t i32;
static inline f32 root(f32 x){return __builtin_sqrtf(x);}
static inline f32 low(f32 x){return __builtin_floorf(x);}
static inline f32 absf(f32 x){return __builtin_fabsf(x);}

// 1. Numbers of points from far to near: key from the bits of the squared distance, two passes of a radix sort
OUT void k_order(const f32*x,size_t n,const f32*y,size_t,const f32*z,size_t,u16*key,size_t,u16*key2,size_t,u32*one,size_t,u32*two,size_t,f32 ex,f32 ey,f32 ez){
 u32 c0[256]={},c1[256]={};
 for(size_t i=0;i<n;i++){f32 dx=x[i]-ex,dy=y[i]-ey,dz=z[i]-ez;f32 d=dx*dx+dy*dy+dz*dz+1e-9f;i32 b;__builtin_memcpy(&b,&d,4);i32 q=(b-0x3DB851EC)>>12;q=q<0?0:q>65534?65534:q;u16 t=(u16)(65534-q);key[i]=t;c0[t&255]++;c1[t>>8]++;}
 u32 s=0,r=0;for(int k=0;k<256;k++){u32 a=c0[k];c0[k]=s;s+=a;a=c1[k];c1[k]=r;r+=a;}
 for(size_t i=0;i<n;i++){u32 t=key[i],d=c0[t&255]++;two[d]=(u32)i;key2[d]=(u16)t;}
 for(size_t i=0;i<n;i++){one[c1[key2[i]>>8]++]=two[i];}
}

// 2. Terrain: five layers of value noise, then rounds of smoothing
#define WRAPS __attribute__((no_sanitize("unsigned-integer-overflow")))
WRAPS static inline u32 blend(u32 mix,u32 i,u32 j){return mix*31u+i*7u+j;}
WRAPS static inline f32 grain(i32 x,i32 y){u32 h=(u32)x*374761393u+(u32)y*668265263u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (f32)(h&65535u)*(1.f/65535.f);}
static inline f32 noise(f32 x,f32 y){f32 fx=low(x),fy=low(y);i32 ix=(i32)fx,iy=(i32)fy;f32 u=x-fx,v=y-fy;u=u*u*(3.f-2.f*u);v=v*v*(3.f-2.f*v);
 f32 a=grain(ix,iy),b=grain(ix+1,iy),c=grain(ix,iy+1),d=grain(ix+1,iy+1);f32 p=a+(b-a)*u,q=c+(d-c)*u;return p+(q-p)*v;}
__attribute__((always_inline)) static inline f32 noise2(f32 x,f32 y){f32 fx=low(x),fy=low(y);i32 ix=(i32)fx,iy=(i32)fy;f32 u=x-fx,v=y-fy;u=u*u*(3.f-2.f*u);v=v*v*(3.f-2.f*v);
 f32 a=grain(ix,iy),b=grain(ix+1,iy),c=grain(ix,iy+1),d=grain(ix+1,iy+1);f32 p=a+(b-a)*u,q=c+(d-c)*u;return p+(q-p)*v;}
OUT void k_terrain(f32*a,size_t,f32*b,size_t,u32 w,u32 h,u32 rounds){
 for(u32 j=0;j<h;j++)for(u32 i=0;i<w;i++){f32 s=0,g=16.f,f=.01f;for(int o=0;o<5;o++){s+=noise((f32)i*f,(f32)j*f)*g;g*=.5f;f*=2.f;}a[(size_t)j*w+i]=s;}
 for(u32 r=0;r<rounds;r++){for(u32 j=1;j+1<h;j++){size_t o=(size_t)j*w;for(u32 i=1;i+1<w;i++){size_t k=o+i;b[k]=a[k]*.5f+(a[k-1]+a[k+1]+a[k-w]+a[k+w])*.125f;}}
  for(u32 j=1;j+1<h;j++){size_t o=(size_t)j*w;for(u32 i=1;i+1<w;i++)a[o+i]=b[o+i];}}
}

// 2b. The same split into rows, like k_terrain2 in Blood
#define ALONE __attribute__((noinline))
ALONE static void noise_row(f32*__restrict row,size_t n,u32 j){
_Pragma("clang loop vectorize(enable)")
 for(u32 i=0;i<(u32)n;i++){const f32 x=(f32)i,y=(f32)j;f32 s=noise2(x*.01f,y*.01f)*16.f;s+=noise2(x*(.01f*2),y*(.01f*2))*8.f;s+=noise2(x*(.01f*4),y*(.01f*4))*4.f;s+=noise2(x*(.01f*8),y*(.01f*8))*2.f;s+=noise2(x*(.01f*16),y*(.01f*16))*1.f;row[i]=s;}}
ALONE static void smooth_row(const f32*__restrict up,const f32*__restrict mid,const f32*__restrict down,f32*__restrict out,size_t n){for(size_t i=1;i+1<n;i++)out[i]=mid[i]*.5f+(mid[i-1]+mid[i+1]+up[i]+down[i])*.125f;}
ALONE static void copy_row(const f32*__restrict from,f32*__restrict to,size_t n){for(size_t i=0;i<n;i++)to[i]=from[i];}
OUT void k_terrain2(f32*a,size_t,f32*b,size_t,u32 w32,u32 h,u32 rounds){const size_t w=w32;for(u32 j=0;j<h;j++)noise_row(a+j*w,w,j);
 for(u32 r=0;r<rounds;r++){for(size_t j=1;j+1<h;j++)smooth_row(a+(j-1)*w,a+j*w,a+(j+1)*w,b+j*w,w);for(size_t j=1;j+1<h;j++)copy_row(b+j*w+1,a+j*w+1,w-2);}}

// 3. Many cars: bicycle model with slip angles, tyres that saturate, a simple driver
static inline f32 sn(f32 x){f32 k=low(x*0.15915494f+.5f);x=x-k*6.2831855f;f32 y=x*(1.2732395f-0.40528473f*absf(x));return y*(.775f+.225f*absf(y));}
static inline f32 cs(f32 x){return sn(x+1.5707964f);}
static inline f32 sat(f32 x){f32 y=x*x;return x*(27.f+y)/(27.f+9.f*y);}
static inline f32 lim(f32 x,f32 a,f32 b){return x<a?a:x>b?b:x;}
OUT void k_cars(f32*s,size_t len,u32 steps){ // six numbers per car: x y heading speed side-speed turn-rate
 size_t n=len/6;const f32 dt=.01f,m=1600.f,I=2600.f,lf=1.3f,lr=1.5f,C=9.f,F=8000.f;
 for(size_t i=0;i<n;i++){f32*q=s+i*6;f32 x=q[0],y=q[1],h=q[2],v=q[3],u=q[4],r=q[5];const f32 want=12.f+(f32)(i%17);
  for(u32 k=0;k<steps;k++){const f32 goal=sn(x*.02f)*20.f,steer=lim((goal-y)*.02f-h*.8f-r*.1f,-.5f,.5f),a=lim((want-v)*.8f,-6.f,3.f),vx=v>2.f?v:2.f;
   const f32 af=steer-(u+lf*r)/vx,ar=(lr*r-u)/vx,ff=F*sat(lim(C*af,-3.f,3.f)),fr=F*sat(lim(C*ar,-3.f,3.f)),c=cs(steer),S=sn(steer),ch=cs(h),sh=sn(h);
   const f32 du=(ff*c+fr)/m-v*r,dr=(lf*ff*c-lr*fr)/I,dv=a-ff*S/m+u*r;x+=(v*ch-u*sh)*dt;y+=(v*sh+u*ch)*dt;h+=r*dt;v+=dv*dt;u+=du*dt;r+=dr*dt;}
  q[0]=x;q[1]=y;q[2]=h;q[3]=v;q[4]=u;q[5]=r;}
}

// 4. Control network 48-128-128-8 for many robots, plain loops
static inline void layer(const f32*w,const f32*b,const f32*in,size_t n,f32*out,size_t m,bool last){for(size_t j=0;j<m;j++){f32 s=b[j];const f32*r=w+j*n;for(size_t i=0;i<n;i++)s+=r[i]*in[i];out[j]=last?s:sat(lim(s,-3.f,3.f));}}
OUT void k_policy(const f32*w,size_t,const f32*in,size_t li,f32*out,size_t){
 size_t rows=li/48;const f32*w1=w,*b1=w1+48*128,*w2=b1+128,*b2=w2+128*128,*w3=b2+128,*b3=w3+128*8;f32 p[128],q[128];
 for(size_t k=0;k<rows;k++){layer(w1,b1,in+k*48,48,p,128,false);layer(w2,b2,p,128,q,128,false);layer(w3,b3,q,128,out+k*8,8,true);}
}
#ifdef __wasm_simd128__
// 4b. The same by hand with SIMD, four sums side by side
static inline void layer4(const f32*w,const f32*b,const f32*in,size_t n,f32*out,size_t m,bool last){for(size_t j=0;j<m;j++){const f32*r=w+j*n;v128_t s=wasm_f32x4_splat(0),t=s;for(size_t i=0;i<n;i+=8){s=wasm_f32x4_add(s,wasm_f32x4_mul(wasm_v128_load(r+i),wasm_v128_load(in+i)));t=wasm_f32x4_add(t,wasm_f32x4_mul(wasm_v128_load(r+i+4),wasm_v128_load(in+i+4)));}
 s=wasm_f32x4_add(s,t);f32 z=wasm_f32x4_extract_lane(s,0)+wasm_f32x4_extract_lane(s,1)+wasm_f32x4_extract_lane(s,2)+wasm_f32x4_extract_lane(s,3)+b[j];out[j]=last?z:sat(lim(z,-3.f,3.f));}}
#elif defined(__AVX2__)
#include <immintrin.h>
static inline void layer4(const f32*w,const f32*b,const f32*in,size_t n,f32*out,size_t m,bool last){for(size_t j=0;j<m;j++){const f32*r=w+j*n;__m128 s=_mm_setzero_ps(),t=s;for(size_t i=0;i<n;i+=8){s=_mm_add_ps(s,_mm_mul_ps(_mm_loadu_ps(r+i),_mm_loadu_ps(in+i)));t=_mm_add_ps(t,_mm_mul_ps(_mm_loadu_ps(r+i+4),_mm_loadu_ps(in+i+4)));}
 s=_mm_add_ps(s,t);f32 e[4];_mm_storeu_ps(e,s);f32 z=e[0]+e[1]+e[2]+e[3]+b[j];out[j]=last?z:sat(lim(z,-3.f,3.f));}}
#endif
#if defined(__FMA__)
// 4c. Eight numbers at a time with one rounding, as in the training program of the halls
static inline void layer8(const f32*w,const f32*b,const f32*in,size_t n,f32*out,size_t m,bool last){for(size_t j=0;j<m;j++){const f32*r=w+j*n;__m256 s=_mm256_setzero_ps(),t=s;for(size_t i=0;i<n;i+=16){s=_mm256_fmadd_ps(_mm256_loadu_ps(r+i),_mm256_loadu_ps(in+i),s);t=_mm256_fmadd_ps(_mm256_loadu_ps(r+i+8),_mm256_loadu_ps(in+i+8),t);}
 f32 e[8];_mm256_storeu_ps(e,_mm256_add_ps(s,t));f32 z=((e[0]+e[1])+(e[2]+e[3]))+((e[4]+e[5])+(e[6]+e[7]))+b[j];out[j]=last?z:sat(lim(z,-3.f,3.f));}}
OUT void k_policy8(const f32*w,size_t,const f32*in,size_t li,f32*out,size_t){
 size_t rows=li/48;const f32*w1=w,*b1=w1+48*128,*w2=b1+128,*b2=w2+128*128,*w3=b2+128,*b3=w3+128*8;f32 p[128],q[128];
 for(size_t k=0;k<rows;k++){layer8(w1,b1,in+k*48,48,p,128,false);layer8(w2,b2,p,128,q,128,false);layer8(w3,b3,q,128,out+k*8,8,true);}
}
#endif
#if defined(__wasm_simd128__)||defined(__AVX2__)
OUT void k_policy4(const f32*w,size_t,const f32*in,size_t li,f32*out,size_t){
 size_t rows=li/48;const f32*w1=w,*b1=w1+48*128,*w2=b1+128,*b2=w2+128*128,*w3=b2+128,*b3=w3+128*8;f32 p[128],q[128];
 for(size_t k=0;k<rows;k++){layer4(w1,b1,in+k*48,48,p,128,false);layer4(w2,b2,p,128,q,128,false);layer4(w3,b3,q,128,out+k*8,8,true);}
}
#endif

// 5. Contacts between turned boxes: cells of 8 m, then the separating axis test. Six numbers per box: x y cos sin half-length half-width
static inline bool apart(f32 dx,f32 dy,f32 ax,f32 ay,f32 al,f32 aw,f32 bx,f32 by,f32 bl,f32 bw){f32 c=absf(ax*bx+ay*by),s=absf(ax*by-ay*bx);return absf(dx*ax+dy*ay)>al+bl*c+bw*s||absf(dy*ax-dx*ay)>aw+bl*s+bw*c;}
OUT u32 k_contacts(const f32*b,size_t len,u32*head,size_t cells,u32*list,size_t,u32 side){
 size_t n=len/6;for(size_t i=0;i<cells;i++)head[i]=0;
 #define CELL(i) ((u32)(b[(i)*6+1]*.125f)*side+(u32)(b[(i)*6]*.125f))
 for(size_t i=0;i<n;i++)head[CELL(i)+1]++;
 for(size_t i=1;i<cells;i++)head[i]+=head[i-1];
 for(size_t i=n;i>0;){i--;u32 c=CELL(i)+1;head[c]--;list[head[c]]=(u32)i;}
 u32 hits=0,mix=0;
 for(u32 cy=0;cy<side;cy++)for(u32 cx=0;cx<side;cx++){const u32 c=cy*side+cx,e0=head[c+1],e1=c+2<cells?head[c+2]:(u32)n;
  for(u32 p=e0;p<e1;p++){const u32 i=list[p];const f32*A=b+(size_t)i*6;
   for(u32 ny=cy?cy-1:0;ny<=cy+1&&ny<side;ny++)for(u32 nx=cx?cx-1:0;nx<=cx+1&&nx<side;nx++){const u32 d=ny*side+nx,f1=d+2<cells?head[d+2]:(u32)n;
    for(u32 q=head[d+1];q<f1;q++){const u32 j=list[q];if(j<=i)continue;const f32*B=b+(size_t)j*6;const f32 dx=B[0]-A[0],dy=B[1]-A[1];if(dx*dx+dy*dy>49.f)continue;
     if(apart(dx,dy,A[2],A[3],A[4],A[5],B[2],B[3],B[4],B[5])||apart(dx,dy,B[2],B[3],B[4],B[5],A[2],A[3],A[4],A[5]))continue;hits++;mix=blend(mix,i,j);}}}}
 return hits*65536u+(mix&65535u);
}
