// Order of the points of a real world from far to near, for the browser: C++ with SIMD instructions, compiled to WebAssembly (real/wasm.sh -> src/real-order-wasm.js).
// Same rules as src/real-order.js, which stays as the reference and as the way out where WebAssembly SIMD is missing.
// Keys come straight from the bits of the squared distance: they already are a logarithm, 2048 steps per doubling. Two passes of a radix sort, 8 bits each.
#include <wasm_simd128.h>
#include <stdint.h>
#define OUT __attribute__((visibility("default")))
extern "C" { extern unsigned char __heap_base; }
static uint32_t n=0,objects=0,gated=0,close=0,top=0; static float *X,*Y,*Z; static int8_t *A,*B,*C; static float *W; static uint8_t *O,*G; static uint16_t *key,*key2; static uint32_t *one,*two,*which,*doors,*nearby; static float *least; static float eye[4],pose[256*12]; static uint8_t skip[256];
static uint32_t c0[256],c1[256];
template<class T> static T* take(uint32_t k){ top=(top+63)&~63u; T* p=(T*)(uintptr_t)top; top+=k*sizeof(T); return p; }
extern "C" {
/** Memory for n points, few of them with a smallest distance (nearby: their numbers, least: that distance squared); the caller fills the arrays that at() names, then calls ready(). */
OUT uint32_t room(uint32_t count,uint32_t few){
  n=count; close=few; const uint32_t m=(n+15)&~15u; top=(uint32_t)(uintptr_t)&__heap_base;
  X=take<float>(m);Y=take<float>(m);Z=take<float>(m);A=take<int8_t>(m);B=take<int8_t>(m);C=take<int8_t>(m);W=take<float>(m);O=take<uint8_t>(m);G=take<uint8_t>(m);
  key=take<uint16_t>(m);key2=take<uint16_t>(m);one=take<uint32_t>(m);two=take<uint32_t>(m);which=take<uint32_t>(m);doors=take<uint32_t>(m);nearby=take<uint32_t>(few+1);least=take<float>(few+1);
  const uint32_t need=(top+65535)>>16,have=__builtin_wasm_memory_size(0); if(need>have&&__builtin_wasm_memory_grow(0,need-have)==(uint32_t)-1) return 0; return top;
}
OUT uint32_t at(int k){ void* p[]={X,Y,Z,A,B,C,W,O,G,eye,pose,skip,nearby,least}; return (uint32_t)(uintptr_t)p[k]; }
/** Lists of the points of road users and of the points behind gates. W: cosine of the widest angle, -2 without a limit. */
OUT void ready(){ objects=gated=0; for(uint32_t i=0;i<n;i++){ if(O[i]) which[objects++]=i; else if(G[i]>>1) doors[gated++]=i; } for(uint32_t i=n;i<((n+15)&~15u);i++){X[i]=Y[i]=Z[i]=0;W[i]=2;A[i]=B[i]=C[i]=0;} }
static const int32_t BASE=0x3DB851EC; // bits of .09: nothing nearer than 0.3 m needs an order
static inline int32_t rank(float d2){ union{float f;int32_t i;}u={d2}; int32_t q=(u.i-BASE)>>12; return q<0?0:q>65534?65534:q; }
/** Sorts for the eye. Returns the number of drawn points; result() says where their numbers stand. */
static uint32_t *last;
OUT uint32_t result(){ return (uint32_t)(uintptr_t)last; }
OUT uint32_t sort(){
  const v128_t ex=wasm_f32x4_splat(eye[0]),ey=wasm_f32x4_splat(eye[1]),ez=wasm_f32x4_splat(eye[2]),base=wasm_i32x4_splat(BASE),zero=wasm_i32x4_splat(0),full=wasm_i32x4_splat(65534),none=wasm_i32x4_splat(65535),tiny=wasm_f32x4_splat(1e-9f);
  for(uint32_t i=0;i<n;i+=8){
    v128_t half[2];
    const v128_t a8=wasm_i16x8_load8x8(A+i),b8=wasm_i16x8_load8x8(B+i),c8=wasm_i16x8_load8x8(C+i);
    for(int h=0;h<2;h++){
      const uint32_t j=i+h*4; const v128_t x=wasm_f32x4_sub(wasm_v128_load(X+j),ex),y=wasm_f32x4_sub(wasm_v128_load(Y+j),ey),z=wasm_f32x4_sub(wasm_v128_load(Z+j),ez);
      const v128_t d2=wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(x,x),wasm_f32x4_mul(y,y)),wasm_f32x4_add(wasm_f32x4_mul(z,z),tiny));
      const v128_t a=wasm_f32x4_convert_i32x4(h?wasm_i32x4_extend_high_i16x8(a8):wasm_i32x4_extend_low_i16x8(a8)),b=wasm_f32x4_convert_i32x4(h?wasm_i32x4_extend_high_i16x8(b8):wasm_i32x4_extend_low_i16x8(b8)),c=wasm_f32x4_convert_i32x4(h?wasm_i32x4_extend_high_i16x8(c8):wasm_i32x4_extend_low_i16x8(c8));
      const v128_t dot=wasm_f32x4_neg(wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(x,a),wasm_f32x4_mul(y,b)),wasm_f32x4_mul(z,c))),aa=wasm_f32x4_add(wasm_f32x4_add(wasm_f32x4_mul(a,a),wasm_f32x4_mul(b,b)),wasm_f32x4_mul(c,c));
      const v128_t w=wasm_v128_load(W+j),off=wasm_v128_and(wasm_f32x4_lt(dot,wasm_f32x4_mul(w,wasm_f32x4_sqrt(wasm_f32x4_mul(d2,aa)))),wasm_f32x4_gt(w,wasm_f32x4_splat(-2.f)));
      v128_t q=wasm_i32x4_shr(wasm_i32x4_sub(d2,base),12); q=wasm_i32x4_min(wasm_i32x4_max(q,zero),full); half[h]=wasm_v128_bitselect(none,q,off);
    }
    wasm_v128_store(key+i,wasm_u16x8_narrow_i32x4(half[0],half[1]));
  }
  for(uint32_t k=0;k<close;k++){ const uint32_t i=nearby[k]; const float x=X[i]-eye[0],y=Y[i]-eye[1],z=Z[i]-eye[2]; if(x*x+y*y+z*z<least[k]) key[i]=65535; }
  for(uint32_t k=0;k<gated;k++){ const uint32_t i=doors[k]; if(skip[G[i]]) key[i]=65535; }
  for(uint32_t k=0;k<objects;k++){
    const uint32_t i=which[k]; const float* p=pose+O[i]*12; if(p[9]<-1e6f){ key[i]=65535; continue; }
    const float a=X[i],b=Y[i],c=Z[i],x=p[0]*a+p[1]*b+p[2]*c+p[9]-eye[0],y=p[3]*a+p[4]*b+p[5]*c+p[10]-eye[1],z=p[6]*a+p[7]*b+p[8]*c+p[11]-eye[2]; key[i]=(uint16_t)rank(x*x+y*y+z*z+1e-9f);
  }
  for(int k=0;k<256;k++) c0[k]=c1[k]=0;
  uint32_t live=0;
  // hidden points leave here: index and key move together, far ones first (keys are turned round)
  for(uint32_t i=0;i<n;i++){ const uint32_t q=key[i]; const uint16_t t=(uint16_t)(65534-q); one[live]=i; key2[live]=t; live+=q!=65535; }
  for(uint32_t i=0;i<live;i++){ const uint32_t t=key2[i]; c0[t&255]++; c1[t>>8]++; }
  uint32_t s=0,r=0; for(int k=0;k<256;k++){ uint32_t a=c0[k]; c0[k]=s; s+=a; a=c1[k]; c1[k]=r; r+=a; }
  for(uint32_t i=0;i<live;i++){ const uint32_t t=key2[i],d=c0[t&255]++; two[d]=one[i]; key[d]=(uint16_t)t; }
  for(uint32_t i=0;i<live;i++){ one[c1[key[i]>>8]++]=two[i]; }
  last=one; return live;
}
}
