// Path tracer for a filmed street: how much sky does every point see, does the sun reach it, and which light do its neighbours throw on it?
// The street is the solid surface of real/shell.py; a tree of boxes (binned surface area heuristic) finds the first hit of a ray. All cores work.
// Used by real/light.py as a library; no other code needed.
#include <algorithm>
#include <atomic>
#include <cfloat>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <thread>
#include <vector>
#ifdef _WIN32
#define OUT extern "C" __declspec(dllexport)
#else
#define OUT extern "C"
#endif
struct V3{float x,y,z;V3 operator+(V3 b)const{return{x+b.x,y+b.y,z+b.z};}V3 operator-(V3 b)const{return{x-b.x,y-b.y,z-b.z};}V3 operator*(float k)const{return{x*k,y*k,z*k};}V3 operator*(V3 b)const{return{x*b.x,y*b.y,z*b.z};}float operator[](int i)const{return (&x)[i];}};
static float dot(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V3 cross(V3 a,V3 b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static V3 unit(V3 a){float l=std::sqrt(dot(a,a));return l>1e-20f?a*(1/l):V3{0,0,1};}
static V3 lo(V3 a,V3 b){return{std::min(a.x,b.x),std::min(a.y,b.y),std::min(a.z,b.z)};}
static V3 hi(V3 a,V3 b){return{std::max(a.x,b.x),std::max(a.y,b.y),std::max(a.z,b.z)};}
struct Box{V3 a{FLT_MAX,FLT_MAX,FLT_MAX},b{-FLT_MAX,-FLT_MAX,-FLT_MAX};void add(V3 p){a=lo(a,p);b=hi(b,p);}void add(const Box&q){a=lo(a,q.a);b=hi(b,q.b);}float area()const{V3 d=b-a;return d.x<0?0:d.x*d.y+d.y*d.z+d.z*d.x;}};
struct Node{V3 a;int32_t first;V3 b;int32_t count;};          // count 0: children are first and first+1
struct Tri{V3 p,e,f;};
struct Hit{float t,u,v;int32_t tri;};
template<class F>static void all(int64_t n,F f,int64_t part=4096){unsigned k=std::max(1u,std::thread::hardware_concurrency()-2);std::atomic<int64_t> next{0};std::vector<std::thread> T;for(unsigned i=0;i<k;i++)T.emplace_back([&]{for(;;){int64_t a=next.fetch_add(part);if(a>=n)return;f(a,std::min(n,a+part));}});for(auto&t:T)t.join();}
struct Rng{uint32_t s;explicit Rng(uint32_t k){s=k*747796405u+2891336453u;next();}uint32_t next(){s=s*747796405u+2891336453u;uint32_t w=((s>>((s>>28)+4))^s)*277803737u;return (w>>22)^w;}float f(){return (next()>>8)*(1.f/16777216.f);}};
struct Street{
 std::vector<V3> v,c,n;std::vector<int32_t> f;std::vector<Tri> tri;std::vector<int32_t> id;std::vector<Node> node;std::vector<V3> light;   // light: what arrives on a corner of the surface (red, green, blue)
 void build(){
  int64_t m=f.size()/3;std::vector<Box> bx(m);std::vector<V3> mid(m);id.resize(m);all(m,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){for(int k=0;k<3;k++)bx[i].add(v[f[3*i+k]]);mid[i]=(bx[i].a+bx[i].b)*.5f;id[i]=(int32_t)i;}});
  node.clear();node.reserve(m);node.push_back({});struct Job{int32_t node;int64_t a,b;};std::vector<Job> S{{0,0,m}};
  while(!S.empty()){Job j=S.back();S.pop_back();Box B,M;for(int64_t i=j.a;i<j.b;i++){B.add(bx[id[i]]);M.add(mid[id[i]]);}
   Node&q=node[j.node];q.a=B.a;q.b=B.b;int64_t k=j.b-j.a;q.first=(int32_t)j.a;q.count=(int32_t)k;if(k<=3)continue;
   constexpr int N=16;float best=B.area()*k*1.f;int ax=-1,at=0;V3 d=M.b-M.a;
   for(int x=0;x<3;x++){if(d[x]<1e-6f)continue;Box b[N];int64_t c_[N]={};float s=N*.9999f/d[x];for(int64_t i=j.a;i<j.b;i++){int g=(int)((mid[id[i]][x]-M.a[x])*s);b[g].add(bx[id[i]]);c_[g]++;}
    float R[N];Box r;int64_t rc=0;for(int i=N-1;i>0;i--){r.add(b[i]);rc+=c_[i];R[i]=rc?r.area()*rc:0;}Box l;int64_t lc=0;for(int i=0;i<N-1;i++){l.add(b[i]);lc+=c_[i];if(!lc||lc==k)continue;float w=l.area()*lc+R[i+1]+B.area()*.6f;if(w<best){best=w;ax=x;at=i;}}}
   int64_t cut;if(ax<0){if(k<=8)continue;cut=j.a+k/2;int x=d.x>d.y?(d.x>d.z?0:2):(d.y>d.z?1:2);std::nth_element(id.begin()+j.a,id.begin()+cut,id.begin()+j.b,[&](int a,int b){return mid[a][x]<mid[b][x];});}
   else{float s=N*.9999f/d[ax];cut=std::partition(id.begin()+j.a,id.begin()+j.b,[&](int i){return (int)((mid[i][ax]-M.a[ax])*s)<=at;})-id.begin();}
   int32_t w=(int32_t)node.size();node.push_back({});node.push_back({});node[j.node].first=w;node[j.node].count=0;S.push_back({w,j.a,cut});S.push_back({w+1,cut,j.b});}
  tri.resize(m);all(m,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){const int32_t*q=&f[3*(int64_t)id[i]];V3 p=v[q[0]];tri[i]={p,v[q[1]]-p,v[q[2]]-p};}});
  n.assign(v.size(),{0,0,0});for(int64_t i=0;i<m;i++){V3 g=cross(v[f[3*i+1]]-v[f[3*i]],v[f[3*i+2]]-v[f[3*i]]);for(int k=0;k<3;k++)n[f[3*i+k]]=n[f[3*i+k]]+g;}for(auto&q:n)q=unit(q);}
 bool ray(V3 o,V3 d,float far,Hit*h)const{V3 r{1/(std::fabs(d.x)<1e-9f?1e-9f:d.x),1/(std::fabs(d.y)<1e-9f?1e-9f:d.y),1/(std::fabs(d.z)<1e-9f?1e-9f:d.z)};int32_t S[96];int s=0;float t=far;bool any=false;
  auto enter=[&](const Node&q){V3 a=(q.a-o)*r,b=(q.b-o)*r;V3 l=lo(a,b),g=hi(a,b);float n0=std::max(std::max(l.x,l.y),std::max(l.z,0.f)),f0=std::min(std::min(g.x,g.y),std::min(g.z,t));return n0<=f0?n0:FLT_MAX;};
  int32_t at=0;if(enter(node[0])==FLT_MAX)return false;
  for(;;){const Node&q=node[at];if(q.count){for(int32_t i=q.first;i<q.first+q.count;i++){const Tri&k=tri[i];V3 p=cross(d,k.f);float det=dot(k.e,p);if(std::fabs(det)<1e-12f)continue;float w=1/det;V3 z=o-k.p;float u=dot(z,p)*w;if(u<0||u>1)continue;V3 g=cross(z,k.e);float y=dot(d,g)*w;if(y<0||u+y>1)continue;float x=dot(k.f,g)*w;if(x>1e-4f&&x<t){if(!h)return true;t=x;any=true;*h={x,u,y,id[i]};}}}
   else{float a=enter(node[q.first]),b=enter(node[q.first+1]);int32_t A=q.first,B=q.first+1;if(b<a){std::swap(a,b);std::swap(A,B);}if(a<FLT_MAX){if(b<FLT_MAX)S[s++]=B;at=A;continue;}}
   if(!s)return any;at=S[--s];}}
 // nearest place on the surface within a reach
 float near(V3 p,float reach,V3&nn)const{float best=reach*reach;int32_t S[96];int s=0;S[s++]=0;int32_t got=-1;float gu=0,gv=0;while(s){const Node&q=node[S[--s]];V3 e=hi(hi(q.a-p,p-q.b),{0,0,0});if(dot(e,e)>=best)continue;if(q.count)for(int32_t i=q.first;i<q.first+q.count;i++){const Tri&k=tri[i];V3 w=p-k.p;float a=dot(k.e,k.e),b=dot(k.e,k.f),c_=dot(k.f,k.f),d=dot(w,k.e),g=dot(w,k.f),det=a*c_-b*b;float u=0,y=0;if(det>1e-14f){u=(c_*d-b*g)/det;y=(a*g-b*d)/det;}u=std::clamp(u,0.f,1.f);y=std::clamp(y,0.f,1.f);if(u+y>1){float o_=1/(u+y);u*=o_;y*=o_;}V3 z=w-k.e*u-k.f*y;float r=dot(z,z);if(r<best){best=r;got=id[i];gu=u;gv=y;}}
   else{S[s++]=q.first;S[s++]=q.first+1;}}
  if(got<0)return -1;const int32_t*q=&f[3*(int64_t)got];nn=unit(n[q[0]]*(1-gu-gv)+n[q[1]]*gu+n[q[2]]*gv);return std::sqrt(best);}
};
struct Sky{V3 sun,sunlight,top,low,glow;float round;const V3*map;int w,h;};         // colours are light per direction (sky) and light on a surface facing the sun; map: a whole sky instead (rows from the top down to the horizon)
static V3 skyof(const Sky&k,V3 d){if(k.map){float x=(std::atan2(d.x,d.y)/3.14159265f+1)*.5f*k.w,y=(1-std::asin(std::clamp(d.z,0.f,1.f))/1.57079633f)*k.h;return k.map[std::min((int)y,k.h-1)*k.w+(int)x%k.w];}float z=std::clamp(d.z,0.f,1.f);V3 c=k.low*(1-std::sqrt(z))+k.top*std::sqrt(z);float g=std::max(0.f,dot(d,k.sun));return c+k.glow*std::pow(g,8.f);}
static void frame(V3 n,V3&a,V3&b){float s=n.z>=0?1.f:-1.f,q=-1/(s+n.z),r=n.x*n.y*q;a={1+s*n.x*n.x*q,s*r,-s*n.x};b={r,s+n.y*n.y*q,-n.y};}
static V3 around(V3 n,float u,float v){V3 a,b;frame(n,a,b);float r=std::sqrt(u),p=6.2831853f*v;return unit(a*(r*std::cos(p))+b*(r*std::sin(p))+n*std::sqrt(std::max(0.f,1-u)));}
static float sunny(const Street&w,V3 o,const Sky&k,int rays,Rng&g){if(k.sunlight.x+k.sunlight.y+k.sunlight.z<=0)return 0;int s=0;float r0=g.f(),r1=g.f();V3 a,b;frame(k.sun,a,b);for(int i=0;i<rays;i++){float u=std::fmod((i+r0)/rays,1.f),v=std::fmod(i*.61803399f+r1,1.f),r=k.round*std::sqrt(u),p=6.2831853f*v;V3 d=unit(k.sun+a*(r*std::cos(p))+b*(r*std::sin(p)));s+=!w.ray(o,d,400,nullptr);}return (float)s/rays;}
// light that comes from the sky and from lit neighbours; sees: share of the sky
static V3 around_light(const Street&w,V3 o,V3 n,const Sky&k,int rays,Rng&g,float*sees){V3 s{0,0,0};int open=0;float r0=g.f(),r1=g.f();for(int i=0;i<rays;i++){V3 d=around(n,std::fmod((i+r0)/rays,1.f),std::fmod(i*.61803399f+r1,1.f));Hit h;if(w.ray(o,d,120,&h)){const int32_t*q=&w.f[3*(int64_t)h.tri];float a=1-h.u-h.v;if(!w.light.empty())s=s+(w.light[q[0]]*w.c[q[0]]*a+w.light[q[1]]*w.c[q[1]]*h.u+w.light[q[2]]*w.c[q[2]]*h.v);}else{s=s+skyof(k,d);open++;}}if(sees)*sees=(float)open/rays;return s*(1.f/rays);}
OUT Street*street_open(const float*v,const float*c,int64_t nv,const int32_t*f,int64_t nf){auto*w=new Street;w->v.assign((V3*)v,(V3*)v+nv);w->c.assign((V3*)c,(V3*)c+nv);w->f.assign(f,f+3*nf);w->build();return w;}
OUT void street_close(Street*w){delete w;}
// a turn of the surface over about half a metre: a wall is flat, its small bumps come from the measurement; corners of houses stay
static void calm(Street&w,int rounds){int64_t nv=w.v.size();std::vector<int64_t> st(nv+1,0);for(int32_t a:w.f)st[a+1]+=2;for(int64_t i=0;i<nv;i++)st[i+1]+=st[i];std::vector<int32_t> nb(st[nv]);std::vector<int64_t> p(st.begin(),st.end()-1);for(size_t i=0;i<w.f.size();i+=3)for(int k=0;k<3;k++){int32_t a=w.f[i+k];nb[p[a]++]=w.f[i+(k+1)%3];nb[p[a]++]=w.f[i+(k+2)%3];}std::vector<V3> o(nv);for(int r=0;r<rounds;r++){all(nv,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){V3 m=w.n[i],s=m;for(int64_t j=st[i];j<st[i+1];j++){V3 t=w.n[nb[j]];float g=std::max(0.f,dot(m,t)-.55f);s=s+t*(g*2);}o[i]=unit(s);}});w.n.swap(o);}}
OUT void street_calm(Street*w,int rounds){calm(*w,rounds);}
// own colour of the surface: what the film shows, divided by the light that was there
OUT void street_own(Street*w,float open){all(w->v.size(),[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){V3 l=w->light[i],&c=w->c[i];auto g=[&](float x,float e){return std::clamp(x*open/std::max(e,.2f*open),.01f,.85f);};c={g(c.x,l.x),g(c.y,l.y),g(c.z,l.z)};}});}
OUT int64_t street_nodes(Street*w){return w->node.size();}
// light on every corner of the surface: direct first, then `bounces` rounds of light from neighbours
OUT void street_light(Street*w,const float*sky,const float*map,int mw,int mh,int rays,int sunrays,int bounces){Sky k;std::memcpy((void*)&k,sky,64);k.map=(const V3*)map;k.w=mw;k.h=mh;k.sun=unit(k.sun);int64_t n=w->v.size();std::vector<V3> direct(n),now(n);w->light.clear();all(n,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){Rng g((uint32_t)i);V3 o=w->v[i]+w->n[i]*.05f;float l=std::max(0.f,dot(w->n[i],k.sun));direct[i]=l>0?k.sunlight*(l*sunny(*w,o,k,sunrays,g)):V3{0,0,0};}});
 for(int r=0;r<=bounces;r++){all(n,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){Rng g((uint32_t)(i+n*(r+1)));now[i]=direct[i]+around_light(*w,w->v[i]+w->n[i]*.05f,w->n[i],k,rays,g,nullptr);}});w->light=now;}}
// points: nearest surface (normal, distance, -1 if none), share of the sky, sun, and light from sky and neighbours
OUT void street_points(Street*w,const float*p,int64_t n,const float*sky,const float*map,int mw,int mh,float reach,int rays,int sunrays,float*normal,float*dist,float*open,float*sun,float*soft){Sky k;std::memcpy((void*)&k,sky,64);k.map=(const V3*)map;k.w=mw;k.h=mh;k.sun=unit(k.sun);all(n,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){Rng g((uint32_t)i^0x5bd1e995u);V3 q=((const V3*)p)[i],m{0,0,1};float d=w->near(q,reach,m);V3 o=q+m*(d<0?0.f:.06f+d);dist[i]=d;((V3*)normal)[i]=m;sun[i]=sunny(*w,o,k,sunrays,g);((V3*)soft)[i]=around_light(*w,o,m,k,rays,g,open+i);}},1024);}
// the same for corners of modelled bodies, whose place and turn are known (real/houses.py)
OUT void street_given(Street*w,const float*p,const float*normal,int64_t n,const float*sky,const float*map,int mw,int mh,float away,int rays,float*open,float*soft){Sky k;std::memcpy((void*)&k,sky,64);k.map=(const V3*)map;k.w=mw;k.h=mh;k.sun=unit(k.sun);all(n,[&](int64_t a,int64_t b){for(int64_t i=a;i<b;i++){Rng g((uint32_t)i^0x5bd1e995u);V3 m=unit(((const V3*)normal)[i]),o=((const V3*)p)[i]+m*away;((V3*)soft)[i]=around_light(*w,o,m,k,rays,g,open+i);}},1024);}
// picture of the surface with its light, to look at (pose: rows of the turn, then the place; f, cx, cy)
OUT void street_picture(Street*w,const float*pose,const float*lens,int W,int H,const float*sky,const float*map,int mw,int mh,int sunrays,float*out,float*depth){Sky k;std::memcpy((void*)&k,sky,64);k.map=(const V3*)map;k.w=mw;k.h=mh;k.sun=unit(k.sun);const V3*R=(const V3*)pose;V3 C=R[3];all(H,[&](int64_t a,int64_t b){for(int64_t y=a;y<b;y++)for(int x=0;x<W;x++){Rng g((uint32_t)(y*W+x));V3 l{(x+.5f-lens[1])/lens[0],(y+.5f-lens[2])/lens[0],1};V3 d=unit(R[0]*l.x+R[1]*l.y+R[2]*l.z);Hit h;V3 s;float z=0;if(w->ray(C,d,500,&h)){const int32_t*q=&w->f[3*(int64_t)h.tri];float e=1-h.u-h.v;V3 m=unit(w->n[q[0]]*e+w->n[q[1]]*h.u+w->n[q[2]]*h.v),o=C+d*h.t+m*.05f,c=w->c[q[0]]*e+w->c[q[1]]*h.u+w->c[q[2]]*h.v;z=h.t*dot(d,R[2]);float t=std::max(0.f,dot(m,k.sun));V3 in=w->light.empty()?V3{1,1,1}:w->light[q[0]]*e+w->light[q[1]]*h.u+w->light[q[2]]*h.v;(void)o;(void)t;s=c*in;}else s=skyof(k,d);((V3*)out)[y*W+x]=s;if(depth)depth[y*W+x]=z;}},4);}
