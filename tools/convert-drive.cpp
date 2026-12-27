// Ground truth of a whole drive for the camera converter. Reads linear pictures of the simulator, one after another, and films them with two cameras at once:
// A, an ordinary camera (phone, dashcam): finished 8 bit pictures, ready for a video encoder; B, the automotive camera: light on its chip without noise, taken directly from the world. No code of the converter is used.
//   zig c++ -std=c++20 -O3 -ffast-math convert-drive.cpp -o drive.exe
//   drive key=value ... < stream      stream: pictures of sw x sh, RGBA half floats, LAST ROW FIRST, sdt seconds apart, picture 0 in the middle of [0, sdt]
// world: sw sh sf sdt sn   cameras: a.* and b.* = w h f kind(pinhole|fisheye) k1..k4 sigma edge corner scan open t0 fps n spp out   a: well read prnu contrast, clean (file for the light of A without noise, floats)
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <string>
#include <thread>
#include <vector>
#include <atomic>
#include <memory>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
using std::string;using std::vector;
static std::map<string,string> A;static double num(const string&k,double d){auto i=A.find(k);return i==A.end()?d:atof(i->second.c_str());}
struct Rng{uint64_t s;explicit Rng(uint64_t x):s(x*0x9E3779B97F4A7C15ull+0x632BE59BD9B4E019ull){next();next();}uint32_t next(){s^=s<<13;s^=s>>7;s^=s<<17;return uint32_t((s*0x2545F4914F6CDD1Dull)>>32);}double u(){return (next()+.5)/4294967296.;}double g(){return sqrt(-2*log(u()))*cos(2*M_PI*u());}};
static vector<float> half;static void table(){half.resize(65536);for(int h=0;h<65536;h++){int s=h>>15,e=(h>>10)&31,m=h&1023;double v=e==0?ldexp(m,-24):e==31?65504:ldexp(1024+m,e-25);half[h]=float(s?0:v);}}
template<class F> static void rows(int H,F f){std::atomic<int> n{0};vector<std::thread> t;for(unsigned i=0;i<std::thread::hardware_concurrency();i++)t.emplace_back([&]{for(int j;(j=n++)<H;)f(j);});for(auto&x:t)x.join();}
struct Frame{int n;vector<float> sum,weight;};
struct Camera{
 string p;int W,H,n,spp;double f,k[4],s0,s1,corner,scan,open,t0,fps;int fish;FILE*out=nullptr;vector<float> map;vector<std::unique_ptr<Frame>> live;int made=0;
 double radius(double t)const{if(!fish)return tan(t);double q=t*t;return t*(1+q*(k[0]+q*(k[1]+q*(k[2]+q*k[3]))));}
 double angle(double r)const{double a=0,b=1.5;for(int i=0;i<50;i++){double m=(a+b)/2;(radius(m)<r?a:b)=m;}return (a+b)/2;}
 void place(double x,double y,double&u,double&v,double sf,double cx,double cy)const{double dx=x-W*.5,dy=y-H*.5,r=hypot(dx,dy)/f,z=r>1e-9?tan(angle(r))/r:1;u=cx+dx/f*z*sf;v=cy+dy/f*z*sf;}
 void init(const string&q,double sf,int sw,int sh){p=q;W=int(num(q+"w",1920));H=int(num(q+"h",1080));f=num(q+"f",1000);fish=A[q+"kind"]=="fisheye";for(int i=0;i<4;i++)k[i]=num(q+"k"+std::to_string(i+1),0);s0=num(q+"sigma",.6);s1=num(q+"edge",s0);corner=num(q+"corner",1);scan=num(q+"scan",0);open=num(q+"open",.004);t0=num(q+"t0",.02);fps=num(q+"fps",30);n=int(num(q+"n",1));spp=int(num(q+"spp",24));out=fopen(A[q+"out"].c_str(),"wb");
  // place of every pixel in the world picture and how it changes from pixel to pixel
  map.resize(size_t(W)*H*6);rows(H,[&](int j){for(int i=0;i<W;i++){double u,v,a,b,c,d;place(i+.5,j+.5,u,v,sf,sw*.5,sh*.5);place(i+1.,j+.5,a,b,sf,sw*.5,sh*.5);place(i+.5,j+1.,c,d,sf,sw*.5,sh*.5);float*m=&map[(size_t(j)*W+i)*6];m[0]=float(u-.5);m[1]=float(v-.5);m[2]=float(2*(a-u));m[3]=float(2*(b-v));m[4]=float(2*(c-u));m[5]=float(2*(d-v));}});}
 // light of one world picture that lies between the moments t and t+dt
 void add(const vector<uint16_t>&w,int sw,int sh,double t,double dt,uint64_t seed){
  while(made<n&&t0+made/fps-scan*.5-open*.5<t+dt){auto q=std::make_unique<Frame>();q->n=made++;q->sum.assign(size_t(W)*H*3,0);q->weight.assign(H,0);live.push_back(std::move(q));}
  for(auto&q:live)rows(H,[&](int j){double mid=t0+q->n/fps+((j+.5)/H-.5)*scan,a=std::max(t,mid-open*.5),b=std::min(t+dt,mid+open*.5),g=(b-a)/open;if(g<=1e-6)return;q->weight[j]+=float(g);Rng r(seed*1315423911ull+q->n*7919ull+j);double half_=hypot(W,H)*.5;
   for(int i=0;i<W;i++){const float*m=&map[(size_t(j)*W+i)*6];double rc=hypot(i+.5-W*.5,j+.5-H*.5)/half_,sg=sqrt(s0*s0+(s1*s1-s0*s0)*rc*rc);float s[3]={0,0,0};double o1=r.u(),o2=r.u(),o3=r.u(),o4=r.u();
    for(int z=0;z<spp;z++){auto e=[&](double o,double c){double x=o+z*c;return x-floor(x);};double l=sqrt(-2*log(std::max(1e-12,e(o1,.8566748838545029))))*sg,ph=2*M_PI*e(o2,.733891856627126);float dx=float(e(o3,.6287067210378087)-.5+l*cos(ph)),dy=float(e(o4,.5385972572236101)-.5+l*sin(ph)),u=m[0]+m[2]*dx+m[4]*dy,v=m[1]+m[3]*dx+m[5]*dy;u=std::min(std::max(u,0.f),sw-1.001f);v=std::min(std::max(v,0.f),sh-1.001f);int x=int(u),y=int(v);float fx=u-x,fy=v-y;const uint16_t*c=&w[(size_t(sh-1-y)*sw+x)*4],*d=c-size_t(sw)*4;
     float a1=(1-fx)*(1-fy),a2=fx*(1-fy),a3=(1-fx)*fy,a4=fx*fy;for(int k_=0;k_<3;k_++)s[k_]+=half[c[k_]]*a1+half[c[k_+4]]*a2+half[d[k_]]*a3+half[d[k_+4]]*a4;}
    float q_=float(g*(1-(1-corner)*rc*rc)/spp);float*o=&q->sum[(size_t(j)*W+i)*3];for(int c=0;c<3;c++)o[c]+=s[c]*q_;}});
 }
 bool done(const Frame&q,double t)const{return t0+q.n/fps+scan*.5+open*.5<=t+1e-9;}
};
int main(int n,char**v){
#ifdef _WIN32
 _setmode(_fileno(stdin),_O_BINARY);
#endif
 for(int i=1;i<n;i++){string s=v[i];auto e=s.find('=');if(e!=string::npos)A[s.substr(0,e)]=s.substr(e+1);}table();int sw=int(num("sw",0)),sh=int(num("sh",0)),sn=int(num("sn",1));double sf=num("sf",1),dt=num("sdt",1/240.),gain=num("gain",1);Camera a,b;a.init("a.",sf,sw,sh);b.init("b.",sf,sw,sh);if(!a.out||!b.out)return 2;FILE*clean=A.count("a.clean")?fopen(A["a.clean"].c_str(),"wb"):nullptr;
 const double well=num("a.well",6000),read=num("a.read",3),prnu=num("a.prnu",.004),con=num("a.contrast",.12);vector<uint16_t> w(size_t(sw)*sh*4);vector<float> fix(size_t(a.W)*a.H);{Rng r(99);for(auto&x:fix)x=float(1+prnu*r.g());}
 auto curve=[&](double x){x=x<0?0:x>1?1:x;double y=x<.018?4.5*x:1.099*pow(x,.45)-.099;y=y+con*y*(1-y)*(2*y-1)*2;return y<0?0.:y>1?1.:y;};
 for(int k=0;k<sn;k++){if(fread(w.data(),2,w.size(),stdin)!=w.size()){fprintf(stderr,"stream ends at %d\n",k);break;}
  for(Camera*c:{&a,&b}){c->add(w,sw,sh,k*dt,dt,uint64_t(k)*2+(c==&b));for(size_t i=0;i<c->live.size();){Frame&q=*c->live[i];if(!c->done(q,(k+1)*dt)){i++;continue;}size_t P=size_t(c->W)*c->H;
    if(c==&b){for(auto&x:q.sum)x*=float(gain);fwrite(q.sum.data(),4,q.sum.size(),c->out);fflush(c->out);}
    else{if(clean){vector<float> l(q.sum);for(auto&x:l)x*=float(gain);fwrite(l.data(),4,l.size(),clean);}vector<uint8_t> o(P*3);rows(c->H,[&](int j){Rng r(uint64_t(q.n)*1000003ull+j);for(int i=0;i<c->W;i++)for(int k_=0;k_<3;k_++){size_t z=(size_t(j)*c->W+i);double e=q.sum[z*3+k_]*gain*well*fix[z];e+=sqrt(std::max(0.,e)+read*read)*r.g();o[z*3+k_]=uint8_t(255*curve(e/well)+.5);}});fwrite(o.data(),1,o.size(),c->out);fflush(c->out);}
    fprintf(stderr,"%s%d ",c==&a?"A":"B",q.n);c->live.erase(c->live.begin()+i);}}
 }
 fclose(a.out);fclose(b.out);if(clean)fclose(clean);fprintf(stderr,"\n");return 0;
}
