// Many distance pictures become one solid surface: every picture votes in small cubes how far the surface is, close pictures count more, then the surface is cut out
// (truncated signed distances in blocks of 8 x 8 x 8 cells that exist only near a surface; naive surface nets; smoothing that does not shrink). Used by real/solid.py.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <thread>
#include <unordered_map>
#include <vector>
#ifdef _WIN32
#define OUT extern "C" __declspec(dllexport)
#else
#define OUT extern "C"
#endif
namespace{
struct V3{float x,y,z;};
template<class F>void all(int64_t n,F f,int64_t part){unsigned k=std::max(1u,std::thread::hardware_concurrency()-2);std::atomic<int64_t> next{0};std::vector<std::thread> T;for(unsigned i=0;i<k;i++)T.emplace_back([&]{for(;;){int64_t a=next.fetch_add(part);if(a>=n)return;f(a,std::min(n,a+part));}});for(auto&t:T)t.join();}
struct Pic{float R[9],C[3],f,cx,cy,trust;int w,h;const float*d;const uint8_t*im;std::vector<V3> n;};   // n: turn of the surface in every pixel, times the length of the view ray; R: rows right, down, forward; d: distance along the view, 0 = nothing known
struct Block{int x,y,z;std::vector<int> pic;float s[512],w[512];};
uint64_t key(int x,int y,int z){return (uint64_t)(x+(1<<20))<<42|(uint64_t)(y+(1<<20))<<21|(uint64_t)(z+(1<<20));}
}
struct Solid{float S,far;std::vector<Pic> pics;std::vector<Block> B;std::unordered_map<uint64_t,int> at;std::vector<V3> v,c;std::vector<float> seen;std::vector<int32_t> f;};
OUT Solid*fuse_open(float cell,float far){auto*q=new Solid;q->S=cell;q->far=far;return q;}
OUT void fuse_close(Solid*q){delete q;}
OUT void fuse_picture(Solid*q,const float*pose,const float*lens,int w,int h,const float*d,const uint8_t*im,float trust){Pic p;std::memcpy(p.R,pose,36);std::memcpy(p.C,pose+9,12);p.f=lens[0];p.cx=lens[1];p.cy=lens[2];p.w=w;p.h=h;p.d=d;p.im=im;p.trust=trust;q->pics.push_back(std::move(p));}
// turn of the surface from the neighbours of a pixel; at a flat angle the distance along the view is much longer than the distance to the surface
static void turns(Pic&p){p.n.assign((size_t)p.w*p.h,{0,0,0});auto at=[&](int x,int y){float d=p.d[y*p.w+x];return V3{(x+.5f-p.cx)/p.f*d,(y+.5f-p.cy)/p.f*d,d};};for(int y=2;y<p.h-2;y++)for(int x=2;x<p.w-2;x++){float d=p.d[y*p.w+x];if(d<=0||p.d[y*p.w+x-2]<=0||p.d[y*p.w+x+2]<=0||p.d[(y-2)*p.w+x]<=0||p.d[(y+2)*p.w+x]<=0)continue;V3 a=at(x-2,y),b=at(x+2,y),c=at(x,y-2),e=at(x,y+2);V3 u{b.x-a.x,b.y-a.y,b.z-a.z},v{e.x-c.x,e.y-c.y,e.z-c.z},n{u.y*v.z-u.z*v.y,u.z*v.x-u.x*v.z,u.x*v.y-u.y*v.x};float l=std::sqrt(n.x*n.x+n.y*n.y+n.z*n.z);if(l<1e-12f)continue;p.n[y*p.w+x]={n.x/l,n.y/l,n.z/l};}}
OUT int64_t fuse_run(Solid*q,float cut,float least,int smooth){
 const float S=q->S,L=S*8,T=cut;int n=(int)q->pics.size();std::vector<std::vector<uint64_t>> K(n);all(n,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++)turns(q->pics[i]);},1);
 all(n,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){const Pic&p=q->pics[i];auto&k=K[i];uint64_t last=0;for(int y=0;y<p.h;y+=2)for(int x=0;x<p.w;x+=2){float d=p.d[y*p.w+x];if(d<=0||d>q->far)continue;float u=(x+.5f-p.cx)/p.f,v=(y+.5f-p.cy)/p.f;V3 k3=p.n[y*p.w+x];if(k3.x*k3.x+k3.y*k3.y+k3.z*k3.z<.5f)continue;for(int m=-1;m<=1;m++){float lx=d*u+m*T*k3.x,ly=d*v+m*T*k3.y,lz=d+m*T*k3.z;float X=p.C[0]+p.R[0]*lx+p.R[3]*ly+p.R[6]*lz,Y=p.C[1]+p.R[1]*lx+p.R[4]*ly+p.R[7]*lz,Z=p.C[2]+p.R[2]*lx+p.R[5]*ly+p.R[8]*lz;uint64_t g=key((int)std::floor(X/L),(int)std::floor(Y/L),(int)std::floor(Z/L));if(g!=last)k.push_back(last=g);}}std::sort(k.begin(),k.end());k.erase(std::unique(k.begin(),k.end()),k.end());}},1);
 std::vector<uint64_t> A;for(auto&k:K){A.insert(A.end(),k.begin(),k.end());}std::sort(A.begin(),A.end());A.erase(std::unique(A.begin(),A.end()),A.end());int64_t m=A.size();q->B.clear();q->B.resize(m);q->at.clear();q->at.reserve(m*2);const int M=(1<<21)-1;
 for(int64_t i=0;i<m;i++){Block&b=q->B[i];b.x=(int)(A[i]>>42&M)-(1<<20);b.y=(int)(A[i]>>21&M)-(1<<20);b.z=(int)(A[i]&M)-(1<<20);q->at[A[i]]=(int)i;}
 all(m,[&](int64_t a,int64_t e){for(int64_t i=a;i<e;i++){Block&b=q->B[i];std::memset(b.s,0,sizeof b.s);std::memset(b.w,0,sizeof b.w);float X=b.x*L,Y=b.y*L,Z=b.z*L;
  for(int j=0;j<n;j++){const Pic&p=q->pics[j];float dx=X+L/2-p.C[0],dy=Y+L/2-p.C[1],dz=Z+L/2-p.C[2];if(dx*dx+dy*dy>q->far*q->far)continue;float zc=p.R[6]*dx+p.R[7]*dy+p.R[8]*dz;if(zc<.3f||zc>q->far+L)continue;float xc=p.R[0]*dx+p.R[1]*dy+p.R[2]*dz,yc=p.R[3]*dx+p.R[4]*dy+p.R[5]*dz,r=L*.9f*p.f/std::max(zc-L*.9f,.2f),U=p.f*xc/zc+p.cx,V=p.f*yc/zc+p.cy;if(U<-r||V<-r||U>p.w+r||V>p.h+r)continue;
   bool used=false;for(int c=0;c<512;c++){float gx=X+((c&7)+.5f)*S-p.C[0],gy=Y+((c>>3&7)+.5f)*S-p.C[1],gz=Z+((c>>6)+.5f)*S-p.C[2],z=p.R[6]*gx+p.R[7]*gy+p.R[8]*gz;if(z<.3f)continue;int u=(int)std::floor(p.f*(p.R[0]*gx+p.R[1]*gy+p.R[2]*gz)/z+p.cx),v=(int)std::floor(p.f*(p.R[3]*gx+p.R[4]*gy+p.R[5]*gz)/z+p.cy);if(u<0||v<0||u>=p.w||v>=p.h)continue;float d=p.d[v*p.w+u];if(d<=0||d>q->far)continue;V3 k3=p.n[v*p.w+u];float g3=std::fabs(k3.x*(u+.5f-p.cx)/p.f+k3.y*(v+.5f-p.cy)/p.f+k3.z);if(g3<.02f)continue;float s=(d-z)*g3;if(s<-T)continue;float w=p.trust/(1+z*z/36);b.s[c]+=std::min(1.f,s/T)*w;b.w[c]+=w;used=true;}
   if(used)b.pic.push_back(j);}
  for(int c=0;c<512;c++)if(b.w[c]>0)b.s[c]/=b.w[c];}},16);
 // surface nets: one corner per cell with a change of sign, one face pair per edge with a change of sign
 auto look=[&](const Block&b,int x,int y,int z,float&s)->bool{int bx=b.x+(x>>3),by=b.y+(y>>3),bz=b.z+(z>>3);const Block*o=&b;if(x>>3||y>>3||z>>3){auto g=q->at.find(key(bx,by,bz));if(g==q->at.end())return false;o=&q->B[g->second];}int c=(x&7)|(y&7)<<3|(z&7)<<6;s=o->s[c];return o->w[c]>=least;};
 std::vector<std::vector<V3>> VV(m);std::vector<std::vector<int>> VC(m);
 all(m,[&](int64_t a,int64_t e){for(int64_t i=a;i<e;i++){const Block&b=q->B[i];for(int c=0;c<512;c++){int x=c&7,y=c>>3&7,z=c>>6;float s[8];bool ok=true;int neg=0;for(int k=0;k<8&&ok;k++){ok=look(b,x+(k&1),y+(k>>1&1),z+(k>>2),s[k]);neg+=s[k]<0;}if(!ok||neg==0||neg==8)continue;float P[3]={0,0,0};int g=0;for(int k=0;k<8;k++)for(int t=0;t<3;t++){if(k>>t&1)continue;int l=k|1<<t;if((s[k]<0)==(s[l]<0))continue;float u=s[k]/(s[k]-s[l]);for(int r=0;r<3;r++)P[r]+=r==t?u:(float)(k>>r&1);g++;}
   VV[i].push_back({(b.x*8+x+.5f+P[0]/g)*S,(b.y*8+y+.5f+P[1]/g)*S,(b.z*8+z+.5f+P[2]/g)*S});VC[i].push_back(c);}}},16);
 std::vector<int64_t> base(m+1,0);for(int64_t i=0;i<m;i++)base[i+1]=base[i]+VV[i].size();q->v.resize(base[m]);std::vector<int32_t> cell(m*512,-1);all(m,[&](int64_t a,int64_t e){for(int64_t i=a;i<e;i++)for(size_t k=0;k<VV[i].size();k++){q->v[base[i]+k]=VV[i][k];cell[i*512+VC[i][k]]=(int32_t)(base[i]+k);}},64);
 auto corner=[&](const Block&b,int64_t i,int x,int y,int z)->int32_t{if(x>>3||y>>3||z>>3){auto g=q->at.find(key(b.x+(x>>3),b.y+(y>>3),b.z+(z>>3)));if(g==q->at.end())return -1;i=g->second;}return cell[i*512+((x&7)|(y&7)<<3|(z&7)<<6)];};
 std::vector<std::vector<int32_t>> FF(m);all(m,[&](int64_t a,int64_t e){for(int64_t i=a;i<e;i++){const Block&b=q->B[i];for(int c=0;c<512;c++){int x=c&7,y=c>>3&7,z=c>>6;float s0,s1;if(b.w[c]<least)continue;s0=b.s[c];for(int t=0;t<3;t++){int D[3]={0,0,0};D[t]=1;if(!look(b,x+D[0],y+D[1],z+D[2],s1)||(s0<0)==(s1<0))continue;int o1=(t+1)%3,o2=(t+2)%3,A1[3]={0,0,0},A2[3]={0,0,0};A1[o1]=1;A2[o2]=1;int32_t g[4]={corner(b,i,x-A1[0]-A2[0],y-A1[1]-A2[1],z-A1[2]-A2[2]),corner(b,i,x-A2[0],y-A2[1],z-A2[2]),corner(b,i,x,y,z),corner(b,i,x-A1[0],y-A1[1],z-A1[2])};if(g[0]<0||g[1]<0||g[2]<0||g[3]<0)continue;if(s0>=0)std::swap(g[1],g[3]);int32_t h[6]={g[0],g[1],g[2],g[0],g[2],g[3]};FF[i].insert(FF[i].end(),h,h+6);}}}},16);
 q->f.clear();for(auto&g:FF)q->f.insert(q->f.end(),g.begin(),g.end());
 // smoothing (Taubin): one step in, one step out
 int64_t nv=q->v.size();if(smooth){std::vector<int64_t> st(nv+1,0);for(int32_t a:q->f)st[a+1]+=2;for(int64_t i=0;i<nv;i++)st[i+1]+=st[i];std::vector<int32_t> nb(st[nv]);std::vector<int64_t> p(st.begin(),st.end()-1);for(size_t i=0;i<q->f.size();i+=3)for(int k=0;k<3;k++){int32_t a=q->f[i+k];nb[p[a]++]=q->f[i+(k+1)%3];nb[p[a]++]=q->f[i+(k+2)%3];}std::vector<V3> o(nv);for(int r=0;r<2*smooth;r++){float l=r&1?-.53f:.5f;all(nv,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){V3 s{0,0,0};int64_t k=st[i+1]-st[i];V3 c=q->v[i];if(!k){o[i]=c;continue;}for(int64_t j=st[i];j<st[i+1];j++){V3 t=q->v[nb[j]];s.x+=t.x;s.y+=t.y;s.z+=t.z;}o[i]={c.x+l*(s.x/k-c.x),c.y+l*(s.y/k-c.y),c.z+l*(s.z/k-c.z)};}},8192);q->v.swap(o);}}
 // colour: the pictures that see a corner from close by, without something in front
 q->c.assign(nv,{.5f,.5f,.5f});q->seen.assign(nv,0);all(m,[&](int64_t a,int64_t e){for(int64_t i=a;i<e;i++){const Block&b=q->B[i];for(int64_t k=base[i];k<base[i+1];k++){V3 g=q->v[k];float s[3]={0,0,0},W=0;for(int j:b.pic){const Pic&p=q->pics[j];if(!p.im)continue;float x=g.x-p.C[0],y=g.y-p.C[1],z=g.z-p.C[2],d=p.R[6]*x+p.R[7]*y+p.R[8]*z;if(d<.3f)continue;int u=(int)std::floor(p.f*(p.R[0]*x+p.R[1]*y+p.R[2]*z)/d+p.cx),v=(int)std::floor(p.f*(p.R[3]*x+p.R[4]*y+p.R[5]*z)/d+p.cy);if(u<0||v<0||u>=p.w||v>=p.h)continue;float t=p.d[v*p.w+u];if(t<=0||std::fabs(t-d)>.1f+.03f*d)continue;float w=p.trust/(1+d*d/9);const uint8_t*h=p.im+3*(v*p.w+u);for(int r=0;r<3;r++)s[r]+=w*h[r];W+=w;}if(W>0)q->c[k]={s[0]/W/255,s[1]/W/255,s[2]/W/255};q->seen[k]=W;}}},16);
 return m;}
OUT int64_t fuse_size(Solid*q,int what){return what==0?(int64_t)q->v.size():what==1?(int64_t)q->f.size()/3:(int64_t)q->B.size();}
OUT void fuse_get(Solid*q,float*v,float*c,int32_t*f,float*seen){std::memcpy(v,q->v.data(),q->v.size()*12);std::memcpy(c,q->c.data(),q->c.size()*12);std::memcpy(f,q->f.data(),q->f.size()*4);std::memcpy(seen,q->seen.data(),q->seen.size()*4);}
