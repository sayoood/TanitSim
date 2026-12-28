// Camera converter, the pictures: WebGL 2 without any library. One source picture goes in, the picture of the target camera comes out, step by step as in a real camera.
//  1 linear   numbers of the video -> light (tone curve, darker corners of the source lens)
//  2 grid     a small filter, so that places between the pixels can be read exactly, and smaller copies for strong reduction
//  3 lens     every pixel of the target looks up its place in the source; an oval Gaussian adds the spread that is missing (lens, pixel, movement) and nothing more
//  4 chip     electrons behind the colour filters, several exposures, noise that is missing against the source, steps of the converter
//  5 develop  colours for every pixel, white balance, colour matrix, tone curve, sharpening
// Pictures lie in the textures with their first row at the top. Mathematics: convert-core.js; numbers of a pair of cameras: convert-setup.js
export const LEVELS=4,KNEES=36,GRID=.35,TAPS=8
const V='#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'
import {soften} from './convert-core.js'
export const HEAD='#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n'
export const cl='ivec2 lim(ivec2 p,ivec2 s){return clamp(p,ivec2(0),s-1);}\n'
export const SH={}
SH.linear=HEAD+cl+`uniform sampler2D y,u,v,table;uniform int kind;uniform vec3 range;uniform vec4 matrix;uniform vec2 centre;uniform vec4 fall;uniform float top;uniform sampler2D seam;uniform int seams;out vec4 o;
// kind 0: finished red, green, blue; 1: three planes; 2: brightness and a plane with both colours
float lut(float x){float q=clamp(x,0.,1.)*1023.;int i=min(1022,int(q));return mix(texelFetch(table,ivec2(i,0),0).r,texelFetch(table,ivec2(i+1,0),0).r,q-float(i));}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c;
 if(kind==0)c=texelFetch(y,p,0).rgb;else{vec2 s=vec2(textureSize(u,0)),q=(vec2(p)+vec2(.5,.5))*.5/s+vec2(.25/s.x,0.);float Y=(texelFetch(y,p,0).r*top-range.x)*range.y,U,W;if(kind==1){U=texture(u,q).r;W=texture(v,q).r;}else{vec2 t=texture(u,q).rg;U=t.x;W=t.y;}U=(U*top-.50196)*range.z;W=(W*top-.50196)*range.z;c=vec3(Y+matrix.x*W,Y-matrix.y*U-matrix.z*W,Y+matrix.w*U);}
 float clip=max(c.r,max(c.g,c.b));if(seams==1)c+=texelFetch(seam,p,0).r*range.y;vec2 d=vec2(p)+.5-centre;float r=dot(d,d)*fall.x,k=1.+r*(fall.y+r*(fall.z+r*fall.w));o=vec4(lut(c.r),lut(c.g),lut(c.b),0.)/max(.05,k);o.a=clip>=.985?1.:0.;}`
// Sharpening of the camera, taken off in brightness (C.soften): first along the rows, then along the columns. Result: what has to be added to the brightness
SH.seam1=HEAD+cl+`uniform sampler2D s;uniform vec4 taps[15];uniform vec3 luma;uniform int reach;out vec4 o;float v(ivec2 p,ivec2 z){return dot(texelFetch(s,lim(p,z),0).rgb,luma);}void main(){ivec2 p=ivec2(gl_FragCoord.xy),z=textureSize(s,0);vec4 a=v(p,z)*taps[0];for(int i=1;i<=reach;i++)a+=(v(p+ivec2(i,0),z)+v(p-ivec2(i,0),z))*taps[i];o=a;}`
SH.seam2=HEAD+cl+`uniform sampler2D s,t;uniform vec4 taps[15],mix_;uniform vec3 luma;uniform float own;uniform int reach;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),z=textureSize(s,0);vec4 a=texelFetch(t,p,0)*taps[0];for(int i=1;i<=reach;i++)a+=(texelFetch(t,lim(p+ivec2(0,i),z),0)+texelFetch(t,lim(p-ivec2(0,i),z),0))*taps[i];o=vec4(dot(a,mix_)+(own-1.)*dot(texelFetch(s,p,0).rgb,luma),0.,0.,1.);}`
// Reading between pixels: a Gaussian with variance GRID does it smoothly but costs contrast. This filter gives the contrast back beforehand: together they are flat up to about 0.35 cycles per pixel
SH.grid=HEAD+cl+`uniform sampler2D s;uniform ivec2 step_;out vec4 o;const float w[TAPS]=float[TAPS](WEIGHTS);void main(){ivec2 p=ivec2(gl_FragCoord.xy),z=textureSize(s,0);vec4 a=texelFetch(s,p,0);vec3 c=a.rgb*W0;for(int i=1;i<=TAPS;i++)c+=(texelFetch(s,lim(p+step_*i,z),0).rgb+texelFetch(s,lim(p-step_*i,z),0).rgb)*w[i-1];o=vec4(c,a.a);}`
SH.half=HEAD+cl+`uniform sampler2D s;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2,z=textureSize(s,0);vec4 c=vec4(0.);const float w[4]=float[4](.125,.375,.375,.125);for(int j=0;j<4;j++)for(int i=0;i<4;i++)c+=w[i]*w[j]*texelFetch(s,lim(p+ivec2(i-1,j-1),z),0);o=c;}`
SH.lens=HEAD+cl+`uniform sampler2D s0,s1,s2,s3,map,flow,gains,fast;uniform vec2 centre,from,size;uniform float reach,mapN;uniform vec4 spreads,noise;uniform vec4 time;uniform vec2 fringe;uniform vec3 motion;uniform int useFlow;uniform vec2 scale;
layout(location=0) out vec4 o;layout(location=1) out vec4 q;
// spreads: target middle, target edge, source middle, source edge (variance, own pixels). time: shift of the picture and over all rows of the target, over all rows of the source, all in source periods; 1: the target reads columns. motion: open time of target and source in source periods, squared; on
vec4 at(float r){float x=min(mapN-1.001,r/reach*(mapN-1.));int i=int(x);return mix(texelFetch(map,ivec2(i,0),0),texelFetch(map,ivec2(i+1,0),0),x-float(i));}
vec3 get(int l,ivec2 p,out float c){vec4 a=l==0?texelFetch(s0,p,0):l==1?texelFetch(s1,p,0):l==2?texelFetch(s2,p,0):texelFetch(s3,p,0);c=a.a;return a.rgb;}
// how much noise of the video is left after an added spread v, one direction: table from gains()
float gain(float v){float x=min(sqrt(max(v,0.))*32.,254.);int i=int(x);return mix(texelFetch(gains,ivec2(i,0),0).r,texelFetch(gains,ivec2(i+1,0),0).r,x-float(i));}
vec2 go(vec2 c,float dt){vec4 f=texture(flow,c/size);return dt>=0.?f.xy:-f.zw;}
void main(){
 vec2 p=(gl_FragCoord.xy)*scale,d=p-centre;float r=length(d);vec2 e=r>1e-4?d/r:vec2(1.,0.);vec4 m=at(r);vec2 c=from+e*m.x,mv=vec2(0.);float far=0.;
 // where was this point at the moment of the source row? The place that says "I moved to here" is looked for in three steps. A faster answer that agrees with itself wins: near things cover far ones
 if(useFlow>0){vec2 c0=c;float dt=0.;for(int k=0;k<3;k++){dt=time.x+time.y*((time.w>.5?p.x/full.x:p.y/full.y)-.5)-time.z*(c.y/size.y-.5);mv=go(c,dt);c=c0-mv*dt;}
  vec4 F=texture(fast,c0/size);vec2 g=dt>=0.?F.xy:-F.zw;if(length(g)>1.15*length(mv)+1.){vec2 c1=c0-g*dt;float d1=dt;for(int k=0;k<2;k++){d1=time.x+time.y*((time.w>.5?p.x/full.x:p.y/full.y)-.5)-time.z*(c1.y/size.y-.5);g=go(c1,d1);c1=c0-g*d1;}if(length(g)>1.15*length(mv)+1.&&length(go(c1,d1)-g)<.12*length(g)+.5){mv=g;c=c1;dt=d1;}}far=dt;}
 bool in_=c.x>=0.&&c.y>=0.&&c.x<=size.x&&c.y<=size.y&&m.w<.5;float rr=r/reach,R=length(c-from)/length(size)*2.;
 float vt=mix(spreads.x,spreads.y,rr*rr),vs=mix(spreads.z,spreads.w,R*R),a=vt*m.y*m.y*scale.x*scale.x,b=vt*m.z*m.z*scale.x*scale.x;vec2 n=vec2(-e.y,e.x);
 // missing spread: target (turned into the source picture) minus source. Movement is an even streak: K places in a row, and the way between two of them as spread. The second moment is exact
 mat2 S=a*outerProduct(e,e)+b*outerProduct(n,n)-vs*mat2(1.);float len=length(mv)*sqrt(max(0.,motion.x-motion.y));int K=1;vec2 run=vec2(0.);if(motion.z>.5&&len>.2){K=int(clamp(ceil(len/1.6),1.,20.));run=normalize(mv)*len;S+=outerProduct(run,run)/(12.*float(K*K));}
 float h=.5*(S[0][0]+S[1][1]),g=.5*(S[0][0]-S[1][1]),w=sqrt(g*g+S[0][1]*S[0][1]),big=h+w,small=h-w;vec2 ax=w>1e-7?normalize(abs(g+w)>abs(S[0][1])?vec2(g+w,S[0][1]):vec2(S[0][1],w-g)):vec2(1.,0.);
 float miss=max(0.,-small)+max(0.,-big);big=max(0.,big);small=max(0.,small);
 int l=0;float v=0.,f=1.;for(int k=1;k<LV;k++){float vk=.25*(pow(4.,float(k))-1.);if((small-vk)/pow(4.,float(k))>=.3){l=k;v=vk;f=pow(2.,float(k));}}
 float A=(big-v)/(f*f)+(l==0?GRID:0.),B=(small-v)/(f*f)+(l==0?GRID:0.);vec2 c0=c/f;ivec2 z=l==0?textureSize(s0,0):l==1?textureSize(s1,0):l==2?textureSize(s2,0):textureSize(s3,0),i0=ivec2(floor(c0));int N=min(9,int(ceil(3.2*sqrt(A))));
 vec2 o1=e*r*fringe.x/f,o2=e*r*fringe.y/f;vec3 sum=vec3(0.),W=vec3(0.);float full=0.;vec2 mid=c0;
 for(int m_=0;m_<K;m_++){c0=mid+run*((float(m_)+.5)/float(K)-.5)/f;i0=ivec2(floor(c0));
 for(int j=-N;j<=N;j++)for(int i=-N;i<=N;i++){ivec2 t=i0+ivec2(i,j);vec2 y=vec2(t)+.5-c0;vec2 k0=vec2(dot(y,ax),dot(y,vec2(-ax.y,ax.x)));float cc;
  vec3 k;if(fringe.x!=0.||fringe.y!=0.){vec2 k1=vec2(dot(y-o1,ax),dot(y-o1,vec2(-ax.y,ax.x))),k2=vec2(dot(y-o2,ax),dot(y-o2,vec2(-ax.y,ax.x)));k=vec3(k1.x*k1.x/A+k1.y*k1.y/B,k0.x*k0.x/A+k0.y*k0.y/B,k2.x*k2.x/A+k2.y*k2.y/B);}else k=vec3(k0.x*k0.x/A+k0.y*k0.y/B);
  if(min(k.x,min(k.y,k.z))>11.)continue;vec3 u=exp(-.5*k);sum+=u*get(l,lim(t,z),cc);full+=u.g*cc;W+=u;}}
 vec3 col=max(vec3(0.),sum/max(W,vec3(1e-9)));full/=max(W.g,1e-9);
 float lm=len*len/12.;float ng=gain(big+lm)*gain(small);
 o=vec4(in_?col:vec3(0.),in_?1.:0.);q=vec4(ng,full,miss/max(1e-6,.5*(a+b)),far);}`
const RANDOM=`uvec4 pcg(uvec4 v){v=v*1664525u+1013904223u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;v^=v>>16u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;return v;}
vec4 uni(uvec4 k){return (vec4(pcg(k)>>8u)+.5)/16777216.;}
vec4 normal(uvec4 k){vec4 u=uni(k);vec2 r=sqrt(-2.*log(u.xz)),a=6.2831853*u.yw;return vec4(r.x*cos(a.x),r.x*sin(a.x),r.y*cos(a.y),r.y*sin(a.y));}
// number of electrons for a mean: the real law for few of them, a bell for many
float poisson(float m,float u,float g){if(m>40.)return max(0.,floor(m+sqrt(m)*g+.5));float p=exp(-m),s=p;int k=0;for(;k<110;k++){if(u<=s)break;p*=m/float(k+1);s+=p;}return float(k);}
`
SH.chip=HEAD+cl+RANDOM+`uniform sampler2D s,t;uniform mat4x3 rows;uniform ivec4 cells;uniform vec4 per,shares,wells,reads,sensor,more,nLow,nHigh;uniform int captures;uniform uint frame,seed;uniform vec2 centre;uniform vec4 fall;uniform float gain,on;uniform vec2 lamp;layout(location=0) out vec4 o;
// rows: how each filter sees red, green, blue of the video. per: electrons at white behind each filter. sensor: prnu, dsnu, dark electrons, step. nLow, nHigh: noise of the video at eight brightnesses. The result is the combined number of electrons of the longest exposure
float own(float x){float q=sqrt(clamp(x,0.,1.))*7.;int i=min(6,int(q));float a=i<4?nLow[i]:nHigh[i-4],b=i+1<4?nLow[i+1]:nHigh[i-3];return mix(a,b,q-float(i));}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=texelFetch(s,p,0),a=texelFetch(t,p,0);int k=cells[(p.x&1)+2*(p.y&1)];vec3 w=rows[k];vec2 d=vec2(p)+.5-centre;float r=dot(d,d)*fall.x,shade=1.+r*(fall.y+r*(fall.z+r*fall.w));
 float x=max(0.,dot(w,c.rgb)),e=x*per[k]*shade;vec3 sd=vec3(own(c.r),own(c.g),own(c.b))*w;float have=mix(dot(sd,sd),pow(sd.r+sd.g+sd.b,2.),more.x)*a.x*per[k]*per[k]*shade*shade;
 vec4 fix=normal(uvec4(p,4711u,seed));float eM=max(0.,e*(1.+sensor.x*fix.x))+sensor.z,all=0.,left=1.,want=0.,out_=0.;
 for(int i=0;i<captures;i++){float m=eM*shares[i],full=wells[i];vec4 u=uni(uvec4(p,frame,seed+uint(i)*7u+1u)),g=normal(uvec4(p,frame,seed+uint(i)*7u+2u));
  float n=poisson(m,u.x,g.x)+reads[i]*g.y+sensor.y*fix.y;n=min(n,full);if(sensor.w>0.)n=floor(n/sensor.w+.5)*sensor.w;float use=i==captures-1?1.:1.-clamp((n/full-.75)/.17,0.,1.),z=left*use;left*=1.-use;all+=z*(n-sensor.z*shares[i])/shares[i];want+=z*z*(min(m,full)+reads[i]*reads[i]+sensor.w*sensor.w/12.)/(shares[i]*shares[i]);}
 want+=pow(sensor.x*e,2.)+sensor.y*sensor.y;
 // the noise of the video is already in the light: only what is missing is added
 float part=on>.5?sqrt(max(0.,1.-have/max(want,1e-6))):0.,top=wells[captures-1]/shares[captures-1];out_=min(top,mix(min(e,top),all,1.));if(part<1.)out_=min(top,e+(all-e)*part);if(e>=top)out_=all;
 o=vec4(c.a>.5?out_:0.,want,have,c.a);}`
// raw numbers: black level and knees
SH.raw=HEAD+`uniform sampler2D s;uniform vec2 knees[KN];uniform int count;uniform float unit;out highp uvec4 o;
// a * b / c, rounded, without leaving 32 bits: a and c below 2^25, b below 2^16, digit by digit
uint ratio(uint a,uint b,uint c){uint q=0u,r=0u;for(int i=4;i>=0;i--){uint t=((a>>uint(5*i))&31u)*b;q=q*32u+t/c;r=r*32u+t%c;q+=r/c;r%=c;}return q+(2u*r>=c?1u:0u);}
void main(){float e=texelFetch(s,ivec2(gl_FragCoord.xy),0).r/unit,f=floor(e);if(e-f>=.5)f+=1.;uint x=uint(clamp(f,0.,knees[count-1].x)),y=uint(knees[count-1].y);for(int i=1;i<count;i++)if(x<=uint(knees[i].x)){uint a=uint(knees[i-1].x),b=uint(knees[i].x),A=uint(knees[i-1].y),B=uint(knees[i].y);y=A+ratio(x-a,B-A,b-a);break;}o=uvec4(y,0u,0u,1u);}`
SH.colour=HEAD+cl+`uniform sampler2D s;uniform ivec4 cells;uniform vec4 per;uniform vec2 centre;uniform vec4 fall;uniform mat4x3 back;uniform int kind;uniform float unshade;out vec4 o;
// kind 0: two of four pixels have the main filter (RGGB, RCCB, RCCG, RYYCy); 1: three of four (RCCC); 2: all (mono). Interpolation after Malvar, He and Cutler (ICASSP 2004), on values that are balanced first
float g(ivec2 p){ivec2 z=textureSize(s,0);p=abs(p);p=min(p,2*(z-1)-p);int k=cells[(p.x&1)+2*(p.y&1)];return texelFetch(s,p,0).r/per[k];}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int k=cells[(p.x&1)+2*(p.y&1)];float c=g(p);vec3 f=vec3(c);
 if(kind==0){float n=g(p+ivec2(0,-1)),u=g(p+ivec2(0,1)),e=g(p+ivec2(1,0)),w=g(p+ivec2(-1,0)),nn=g(p+ivec2(0,-2)),uu=g(p+ivec2(0,2)),ee=g(p+ivec2(2,0)),ww=g(p+ivec2(-2,0)),x=g(p+ivec2(1,1))+g(p+ivec2(-1,1))+g(p+ivec2(1,-1))+g(p+ivec2(-1,-1)),far=nn+uu+ee+ww;
  if(k!=1){float m=(4.*c+2.*(n+u+e+w)-far)*.125,q=(6.*c+2.*x-1.5*far)*.125;f=k==0?vec3(c,m,q):vec3(q,m,c);}
  else{float h=(5.*c+4.*(e+w)-x-(ee+ww)+.5*(nn+uu))*.125,v=(5.*c+4.*(n+u)-x-(nn+uu)+.5*(ee+ww))*.125;bool side=cells[((p.x+1)&1)+2*(p.y&1)]==0;f=side?vec3(h,c,v):vec3(v,c,h);}}
 else if(kind==1){float m=c,a=c;if(k==0){m=.25*(g(p+ivec2(1,0))+g(p+ivec2(-1,0))+g(p+ivec2(0,1))+g(p+ivec2(0,-1)));}else{ivec2 b=p-ivec2(p.x&1,p.y&1);float d=0.,t=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++){ivec2 q=b+ivec2(i*2,j*2);vec2 y=abs(vec2(q-p))/2.;float w=(1.-min(1.,y.x))*(1.-min(1.,y.y));float around=.25*(g(q+ivec2(1,0))+g(q+ivec2(-1,0))+g(q+ivec2(0,1))+g(q+ivec2(0,-1)));d+=w*(g(q)-around);t+=w;}a=c+d/max(t,1e-6);}f=vec3(a,m,0.);}
 vec2 d=vec2(p)+.5-centre;float r=dot(d,d)*fall.x,shade=1.+r*(fall.y+r*(fall.z+r*fall.w));f/=mix(1.,max(.1,shade),unshade);vec3 rgb=back*vec4(f,0.);o=vec4(rgb,texelFetch(s,p,0).a);}`
SH.develop=HEAD+cl+`uniform sampler2D s;uniform vec4 tone;uniform float sharp,grey;uniform int style;out vec4 o;
// tone: brightness, shoulder, contrast, colour strength. style 0: picture for people, 1: straight sRGB, 2: linear
vec3 lin(ivec2 p){return texelFetch(s,lim(p,textureSize(s,0)),0).rgb;}
float shoulder(float x){return x*(1.+x/(tone.y*tone.y))/(1.+x);}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,vec3(lessThanEqual(c,vec3(.0031308))));}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=lin(p);const vec3 L=vec3(.2126,.7152,.0722);
 if(sharp>0.){float a=dot(c,L),n=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)n+=dot(lin(p+ivec2(i,j)),L)*float((2-abs(i))*(2-abs(j)))/16.;float k=clamp((a+sharp*(a-n))/max(a,1e-4),.5,1.6);c*=k;}
 c=max(c,vec3(0.))*tone.x;float y=dot(c,L);
 if(style==0){float t=y>1e-5?shoulder(y*1.0)/y:1.;c*=t;y=dot(c,L);c=mix(vec3(y),c,tone.w);vec3 g=srgb(c);g=g+tone.z*g*(1.-g)*(2.*g-1.)*2.;o=vec4(clamp(g,0.,1.),1.);}
 else if(style==1)o=vec4(srgb(c),1.);else o=vec4(clamp(c,0.,1.),1.);if(grey>.5)o.rgb=vec3(dot(o.rgb,L));if(texelFetch(s,p,0).a<.5)o.rgb=vec3(0.);}`
// the video itself for comparison, with its own numbers: seen through the lens of the target (whole 0) or as it is (whole 1)
SH.same=HEAD+`uniform sampler2D s,map,numbers;uniform vec2 centre,from,size,scale;uniform float reach,mapN;uniform vec4 fall;uniform int whole;out vec4 o;
float num(float x){float q=sqrt(clamp(x,0.,1.))*1023.;int i=min(1022,int(q));return mix(texelFetch(numbers,ivec2(i,0),0).r,texelFetch(numbers,ivec2(i+1,0),0).r,q-float(i));}
void main(){vec2 p=gl_FragCoord.xy*scale,c=p;bool out_=false;if(whole==0){vec2 d=p-centre;float r=length(d),x=min(mapN-1.001,r/reach*(mapN-1.));int i=int(x);vec4 m=mix(texelFetch(map,ivec2(i,0),0),texelFetch(map,ivec2(i+1,0),0),x-float(i));c=from+(r>1e-4?d/r:vec2(0.))*m.x;out_=m.w>.5;}
 if(out_||c.x<0.||c.y<0.||c.x>size.x||c.y>size.y){o=vec4(0.);return;}vec2 d=c-from;float r=dot(d,d)*fall.x,k=1.+r*(fall.y+r*(fall.z+r*fall.w));vec3 v=texture(s,c/size).rgb*max(.05,k);o=vec4(num(v.r),num(v.g),num(v.b),1.);}`
// what the page shows: source and result over each other or side by side, any part of them, and views of the raw numbers and of the certificate
SH.show=HEAD+cl+`uniform sampler2D a,b,raw,info,judge;uniform vec4 partA,partB,area;uniform vec2 view;uniform float split,top;uniform int mode,smoothA,smoothB;uniform ivec4 cells;uniform vec3 tints[4];uniform vec2 sizeB;out vec4 o;
vec3 take(sampler2D t,vec2 q,int soft){vec2 z=vec2(textureSize(t,0));if(q.x<0.||q.y<0.||q.x>=z.x||q.y>=z.y)return vec3(.035,.05,.06);if(soft==0)return texelFetch(t,ivec2(q),0).rgb;vec2 dx=dFdx(q),dy=dFdy(q);float w=max(1.,max(length(dx),length(dy)));int n=int(min(6.,ceil(w)));vec3 c=vec3(0.);for(int j=0;j<n;j++)for(int i=0;i<n;i++)c+=texture(t,(q+dx*((float(i)+.5)/float(n)-.5)+dy*((float(j)+.5)/float(n)-.5))/z).rgb;return c/float(n*n);}
void main(){vec2 u=vec2(gl_FragCoord.x-area.x,view.y-gl_FragCoord.y-area.y)/area.zw;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)discard;vec2 qa=partA.xy+u*partA.zw,qb=partB.xy+u*partB.zw;
 vec3 A=take(a,qa,smoothA),B=take(b,qb,smoothB);if(mode==1){ivec2 q=ivec2(qb);if(qb.x>=0.&&qb.y>=0.&&qb.x<sizeB.x&&qb.y<sizeB.y){float x=pow(clamp(texelFetch(raw,q,0).r/top,0.,1.),.4545);B=tints[cells[(q.x&1)+2*(q.y&1)]]*x;}}
 if(mode==2&&texelFetch(raw,lim(ivec2(qb),ivec2(sizeB)),0).a>.5){vec4 i=texture(info,qb/sizeB);float bad=smoothstep(.06,.5,1.-1./sqrt(1.+i.z));B=mix(B,vec3(1.,.62,.2)*(.25+.75*dot(B,vec3(.3,.6,.1))),bad*.85);float far=texelFetch(judge,lim(ivec2(qb/sizeB*vec2(textureSize(judge,0))),textureSize(judge,0)),0).r;B=mix(B,vec3(.18,.52,1.)*(.25+.75*dot(B,vec3(.3,.6,.1))),smoothstep(1.3,3.5,far)*.8*mix(1.,step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)/28.)),smoothstep(.2,.6,bad)));if(i.y>.5)B=mix(B,vec3(1.,.25,.45),.7);}
 o=vec4(u.x<split?A:B,1.);}`
// weights of the grid filter: 1 / Gaussian as far as the video carries detail, then softly over to the exact values at the pixels
export function gridWeights(v=GRID,n=TAPS){
 const N=2048,out=Array(n+1).fill(0),G=f=>Math.exp(-2*Math.PI**2*v*f*f);for(let i=0;i<N;i++){const f=.5*(i+.5)/N,q=Math.min(1,Math.max(0,(f-.34)/.16)),t=q*q*(3-2*q),P=(1-t)/G(f)+t/(G(f)+G(1-f)+G(1+f));for(let k=0;k<=n;k++)out[k]+=P*Math.cos(2*Math.PI*k*f)/N}
 const sum=out[0]+2*out.slice(1).reduce((a,b)=>a+b);return out.map(x=>x/sum)
}

// Noise of the video after the way through step 3, as variance against before: integral over all frequencies of (small filter x Gaussian)^2 x spectrum of the noise. spread: the noise of a compressed video is itself soft
export function gains(spread=0,n=256){
 const w=gridWeights(),M=600,out=new Float32Array(n),P=f=>w[0]+2*w.slice(1).reduce((a,x,k)=>a+x*Math.cos(2*Math.PI*(k+1)*f),0),box=f=>Math.abs(Math.cos(Math.PI*f)**3),N=f=>{f-=Math.round(f);return Math.exp(-4*Math.PI**2*spread*f*f)};let all=0;for(let i=0;i<200;i++)all+=N((i+.5)/400)/200
 for(let k=0;k<n;k++){const v=(k/32)**2;let l=0,vk=0;for(let q=1;q<LEVELS;q++){const x=.25*(4**q-1);if((v-x)/4**q>=.3){l=q;vk=x}}const top=Math.min(2.5,2/Math.sqrt(v+GRID)),A=v-vk+(l?0:GRID);let sum=0;for(let i=0;i<M;i++){const f=top*(i+.5)/M;let h=Math.exp(-2*Math.PI**2*A*f*f);if(l)for(let q=0;q<l;q++)h*=box(f*2**q);else h*=P(f);sum+=h*h*N(f)}out[k]=2*sum*top/M/all}return out
}
export function converter(gl){
 if(!gl.getExtension('EXT_color_buffer_float'))throw Error('This graphics card cannot draw into pictures with decimals (EXT_color_buffer_float).');gl.getExtension('OES_texture_float_linear')
 const w=gridWeights(),defs={W0:w[0].toFixed(9),WEIGHTS:w.slice(1).map(x=>x.toFixed(9)).join(','),LV:LEVELS,KN:KNEES,GRID:GRID.toFixed(3),TAPS},prog={},tex={},fb=gl.createFramebuffer(),vao=gl.createVertexArray();let size={},cam=null,slot=0,table=null,spreadOf=null,softOf=null;const asFilmed=[false,false],at=l=>'s'+l+(slot?'b':''),lit=()=>slot?'lightb':'light'
 const compile=(type,code)=>{const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)+code.split('\n').map((l,i)=>i+1+' '+l).slice(0,6).join('\n'));return s}
 const program=name=>prog[name]??=(()=>{let code=SH[name];for(const k in defs)code=code.replaceAll(new RegExp('\\b'+k+'\\b','g'),defs[k]);code=code.replace('uniform vec2 centre,from,size;','uniform vec2 centre,from,size,full;')
  const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,V));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,code));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(name+': '+gl.getProgramInfoLog(p));const at={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i),k=a.name.replace('[0]','');at[k]={at:gl.getUniformLocation(p,a.name),type:a.type,size:a.size}}return {p,at}})()
 const F={r32:[gl.R32F,gl.RED,gl.FLOAT],rgba16:[gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT],rgba32:[gl.RGBA32F,gl.RGBA,gl.FLOAT],rgba8:[gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE],r8:[gl.R8,gl.RED,gl.UNSIGNED_BYTE],rg8:[gl.RG8,gl.RG,gl.UNSIGNED_BYTE],r16:[gl.R16UI,gl.RED_INTEGER,gl.UNSIGNED_SHORT]}
 function texture(name,W,H,format,filter=gl.NEAREST){const t=tex[name];if(t&&t.W===W&&t.H===H&&t.format===format)return t;if(t)gl.deleteTexture(t.id);const id=gl.createTexture(),f=F[format];gl.bindTexture(gl.TEXTURE_2D,id);gl.texStorage2D(gl.TEXTURE_2D,1,f[0],W,H);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return tex[name]={id,W,H,format}}
 function fill(name,W,H,format,data,filter,stride){const t=texture(name,W,H,format,filter),f=F[format];gl.bindTexture(gl.TEXTURE_2D,t.id);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.UNPACK_ROW_LENGTH,stride??0);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,f[1],f[2],data);gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);return t}
 const setters={[gl.FLOAT]:(a,v)=>gl.uniform1f(a,v),[gl.FLOAT_VEC2]:(a,v)=>gl.uniform2fv(a,v),[gl.FLOAT_VEC3]:(a,v)=>gl.uniform3fv(a,v),[gl.FLOAT_VEC4]:(a,v)=>gl.uniform4fv(a,v),[gl.INT]:(a,v)=>gl.uniform1i(a,v),[gl.INT_VEC2]:(a,v)=>gl.uniform2iv(a,v),[gl.INT_VEC4]:(a,v)=>gl.uniform4iv(a,v),[gl.UNSIGNED_INT]:(a,v)=>gl.uniform1ui(a,v),[gl.FLOAT_MAT4x3]:(a,v)=>gl.uniformMatrix4x3fv(a,false,v)}
 // one step: name of the program, pictures it reads, numbers, picture(s) it writes (null: the canvas)
 function pass(name,reads,numbers,writes,W,H){
  const {p,at}=program(name);gl.useProgram(p);gl.bindVertexArray(vao);let unit=0;for(const k in reads){if(!at[k])continue;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,(tex[reads[k]]??tex.none).id);gl.uniform1i(at[k].at,unit++)}
  for(const k in numbers){const u=at[k];if(u)setters[u.type](u.at,numbers[k])}
  if(writes){gl.bindFramebuffer(gl.FRAMEBUFFER,fb);const list=[writes].flat();for(let i=0;i<2;i++)gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,list[i]?tex[list[i]].id:null,0);gl.drawBuffers(list.map((_,i)=>gl.COLOR_ATTACHMENT0+i))}else gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,3)
 }
 fill('none',1,1,'rgba32',new Float32Array(4))
 // cam: result of setup() in convert-setup.js
 function use(c){cam=c;if(spreadOf!==(c.src.noiseSpread??0)){spreadOf=c.src.noiseSpread??0;table=gains(spreadOf)}fill('gains',256,1,'r32',table);fill('table',1024,1,'r32',c.table);if(c.numbers)fill('numbers',1024,1,'r32',c.numbers);fill('map',c.map.n,1,'rgba32',c.map.data)}
 const matrices={bt601:[1.402,.344136,.714136,1.772],bt709:[1.5748,.187324,.468124,1.8556],bt2020:[1.4746,.164553,.571353,1.8814]}
 // a picture of the video. planes from WebCodecs ({format:'I420'|'NV12'|'I420P10', width, height, y:{data, stride}, ...}) or anything a browser can draw
 function load(im,to=0){slot=to;
  const {width:W,height:H}=cam.src;let reads,n={kind:0,top:1,range:[0,1,1],matrix:matrices.bt709};
  if(im.format){const ten=im.format.includes('P10')||im.format==='P010',c=[Math.ceil(W/2),Math.ceil(H/2)],half=a=>{const o=new Uint16Array(a.buffer,a.byteOffset,a.byteLength>>1);return o};
   if(ten){const k=im.format==='P010'?1/65472:1/1023,up=(name,pl,w,h,q=1)=>{const d=half(pl.data),o=new Float32Array(w*h*q),st=pl.stride/2;for(let j=0;j<h;j++)for(let i=0;i<w*q;i++)o[j*w*q+i]=d[j*st+i]*k;return o};fill('y',W,H,'r32',up('y',im.y,W,H));if(im.v){fill('u',...c,'r32',up('u',im.u,...c),gl.LINEAR);fill('v',...c,'r32',up('v',im.v,...c),gl.LINEAR);n.kind=1}else{const o=up('u',im.u,c[0],c[1],2),a=new Float32Array(c[0]*c[1]),b=new Float32Array(c[0]*c[1]);for(let i=0;i<a.length;i++){a[i]=o[2*i];b[i]=o[2*i+1]}fill('u',...c,'r32',a,gl.LINEAR);fill('v',...c,'r32',b,gl.LINEAR);n.kind=1}}
   else{fill('y',W,H,'r8',im.y.data,undefined,im.y.stride);if(im.v){fill('u',...c,'r8',im.u.data,gl.LINEAR,im.u.stride);fill('v',...c,'r8',im.v.data,gl.LINEAR,im.v.stride);n.kind=1}else{fill('u',...c,'rg8',im.u.data,gl.LINEAR,im.u.stride/2);n.kind=2}}
   n.range=im.full?[0,1,1]:[16/255,255/219,255/224];n.matrix=matrices[im.matrix??'bt709'];reads={y:'y',u:'u',v:'v',table:'table'}}
  else{const t=texture('rgb',W,H,'rgba8',gl.LINEAR);gl.bindTexture(gl.TEXTURE_2D,t.id);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);if(ArrayBuffer.isView(im))gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,im);else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,im);reads={y:'rgb',table:'table'}}
  const q=cam.src.seam;if(q?.amount>0){const k=softOf?.of===q.amount+' '+q.radius?softOf:softOf={of:q.amount+' '+q.radius,...soften(q)},u={taps:k.taps,reach:k.reach,luma:n.kind?[1,0,0]:[.2126,.7152,.0722]};for(const t of ['soft','seam'])texture(t,W,H,t==='soft'?'rgba16':'r32');pass('seam1',{s:reads.y},u,'soft',W,H);pass('seam2',{s:reads.y,t:'soft'},{...u,mix_:k.mix,own:k.own},'seam',W,H);reads.seam='seam';n.seams=1}else n.seams=0
  texture(lit(),W,H,'rgba16',gl.LINEAR);pass('linear',reads,{...n,centre:[cam.src.cx,cam.src.cy],fall:cam.src.fall},lit(),W,H)
  // the comparison has to show the video as it is, with its sharpening
  const was=lit()+'was';asFilmed[slot]=!!n.seams;if(n.seams){texture(was,W,H,'rgba16',gl.LINEAR);pass('linear',reads,{...n,seams:0,centre:[cam.src.cx,cam.src.cy],fall:cam.src.fall},was,W,H)}else if(tex[was]){gl.deleteTexture(tex[was].id);delete tex[was]}
  prepare()
 }
 // light comes from elsewhere (tests: linear numbers without a video)
 function loadLinear(data,to=0){slot=to;asFilmed[slot]=false;const {width:W,height:H}=cam.src;fill('light32',W,H,'rgba32',data);const k=lit();if(tex[k])gl.deleteTexture(tex[k].id);tex[k]=tex.light32;delete tex.light32;prepare()}
 function prepare(){const {width:W,height:H}=cam.src;for(const k of ['g',at(0)])texture(k,W,H,'rgba16');pass('grid',{s:lit()},{step_:[1,0]},'g',W,H);pass('grid',{s:'g'},{step_:[0,1]},at(0),W,H);let a=W,b=H,from=lit();for(let l=1;l<LEVELS;l++){a=Math.max(1,a>>1);b=Math.max(1,b>>1);texture(at(l),a,b,'rgba16');pass('half',{s:from},{},at(l),a,b);from=at(l)}}
 // small copy of the light for the exposure control
 function meter(from=slot){const t=tex['s'+(LEVELS-1)+(from?'b':'')],d=new Float32Array(t.W*t.H*4);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.id,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,null,0);gl.readBuffer(gl.COLOR_ATTACHMENT0);gl.readPixels(0,0,t.W,t.H,gl.RGBA,gl.FLOAT,d);return {width:t.W,height:t.H,data:d}}
 const flat=(rows,n=4)=>{const o=new Float32Array(12);rows.slice(0,n).forEach((r,i)=>o.set(r,i*3));return o},pad=(a,n=4,v=0)=>[...a,...Array(n).fill(v)].slice(0,n)
 // shot: {frame, shift, t (seconds open), white (electrons at white per filter), flow}. given: light on the chip from elsewhere (proofs and film: the picture that the camera itself took), four numbers per pixel
 function convert(shot,{noise=true,seed=1,from=slot,given=null}={}){slot=from;
  const {src:S,dst:D}=cam,W=D.width,H=D.height,q=shot.scale??1,w=Math.round(W/q),h=Math.round(H/q)
  if(given){fill('lens',w,h,'rgba32',given);fill('info',w,h,'rgba32',new Float32Array(w*h*4))}else{for(const k of ['lens','info'])texture(k,w,h,'rgba16',k==='info'?gl.LINEAR:gl.NEAREST)
  pass('lens',{s0:at(0),s1:at(1),s2:at(2),s3:at(3),map:'map',flow:'flow',gains:'gains',fast:'fast'},{centre:[D.cx,D.cy],from:[S.cx,S.cy],size:[S.width,S.height],full:[W,H],reach:cam.map.R,mapN:cam.map.n,spreads:cam.spreads,noise:[0,0,0,S.noiseSpread??0],time:[shot.shift??0,(D.scan??0)*S.fps,(S.scan??0)*S.fps,D.sideways?1:0],fringe:cam.fringe??[0,0],motion:[(shot.t*S.fps)**2,((S.t??0)*S.fps)**2,shot.flow?1:0],useFlow:shot.flow?1:0,scale:[W/w,H/h]},['lens','info'],w,h)}
  texture('chip',w,h,'rgba32');const C=D.captures,q2=q*q;pass('chip',{s:'lens',t:'info'},{rows:flat(cam.colour.to),cells:cam.cells,per:pad(shot.white.map(x=>x*q2)),shares:pad(C.map(c=>c.share)),wells:pad(C.map(c=>c.well*q2)),reads:pad(C.map(c=>c.read*q)),sensor:[D.prnu,D.dsnu,(D.dark??0)*shot.t*q2,(D.step??0)*q2],nLow:S.noiseTable.slice(0,4),nHigh:S.noiseTable.slice(4,8),captures:C.length,frame:shot.frame>>>0,seed:seed>>>0,centre:[w/2,h/2],fall:[D.fall[0]*q*q,...D.fall.slice(1)],on:noise?1:0,more:[S.noiseCommon??0,0,0,0]},'chip',w,h)
  size={w,h};return size
 }
 function raw(){const {w,h}=size,D=cam.dst;texture('rawInt',w,h,'r16');const k=new Float32Array(KNEES*2);D.knees.slice(0,KNEES).forEach((p,i)=>k.set(p,2*i));pass('raw',{s:'chip'},{knees:k,count:D.knees.length,unit:D.unit},'rawInt',w,h);const d=new Uint32Array(w*h*4);gl.readBuffer(gl.COLOR_ATTACHMENT0);gl.readPixels(0,0,w,h,gl.RGBA_INTEGER,gl.UNSIGNED_INT,d);return Uint16Array.from({length:w*h},(_,i)=>d[4*i])}
 function develop(o={}){const {w,h}=size,D=cam.dst,n=cam.colour.back[0].length,b=new Float32Array(12);for(let j=0;j<n;j++)for(let i=0;i<3;i++)b[3*j+i]=cam.colour.back[i][j];texture('rgb1',w,h,'rgba16',gl.LINEAR);texture('out',w,h,'rgba8',gl.LINEAR)
  pass('colour',{s:'chip'},{cells:cam.cells,per:pad(o.white.map(x=>x*(D.width/w)**2),4,1),centre:[w/2,h/2],fall:[D.fall[0]*(D.width/w)**2,...D.fall.slice(1)],back:b,kind:cam.kind,unshade:o.unshade??.5},'rgb1',w,h)
  pass('develop',{s:'rgb1'},{tone:[o.brightness??1,o.shoulder??4,o.contrast??.12,o.colour??1],sharp:o.sharp??D.sharp??0,grey:cam.kind===2?1:0,style:o.style??0},'out',w,h);return size}
 function same(){const seen=asFilmed[slot]?lit()+'was':lit(),S=cam.src,D=cam.dst,{w,h}=size,z={from:[S.cx,S.cy],size:[S.width,S.height],reach:cam.map.R,mapN:cam.map.n,fall:S.fall,centre:[D.cx,D.cy]};texture('same',w,h,'rgba8',gl.LINEAR);pass('same',{s:seen,map:'map',numbers:'numbers'},{...z,scale:[D.width/w,D.height/h],whole:0},'same',w,h);const q=Math.max(1,Math.round(S.width/1920)),a=Math.round(S.width/q),b=Math.round(S.height/q);texture('video',a,b,'rgba8',gl.LINEAR);pass('same',{s:seen,map:'map',numbers:'numbers'},{...z,scale:[S.width/a,S.height/b],whole:1},'video',a,b)}
 const read=(name,type='u8')=>{const t=tex[name],d=type==='u8'?new Uint8Array(t.W*t.H*4):new Float32Array(t.W*t.H*4);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.id,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,null,0);gl.readBuffer(gl.COLOR_ATTACHMENT0);gl.readPixels(0,0,t.W,t.H,gl.RGBA,type==='u8'?gl.UNSIGNED_BYTE:gl.FLOAT,d);return {width:t.W,height:t.H,data:d}}
 // part of a picture with decimals
 function region(name,x,y,w,h){const d=new Float32Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex[name].id,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,null,0);gl.readBuffer(gl.COLOR_ATTACHMENT0);gl.readPixels(x,y,w,h,gl.RGBA,gl.FLOAT,d);return d}
 return {gl,at,lightOf:lit,use,load,region,noiseLeft:v=>table[Math.min(255,Math.round(Math.sqrt(Math.max(0,v))*32))],loadLinear,meter,convert,raw,develop,same,read,pass,texture,fill,tex,get size(){return size},get cam(){return cam},dispose(){for(const k in tex)gl.deleteTexture(tex[k].id)}}
}
