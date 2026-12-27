// Ground truth for the camera converter. It takes a picture of a known world with any camera by brute force: many rays per pixel, spread by lens, pixel area, open time and the moment of the row.
// It shares no code and no short cut with the converter (no covariances, no pyramid, no filters), so an error of the theory shows up as a difference.
//   zig c++ -std=c++20 -O3 -ffast-math convert-truth.cpp -o truth.exe
//   truth <out.f32> key=value ...     output: width x height x 3 float32, linear light, first row on top
// world: scene=chart|dots|pole|flat|slices   slices: file=<raw half floats RGBA, one picture after the other> sw= sh= sf=<focal length px> sn=<number> st0=<time of the first> sdt=<step>
// camera: w h f kind=pinhole|fisheye|brown|atan k1..k4 a sigma edge corner scan open t spp seed  red blue (sideways colour error: size of the red and blue picture, 1 = none)
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cstdint>
#include <map>
#include <string>
#include <thread>
#include <vector>
#include <atomic>
using std::string;using std::vector;
static std::map<string,string> A;
static double num(const char*k,double d){auto i=A.find(k);return i==A.end()?d:atof(i->second.c_str());}
struct Rgb{float r,g,b;};
struct Rng{uint64_t s;explicit Rng(uint64_t x):s(x*0x9E3779B97F4A7C15ull+0x1234567ull){}uint32_t next(){s^=s<<13;s^=s>>7;s^=s<<17;return uint32_t(s>>32);}double u(){return (next()+.5)/4294967296.;}};
static float halfToFloat(uint16_t h){uint32_t s=(h&0x8000u)<<16,e=(h>>10)&31,m=h&1023;uint32_t o;if(e==0){if(!m)o=s;else{e=113;while(!(m&1024)){m<<=1;e--;}o=s|(e<<23)|((m&1023)<<13);}}else if(e==31)o=s|0x7f800000u|(m<<13);else o=s|((e+112)<<23)|(m<<13);float f;memcpy(&f,&o,4);return f;}
// ---- the worlds, on the plane at distance 1: x to the right, y down
static vector<float> slices;static int SW,SH,SN;static double SF,ST0,SDT;static int scene;static double SPEED,LEVEL;
static double edgeBox(double x,double y,double cx,double cy,double half,double deg){double a=deg*M_PI/180,c=cos(a),s=sin(a),u=(x-cx)*c+(y-cy)*s,v=-(x-cx)*s+(y-cy)*c;return fabs(u)<half&&fabs(v)<half?1:0;}
static Rgb world(double x,double y,double t){
 if(scene==0){ // chart: five slanted squares, eight grey fields, eight colours
  const double q[5][2]={{0,0},{-.42,-.2},{.42,-.2},{-.42,.2},{.42,.2}};for(auto&c:q)if(fabs(x-c[0])<.09&&fabs(y-c[1])<.09){float v=edgeBox(x,y,c[0],c[1],.05,5.3)>0?.06f:.5f;return {v,v,v};}
  if(y>-.352&&y<-.302&&fabs(x)<.4){int i=int((x+.4)/.1);double g=pow((i+.6)/8.2,2.2);return {float(g),float(g),float(g)};}
  if(y>.302&&y<.352&&fabs(x)<.4){static const Rgb c[8]={{.42f,.05f,.04f},{.05f,.28f,.07f},{.04f,.07f,.38f},{.6f,.48f,.05f},{.32f,.06f,.3f},{.06f,.34f,.4f},{.55f,.3f,.2f},{.7f,.7f,.7f}};return c[int((x+.4)/.1)];}return {.18f,.18f,.18f};}
 if(scene==1){ // round spots on a grid of 0.07 with a soft edge of its own
  double gx=round(x/.07)*.07,gy=round(y/.07)*.07,r2=((x-gx)*(x-gx)+(y-gy)*(y-gy))/(2*.004*.004);float v=float(.12+.6*exp(-r2));return {v,v,v};}
 if(scene==2){ // three poles that move sideways at a known speed, and a standing one
  for(int i=-1;i<=1;i++){double c=.32*i+SPEED*t;if(fabs(x-c)<.02)return {.05f,.05f,.05f};}return {.4f,.4f,.4f};}
 if(scene==3){float v=float(LEVEL);return {v,v,v};}
 // pictures of the simulator; between two moments the nearer one, inside a picture straight lines between pixels
 int k=int(floor((t-ST0)/SDT+.5));k=k<0?0:k>=SN?SN-1:k;double u=x*SF+SW*.5-.5,w=y*SF+SH*.5-.5;u=u<0?0:u>SW-1.001?SW-1.001:u;w=w<0?0:w>SH-1.001?SH-1.001:w;int i=int(u),j=int(w);float a=float(u-i),b=float(w-j);const float*p=&slices[(size_t(k)*SW*SH+size_t(j)*SW+i)*3],*q=p+size_t(SW)*3;Rgb o;float*z=&o.r;for(int c=0;c<3;c++)z[c]=(p[c]*(1-a)+p[c+3]*a)*(1-b)+(q[c]*(1-a)+q[c+3]*a)*b;return o;
}
int main(int n,char**v){
 if(n<2)return 1;for(int i=2;i<n;i++){string s=v[i];auto e=s.find('=');if(e!=string::npos)A[s.substr(0,e)]=s.substr(e+1);}
 SPEED=num("speed",1.2);LEVEL=num("level",.18);
 string sc=A.count("scene")?A["scene"]:"chart",kind=A.count("kind")?A["kind"]:"pinhole";scene=sc=="chart"?0:sc=="dots"?1:sc=="pole"?2:sc=="flat"?3:4;
 if(scene==4){SW=int(num("sw",0));SH=int(num("sh",0));SN=int(num("sn",1));SF=num("sf",1000);ST0=num("st0",0);SDT=num("sdt",.002);size_t px=size_t(SW)*SH;slices.resize(px*SN*3);vector<uint16_t> row(size_t(SW)*4);FILE*f=fopen(A["file"].c_str(),"rb");if(!f)return 2;for(int k=0;k<SN;k++)for(int j=0;j<SH;j++){if(fread(row.data(),2,row.size(),f)!=row.size())return 3;float*o=&slices[(k*px+size_t(j)*SW)*3];for(int i=0;i<SW;i++)for(int c=0;c<3;c++)o[i*3+c]=halfToFloat(row[i*4+c]);}fclose(f);}
 int W=int(num("w",1920)),H=int(num("h",1080)),spp=int(num("spp",128));double f=num("f",1400),k1=num("k1",0),k2=num("k2",0),k3=num("k3",0),k4=num("k4",0),a=num("a",.5),s0=num("sigma",.6),s1=num("edge",s0),corner=num("corner",1),scan=num("scan",0),open=num("open",0),t0=num("t",0),big[3]={num("red",1),1,num("blue",1)};int K=kind=="fisheye"?1:kind=="brown"?2:kind=="atan"?3:0;
 auto radius=[&](double t){if(K==1){double q=t*t;return t*(1+q*(k1+q*(k2+q*(k3+q*k4))));}double u=tan(t);if(K==2){double q=u*u;return u*(1+q*(k1+q*(k2+q*k3)));}if(K==3)return atan(a*u)/a;return u;};
 // angle for a radius, by a fine table and straight lines
 const int N=1<<18;vector<double> R(N+1);double top=1.55;for(int i=0;i<=N;i++)R[i]=radius(top*i/N);for(int i=1;i<=N;i++)if(R[i]<=R[i-1]){top*=double(i-1)/N;for(int j=0;j<=N;j++)R[j]=radius(top*j/N);break;}
 // the other way round: tan(angle) / radius in even steps of the radius
 const double rTop=std::min(R[N],hypot(W,H)*.5/f*1.05+.02);vector<double> Q(N+2);{int lo=0;for(int i=0;i<=N+1;i++){double r=rTop*i/N;while(lo<N-1&&R[lo+1]<=r)lo++;double th=top*(lo+(r-R[lo])/(R[lo+1]-R[lo]))/N;Q[i]=r>1e-9?tan(th)/r:1;}}
 auto slope=[&](double r){double x=r*(N/rTop);if(x>=N)return -1.;int i=int(x);double w=x-i;return Q[i]*(1-w)+Q[i+1]*w;};
 vector<float> out(size_t(W)*H*3);std::atomic<int> next{0};bool colour=big[0]!=1||big[2]!=1;double half=hypot(W,H)*.5;uint64_t seed=uint64_t(num("seed",1))*1000003ull;int x0=int(num("x0",0)),y0=int(num("y0",0)),x1=int(num("x1",W)),y1=int(num("y1",H));
 auto work=[&]{for(int j;(j=next++)<H;)for(int i=0;i<W;i++){if(i<x0||i>=x1||j<y0||j>=y1)continue;Rng g(uint64_t(j)*W+i+seed);double sum[3]={0,0,0},rc=hypot(i+.5-W*.5,j+.5-H*.5)/half,sg=sqrt(s0*s0+(s1*s1-s0*s0)*rc*rc),row=((j+.5)/H-.5)*scan;double o1=g.u(),o2=g.u(),o3=g.u(),o4=g.u(),o5=g.u();
   for(int s=0;s<spp;s++){auto w=[&](double o,double c){double q=o+s*c;return q-floor(q);};
    // evenly spread numbers in five dimensions (additive sequence of Roberts), turned at random for every pixel
    double a1=w(o1,.8566748838545029),a2=w(o2,.733891856627126),a3=w(o3,.6287067210378087),a4=w(o4,.5385972572236101),a5=w(o5,.4614020520154994);double m=sqrt(-2*log(a1<1e-12?1e-12:a1))*sg,px=i+a3+m*cos(2*M_PI*a2)-W*.5,py=j+a4+m*sin(2*M_PI*a2)-H*.5,t=t0+row+(a5-.5)*open;
    for(int c=0;c<3;c++){double z=slope(sqrt(px*px+py*py)/(f*big[c]));if(z>=0){z/=f*big[c];Rgb q=world(px*z,py*z,t);if(!colour){sum[0]+=q.r;sum[1]+=q.g;sum[2]+=q.b;}else sum[c]+=(&q.r)[c];}if(!colour)break;}}
   double k=(1-(1-corner)*rc*rc)/spp;for(int c=0;c<3;c++)out[(size_t(j)*W+i)*3+c]=float(sum[c]*k);}};
 vector<std::thread> th;int T=int(num("threads",std::thread::hardware_concurrency()));for(int i=0;i<T;i++)th.emplace_back(work);for(auto&x:th)x.join();FILE*o=fopen(v[1],"wb");if(!o)return 4;fwrite(out.data(),4,out.size(),o);fclose(o);return 0;
}
