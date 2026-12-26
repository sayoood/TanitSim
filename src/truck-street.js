// Hall 5: the street around every robot, from look-street.js of hall 4. New: eye and mirrors sit where the vehicle has them, up to six mirrors for the chosen robot, and the body or trailer behind the cab.
// Hall 4: the street around every robot. One set of shaders for two pictures:
//  - "tiles": a small panorama around the head of every robot, all robots in one single pass (and what the three mirrors see), for the light ring and the mirrors in the hall
//  - "eye": the normal perspective of one robot's eye, at full quality, together with the inside of its car
// Road, houses, woods, signs and sky are computed per pixel from the same numbers that the traffic engine uses. Vehicles are meshes; cyclists, motorcyclists and people move:
// every phase of their movement is stored in a texture, and the distance they have travelled picks the phase, so feet and pedals never slide.
// Street axes: x forward, y left, z up, metres of a real car. The rig in the hall is this car at 78 %.
import * as T from 'three'
import {CARS,INFO,LOOK} from './truck-core.js'
import {scenery as scenery4,sceneOf} from './look-scenery.js'
// on streets without a side road the shop signs before the zebra crossing would read backwards
const turned='if(alongX==((B.y<900.)==(B.w>900.)))fu=1.-fu;'
// The crossing of a long vehicle. At a turn the engine puts the side road and the houses deeper (EXT, up to 5.4 m), because a trailer needs the room. Hall 4 knows only the small crossing, so its text gets a second one here.
// ext 0 (car, and everything that is not a turn) runs through the old lines. The sign stands before the wide kerb, the traffic light hangs on a wire: at their old places the trailer would drive over them
const wide=`
float kerb(float E,bool far,bool left){return 3.+(far?left?4.2*E:.3*E*E:(left?.1:.73)*E*E);}
vec3 crossing(vec2 p,vec2 q,float x,float e,vec3 road,vec3 walk,vec3 lawn,vec3 white,Scene s){
 float E=s.ext;bool up=p.y>1.7,far=x>6.5+E;float kx=far?x-10.-E:3.+E-x,ky=up?p.y-5.25:-1.9-p.y,R=kerb(E,far,up);vec2 a=vec2(R-kx,R-ky);
 float sd=min(a.x,a.y)>0.?length(a)-R:max(a.x,a.y)-R;bool way=sd>0.;vec3 c=way?road:walk;float dash=smoothstep(1.,6.,e),band=step(-3.45,p.y)*step(p.y,-2.05);vec3 red=vec3(.36,.13,.10)*(.85+.25*n2(q*3.));
 if(!way&&E>1.5&&kx>2.6){float b=up?p.y-6.3:-4.5-p.y;if(b>0.&&b<E-.9&&sd<-1.)c=lawn;c=mix(c,vec3(.50),(ln(b,.05,e)+ln(b-E+.9,.05,e))*step(sd,-1.)*step(-.1,b)*step(b,E-.8));}
 if(band>.5)c=way?mix(c,red,.8):mix(red,c,.12);else c=mix(c,vec3(.52),ln(sd,.07,e));
 bool main_=ky<0.;if(main_&&(x<0.||x>13.+E))c=mix(c,white,ln(p.y-1.75,.06,e)*mix(step(mod(q.x,9.),3.),.33,dash));if(main_&&(x<3.+E-R||x>10.+E+R))c=mix(c,white*.9,ln(p.y+1.85,.05,e));
 if(way&&(p.y>8.+E||p.y<-7.4-E)&&kx<0.)c=mix(c,white,ln(x-6.5-E,.06,e)*mix(step(mod(p.y,9.),3.),.33,dash));
 if(way&&!main_){float y0=isNav(s,5.)?-5.9-E:6.6+E,on=step(mod(x,.9),.55);c=mix(c,white,(ln(p.y-y0-1.,.07,e)+ln(p.y-y0+1.,.07,e))*on);c=mix(c,white,(ln(p.y+3.5,.06,e)+ln(p.y+2.,.06,e))*on);}
 if(p.y>-1.75&&p.y<1.6){if(s.rule>.5&&s.rule<1.5)c=mix(c,white,step(abs(x-.25),.25+e*.3)*step(mod(p.y+1.75,.95),.58));if(s.rule>2.5&&s.rule<4.5)c=mix(c,white,ln(x-.2,.24,e));}
 return c;}
`,wire=`
 // traffic light of a wide crossing: it hangs on a wire between two posts on the pavement
 if(town(s)&&s.ext>0.&&s.rule>2.5&&s.rule<4.5){vec2 N=vec2(.70710678);float q=dot(d.xy,N),n=dot(vec2(s.line+11.,0.)-o.xy,N)/q;if(abs(q)>.02&&n>0.&&n<t){vec3 p=o+d*n;float D=max(9.5-s.ext,4.+s.ext),e=pix*n,w=abs(p.y)/D;
  float on=step(abs(p.z-5.35-.5*w*w),.02+e*.4)*step(w,1.)+step(abs(abs(p.y)-D)*1.414,.08+e*.3)*step(p.z,6.);if(on>.5&&p.z>0.){c=vec3(.33,.34,.35)*(onWall(vec3(-1.,0.,0.),L)*1.1+vec3(.10));t=n;}}}
`
const swap=(text,...pairs)=>pairs.reduce((t,[a,b])=>{if(t.split(a).length!==2)throw Error('look-scenery.js has changed: '+a.slice(0,60));return t.replace(a,()=>b)},text)
const scenery=swap(scenery4,[turned,turned+'if(alongX&&B.y>900.&&B.x<-900.&&p.x<s.line+3.)fu=1.-fu;'],
 ['struct Scene{float nav,rule,line,end,scene;};','struct Scene{float nav,rule,line,end,scene,ext;};'],
 ['// the ground at place p;',wide+'// the ground at place p;'],
 [' float side=step(3.,x)*step(x,10.),',' if(s.ext>0.)return crossing(p,q,x,e,road,walk,lawn,white,s);\n float side=step(3.,x)*step(x,10.),'],
 ['return vec4(fr?-1e3:L+11.5,fr?L-3.6:1e3,le?7.5:-1e3,le?1e3:-6.5);','float E=s.ext;return vec4(fr?-1e3:L+11.5+1.5*E,fr?L-3.6:1e3,le?7.5+(fr?E:2.2*E):-1e3,le?1e3:-6.5-E);'],
 ['s.line+(zeb?-.4:.5);','s.line+(zeb?-.4:.5)-1.75*s.ext;'],
 ['float pole=light&&k==0?','float pole=light&&k==0&&s.ext>0.?step(abs(p.y),.03)*step(p.z,5.35)*step(5.1,p.z):light&&k==0?'],
 [' return vec4(c,t);}',wire+' return vec4(c,t);}'])
const sceneAt=at=>swap(sceneOf(at),['return Scene(a.z,a.w,b.z,b.w,c.w);','return Scene(a.z,a.w,b.z,b.w,c.w,abs(a.z-5.5)<.7?extOf(whichOf(r)):0.);'])
import {K,EYE} from './look-geometry.js'
import {extOf,kerbOf} from './truck-geometry.js'
export {K}
export const NB=44,ROWPX=NB*2+(INFO+LOOK+CARS*8+48)/4,LOOKPX=NB*2+INFO/4,CARPX=LOOKPX+LOOK/4
export const skies=['Day','Dusk','Night','Rain','Fog']
const names=['astra','bmw3','eclass','e63wagon','model3','fabia','eqe','rs6','van','coach','ambulance'],f=v=>v.toFixed(5)
// which mesh stands for a road user of this kind and colour
export const meshOf=(kind,col)=>kind===2?names[8+(col&1)]:kind===6?'ambulance':kind===3?'bike'+(col&3):kind===5?'moto'+col%3:kind===4?'walk'+Math.min(5,col):names[col&7]
// half length, half width and height, as in look_env.h
export const halfOf=(kind,col)=>kind===2?col&1?[5.9,1.26,3.55]:[2.96,1,2.66]:kind===6?[2.96,1,2.8]:kind===3?[.9,.3,1.78]:kind===5?[1.05,.38,1.65]:kind===4?[.25,.28,1.72]:[2.3,.93,1.5]
// what every shader knows: place of the own car, the scene, light and colours
const common=`
uniform sampler2D poseA,poseB;uniform float poseT,clock;
vec4 raw(sampler2D s,int c,int r){return texelFetch(s,ivec2(c,r),0);}
bool cutHere(int r){return abs(raw(poseA,${LOOKPX+3},r).w-raw(poseB,${LOOKPX+3},r).w)>.5;}
vec4 val(int c,int r){vec4 b=raw(poseB,c,r);return cutHere(r)?b:mix(raw(poseA,c,r),b,poseT);}
vec4 carAt(int i,int r){vec4 a=raw(poseA,${CARPX}+2*i,r),b=raw(poseB,${CARPX}+2*i,r);if(cutHere(r)||distance(a.xy,b.xy)>4.)return b;b.z=a.z+mod(b.z-a.z+3.14159265,6.2831853)-3.14159265;return mix(a,b,poseT);}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
// 0 eye, 1 left mirror, 2 right mirror, 3 mirror in the cabin: place in the own car
float whichOf(int r){return raw(poseB,${LOOKPX+11},r).x;}
// how much deeper the side road lies at a turn; the same as in truck-geometry.js
float extOf(float w){return w<16.5?5.*w/16.:w<17.5?.75:w<18.5?4.:w<19.5?2.:5.4;}
// which windows and mirrors the vehicle of this robot has (0 car .. 1 truck), and how much further ahead its driver sits (bus); the same as truck-geometry.js
vec2 glassOf(int r){float w=whichOf(r);return vec2(w<16.5?w/16.:w<17.5?.3:w<18.5?.7:1.,w>17.5&&w<18.5?3.:0.);}
// 4, 5: wide angle mirrors at the same place as 1, 2. 6: front mirror
vec3 seat(float k,int r){vec2 g=glassOf(r);float l=g.x;if(k<.5)return vec3(mix(.09,1.92,l)+g.y,mix(.385,.62,l),mix(1.28,2.45,l));if(k>2.5&&k<3.5)return vec3(.576,-.054,1.41);if(k>5.5)return vec3(mix(.6,3.15,l)+g.y,-1.,mix(1.27,2.55,l));float s=k<1.5||k>3.5&&k<4.5?1.:-1.;return vec3(mix(.6,2.57,l)+g.y,s*mix(1.,1.45,l),mix(1.17,2.35,l));}
int skyOf(int r){return int(raw(poseB,${LOOKPX+10},r).x+.5);}
float h1(float p){return fract(sin(p*12.9898)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h2(i),h2(i+vec2(1,0)),q.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),q.x),q.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}
// Weather and time of day: 0 day, 1 dusk, 2 night, 3 rain, 4 fog. dens: haze at the ground per metre (sight = 3.912 / dens), high: height in which it gets thinner
struct Light{vec3 sun,sunC,up,low,zen,hor,haze;float dens,high,wet,night,cloud,glow;};
Light lightOf(int k){
 if(k==1)return Light(normalize(vec3(.86,.34,.17)),vec3(1.02,.50,.20)*.80,vec3(.27,.27,.38),vec3(.085,.065,.06),vec3(.085,.13,.30),vec3(.86,.47,.25),vec3(.50,.36,.30),.0021,200.,0.,.45,.75,.8);
 if(k==2)return Light(normalize(vec3(-.3,.5,.8)),vec3(.020,.024,.034),vec3(.020,.024,.036),vec3(.010,.010,.011),vec3(.0022,.0034,.0085),vec3(.020,.015,.013),vec3(.0065,.0065,.008),.0016,400.,0.,1.,.25,0.);
 if(k==3)return Light(normalize(vec3(.42,.52,.74)),vec3(.05,.05,.052),vec3(.27,.295,.32),vec3(.085,.085,.085),vec3(.27,.295,.33),vec3(.43,.46,.49),vec3(.38,.405,.43),.0072,900.,1.,.25,1.,0.);
 if(k==4)return Light(normalize(vec3(.42,.52,.74)),vec3(.11,.108,.10),vec3(.40,.41,.42),vec3(.13,.13,.13),vec3(.55,.565,.58),vec3(.58,.59,.60),vec3(.56,.57,.58),.023,55.,.35,.25,0.,.12);
 return Light(normalize(vec3(.42,.52,.74)),vec3(1.15,1.08,.96),vec3(.446,.518,.634),vec3(.122,.119,.115),vec3(.13,.31,.66),vec3(.62,.74,.88),vec3(.60,.70,.82),.00105,1e4,0.,0.,.85,.0);}
vec3 sky(vec3 d,Light L){float e=max(d.z,0.);vec3 c=mix(L.hor,L.zen,pow(clamp(e*1.5,0.,1.),.55));float s=max(dot(d,L.sun),0.);if(L.night>.3&&L.night<.9)c=mix(c,L.zen*.9,.55*(1.-s)*smoothstep(0.,.5,1.-s));
 vec2 q=d.xy/(e+.16);if(L.cloud>.9)c*=.86+.26*fbm(q*.8+3.);else if(L.cloud>.05){float k=smoothstep(.46,.78,fbm(q*.9+3.))*smoothstep(.02,.16,e);vec3 w=L.night>.9?vec3(.012,.012,.015):L.night>.3?mix(vec3(.36,.27,.32),vec3(1.1,.58,.30),pow(s,2.)):vec3(.97,.97,.98)*(.86+.2*fbm(q*2.1));c=mix(c,w,k*L.cloud);}
 if(L.night>.9){vec2 g=floor(d.xy/(e+.3)*160.);c+=vec3(.16)*step(.9988,h2(g))*smoothstep(.05,.3,e);return c;}
 return c+L.sunC*vec3(.87,.83,.73)*(L.cloud>.9||L.dens>.01?0.:pow(s,350.)*6.+pow(s,8.)*(.10+L.night*.5));}
// haze and fog between the eye and a point: thicker near the ground, brighter towards the sun. d: direction, z0: height of the eye
vec3 finish(vec3 c,float t,vec3 d,float z0,Light L){vec3 h=L.haze+L.sunC*L.glow*pow(max(dot(d,L.sun),0.),6.)*.5;if(t>9e3)return L.high<800.?mix(c,h,1.-exp(-L.dens*exp(-z0/L.high)*L.high/max(d.z,.015))):c;float kz=d.z/L.high,g=abs(kz*t)<1e-3?t:(1.-exp(-kz*t))/kz;return mix(c,h,1.-exp(-L.dens*exp(-z0/L.high)*g));}
// low beam of the own car on a point p (own car: x forward, y left, z up) with normal n: two lamps, sharp upper edge. Warm lamps of the town: every 28 m
vec3 beam(vec3 p,vec3 n,Light L){if(L.night<.1)return vec3(0.);float s=0.;for(int i=0;i<2;i++){vec3 q=p-vec3(2.2,i==0?.68:-.68,.66);float r=length(q);if(q.x<.1)continue;vec3 d=q/r;float a=d.y/max(d.x,.05)+.02,cut=smoothstep(.012,-.010,d.z-.006*step(a,-.05)-.02*smoothstep(-.05,-.3,a));s+=exp(-a*a*4.2)*mix(.05,1.,cut)*max(dot(-d,n),0.)*260./(20.+r*r)*smoothstep(1.,6.,r+3.)*(1.+.028*r);}return vec3(1.,.95,.86)*s*L.night*.34;}
vec3 lamps(vec3 p,vec3 n,float line,bool town,Light L){if(L.night<.3||!town)return vec3(0.);float s=0.;for(int i=0;i<2;i++){float Y=i==0?4.4:-3.2,o=i==0?0.:14.,x=mod(p.x-line-o+14.,28.)-14.;vec3 q=vec3(-x,Y-p.y,7.2-p.z);float r=dot(q,q);s+=max(dot(q,n),0.)/(r*sqrt(r))*max(q.z,0.);}return vec3(1.,.72,.42)*s*L.night*1.7+vec3(.006,.005,.004)*L.night;}
// what is painted on the screen: a soft film curve, then the usual coding of screens
vec3 film(vec3 c){c=max(c*1.02,0.);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
// cameras open up when it is dark: brightness by which the whole picture is lifted
float open(int k){return k==1?1.35:k==2?2.3:k==3?1.35:1.;}
`
export const OPEN=[1,1.35,2.3,1.35,1]
const projection=`
uniform sampler2D tiles;uniform float eyeMode,eyeRow;uniform vec3 eyeAt;flat varying vec4 vRect;varying vec2 vTile;
// d: from the eye, x forward, y left, z up, in the own car; about: middle of the thing it belongs to (keeps triangles together at the seam of the panorama)
vec4 project(vec3 d,vec3 about,float tile){
 if(eyeMode>.5)return projectionMatrix*viewMatrix*vec4(-(d.y+eyeAt.y)*${f(K)},(d.z+eyeAt.z)*${f(K)},-(d.x+eyeAt.x)*${f(K)},1.);
 int t=int(tile+.5);vec4 a=texelFetch(tiles,ivec2(0,t),0),b=texelFetch(tiles,ivec2(1,t),0);vRect=a;float c=atan(about.y,about.x);c-=6.2831853*ceil((c-b.x)/6.2831853);if(c<b.x-6.2831853)c+=6.2831853;float z=atan(d.y,d.x);z=c+mod(z-c+3.14159265,6.2831853)-3.14159265;
 float r=length(d.xy);vTile=vec2((b.x-z)/b.y,(d.z/max(r,.05)-b.z)/b.w);return vec4((a.xy+vTile*a.zw)*2.-1.,clamp(length(d)/420.,0.,1.)*2.-1.,1.);}
float rowOf(float tile){return eyeMode>.5?eyeRow:texelFetch(tiles,ivec2(2,int(tile+.5)),0).x;}
float seatOf(float tile){return eyeMode>.5?0.:texelFetch(tiles,ivec2(2,int(tile+.5)),0).y;}
vec2 halfOf(vec4 q){int k=int(q.x+.5);return k==2?(mod(q.y+.5,2.)>1.?vec2(5.9,1.26):vec2(2.96,1.)):k==6?vec2(2.96,1.):k==3?vec2(.9,.3):k==5?vec2(1.05,.38):k==4?vec2(.25,.28):vec2(2.3,.93);}
`
const inside='flat varying vec4 vRect;varying vec2 vTile;uniform float eyeMode,idMode;\n#define KEEP if(eyeMode<.5&&(vTile.x<0.||vTile.x>1.||vTile.y<0.||vTile.y>1.))discard;\n#define ID(k) if(idMode>.5){gl_FragColor=vec4((k)/255.,0.,0.,1.);return;}\n'
const carHead=`int r=int(rowOf(aCar.z)+.5),i=int(aCar.y+.5);vec4 me=val(${LOOKPX},r),p=carAt(i,r),q=raw(poseB,${CARPX+1}+2*i,r);vec3 seatP=seat(seatOf(aCar.z),r);if(eyeMode>.5)seatP=eyeAt;vec3 e=vec3(me.xy+rot(seatP.xy,me.z),seatP.z);vec4 s1=raw(poseB,${LOOKPX+1},r),s2=raw(poseB,${LOOKPX+2},r);`
const carVertex=`
attribute vec4 aPos;attribute vec3 aNor,aHub;attribute vec4 aCar;varying vec3 vN,vD,vL,vO;flat varying float vC;flat varying vec4 vState;flat varying vec4 vPlace;flat varying int vSky;flat varying float vId;
void main(){${carHead}vId=aCar.y+1.;
 vec3 l=aPos.xyz,n=aNor;if(aHub.z>.05){float a=-p.w/aHub.z;vec2 w=rot(vec2(l.x-aHub.x,l.z-aHub.y),a);l.x=aHub.x+w.x;l.z=aHub.y+w.y;w=rot(vec2(n.x,n.z),a);n.x=w.x;n.z=w.y;}
 vec3 w=vec3(p.xy+rot(l.xy,p.z),l.z),nw=vec3(rot(n.xy,p.z),n.z);vec3 d=w-e;vec3 a=vec3(p.xy,.8)-e;vN=nw;vD=d;vL=l;vC=aPos.w*255.;vState=vec4(q.x,q.y,q.z,texelFetch(poseB,ivec2(${LOOKPX+3},r),0).w+float(i)*3.);vSky=skyOf(r);vPlace=vec4(me.xyz,s1.z>3.5&&s1.z<9.5?s2.z:-1e4);vO=vec3(rot(w.xy-me.xy,-me.z),w.z);
 gl_Position=project(vec3(rot(d.xy,-me.z),d.z),vec3(rot(a.xy,-me.z),0.),aCar.z);}`
// light on a point of a thing that moves
const lit=`
float blink(){return step(.5,fract(clock*1.4));}
struct Hit{vec3 n,v,r,env,amb,dir;float l,fr,ao;};
Hit hitOf(vec3 vN,vec3 vD,vec3 vO,vec4 vPlace,Light L){Hit h;h.n=normalize(vN);h.v=normalize(vD);if(dot(h.n,h.v)>0.)h.n=-h.n;h.r=reflect(h.v,h.n);h.l=max(dot(h.n,L.sun),0.);h.fr=pow(1.-max(-dot(h.n,h.v),0.),5.);vec3 gr=(L.up*.35+L.low*.6+L.sunC*.06)*.8;h.env=h.r.z>0.?mix(gr,sky(h.r,L),smoothstep(0.,.05,h.r.z)):mix(gr*1.6,gr*.7,smoothstep(0.,-.25,h.r.z));h.amb=mix(L.low,L.up,.5+.5*h.n.z);h.ao=mix(.30,1.,smoothstep(.0,.75,vO.z));vec3 w=vec3(vPlace.xy+rot(vO.xy,vPlace.z),vO.z),no=vec3(rot(h.n.xy,-vPlace.z),h.n.z);h.dir=L.sunC*h.l+beam(vO,no,L)+lamps(w,h.n,vPlace.w,vPlace.w>-9e3,L);return h;}
`
const carFragment=lit+`
varying vec3 vN,vD,vL,vO;flat varying float vC;flat varying vec4 vState;flat varying vec4 vPlace;flat varying int vSky;flat varying float vId;
void main(){KEEP ID(vId)
 Light L=lightOf(vSky);Hit h=hitOf(vN,vD,vO,vPlace,L);vec3 env=h.env,amb=h.amb,dir=h.dir;float fr=h.fr,ao=h.ao,on=step(.2,L.night);int kind=int(vState.x+.5),flags=int(vState.z+.5);
 float k=h1(vState.w*1.7+2.);vec3 paint=k<.2?vec3(.62,.64,.66):k<.36?vec3(.035,.037,.04):k<.5?vec3(.80,.80,.79):k<.62?vec3(.24,.26,.28):k<.74?vec3(.03,.09,.26):k<.86?vec3(.42,.02,.025):vec3(.10,.17,.13);if(kind==2)paint=k<.6?vec3(.80,.81,.80):k<.8?vec3(.55,.32,.05):vec3(.05,.16,.34);
 // ambulance: white with a day-glow red band, blue lights on the roof
 if(kind==6){paint=vec3(.86,.86,.84);float b=smoothstep(.01,.0,abs(vL.z-1.12)-.17);paint=mix(paint,vec3(.95,.06,.03),b);if(abs(vL.z-.86)<.05)paint=vec3(.75,.85,.05);}
 int m=int(vC+.5);vec3 c;bool brake=(flags&1)>0;
 if(m==0)c=paint*(amb*ao+dir)+env*(.045+.75*fr)*ao;else if(m==1)c=vec3(.012,.016,.018)*(amb+dir)+env*(.09+.80*fr);else if(m==3||m==5)c=vec3(.42)*(amb*ao*.6+dir*.7)+env*.42*ao;else if(m==4)c=vec3(.018)*(amb+dir)+env*.02;
 else if(m==6)c=vec3(.75)*(amb+dir)*.6+env*.25+mix(vec3(.25),vec3(5.5,5.4,5.),on);else if(m==7)c=vec3(.42,.012,.012)*(amb*1.3+dir)+env*(.04+.5*fr)+(brake?vec3(2.4,.10,.05):mix(vec3(.10,.0,.0),vec3(.85,.02,.015),on));
 else if(m==10){float s=step(.5,fract(clock*2.1+(vL.y>0.?.5:0.)));c=vec3(.03,.07,.30)*(amb+dir)+vec3(.12,.35,2.6)*(s*2.4+.12);}else c=vec3(.026,.027,.029)*(amb*ao+dir)+env*(.025+.35*fr)*ao;
 // brake lamps of models without own lamp glass, and indicators
 bool van=kind==2&&mod(vState.y+.5,2.)<1.||kind==6,car=kind==1;float rear=van?step(vL.x,-2.70)*step(.66,abs(vL.y))*step(.79,vL.z)*step(vL.z,1.40):car?step(vL.x,-1.86)*step(.52,abs(vL.y))*step(.76,vL.z)*step(vL.z,.92):step(vL.x,-5.7)*step(.95,abs(vL.y))*step(.8,vL.z)*step(vL.z,1.35);if(m!=7&&m!=10&&(van?m!=0||vL.z<1.4:m!=1))c=mix(c,brake?vec3(1.9,.075,.04):vec3(.16,.008,.008)*(amb+dir)*2.+env*.05+vec3(.45,.01,.01)*on,rear*.92);
 if((flags&6)>0){vec2 e=van?vec2(2.96,1.):car?vec2(2.3,.93):vec2(5.9,1.26);bool right=vL.y<0.,use=(flags&4)>0||right;float z=step(abs(vL.z-(van?1.05:car?.78:1.)),van?.13:.07)*step(e.y*.70,abs(vL.y))*step(e.x-(car?.45:.25),abs(vL.x));if(use&&z>.5)c=mix(c,vec3(2.8,1.15,.05),blink()*.95);}
 c=finish(c,length(vD),h.v,1.25,L);gl_FragColor=vec4(eyeMode>.5?c:film(c*open(vSky)),1.);}`
// people, cyclists, motorcyclists: corner positions of two neighbouring phases from a texture
const bodyVertex=`
uniform highp isampler2D frames;attribute vec2 aUv;attribute vec4 aCol;attribute vec3 aHub;attribute vec4 aCar,aMesh;varying vec3 vN,vD,vL,vO;varying vec2 vUv;flat varying vec4 vCol;flat varying vec4 vState;flat varying vec4 vPlace;flat varying int vSky;flat varying float vId;
ivec4 phase(float ph){int k=int(aMesh.x+.5)+int(ph+.5)*int(aMesh.y+.5)+gl_VertexID;return texelFetch(frames,ivec2(k&2047,k>>11),0);}
vec3 nor(int w){vec2 e=vec2(float(w&255)-128.,float((w>>8)&255)-128.)/127.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));float t=max(-n.z,0.);n.x+=n.x>=0.?-t:t;n.y+=n.y>=0.?-t:t;return normalize(n);}
void main(){${carHead}vId=aCar.y+1.;
 float ph=fract(p.w/aMesh.w)*aMesh.z;if(aCar.w>=0.&&q.w<.15)ph=aCar.w;float a0=min(floor(ph),aMesh.z-1.),a1=a0+1.<aMesh.z-.5?a0+1.:0.,t=ph-a0;ivec4 A=phase(a0),B=phase(a1);vec3 l=mix(vec3(A.xyz),vec3(B.xyz),t)/8192.,n=normalize(mix(nor(A.w),nor(B.w),t)+1e-5);
 if(aHub.z>.05){float a=-p.w/aHub.z;vec2 w=rot(vec2(l.x-aHub.x,l.z-aHub.y),a);l.x=aHub.x+w.x;l.z=aHub.y+w.y;w=rot(vec2(n.x,n.z),a);n.x=w.x;n.z=w.y;}
 vec3 w=vec3(p.xy+rot(l.xy,p.z),l.z),d=w-e,a=vec3(p.xy,.8)-e;vN=vec3(rot(n.xy,p.z),n.z);vD=d;vL=l;vUv=aUv;vCol=aCol;vState=vec4(q.xyz,texelFetch(poseB,ivec2(${LOOKPX+3},r),0).w+float(i)*3.);vSky=skyOf(r);vPlace=vec4(me.xyz,s1.z>3.5&&s1.z<9.5?s2.z:-1e4);vO=vec3(rot(w.xy-me.xy,-me.z),w.z);
 gl_Position=project(vec3(rot(d.xy,-me.z),d.z),vec3(rot(a.xy,-me.z),0.),aCar.z);}`
const bodyFragment=lit+`
uniform sampler2D skin,skinA;varying vec3 vN,vD,vL,vO;varying vec2 vUv;flat varying vec4 vCol;flat varying vec4 vState;flat varying vec4 vPlace;flat varying int vSky;flat varying float vId;
void main(){KEEP
 int m=int(vCol.w+.5);vec3 base=vCol.rgb/255.;base*=base;float far=length(vD);vec2 dx=dFdx(vUv),dy=dFdy(vUv);if(m==3||m==4){base=textureGrad(skin,vUv,dx,dy).rgb;base*=base;if(m==4&&textureGrad(skinA,vUv,dx,dy).r<.42)discard;}ID(vId)
 Light L=lightOf(vSky);Hit h=hitOf(vN,vD,vO,vPlace,L);float on=step(.2,L.night),ao=mix(.45,1.,smoothstep(0.,.8,vO.z));bool brake=(int(vState.z+.5)&1)>0;vec3 c;
 // cloth and skin let some light around the edge
 float soft=clamp((dot(h.n,L.sun)+.25)/1.25,0.,1.);if(m==0||m==3||m==4)c=base*(h.amb*ao*1.05+h.dir+L.sunC*(soft-h.l)*.35)+h.env*.02*h.fr;
 else if(m==1)c=vec3(.40)*(h.amb*ao*.6+h.dir*.6)+h.env*.45*ao;else if(m==2)c=base*(h.amb*ao+h.dir)+h.env*(.05+.7*h.fr)*ao;else if(m==5)c=vec3(.7)*(h.amb+h.dir)+mix(vec3(.6),vec3(5.),on);else if(m==6)c=vec3(.42,.012,.012)*(h.amb+h.dir)+(brake?vec3(2.4,.1,.05):mix(vec3(.10,0.,0.),vec3(1.2,.03,.02),on));else if(m==7)c=vec3(.02)*(h.amb+h.dir)+h.env*.02;else c=vec3(.01)+h.env*(.10+.7*h.fr);
 c=finish(c,far,h.v,1.25,L);gl_FragColor=vec4(eyeMode>.5?c:film(c*open(vSky)),1.);}`
const shadeVertex=`
attribute vec4 aCar;varying vec2 vS;varying vec2 vH;varying float vF;flat varying float vDark;
void main(){${carHead}vH=halfOf(q);vec2 g=position.xy*(vH+.55);vS=g;vec3 w=vec3(p.xy+rot(g,p.z),.012),d=w-e,a=vec3(p.xy,0.)-e;vF=length(d);int k=skyOf(r);vDark=(k==0?.80:k==2?.55:.70)*(q.x>3.5&&q.x<4.5?.7:1.);gl_Position=project(vec3(rot(d.xy,-me.z),d.z),vec3(rot(a.xy,-me.z),0.),aCar.z);if(eyeMode<.5)gl_Position.z-=.002;}`
const shadeFragment='varying vec2 vS;varying vec2 vH;varying float vF;flat varying float vDark;\nvoid main(){KEEP if(idMode>.5)discard;float w=min(.35,vH.y);vec2 q=abs(vS)-vH+w;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float a=vDark*(1.-smoothstep(-.25,.27+w,d));gl_FragColor=vec4(0.,0.,0.,a*exp(-vF*.006));}'
// glow around lamps in the dark, and around blue lights and indicators at any time. aLamp: 0, 1 front, 2, 3 rear, 4, 5 blue lights
const haloVertex=`
attribute vec4 aCar;attribute float aLamp;varying vec2 vS;varying vec3 vCol;
void main(){${carHead}vS=position.xy;int k=int(q.x+.5),m=int(aLamp+.5),flags=int(q.z+.5);vec2 hf=halfOf(q);float sd=mod(aLamp,2.)<.5?1.:-1.;bool two=k==3||k==5;Light L=lightOf(skyOf(r));float on=step(.2,L.night)*mix(.35,1.,smoothstep(.3,1.,L.night)),pw=0.;vec3 l,c=vec3(0.),n=vec3(rot(vec2(m<2?1.:-1.,0.),p.z),0.);
 if(m<2){l=vec3(hf.x-.05,two?0.:sd*hf.y*.72,k==3?.95:k==5?.95:k==1?.68:.85);c=vec3(1.,.93,.80);pw=on*(two&&m==1?0.:1.);}else if(m<4){l=vec3(-hf.x+.02,two?0.:sd*hf.y*.76,k==3?.75:k==5?.8:k==1?.84:1.1);bool br=(flags&1)>0;c=br?vec3(1.,.07,.04):vec3(.6,.03,.02);pw=(on*(br?1.:.45)+(br?.12:0.))*(two&&m==3?0.:1.);bool ind=(flags&4)>0||((flags&2)>0&&sd<0.);if(ind){float b=step(.5,fract(clock*1.4));c=mix(c,vec3(1.,.42,.03),b);pw=mix(pw,.8,b);}}
 else{l=vec3(1.55,sd*.55,2.80);c=vec3(.10,.30,1.);pw=k==6?step(.5,fract(clock*2.1+(sd>0.?.5:0.)))*1.6:0.;}
 if(k==4||k==0||(m>3&&k!=6))pw=0.;vec3 w=vec3(p.xy+rot(l.xy,p.z),l.z),d=w-e;float dist=length(d);vec3 v=d/dist;float face=m>3?1.:clamp(-dot(v,n),0.,1.);face=m<2?pow(face,3.):smoothstep(0.,.5,face);vCol=c*pw*face*exp(-dist*L.dens*.8)*(m<2?1.:.8);float s=(m<2?.42:m>3?.75:.26)*(1.+dist*.018)*(two?.7:1.);
 vec3 o=vec3(rot(d.xy,-me.z),d.z),u=normalize(cross(o,vec3(0.,0.,1.))),up=normalize(cross(u,o));o=o*(1.-.35/max(dist,1.))+u*position.x*s+up*position.y*s;vec3 a=vec3(rot(p.xy-e.xy,-me.z),0.);gl_Position=pw*face<.004?vec4(2.,2.,2.,1.):project(o,a,aCar.z);if(pw*face<.004){vRect=vec4(0.);vTile=vec2(-1.);}}`
const haloFragment='varying vec2 vS;varying vec3 vCol;\nvoid main(){KEEP float d=length(vS);if(d>1.||idMode>.5)discard;float a=exp(-d*d*14.)*1.5+pow(1.-d,3.)*.30;gl_FragColor=vec4(vCol*a*(eyeMode>.5?1.:.55),1.);}'
// trees and street lamps of the town: cards that turn to the eye (trees) and small meshes (lamps)
const treeVertex=`
attribute vec4 aAt;attribute vec2 aWho;varying vec2 vQ;varying vec3 vD,vO;flat varying float vId;flat varying vec4 vPlace;flat varying int vSky;
void main(){int r=int(rowOf(aWho.y)+.5);vec4 me=val(${LOOKPX},r);vec3 seatP=seat(seatOf(aWho.y),r);if(eyeMode>.5)seatP=eyeAt;vec3 e=vec3(me.xy+rot(seatP.xy,me.z),seatP.z);vec2 b=aAt.xy-e.xy;float l=length(b);b/=l;vec2 u=vec2(-b.y,b.x);float H=aAt.z;vQ=vec2(position.x,position.y*.5+.5);vec3 w=vec3(aAt.xy+u*position.x*H*.42,vQ.y*H),d=w-e;vD=d;vId=aAt.w;vSky=skyOf(r);vPlace=vec4(me.xyz,raw(poseB,${LOOKPX+2},r).z);vO=vec3(rot(w.xy-me.xy,-me.z),w.z);gl_Position=project(vec3(rot(d.xy,-me.z),d.z),vec3(rot(aAt.xy-e.xy,-me.z),0.),aWho.y);}`
const treeFragment=lit+`
varying vec2 vQ;varying vec3 vD,vO;flat varying float vId;flat varying vec4 vPlace;flat varying int vSky;
void main(){KEEP
 vec2 q=vQ;float s=vId*17.,trunk=step(abs(q.x-.03*sin(q.y*9.+s)),.040-.018*q.y)*step(q.y,.62);vec2 k=vec2(q.x,(q.y-.66)*1.45);float n=fbm(k*3.2+s),n5=fbm(k*13.+s),r=length(k)+.42*(n-.5)+.26*(n5-.5);float leaf=step(r,.47);if(leaf+trunk<.5)discard;ID(0.)
 Light L=lightOf(vSky);vec3 v=normalize(vD),no=normalize(vec3(-v.xy*.6+vec2(-v.y,v.x)*-k.x*1.8,k.y*2.+.35));vec3 w=vec3(vPlace.xy+rot(vO.xy,vPlace.z),vO.z);vec3 c;vec3 lg=mix(L.low,L.up,.5+.5*no.z)+L.sunC*max(dot(no,L.sun),0.)+lamps(w,no,vPlace.w,true,L)*.5+beam(vO,vec3(-1.,0.,0.),L)*.6;
 if(leaf>.5){float sh=clamp(.35+.9*(n5-.35)+.5*k.y+.3*(.47-r),.08,1.);c=mix(vec3(.018,.034,.010),mix(vec3(.085,.135,.030),vec3(.13,.14,.028),h1(vId*3.)),sh)*1.35;}else c=vec3(.075,.060,.047)*(.7+.5*n5);c*=lg;c=finish(c,length(vD),v,1.25,L);gl_FragColor=vec4(eyeMode>.5?c:film(c*open(vSky)),1.);}`
const lampVertex=`
attribute vec4 aAt;attribute vec2 aWho;varying vec3 vN,vD,vO;flat varying vec4 vPlace;flat varying int vSky;varying float vHead;
void main(){int r=int(rowOf(aWho.y)+.5);vec4 me=val(${LOOKPX},r);vec3 seatP=seat(seatOf(aWho.y),r);if(eyeMode>.5)seatP=eyeAt;vec3 e=vec3(me.xy+rot(seatP.xy,me.z),seatP.z);vec3 l=position,n=normal;l.y*=aAt.z;n.y*=aAt.z;vHead=step(7.1,position.z)*step(1.2,position.y)*step(normal.z,-.5);vec3 w=vec3(aAt.xy+l.xy,l.z),d=w-e;vN=n;vD=d;vSky=skyOf(r);vPlace=vec4(me.xyz,raw(poseB,${LOOKPX+2},r).z);vO=vec3(rot(w.xy-me.xy,-me.z),w.z);gl_Position=project(vec3(rot(d.xy,-me.z),d.z),vec3(rot(aAt.xy-e.xy,-me.z),0.),aWho.y);}`
const lampFragment=lit+`varying vec3 vN,vD,vO;flat varying vec4 vPlace;flat varying int vSky;varying float vHead;
void main(){KEEP ID(0.) Light L=lightOf(vSky);Hit h=hitOf(vN,vD,vO,vPlace,L);vec3 c=vec3(.14,.15,.155)*(h.amb+h.dir)+h.env*.12+vec3(1.,.74,.44)*step(.5,vHead)*step(.3,L.night)*7.;c=finish(c,length(vD),h.v,1.25,L);gl_FragColor=vec4(eyeMode>.5?c:film(c*open(vSky)),1.);}`

// ---------------------------------------------------------------- what the robot pulls: cargo body of a lorry or semi-trailer. Seen in its own mirrors
// aAnc: share of half length, half width and height; aOff: metres added to it and kind (0 curtain, 1 frame, 2 tyre, 3 rear lamp, 4 rim, 5 door, 6 marking, 7 roof, 8 shade on the road)
const ownVertex=`
attribute vec3 aAnc,aNor;attribute vec4 aOff,aCar;varying vec3 vN,vD,vL,vO;flat varying float vC;flat varying vec4 vPlace,vSig;flat varying int vSky;
void main(){int r=int(rowOf(aCar.z)+.5);vec4 me=val(${LOOKPX},r);vec3 seatP=seat(seatOf(aCar.z),r);if(eyeMode>.5)seatP=eyeAt;vec3 e=vec3(me.xy+rot(seatP.xy,me.z),seatP.z);
 float w=whichOf(r),l=glassOf(r).x;vec4 t0=raw(poseA,${LOOKPX+12},r),t1=raw(poseB,${LOOKPX+12},r),s=raw(poseB,${LOOKPX+13},r),q=raw(poseB,${LOOKPX+14},r);float h0=raw(poseA,${LOOKPX+11},r).w,h1_=raw(poseB,${LOOKPX+11},r).w,h1b=h0+mod(h1_-h0+3.14159265,6.2831853)-3.14159265;
 bool cut_=cutHere(r)||distance(t0.xy,t1.xy)>4.,trailer=s.z>.01;vec2 at=cut_?t1.xy:mix(t0.xy,t1.xy,poseT);float th=cut_?h1_:mix(h0,h1b,poseT),half_=q.y,front=seat(0.,r).x-.72;
 if(!trailer){half_=(front+s.w)*.5;at=me.xy+rot(vec2(front-half_,0.),me.z);th=me.z;}bool none=!trailer&&(l<.17||w>18.5&&w<19.5);
 float top=mix(2.45,4.,trailer?1.:l),deck=mix(.55,1.12,trailer?1.:l),hw=mix(1.,1.275,l);vec3 p=vec3(aAnc.x*half_,aAnc.y*hw,mix(deck,top,aAnc.z))+aOff.xyz;if(aOff.w>1.5&&aOff.w<4.5&&aOff.w!=3.||aAnc.z<-.5)p.z=aOff.z;
 vec3 g=vec3(at+rot(p.xy,th),p.z),d=g-e,a=vec3(at-e.xy,0.);vN=vec3(rot(aNor.xy,th),aNor.z);vD=d;vL=vec3(p.xy,(p.z-deck)/(top-deck));vC=aOff.w;vSky=skyOf(r);vec4 s1=raw(poseB,${LOOKPX+1},r),s2=raw(poseB,${LOOKPX+2},r);vPlace=vec4(me.xyz,s1.z>3.5&&s1.z<9.5?s2.z:-1e4);vO=vec3(rot(g.xy-me.xy,-me.z),g.z);
 float nav=s1.z,side=raw(poseB,${LOOKPX+9},r).w;vSig=vec4(raw(poseB,${NB*2},r).z,nav>4.5&&nav<5.5?-1.:nav>5.5&&nav<6.5?1.:nav>.5&&nav<3.5?sign(side):0.,mod(aCar.x,8.),half_);gl_Position=project(vec3(rot(d.xy,-me.z),d.z),vec3(rot(a.xy,-me.z),0.),aCar.z);if(none){gl_Position=vec4(2.,2.,2.,1.);vRect=vec4(0.);vTile=vec2(-1.);}}`
const ownFragment=lit+`
varying vec3 vN,vD,vL,vO;flat varying float vC;flat varying vec4 vPlace,vSig;flat varying int vSky;
void main(){KEEP if(idMode>.5)discard;int m=int(vC+.5);Light L=lightOf(vSky);if(m==8){vec2 q=vec2(1.)-smoothstep(vec2(vSig.w-.6,.9),vec2(vSig.w+.5,1.9),abs(vL.xy));gl_FragColor=vec4(0.,0.,0.,.75*q.x*q.y);return;}
 Hit h=hitOf(vN,vD,vO,vPlace,L);float on=step(.2,L.night),far=length(vD);vec3 c;
 if(m==0){float fold=sin(vL.x*26.)*.5+.5,k=floor(vSig.z+.5);vec3 b=k<1.5?vec3(.040,.215,.19):k<3.5?vec3(.62,.63,.62):k<5.5?vec3(.055,.10,.20):vec3(.33,.05,.05);b=mix(b,vec3(.70,.71,.70),smoothstep(.02,.0,abs(vL.z-.20)-.05));b*=.86+.14*mix(fold,.5,smoothstep(15.,45.,far));c=b*(h.amb*h.ao+h.dir)+h.env*(.03+.3*h.fr);}
 else if(m==5){float bar=step(abs(abs(vL.y)-.42),.03)+step(abs(vL.y),.012);c=mix(vec3(.60,.61,.60),vec3(.22),min(bar,1.))*(h.amb*h.ao+h.dir)+h.env*.05;}
 else if(m==6)c=vec3(.75,.62,.05)*(h.amb+h.dir)*1.2+beam(vO,h.n,L)*.3;else if(m==7)c=vec3(.52)*(h.amb+h.dir)+h.env*.05;else if(m==4)c=vec3(.40)*(h.amb*h.ao+h.dir)+h.env*.25*h.ao;else if(m==2)c=vec3(.018)*(h.amb+h.dir)+h.env*.02;
 else if(m==3){c=vec3(.42,.012,.012)*(h.amb*1.3+h.dir)+(vSig.x>.05?vec3(2.4,.10,.05):mix(vec3(.10,0.,0.),vec3(.85,.02,.015),on));if(vSig.y*vL.y>.1&&abs(vL.y)>1.)c=mix(c,vec3(2.8,1.15,.05),blink());}else c=vec3(.05,.052,.055)*(h.amb*h.ao+h.dir)+h.env*(.03+.3*h.fr);
 c=finish(c,far,h.v,2.45,L);gl_FragColor=vec4(eyeMode>.5?c:film(c*open(vSky)),1.);}`
function ownMesh(){
 const A=[],O=[],N=[],ix=[],quad=(a,b,c,d,n,k)=>{const i=A.length/3;for(const q of [a,b,c,d]){A.push(q[0],q[1],q[2]);O.push(q[3]??0,q[4]??0,q[5]??0,k);N.push(...n)}ix.push(i,i+1,i+2,i,i+2,i+3)}
 // a long side is cut into pieces, so that the panorama can bend it
 const strip=(y,z0,z1,o0,o1,n,k,pieces=24,x0=1,x1=-1)=>{for(let i=0;i<pieces;i++){const a=x0+(x1-x0)*i/pieces,b=x0+(x1-x0)*(i+1)/pieces;quad([a,y,z0,0,0,o0],[b,y,z0,0,0,o0],[b,y,z1,0,0,o1],[a,y,z1,0,0,o1],n,k)}}
 for(const s of [1,-1]){strip(s,0,1,.06,-.05,[0,s,0],0);strip(s,0,0,-.16,.06,[0,s,0],1);strip(s,1,1,-.05,0,[0,s,0],1);for(let i=0;i<5;i++){const x=.8-.38*i;quad([x+.03,s,0,0,s*.012,-.10],[x-.03,s,0,0,s*.012,-.10],[x-.03,s,0,0,s*.012,-.05],[x+.03,s,0,0,s*.012,-.05],[0,s,0],6)}}
 for(let i=0;i<24;i++){const a=1-2*i/24,b=1-2*(i+1)/24;quad([a,1,1],[b,1,1],[b,-1,1],[a,-1,1],[0,0,1],7);quad([a,1,0,0,0,-.16],[b,1,0,0,0,-.16],[b,-1,0,0,0,-.16],[a,-1,0,0,0,-.16],[0,0,-1],1);quad([a,1,-1,i?0:.8,.9,.015],[b,1,-1,i<23?0:-.8,.9,.015],[b,-1,-1,i<23?0:-.8,-.9,.015],[a,-1,-1,i?0:.8,-.9,.015],[0,0,1],8)}
 quad([-1,1,0],[-1,-1,0],[-1,-1,1],[-1,1,1],[-1,0,0],5);quad([1,1,0],[1,-1,0],[1,-1,1],[1,1,1],[1,0,0],7);for(const s of [1,-1])quad([-1,s,0,-.02,-s*.02,-.14],[-1,s,0,-.02,-s*.42,-.14],[-1,s,0,-.02,-s*.42,-.03],[-1,s,0,-.02,-s*.02,-.03],[-1,0,0],3)
 // wheels: three axles, outside discs and treads
 for(const x of [-.55,-.36,-.17])for(const s of [1,-1]){const R=.5,M=20;for(let i=0;i<M;i++){const a=2*Math.PI*i/M,b=2*Math.PI*(i+1)/M,p=(r,t,dy)=>[x,s,-1,r*Math.cos(t),-s*(.03+dy),R+r*Math.sin(t)];quad(p(.30,a,0),p(.30,b,0),p(R,b,0),p(R,a,0),[0,s,0],2);quad(p(0,a,.10),p(0,b,.10),p(.30,b,.02),p(.30,a,.02),[0,s,0],4);quad(p(R,a,0),p(R,b,0),p(R,b,.38),p(R,a,.38),[Math.cos(a),0,Math.sin(a)],2)}}
 const g=new T.InstancedBufferGeometry();g.setAttribute('aAnc',new T.Float32BufferAttribute(A,3));g.setAttribute('position',g.attributes.aAnc);g.setAttribute('aOff',new T.Float32BufferAttribute(O,4));g.setAttribute('aNor',new T.Float32BufferAttribute(N,3));const solid=[],shade=[];for(let i=0;i<ix.length;i+=3)(O[4*ix[i]+3]===8?shade:solid).push(ix[i],ix[i+1],ix[i+2]);return [g,solid,shade]
}
// ---------------------------------------------------------------- files
export async function loadStreet(base='public/'){
 const L=new T.TextureLoader(),tx=async(n,rep=true,flip=true)=>{const t=await L.loadAsync(base+n);t.colorSpace=T.NoColorSpace;t.flipY=flip;t.wrapS=t.wrapT=rep?T.RepeatWrapping:T.ClampToEdgeWrapping;t.anisotropy=8;t.needsUpdate=true;return t},get=async(n,what)=>{const r=await fetch(base+n);if(!r.ok)throw Error('Cannot load '+what);return r.arrayBuffer()}
 const [buf,men,asphalt,grass,facade,skin,skinA]=await Promise.all([get('look-traffic.bin','the cars of the street'),get('look-people.bin','the people of the street'),tx('asphalt_02.jpg'),tx('grass_path_3.jpg'),tx('facades.png',false),tx('look-people.jpg',false,false),tx('look-people-a.jpg',false,false)])
 const open=b=>{const n=new DataView(b).getUint32(0,true);return [JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),4+n]}
 const [head,o]=open(buf),models={}
 for(const m of head.meshes){const v=m.vertices,at=o+m.at,p=new Int16Array(buf.slice(at,at+6*v)),nn=new Int8Array(buf.slice(at+6*v,at+9*v)),c=new Uint8Array(buf,at+9*v,v),pos=new Float32Array(4*v);for(let i=0;i<v;i++){pos[4*i]=p[3*i]/2048;pos[4*i+1]=p[3*i+1]/2048;pos[4*i+2]=p[3*i+2]/2048;pos[4*i+3]=c[i]/255}let k=10*v;k+=-k&3;models[m.name]={pos,nor:nn,hub:hubs(pos,v),index:new Uint16Array(buf.slice(at+k,at+k+6*m.triangles))}}
 // ambulance: the van with a bar of blue lights
 for(const l of ['-hi','-lo'])models['ambulance'+l]=withBar(models['van'+l])
 // people: corners once, places and normals of every phase in one texture
 const [h2,o2]=open(men);let end=0;for(const m of h2.meshes){const v=m.vertices,at=o2+m.at,uv=new Uint16Array(men.slice(at,at+4*v)),col=new Uint8Array(men.slice(at+4*v,at+8*v)),wh=new Uint8Array(men,at+8*v,v);let k=9*v;k+=-k&3;const hub=new Float32Array(3*v);for(let i=0;i<v;i++)if(wh[i]&&m.hub[wh[i]-1])hub.set(m.hub[wh[i]-1],3*i)
  models[m.name]={people:true,uv,col,hub,index:new Uint16Array(men.slice(at+k,at+k+6*m.triangles)),mesh:[m.first,v,m.phases,m.phases>1?m.cycle:1],kind:m.kind};let e=k+6*m.triangles;e+=-e&3;end=Math.max(end,at+e)}
 const rows=Math.ceil(h2.frames/2048),data=new Int16Array(2048*rows*4);data.set(new Int16Array(men.slice(end,end+8*h2.frames)));const frames=new T.DataTexture(data,2048,rows,T.RGBAIntegerFormat,T.ShortType);frames.internalFormat='RGBA16I';frames.minFilter=frames.magFilter=T.NearestFilter;frames.needsUpdate=true
 // phase in which a waiting person stands: the feet are closest together
 for(const n in models){const m=models[n];if(!m.people)continue;m.stand=-1;if(m.kind!=='walk')continue;const [first,v,phases]=m.mesh;let best=9;for(let p=0;p<phases;p++){let a=9,b=-9;for(let i=0;i<v;i++){const q=4*(first+p*v+i);if(data[q+2]<8192*.12){a=Math.min(a,data[q]/8192);b=Math.max(b,data[q]/8192)}}if(b-a<best){best=b-a;m.stand=p}}}
 return {models,asphalt,grass,facade,skin,skinA,frames}
}
// middle and radius of the wheel each rim corner belongs to, so that rims can turn
function hubs(pos,v){
 const h=new Float32Array(3*v),g=[0,1,2,3].map(()=>[9,-9,9,-9,0]);const at=i=>(pos[4*i]>0?1:0)+(pos[4*i+1]>0?2:0),rim=i=>Math.round(pos[4*i+3]*255)===5
 for(let i=0;i<v;i++)if(rim(i)){const q=g[at(i)],x=pos[4*i],z=pos[4*i+2];q[0]=Math.min(q[0],x);q[1]=Math.max(q[1],x);q[2]=Math.min(q[2],z);q[3]=Math.max(q[3],z);q[4]++}
 for(let i=0;i<v;i++)if(rim(i)){const q=g[at(i)],w=q[1]-q[0],e=q[3]-q[2];if(q[4]>60&&Math.abs(w-e)<.12*Math.max(w,e)&&w<1.2)h.set([(q[0]+q[1])/2,(q[2]+q[3])/2,(q[2]+q[3])/2],3*i)}
 return h
}
function withBar(m){
 const g=new T.BoxGeometry(.34,1.5,.15,1,2,1),n=g.attributes.position.count,v=m.pos.length/4,pos=new Float32Array(4*(v+n)),nor=new Int8Array(3*(v+n)),hub=new Float32Array(3*(v+n)),index=new Uint16Array(m.index.length+g.index.count);pos.set(m.pos);nor.set(m.nor);hub.set(m.hub);index.set(m.index)
 for(let i=0;i<n;i++){pos.set([g.attributes.position.getX(i)+1.55,g.attributes.position.getY(i),g.attributes.position.getZ(i)+2.73,10/255],4*(v+i));for(let k=0;k<3;k++)nor[3*(v+i)+k]=Math.round(g.attributes.normal.array[3*i+k]*127)}for(let i=0;i<g.index.count;i++)index[m.index.length+i]=g.index.array[i]+v;g.dispose()
 return {pos,nor,hub,index}
}
const lampMesh=()=>{const p=[],n=[],ix=[],add=(g,x,y,z)=>{const k=p.length/3,a=g.attributes;for(let i=0;i<a.position.count;i++){p.push(a.position.getX(i)+x,a.position.getY(i)+y,a.position.getZ(i)+z);n.push(a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i))}for(const i of g.index.array)ix.push(i+k);g.dispose()};add(new T.CylinderGeometry(.055,.085,7.2,8,1).rotateX(Math.PI/2),0,0,3.6);add(new T.BoxGeometry(.06,1.6,.06),0,.8,7.18);add(new T.BoxGeometry(.24,.62,.09),0,1.72,7.17);const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(ix);return g}
const people=['bike0','bike1','bike2','bike3','moto0','moto1','moto2','walk0','walk1','walk2','walk3','walk4','walk5']
export class Street{
 constructor(assets,stations,{tile=[1024,96]}={}){
  Object.assign(this,{assets,stations,U:stations.U,n:stations.n});const n=this.n,cols=n>24?4:n>6?2:1,rows=Math.ceil(n/cols);this.tileSize=tile
  // atlas: a panorama for every robot; the picture of the hero (the chosen robot) is larger and has its own mirrors
  const target=(w,h,s=0)=>{const t=new T.WebGLRenderTarget(w,h,{samples:s,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});t.texture.anisotropy=4;return t}
  this.all={target:target(cols*tile[0],rows*tile[1],4),list:[]};this.seam=140*Math.PI/180
  for(let i=0;i<n;i++)this.all.list.push({row:i,seat:0,rect:[(i%cols)/cols,Math.floor(i/cols)/rows,1/cols,1/rows],az:this.seam,range:2*Math.PI,lo:-.36,hi:.62})
  const hero=(row,x,y,w,h,seat,az,range,lo,hi)=>({row,seat,rect:[x,y,w,h],az,range,lo,hi});this.hero={target:target(4096,1024,4),list:[hero(0,0,.375,1,.625,0,this.seam,2*Math.PI,-.36,.62),hero(0,0,0,.20,.375,1,Math.PI+.35,.95,-.30,.30),hero(0,.20,0,.20,.375,2,Math.PI+.60,.95,-.30,.30),hero(0,.40,0,.12,.375,3,Math.PI+.24,.48,-.17,.10),hero(0,.52,0,.17,.375,4,Math.PI+.25,1.55,-1.1,.5),hero(0,.69,0,.17,.375,5,Math.PI+1.12,1.45,-1.1,.5),hero(0,.86,0,.14,.375,6,Math.PI,2*Math.PI,-6,-.2)]}
  for(const a of [this.all,this.hero]){a.data=new Float32Array(4*4*a.list.length);a.tex=new T.DataTexture(a.data,4,a.list.length,T.RGBAFormat,T.FloatType);this.table(a)}
  const U={...this.U,tiles:{value:null},clock:{value:0},eyeMode:{value:0},idMode:{value:0},eyeRow:{value:0},eyeAt:{value:new T.Vector3(...EYE)},asphalt:{value:assets.asphalt},grass:{value:assets.grass},facade:{value:assets.facade},frames:{value:assets.frames},skin:{value:assets.skin},skinA:{value:assets.skinA},pix:{value:.004},inv:{value:new T.Matrix4()}};this.uniforms=U
  this.scene=new T.Scene();const mk=(v,fr,o={})=>new T.ShaderMaterial({uniforms:U,vertexShader:common+projection+v,fragmentShader:common+inside+fr,...o});this.materials=[];const keep=m=>(this.materials.push(m),m)
  // background: one rectangle per tile, or the whole picture of the eye
  const bg=new T.InstancedBufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));bg.setIndex([0,1,2,0,2,3]);this.bgTile=new T.InstancedBufferAttribute(new Float32Array(2*n+8),1);bg.setAttribute('aTile',this.bgTile);bg.instanceCount=n
  const back=keep(mk(`attribute float aTile;flat varying float vRow,vSeat;varying vec4 vE;flat varying vec4 vB;uniform mat4 inv;
void main(){vRow=rowOf(aTile);vSeat=seatOf(aTile);vTile=position.xy*.5+.5;vE=vec4(0.);if(eyeMode>.5){vRect=vec4(0.,0.,1.,1.);vB=vec4(0.);vE=inv*vec4(position.xy,1.,1.);gl_Position=vec4(position.xy,.99999,1.);}else{int t=int(aTile+.5);vRect=texelFetch(tiles,ivec2(0,t),0);vB=texelFetch(tiles,ivec2(1,t),0);gl_Position=vec4((vRect.xy+vTile*vRect.zw)*2.-1.,.9999,1.);}}`,scenery+sceneAt(LOOKPX)+`
flat varying float vRow,vSeat;varying vec4 vE;flat varying vec4 vB;uniform vec3 eyeAt;uniform float pix;uniform mat4 projectionMatrix;
void main(){int r=int(vRow+.5),wx=skyOf(r);Light L=lightOf(wx);vec4 me=val(${LOOKPX},r);vec3 d,at=eyeMode>.5?eyeAt:seat(vSeat,r);float px=pix;
 if(eyeMode>.5){vec3 q=vE.xyz/vE.w;d=normalize(vec3(-q.z,-q.x,q.y));}else{float a=vB.x-vTile.x*vB.y;d=normalize(vec3(cos(a),sin(a),vB.z+vTile.y*vB.w));px=vB.y/(vRect.z*pix);}
 vec3 own=d;d.xy=rot(d.xy,me.z);vec3 o=vec3(me.xy+rot(at.xy,me.z),at.z);Scene s=sceneOf(r);vec4 h=trace(o,d,s,px,L,me.xyz);vec3 c=h.rgb;vec3 p=o+d*max(-o.z/min(d.z,-.0005),0.);vec2 g=p.xy,dx=dFdx(g),dy=dFdy(g);float lim=40.;dx=clamp(dx,-lim,lim);dy=clamp(dy,-lim,lim);
 if(c.x<0.){float e=min(max(length(dx),length(dy)),6.);e=min(e,px*h.w*max(1.,h.w/o.z)*1.2+.002);vec2 u=vec2(px*h.w*max(1.,h.w/o.z),px*h.w);dx=normalize(dx+1e-6)*min(length(dx),u.x*1.5);dy=normalize(dy+1e-6)*min(length(dy),u.x*1.5);c=ground(g,dx,dy,e*.8,s);
  vec3 lg=L.up*.72+L.low*.3+L.sunC*L.sun.z*.82+beam(vec3(rot(g-me.xy,-me.z),0.),vec3(0.,0.,1.),L)+lamps(p,vec3(0.,0.,1.),s.line,town(s),L);
  // wet road: darker, and it mirrors the sky, the more the flatter one looks
  if(L.wet>.1){float pud=smoothstep(.42,.62,fbm(g*.55+s.scene*3.)),fr=pow(1.-min(-d.z,1.),5.);vec3 rf=vec3(d.xy,-d.z);rf.xy+=(vec2(n2(g*6.+clock*3.),n2(g*6.-clock*3.+9.))-.5)*.10*(1.-pud*.6);vec4 m=vec4(sky(normalize(rf),L),1.);if(!town(s)&&abs(d.y)>.03)m.rgb*=mix(1.,.30,smoothstep(.02,.12,abs(d.y))*step(rf.z,.35));else if(town(s))m.rgb*=mix(1.,.55,smoothstep(.02,.15,abs(d.y)));c*=mix(1.,.55,L.wet);c=c*lg*1.12+m.rgb*(.03+.85*fr)*L.wet*mix(.45,1.,pud);}else c=c*lg*1.12;}
 c=finish(c,h.w,d,o.z,L);gl_FragColor=vec4(eyeMode>.5?c:film(c*open(wx)),1.);if(eyeMode>.5){vec3 w=own*h.w+at;vec4 k=projectionMatrix*viewMatrix*vec4(-w.y*${f(K)},w.z*${f(K)},-w.x*${f(K)},1.);gl_FragDepth=h.w>9e3?.99999:clamp(k.z/k.w*.5+.5,0.,.99999);}else gl_FragDepth=clamp(h.w/420.,0.,.9999);if(idMode>.5)gl_FragColor=vec4(signHit>.5?(249.+signHit)/255.:0.,0.,0.,1.);}`,{depthTest:true,depthFunc:T.AlwaysDepth}))
  this.back=new T.Mesh(bg,back);this.back.frustumCulled=false;this.back.renderOrder=-10
  const list=(most,k=4)=>{const a=new T.InstancedBufferAttribute(new Float32Array(k*most),k);a.setUsage(T.DynamicDrawUsage);return a},mesh=(g,m,order=0)=>{const o=new T.Mesh(g,m);o.frustumCulled=false;o.renderOrder=order;return o}
  const sg=new T.InstancedBufferGeometry(),pl=new T.PlaneGeometry(2,2,7,4);sg.setIndex(pl.index);sg.setAttribute('position',pl.attributes.position);this.max=n*CARS;this.shadeList=list(this.max);sg.setAttribute('aCar',this.shadeList)
  this.shade=mesh(sg,keep(mk(shadeVertex,shadeFragment,{transparent:true,depthWrite:false})),-5)
  const hg=new T.InstancedBufferGeometry(),hp=[],hl=[],hi=[];for(let k=0;k<6;k++){hp.push(-1,-1,0,1,-1,0,1,1,0,-1,1,0);hl.push(k,k,k,k);hi.push(...[0,1,2,0,2,3].map(i=>i+4*k))}hg.setAttribute('position',new T.Float32BufferAttribute(hp,3));hg.setAttribute('aLamp',new T.Float32BufferAttribute(hl,1));hg.setIndex(hi);hg.setAttribute('aCar',this.shadeList);this.halo=mesh(hg,keep(mk(haloVertex,haloFragment,{transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})),5)
  const car=keep(mk(carVertex,carFragment,{side:T.DoubleSide})),body=keep(mk(bodyVertex,bodyFragment,{side:T.DoubleSide}));this.cars=[];this.byName=new Map()
  for(const name of [...names,...people])for(const fine of [0,1]){const m=assets.models[name+(fine?'-hi':'-lo')],g=new T.InstancedBufferGeometry(),most=fine?CARS*4:this.max,a=list(most);g.setIndex(new T.BufferAttribute(m.index,1));g.setAttribute('aCar',a);g.setAttribute('aHub',new T.BufferAttribute(m.hub,3))
   if(m.people){g.setAttribute('aUv',new T.BufferAttribute(m.uv,2,true));g.setAttribute('aCol',new T.BufferAttribute(m.col,4));g.setAttribute('position',g.attributes.aHub);const b=new T.InstancedBufferAttribute(new Float32Array(4*most),4);for(let i=0;i<most;i++)b.array.set(m.mesh,4*i);g.setAttribute('aMesh',b)}
   else{g.setAttribute('aPos',new T.BufferAttribute(m.pos,4));g.setAttribute('position',g.attributes.aPos);g.setAttribute('aNor',new T.BufferAttribute(m.nor,3,true))}
   const c={name,fine,o:mesh(g,m.people?body:car),a,g,stand:m.stand??-1};this.cars.push(c);this.byName.set(name+fine,c)}
  // trees and lamps of the town
  const tg=new T.InstancedBufferGeometry(),q=new T.PlaneGeometry(2,2);tg.setIndex(q.index);tg.setAttribute('position',q.attributes.position);this.things=[[tg,treeVertex,treeFragment],[lampMesh(),lampVertex,lampFragment]].map(([g,v,fr])=>{const at=list(n*16+64),who=list(n*16+64,2);g.setAttribute('aAt',at);g.setAttribute('aWho',who);return {g,at,who,o:mesh(g,keep(mk(v,fr,{side:T.DoubleSide})))}})
  const [og,solid,dark]=ownMesh(),oa=this.ownList=list(n+8);og.setAttribute('aCar',oa);const part=ix=>{const g=new T.InstancedBufferGeometry();for(const k in og.attributes)g.setAttribute(k,og.attributes[k]);g.setIndex(ix);return g};this.own=[mesh(part(solid),keep(mk(ownVertex,ownFragment,{side:T.DoubleSide}))),mesh(part(dark),keep(mk(ownVertex,ownFragment,{side:T.DoubleSide,transparent:true,depthWrite:false})),-4)]
  this.scene.add(...this.own,this.back,this.shade,this.halo,...this.cars.map(c=>c.o),...this.things.map(t=>t.o));this.turn=0;this.camera=new T.Camera()
 }
 table(a){a.list.forEach((t,i)=>a.data.set([...t.rect,t.az,t.range,t.lo,t.hi-t.lo,t.row,t.seat,0,0],16*i));a.tex.needsUpdate=true}
 // which road users are drawn: list of [row, tile]. Trees and lamps stand at fixed places of the scene
 fill(tiles,fine){
  const d=this.U.poseB.value.image.data,w=ROWPX*4;let n=0;for(const c of this.cars)c.g.instanceCount=0;const S=this.shadeList.array;for(const t of this.things)t.g.instanceCount=0
  const put=(t,x,y,z,id,row,tile)=>{const j=t.g.instanceCount;if(4*j+3>=t.at.array.length)return;t.at.array.set([x,y,z,id],4*j);t.who.array.set([row,tile],2*j);t.g.instanceCount++}
  for(const [row,tile] of tiles){
   for(let i=0;i<CARS;i++){const o=row*w+(CARPX+2*i)*4,kind=d[o+4];if(!kind)continue;const c=this.byName.get(meshOf(kind,d[o+5])+(fine?1:0)),j=c.g.instanceCount;if(4*j+3<c.a.array.length){c.a.array.set([row,i,tile,c.stand],4*j);c.g.instanceCount++}if(4*n+3<S.length)S.set([row,i,tile,0],4*n++)}
   const L=row*w+LOOKPX*4,nav=d[L+6],line=d[L+10],x0=d[L],sc=d[L+15];if(nav<3.5||nav>9.5)continue;const [trees,lamps]=this.things,ring=nav===9,free=x=>ring?x<line-11||x>line+44:nav>6.5?Math.abs(x-line-2)>7:x<line-9||x>line+17
   // at the deeper crossing of a long vehicle: at least 0.7 m behind the kerb
   const E=nav===5||nav===6?extOf(d[L+44]):0,off=(x,y)=>{if(!E)return true;const left=y>0,far=x>line+6.5+E,R=kerbOf(E,far,left),a=R-(far?x-line-10-E:line+3+E-x),b=R-(left?y-5.25:-1.9-y);return (a>0&&b>0?Math.hypot(a,b):Math.max(a,b))<R-.7}
   for(let k=Math.floor((x0-line-26)/14);k<=Math.floor((x0-line+90)/14);k++){const x=line+k*14;if(free(x)){if(k&1){if(off(x,-4.9))put(lamps,x,nav>6.5&&!ring?-4.6:-4.9,1,0,row,tile)}else if(off(x,6.2))put(lamps,x,6.2,-1,0,row,tile)}const h=Math.abs(Math.sin(sc*7.7+k*12.99)*43758.5)%1;if(h>.25&&free(x+7)&&off(x+7,k&1?6.3:-5.3))put(trees,x+7,k&1?6.3:-5.3,6.4+2.6*h,h,row,tile)}
   if(ring)for(let k=0;k<4;k++){const a=k*1.9+sc,h=(k*.37+.2)%1;put(trees,line+15.9+Math.cos(a)*(k?2.6:0),1.75+Math.sin(a)*(k?2.6:0),6.2+2*h,h,row,tile)}}
  for(const c of this.cars){const on=c.g.instanceCount>0;if(on){c.a.clearUpdateRanges();c.a.addUpdateRange(0,4*c.g.instanceCount);c.a.needsUpdate=true}c.o.visible=on}for(const t of this.things){const on=t.g.instanceCount>0;t.o.visible=on;if(on)t.at.needsUpdate=t.who.needsUpdate=true}
  this.shade.geometry.instanceCount=this.halo.geometry.instanceCount=n;this.shade.visible=this.halo.visible=n>0;this.shadeList.needsUpdate=true;tiles.forEach(([row,tile],i)=>this.ownList.array.set([row,0,tile,0],4*i));this.ownList.needsUpdate=true;for(const o of this.own)o.geometry.instanceCount=tiles.length;return n
 }
 pass(r,atlas,list,fine){
  const U=this.uniforms;U.eyeMode.value=0;U.tiles.value=atlas.tex;U.pix.value=atlas.target.width;const b=this.bgTile.array;list.forEach((t,i)=>b[i]=t);this.bgTile.needsUpdate=true;this.back.geometry.instanceCount=list.length;this.fill(list.map(t=>[atlas.list[t].row,t]),fine);const auto=r.autoClear;r.autoClear=false;r.setRenderTarget(atlas.target);r.clearDepth();r.render(this.scene,this.camera);r.autoClear=auto
 }
 // the panoramas: "part" of them in each picture, those of far robots less often; hero: row of the chosen robot. time: seconds, for blinking lamps and rain
 draw(r,{hero=-1,every=2,time=0}={}){
  this.uniforms.clock.value=time%3600;const n=this.n,list=[];for(let i=0;i<n;i++)if((i+this.turn)%every===0)list.push(i);this.turn++;const m=r.shadowMap.enabled;this.pass(r,this.all,list,false)
  if(hero>=0){if(this.hero.list[0].row!==hero){for(const t of this.hero.list)t.row=hero;this.table(this.hero)}this.pass(r,this.hero,this.hero.list.map((_,i)=>i),true)}r.shadowMap.enabled=m
 }
 // draws the street from the eye of robot "row" into the present target, before the inside of the car. at: place of the eye in the own car
 eye(r,row,camera,at,height){
  const U=this.uniforms;U.eyeMode.value=1;U.eyeRow.value=row;U.eyeAt.value.copy(at);U.pix.value=2*Math.tan(camera.fov*Math.PI/360)/height;U.inv.value.copy(camera.projectionMatrixInverse).premultiply(new T.Matrix4().extractRotation(camera.matrixWorld));U.tiles.value=this.all.tex;this.bgTile.array[0]=0;this.bgTile.needsUpdate=true;this.back.geometry.instanceCount=1;this.fill([[row,0]],true);r.render(this.scene,camera)
 }
 // The same picture with numbers instead of light, for the training data of the detector: 1..16 road user, 250 and 251 sign or traffic light, 0 anything else. In the mirrors: number + 32, 64 or 96
 numbers(on){const U=this.uniforms;U.idMode.value=on?1:0;if(on&&!this.idHero){const t=this.hero.target;this.idHero={target:new T.WebGLRenderTarget(t.width,t.height,{minFilter:T.NearestFilter,magFilter:T.NearestFilter}),list:this.hero.list,tex:this.hero.tex}}return this.idHero}
 dispose(){this.idHero?.target.dispose();for(const a of [this.all,this.hero]){a.target.dispose();a.tex.dispose()}this.scene.traverse(o=>o.geometry?.dispose());this.materials.forEach(m=>m.dispose())}
}
