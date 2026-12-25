// Hall 4: everything of the street that does not move, computed for every pixel: ground and markings, houses, woods, guard rails, signs, traffic lights.
// All measures are those of gym/engine/look_env.h. The light (struct Light) and the noise functions come from look-street.js.
export const scenery=`
uniform sampler2D asphalt,grass,facade;
// nav: 0 follow, 1 left, 2 right, 3 merge, 4 crossing, 5 turn right, 6 turn left, 7 zebra crossing, 8 pass a thing in the way, 9 roundabout, 10 ambulance. rule: 1 give way, 2 priority, 3 red, 4 green, 5 right before left, 6 zebra
struct Scene{float nav,rule,line,end,scene;};
const vec2 RING=vec2(15.9,1.75);
float ln(float d,float w,float e){return 1.-smoothstep(w-e*.5,w+e,abs(d));}
vec3 tex(sampler2D s,vec2 p,vec2 dx,vec2 dy){vec3 c=textureGrad(s,p,dx,dy).rgb;return c*c;}
bool town(Scene s){return s.nav>3.5&&s.nav<9.5;}bool isNav(Scene s,float k){return abs(s.nav-k)<.5;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
// roundabout: every arm turned so that it lies like ours, with its way in below and its way out above
vec2 arm(vec2 q){return abs(q.x)>abs(q.y)?(q.x>0.?-q:q):(q.y>0.?vec2(-q.y,q.x):vec2(q.y,-q.x));}
// the ground at place p; e: size of a pixel on the ground
vec3 ground(vec2 p,vec2 dx,vec2 dy,float e,Scene s){
 vec2 q=p+s.scene*vec2(17.3,0.);vec3 road=tex(asphalt,q*.23,dx*.23,dy*.23)*1.05;road=mix(road,vec3(dot(road,vec3(.33))),.5)*(.82+.30*fbm(q*.35))*vec3(.98,1.,1.04);vec3 lawn=tex(grass,q*.16,dx*.16,dy*.16)*vec3(.50,.88,.40)*(.70+.5*n2(q*.07)+.25*n2(q*.9))*.82,white=vec3(.80)*(.86+.14*n2(q*9.));
 if(!town(s)){
  bool merge=isNav(s,3.)&&s.end>-900.;float y=p.y,lo=-5.25;if(merge)lo=-1.75+3.5*smoothstep(s.end-55.,s.end+5.,p.x);vec3 c=lawn;float shoulder=ln(y-(merge?(lo+5.25)*.5:0.)-.4,merge?(5.25-lo)*.5+2.0:7.6,e);c=mix(c,road*.92,clamp(shoulder,0.,1.));
  float tyre=exp(-pow((abs(mod(y+1.75,3.5)-1.75)-.85)*3.,2.));if(y>lo&&y<5.25)c*=1.-.13*tyre;c=mix(c,white,ln(y-lo-.05,.10,e)+ln(y-5.15,.10,e));float dash=step(mod(q.x,18.),6.);c=mix(c,white,(ln(y-1.75,.075,e)+(merge?0.:ln(y+1.75,.075,e)))*mix(dash,.33,smoothstep(1.5,9.,e)));
  if(merge){float a=mod(p.x-s.end+140.,24.)-12.;vec2 w=vec2(a,y);float ar=0.;if(p.x<s.end-20.&&p.x>s.end-150.){ar=max(ln(w.y+w.x*.0,.07,e)*step(abs(w.x),2.2),step(w.x,2.4)*step(.9,w.x)*(1.-smoothstep(0.,.04+e,abs(w.y-(2.4-w.x)*.45)-.09)));}c=mix(c,white,ar);}
  return c;}
 float x=p.x-s.line;vec3 walk=vec3(.40,.395,.385)*(.85+.2*fbm(q*1.7));vec2 sl=abs(fract(p/vec2(.6,.3))-.5);walk*=1.-.16*step(.46,max(sl.x,sl.y))*smoothstep(.25,.0,e);
 // roundabout
 if(isNav(s,9.)){vec2 c0=vec2(x,p.y)-RING;float r=length(c0);vec2 a=arm(c0);float d=smin(r-14.3,min(abs(c0.x),abs(c0.y))-3.5,7.);vec3 c=d<0.?road:d<2.6?walk:lawn;if(d>2.6&&max(abs(c0.x),abs(c0.y))>25.)c=walk;
  if(r<8.7)c=r<7.7?lawn*(.8+.5*n2(c0*.8)):mix(vec3(.30,.27,.25),vec3(.36,.33,.31),step(.5,fract(atan(c0.y,c0.x)*30.)))*(.8+.3*n2(c0*6.));c=mix(c,vec3(.52),ln(d,.07,e)+ln(r-8.7,.08,e)+ln(r-7.7,.05,e)*.6);
  float wide=.85*clamp((24.-r)/8.,0.,1.);if(r>15.6&&r<24.&&abs(a.y)<wide)c=mix(vec3(.45,.44,.43),white,ln(abs(a.y)-wide+.08,.08,e));if(r>24.)c=mix(c,white,ln(a.y,.06,e)*mix(step(mod(r,9.),3.),.33,smoothstep(1.,6.,e)));
  if(d<-.1&&a.y<-wide-.1&&abs(r-15.2)<.28+e*.3)c=mix(c,white,step(mod(a.y+3.5,.95),.58));if(d<-.05&&d>-.2&&r>15.)c=mix(c,white*.9,.8);return c;}
 bool park=s.nav>6.5;
 if(park){
  // zebra crossing or a street with a thing in the way: a strip for parked cars on the right, no side road
  bool bay=isNav(s,7.)&&x>-3.6&&x<8.;vec3 c=walk;if(p.y>(bay?-1.95:-4.1)&&p.y<5.25)c=road;float k=min(abs(p.y-5.32),abs(p.y-(bay?-2.:-4.16)));c=mix(c,vec3(.52),ln(k,.07,e));if(isNav(s,7.)&&p.y<-1.95&&p.y>-4.16)c=mix(c,vec3(.52),ln(x+3.6,.07,e)+ln(x-8.,.07,e));
  if(!bay)c=mix(c,white*.9,ln(p.y+1.98,.05,e)*step(mod(q.x,2.),1.)+ln(mod(x+9.9,6.6)-3.3,.05,e)*step(p.y,-2.)*step(-4.1,p.y)*.8);
  if(isNav(s,7.)&&x>.6&&x<4.&&p.y>-1.95&&p.y<5.25)c=mix(c,white*1.05,ln(mod(p.y+.25,1.)-.5,.25,e));else c=mix(c,white,ln(p.y-1.75,.06,e)*(isNav(s,7.)&&x>-12.&&x<14.?1.:mix(step(mod(q.x,9.),3.),.33,smoothstep(1.,6.,e))));
  return c;}
 float side=step(3.,x)*step(x,10.),own=step(-1.9,p.y)*step(p.y,5.25);vec3 c=walk;float cycle=step(-3.45,p.y)*step(p.y,-2.05);
 if(cycle>.5)c=mix(vec3(.36,.13,.10)*(.85+.25*n2(q*3.)),c,.12);if(own>.5||side>.5)c=road;
 // rounded corners of the crossing
 if(x>-3.&&x<16.&&own<.5&&side<.5){vec2 k=vec2(x<3.?3.-x:x-10.,p.y>0.?p.y-5.25:-1.9-p.y);if(k.x>0.&&k.y>0.&&k.x<3.&&k.y<3.&&length(vec2(3.)-k)>3.)c=cycle>.5?c:road;}
 if(own<.5&&side<.5&&cycle<.5){float k=min(abs(p.y-5.32),abs(p.y+1.95));c=mix(c,vec3(.52),ln(k,.07,e)*step(x,1.5)+ln(k,.07,e)*step(11.5,x));}
 if(x<0.||x>13.){if(own>.5){c=mix(c,white,ln(p.y-1.75,.06,e)*mix(step(mod(q.x,9.),3.),.33,smoothstep(1.,6.,e)));if(cycle<.5)c=mix(c,white*.9,ln(p.y+1.85,.05,e));}}
 if(side>.5&&(p.y>8.||p.y<-7.4))c=mix(c,white,ln(x-6.5,.06,e)*mix(step(mod(p.y,9.),3.),.33,smoothstep(1.,6.,e)));
 // where people and cyclists cross the side road
 if(side>.5&&(isNav(s,5.)||isNav(s,6.))){float y0=isNav(s,5.)?-5.9:6.6;c=mix(c,white,(ln(p.y-y0-1.,.07,e)+ln(p.y-y0+1.,.07,e))*step(mod(x,.9),.55));if(isNav(s,5.)){c=mix(c,vec3(.36,.13,.10),.8*step(-3.45,p.y)*step(p.y,-2.05));c=mix(c,white,(ln(p.y+3.5,.06,e)+ln(p.y+2.,.06,e))*step(mod(x,.9),.55));}}
 if(p.y>-1.75&&p.y<1.6){if(s.rule>.5&&s.rule<1.5)c=mix(c,white,step(abs(x-.25),.25+e*.3)*step(mod(p.y+1.75,.95),.58));if(s.rule>2.5&&s.rule<4.5)c=mix(c,white,ln(x-.2,.24,e));}
 if(isNav(s,4.)&&(s.rule>2.5&&s.rule<4.5||s.rule>1.5&&s.rule<2.5)){if(p.y>5.4&&p.y<5.9&&x>3.&&x<6.4)c=mix(c,white,s.rule>2.5?1.:step(mod(x,.95),.58));if(p.y<-3.6&&p.y>-4.1&&x>6.6&&x<10.)c=mix(c,white,s.rule>2.5?1.:step(mod(x,.95),.58));}
 return c;}
// a wall of leaves: height above the ground z, u along the wall
float crown(float u,float seed){float k=floor(u/4.6),x=fract(u/4.6)-.5;return 5.2+4.2*n2(vec2(u*.05,seed))+(.6+3.8*h1(k*3.1+1.))*sqrt(max(0.,1.-3.4*x*x))+2.2*n2(vec2(u*.55,seed+5.))+1.1*n2(vec2(u*1.9,seed))+.5*n2(vec2(u*6.,seed));}
vec3 leaves(vec2 q,float z,float top,float e){
 // single trees: each has its own place, tone and round shadow, dark gaps and trunks between them below
 float w=4.6,k=floor(q.x/w),b=fract(q.x/w)-.5,u=b+.30*(n2(vec2(q.y*.6,k))-.5)*smoothstep(2.,5.,z),id=h1(k*3.1+1.),round_=1.-4.*u*u,n=fbm(q*1.6),m=fbm(q*6.3+3.);float v=z/top;vec3 dark=vec3(.012,.024,.008),light=mix(vec3(.050,.085,.020),vec3(.095,.115,.022),id);
 float l=clamp(.62*round_*smoothstep(.05,.9,v)+.75*(n-.45)+.55*(m-.5),0.,1.);vec3 c=mix(dark,light,l);float low=1.-smoothstep(.10,.30,v+.12*(n-.5));c=mix(c,vec3(.010,.013,.007),low*.85);c=mix(c,vec3(.055,.045,.035),low*step(abs(b-.3*(id-.5)-.004*z*(id-.5)),.035+e*.05));return c*1.25;}
// the i-th block of houses: x0, x1, y0, y1. Same corners as house() in look_env.h
vec4 block(int i,Scene s){float L=s.line;if(isNav(s,9.)){if(i<4){bool fr=i<2,le=(i&1)==0;return vec4(fr?-1e3:L+40.8,fr?L-9.:1e3,le?7.5:-1e3,le?1e3:-6.5);}bool up=i<6,a=(i&1)==0;return vec4(a?L-9.:L+22.4,a?L+9.4:L+40.8,up?27.:-1e3,up?1e3:-23.5);}
 if(s.nav>6.5)return vec4(-1e3,1e3,i==0?7.5:-1e3,i==0?1e3:-6.5);bool fr=i<2,le=(i&1)==0;return vec4(fr?-1e3:L+11.5,fr?L-3.6:1e3,le?7.5:-1e3,le?1e3:-6.5);}
// light on a wall with this normal
vec3 onWall(vec3 n,Light L){return L.up*.75+L.low*.5+L.sunC*max(dot(n,L.sun),0.);}
// ray through the scene. o: place of the eye (street), d: direction, me: place and heading of the own car. Gives colour and distance
// signHit: 1 traffic light over the road or sign, 2 traffic light beside the road
float signHit=0.;
vec4 trace(vec3 o,vec3 d,Scene s,float pix,Light L,vec3 me){
 float far=1e4,t=far;vec3 c=sky(d,L);int hit=0;float tg=d.z<-.0005?-o.z/d.z:far;
 if(town(s)){
  int nb=isNav(s,9.)?8:s.nav>6.5?2:4;for(int i=0;i<nb;i++){vec4 B=block(i,s);vec2 a=(B.xz-o.xy)/d.xy,b=(B.yw-o.xy)/d.xy,mn=min(a,b),mx=max(a,b);float n=max(mn.x,mn.y),m=min(mx.x,mx.y);if(n<m&&n>0.&&n<t&&n<tg){vec3 p=o+d*n;bool alongX=mn.y>mn.x;vec3 nor=alongX?vec3(0.,-sign(d.y),0.):vec3(-sign(d.x),0.,0.);
   float u=alongX?abs(p.x-(B.y<900.?B.y+2.1:B.x>-900.?B.x:s.line+3.)):abs(p.y-(B.w>900.?B.z:B.w));float w=13.2,k=floor(u/w),id=h1(k+float(i)*7.+(alongX?0.:31.)+s.scene*3.),H=12.6+floor(h1(id*91.)*3.)*0.9;if(p.z<H){t=n;float fu=fract(u/w),fv=clamp(p.z/H,0.,1.);if(alongX==((B.y<900.)==(B.w>900.)))fu=1.-fu;int q=int(id*4.);vec2 cell=vec2(q%2,q/2)*.5;float e=pix*n;vec2 uv=cell+vec2(.004+fu*.492,.004+fv*.492);vec3 fc=textureLod(facade,uv,clamp(log2(e/w*1254.*.5+.001),0.,6.)).rgb;fc*=fc;
     vec3 lg=onWall(nor,L)*1.15+lamps(p,nor,s.line,true,L)*.55+beam(vec3(rot(p.xy-me.xy,-me.z),p.z),vec3(rot(nor.xy,-me.z),0.),L);c=fc*lg*(1.05+.25*fv)*mix(.75,1.,smoothstep(0.,1.6,p.z));
     // evening: the shops keep the light they have in the photograph; above them some rooms are lit behind dark grey glass (not behind coloured awnings)
     if(L.night>.3){float mx=max(fc.r,max(fc.g,fc.b)),mn=min(fc.r,min(fc.g,fc.b)),warm=smoothstep(.02,.25,fc.r-fc.b)*smoothstep(.10,.45,mx);if(p.z<4.1)c+=fc*warm*vec3(1.,.80,.52)*.75*L.night;else{float glass=(1.-smoothstep(.015,.07,mx))*(1.-smoothstep(.25,.5,(mx-mn)/(mx+.004)));vec2 room=floor(vec2(u/2.2,p.z/3.1));float on=step(.70,h2(room+id*37.));c+=glass*on*mix(vec3(.95,.60,.28),vec3(.70,.78,.85),step(.8,h2(room+3.)))*(.55+.45*n2(p.xz*3.+p.yz*2.))*.11*L.night;}}hit=2;}}}
  if(tg<t){t=tg;hit=1;}
  // the hedge on the island of the roundabout
  if(isNav(s,9.)){vec2 q=o.xy-vec2(s.line,0.)-RING;float A=dot(d.xy,d.xy),b=dot(q,d.xy),C=dot(q,q)-25.,D=b*b-A*C;if(D>0.){float n=(-b-sqrt(D))/A;if(n>0.&&n<t){vec3 p=o+d*n;float an=atan(p.y-RING.y,p.x-s.line-RING.x)*5.,top=1.1+.35*n2(vec2(an*1.7,s.scene));if(p.z<top&&p.z>0.){vec2 z=vec2(an,p.z);c=mix(vec3(.012,.024,.008),vec3(.075,.115,.028),clamp(fbm(z*5.)+.5*(p.z/top)-.25,0.,1.))*onWall(normalize(vec3(p.xy-vec2(s.line,0.)-RING,2.)),L)*1.5+lamps(p,vec3(-d.xy,.3),s.line,true,L)*.04;t=n;hit=2;}}}}
 }else{
  float yr=-17.,yl=30.;for(int i=0;i<2;i++){float Y=i==0?yr:yl;float n=(Y-o.y)/d.y;if(n>0.&&n<t&&n<tg){vec3 p=o+d*n;float u=p.x+s.scene*31.,top=crown(u,float(i)*9.+s.scene);if(p.z<top){t=n;c=leaves(vec2(u,p.z),p.z,top,pix*n)*onWall(vec3(0.,i==0?.7:-.7,.7),L)*1.05+beam(vec3(rot(p.xy-me.xy,-me.z),p.z),vec3(rot(vec2(-.5,i==0?.8:-.8),-me.z),0.),L)*.03;hit=2;}}}
  if(tg<t){t=tg;hit=1;}
  // guard rails on both sides
  for(int i=0;i<2;i++){float Y=i==0?-9.2:8.0;if(isNav(s,3.)&&i==0)Y=-6.4;float n=(Y-o.y)/d.y;if(n>0.&&n<t){vec3 p=o+d*n;float e=pix*n;float rail=smoothstep(e,0.,abs(p.z-.62)-.155);float post=step(abs(mod(p.x+s.scene*3.,4.)-2.),.06+e*.4)*step(p.z,.75)*step(0.,p.z);vec3 lg=onWall(vec3(0.,i==0?1.:-1.,0.),L)+beam(vec3(rot(p.xy-me.xy,-me.z),p.z),vec3(rot(vec2(-.6,i==0?.8:-.8),-me.z),0.),L);
   float refl=ln(mod(p.x+s.scene*3.,24.)-12.,.05,e)*step(abs(p.z-.95),.06)*L.night;if(rail>.5){float w=cos((p.z-.62)*22.);c=mix(vec3(.16,.17,.18),vec3(.40,.42,.44),.5+.5*w)*lg;t=n;hit=2;}else if(post>.5&&e<.5){c=vec3(.30)*lg;t=n;hit=2;}else if(refl>.3&&n<120.){c=vec3(1.,.95,.85)*refl*exp(-n*.02);t=n;hit=2;}}}
 }
 if(hit==1)c=vec3(-1.);                                            // the ground gets its colour outside, because it needs the size of a pixel
 // sign or traffic light
 bool zeb=s.rule>5.5;if(town(s)&&(s.rule>.5&&s.rule<4.5||zeb)){bool light=s.rule>2.5&&!zeb;vec3 lg=onWall(vec3(-1.,0.,0.),L)*1.1+vec3(.10)+beam(vec3(8.,0.,.6),vec3(-1.,0.,0.),L)*.14;for(int k=0;k<(light?2:1);k++){float X=light&&k==0?s.line+11.:s.line+(zeb?-.4:.5);vec2 at=light?(k==0?vec2(0.,4.7):vec2(-3.5,2.6)):vec2(-3.4,2.3);float n=(X-o.x)/d.x;if(d.x>.02&&n>0.&&n<t){vec3 p=o+d*n;vec2 q=p.yz-at;float e=pix*n,a=0.;vec3 col=vec3(.03);
   if(light){a=step(abs(q.x),.17+e*.3)*step(abs(q.y),.48+e*.3);for(int j=0;j<3;j++){float r=length(q-vec2(0.,.30-.30*float(j)))-.115;bool on=s.rule<3.5?j==0:j==2;vec3 l=j==0?vec3(1.,.06,.03):j==1?vec3(1.,.6,.05):vec3(.05,1.,.45);col=mix(col,l*(on?2.6:.10),1.-smoothstep(0.,e+.004,r));if(on)c=mix(c,l*1.6,(.30+.25*L.night)*exp(-max(r,0.)*(5.-2.*L.night))*step(0.,r)*(1.-a));}}
   else if(zeb){vec2 v=abs(q);a=1.-smoothstep(0.,e,max(v.x,v.y)-.30);float tri=max(v.x*.866+q.y*.5-.10,-q.y-.18);col=mix(vec3(.02,.13,.50),vec3(.88),1.-smoothstep(0.,e+.003,tri));float man=length(q-vec2(0.,.045))-.028;man=min(man,max(abs(q.x)-.022,abs(q.y+.045)-.065));for(int j=0;j<4;j++)man=min(man,max(abs(q.x-.06*float(j)+.09)-.018,abs(q.y+.15)-.018));col=mix(col,vec3(.02),(1.-smoothstep(0.,e+.002,man))*step(tri,0.));col*=lg;}
   else if(s.rule<1.5){vec2 v=vec2(abs(q.x),q.y);float r=max(v.x*.866+(-v.y)*.5,v.y)-.24;a=1.-smoothstep(0.,e,r);col=mix(vec3(.85,.86,.86),vec3(.75,.02,.02),smoothstep(-.085,-.085+e+.004,r));
    if(isNav(s,9.)){vec2 g=q+vec2(0.,.62);float z=length(g)-.22;if(z<e){a=max(a,1.-smoothstep(0.,e,z));float w=length(g)-.115,an=mod(atan(g.y,g.x)*.4774648+.1,1.);col=mix(vec3(.02,.13,.50),vec3(.88),(1.-smoothstep(0.,e+.004,abs(w)-.022))*step(an,.72)+(1.-smoothstep(0.,e+.004,abs(w)-.05*(.95-an)/.22))*step(.72,an)*step(an,.95));}}col*=lg;}
   else{float r=(abs(q.x)+abs(q.y))*.7071-.25;a=1.-smoothstep(0.,e,r);col=mix(vec3(.95,.62,.02),vec3(.88),smoothstep(-.07,-.07+e+.004,r))*lg;}
   float pole=light&&k==0?step(abs(p.z-5.35),.05+e*.3)*step(p.y,.1)*step(-4.3,p.y)+step(abs(p.y+4.3),.07+e*.3)*step(p.z,5.4)+step(abs(p.y),.03)*step(p.z,5.35)*step(5.1,p.z):step(abs(q.x),.035+e*.3)*step(p.z,at.y);if(pole>.5&&p.z>0.){c=vec3(.33,.34,.35)*lg;t=n;}if(a>.5&&p.z>0.){c=col;t=n;signHit=float(light?k+1:1);}else if(a>0.)c=mix(c.x<0.?vec3(.3)*lg:c,col,a);}}}
 return vec4(c,t);}
`
export const sceneOf=at=>`Scene sceneOf(int r){vec4 a=raw(poseB,${at+1},r),b=raw(poseB,${at+2},r),c=raw(poseB,${at+3},r);return Scene(a.z,a.w,b.z,b.w,c.w);}`
