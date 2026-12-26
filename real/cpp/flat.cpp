// Flat walls, sharp edges: filter for a measured surface. First the turns of the faces are averaged with neighbours that point nearly the same way
// (bilateral filter of face normals, Zheng, Fu, Au and Tai 2011), then the corners move until they fit the new turns (Sun, Rosin, Martin and Langbein 2007).
// flat(corners, n, faces, m, rounds, angle, moves, hold): hold = 0..1 per corner, 1 stays where it is; reach = longest way of a corner in metres
#include <cmath>
#include <vector>
#include <thread>
#include <atomic>
#include <cstdint>
#include <algorithm>
#ifdef _WIN32
#define OUT extern "C" __declspec(dllexport)
#else
#define OUT extern "C"
#endif
namespace flatten{
struct V{float x,y,z;};
static inline V operator-(V a,V b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V operator+(V a,V b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
static inline V operator*(V a,float s){return {a.x*s,a.y*s,a.z*s};}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
template<class F> static void many(int64_t n,F f){unsigned k=std::max(1u,std::thread::hardware_concurrency()-2);std::atomic<int64_t> at{0};std::vector<std::thread> t;for(unsigned i=0;i<k;i++)t.emplace_back([&]{for(;;){int64_t a=at.fetch_add(4096);if(a>=n)return;for(int64_t j=a,e=std::min(n,a+4096);j<e;j++)f(j);}});for(auto&x:t)x.join();}
}
OUT void flat(float* corners,int64_t n,const int32_t* faces,int64_t m,int rounds,float angle,int moves,const float* hold,float reach){
 using namespace flatten;V* v=(V*)corners;std::vector<V> home(v,v+n);std::vector<int64_t> at(n+1,0);for(int64_t i=0;i<3*m;i++)at[faces[i]+1]++;for(int64_t i=0;i<n;i++)at[i+1]+=at[i];std::vector<int32_t> of(3*m);{std::vector<int64_t> p(at.begin(),at.end()-1);for(int64_t i=0;i<3*m;i++)of[p[faces[i]]++]=int32_t(i/3);}
 std::vector<V> N(m),M(m),C(m);std::vector<float> A(m);
 auto turns=[&]{many(m,[&](int64_t i){V a=v[faces[3*i]],b=v[faces[3*i+1]],c=v[faces[3*i+2]],k=cross(b-a,c-a);float l=std::sqrt(dot(k,k));A[i]=l*.5f;N[i]=l>1e-12f?k*(1/l):V{0,0,1};C[i]=(a+b+c)*(1/3.f);});};
 const float ka=-.5f/(angle*angle);turns();
 for(int r=0;r<rounds;r++){many(m,[&](int64_t i){V s{0,0,0};V n0=N[i];for(int k=0;k<3;k++){int c=faces[3*i+k];for(int64_t q=at[c];q<at[c+1];q++){int j=of[q];V d=N[j]-n0;s=s+N[j]*(A[j]*std::exp(dot(d,d)*ka));}}float l=std::sqrt(dot(s,s));M[i]=l>1e-12f?s*(1/l):n0;});N.swap(M);}
 std::vector<V> next(n);std::vector<V> want=N;
 for(int r=0;r<moves;r++){many(m,[&](int64_t i){C[i]=(v[faces[3*i]]+v[faces[3*i+1]]+v[faces[3*i+2]])*(1/3.f);});
  many(n,[&](int64_t i){V s{0,0,0};int64_t k=at[i+1]-at[i];if(!k){next[i]=v[i];return;}for(int64_t q=at[i];q<at[i+1];q++){int j=of[q];s=s+want[j]*dot(want[j],C[j]-v[i]);}V p=v[i]+s*((1-hold[i])/k),d=p-home[i];float l=std::sqrt(dot(d,d));next[i]=l>reach?home[i]+d*(reach/l):p;});
  std::copy(next.begin(),next.end(),v);}
}
