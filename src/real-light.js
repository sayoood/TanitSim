// Light and weather of a filmed street, pixel by pixel. The street is drawn as filmed, sharp; next to it the page keeps for every pixel the distance, the turn of the
// surface, how much sky it sees and the colour rule of its place. One pass then changes the light of that picture, so nothing moves and nothing blurs:
//  - painted looks (evening, night, rain ...): a rule of 12 numbers per half metre of street (real/lookfield.py)
//  - a sun anywhere: the film was made under a closed cloud. Divide by the light of the cloud, multiply by sun and clear sky; shadows come from the measured surface (real/light.py)
//  - lamps, wet road, mist
import * as T from 'three'
import {readShell} from './real-solid.js'
import {MEET} from './real-detail.js'
const {sin,cos,PI,max,min,exp,sqrt,hypot,abs,ceil,round}=Math
// ---- the air: one collision along the ray, later ones as an even part (same numbers as real/lightlib.py)
const Re=6360e3,Ra=6420e3,BR=[5.8e-6,13.5e-6,33.1e-6],BM=21e-6*.55,BO=[.65e-6,1.88e-6,.085e-6]
const reach=(p,q)=>{const b=p[0]*q[0]+p[1]*q[1]+p[2]*q[2];return -b+sqrt(max(b*b-(p[0]**2+p[1]**2+p[2]**2)+Ra*Ra,0))}
const thick=(p,q,n)=>{const l=reach(p,q),o=[0,0,0];for(let i=0;i<n;i++){const s=l*(i+.5)/n,h=max(hypot(p[0]+q[0]*s,p[1]+q[1]*s,p[2]+q[2]*s)-Re,0),r=exp(-h/8000),m=exp(-h/1200)*BM*1.1,z=max(0,1-abs(h-25e3)/15e3);for(let k=0;k<3;k++)o[k]+=(r*BR[k]+m+z*BO[k])*l/n}return o}
/** Light of the sun after the air (red, green, blue) for a direction with y up. */
export const sunlight=d=>thick([0,Re+400,0],d,64).map(v=>exp(-v))
/** Light of the clear sky from one direction; an even sky of 1 would give 1 on a level place. */
export function skylight(d,sun,direct=sunlight(sun),steps=40,inner=10){
 const p0=[0,Re+400,0],L=reach(p0,d),mu=d[0]*sun[0]+d[1]*sun[1]+d[2]*sun[2],pr=3/(16*PI)*(1+mu*mu),g=.76,pm=3/(8*PI)*(1-g*g)*(1+mu*mu)/((2+g*g)*(1+g*g-2*g*mu)**1.5),od=[0,0,0],S=[0,0,0],even=[0,0,0];let last=0
 for(let i=0;i<steps;i++){const t=((i+1)/steps)**2,tm=(last+t)/2,ds=L*(t-last);last=t;const p=[p0[0]+d[0]*L*tm,p0[1]+d[1]*L*tm,p0[2]+d[2]*L*tm],h=max(hypot(...p)-Re,0),r=exp(-h/8000),m=exp(-h/1200),z=max(0,1-abs(h-25e3)/15e3),q=thick(p,sun,inner);for(let k=0;k<3;k++){const c=(r*BR[k]+m*BM*1.1+z*BO[k])*ds;S[k]+=exp(-(od[k]+c/2)-q[k])*(r*BR[k]*pr+m*BM*pm)*ds;even[k]+=exp(-(od[k]+c/2))*(r*BR[k]+m*BM)*ds/(4*PI);od[k]+=c}}
 return S.map((v,k)=>(v+even[k]*(direct[k]*max(sun[1],.02)*.55+.02)*[.8,.95,1.1][k])*PI)
}
/** Everything a camera needs for this sun: its light, the mean light of the sky, white balance and exposure. */
export function shot(sun,exposure=1){
 const light=sunlight(sun),n=220,open=[0,0,0];for(let i=0;i<n;i++){const u=(i+.5)/n,p=2*PI*((i*.61803399)%1),q=skylight([sqrt(u)*cos(p),sqrt(1-u),sqrt(u)*sin(p)],sun,light,20,6);for(let k=0;k<3;k++)open[k]+=q[k]/n}
 const level=light.map((v,k)=>v*max(sun[1],0)+open[k]),m=(level[0]+level[1]+level[2])/3,wb=level.map(v=>(m/v)**.62),e=level.reduce((s,v,k)=>s+v*wb[k],0)/3;return {sun,light,open,wb,e:exposure*1.9/max(e,.03)}
}
const AIR=`const float Re=6360e3,Ra=6420e3;const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6),BO=vec3(.65e-6,1.88e-6,.085e-6);const float BM=${BM};
float reach(vec3 p,vec3 q){float b=dot(p,q),r=length(p);return -b+sqrt(max(b*b-(r-Ra)*(r+Ra),0.));}
vec3 stuff(float h){return exp(-h/8000.)*BR+exp(-h/1200.)*BM*1.1+max(0.,1.-abs(h-25e3)/15e3)*BO;}
vec3 thick(vec3 p,vec3 q){float l=reach(p,q);vec3 o=vec3(0.);for(int i=0;i<10;i++)o+=stuff(max(length(p+q*l*(float(i)+.5)/10.)-Re,0.))*l/10.;return o;}
vec3 air(vec3 d,vec3 sun,vec3 direct){vec3 p0=vec3(0.,Re+400.,0.);float L=reach(p0,d),mu=dot(d,sun),pr=.0596831*(1.+mu*mu),g=.76,pm=.1193662*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)),last=0.;vec3 od=vec3(0.),S=od,E=od;
 for(int i=0;i<40;i++){float t=float(i+1)/40.;t*=t;vec3 p=p0+d*L*(last+t)*.5;float ds=L*(t-last);last=t;float h=max(length(p)-Re,0.);vec3 c=stuff(h)*ds,r=exp(-h/8000.)*BR;float m=exp(-h/1200.)*BM;vec3 a=exp(-(od+c*.5));S+=a*exp(-thick(p,sun))*(r*pr+m*pm)*ds;E+=a*(r+m)*ds/12.5663706;od+=c;}
 return (S+E*(direct*max(sun.y,.02)*.55+.02)*vec3(.8,.95,1.1))*3.14159265;}`
const CAMERA=`vec3 lin(vec3 c){return mix(c/12.92,pow((max(c,0.)+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
// curve of a camera: straight for dark and middle tones, soft towards white; bright colours keep most of their colour
vec3 camera(vec3 x){float m=max(x.r,max(x.g,x.b)),l=max(dot(x,vec3(.2126,.7152,.0722)),1e-6),g=.55*max(m,1e-6)+.45*l,r=g<.35?g:.35+.65*(1.-exp(-(g-.35)/.65));vec3 y=x*r/g;float top=max(y.r,max(y.g,y.b)),over=max(top-1.,0.);return clamp(y+over*.6*(1.-y/max(top,1e-6)),0.,1.);}`
// a phone shows the blue sky brighter than a plain camera would
const SKY='1.4'
const FULL='void main(){gl_Position=vec4(position.xy,0.,1.);}'
export function realLight(renderer,LIGHTS=24,CARS=32){
 const tri=new T.BufferGeometry;tri.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3))
 const flat=new T.OrthographicCamera(-1,1,1,-1,0,1),none=new T.DataTexture(new Uint8Array(4),1,1);none.needsUpdate=true
 // ---- picture of the sky: columns all around, rows from the horizon to the top
 const skyMap=new T.WebGLRenderTarget(768,192,{type:T.HalfFloatType,depthBuffer:false,wrapS:T.RepeatWrapping,minFilter:T.LinearFilter,magFilter:T.LinearFilter}),skyLook=new T.WebGLRenderTarget(1024,512,{type:T.UnsignedByteType,depthBuffer:false,wrapS:T.RepeatWrapping,minFilter:T.LinearFilter})
 const airU={sun:{value:new T.Vector3},direct:{value:new T.Vector3}},airScene=new T.Scene,airQuad=new T.Mesh(tri,new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:airU,depthTest:false,depthWrite:false,vertexShader:FULL,fragmentShader:`precision highp float;uniform vec3 sun,direct;out vec4 o;${AIR}
void main(){vec2 s=gl_FragCoord.xy/vec2(768.,192.);float a=(s.x*2.-1.)*3.14159265,e=s.y*1.57079633;o=vec4(air(vec3(cos(e)*sin(a),sin(e),-cos(e)*cos(a)),sun,direct),1.);}`}));airQuad.frustumCulled=false;airScene.add(airQuad)
 // ---- shadow of the measured street: one picture from the sun, made again only when the sun moves
 let caster=null,shade=null;const shadeScene=new T.Scene,shadeCam=new T.OrthographicCamera,shadeMat=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
 function load(buf){if(caster){shadeScene.remove(caster);caster.geometry.dispose();caster=null}if(!buf)return;const s=readShell(buf),g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(s.pos,3));g.setIndex(new T.BufferAttribute(s.index,1));g.computeBoundingBox();caster=new T.Mesh(g,shadeMat);caster.frustumCulled=false;shadeScene.add(caster);key=''}
 // modelled bodies (real-houses.js) throw their own shadows
 let bodies=null;function more(b){if(bodies)shadeScene.remove(bodies.whole,bodies.leaves);bodies=b;if(b)shadeScene.add(b.whole,b.leaves);key=''}
 const U={film:{value:none},plate:{value:null},rule0:{value:null},rule1:{value:null},rule2:{value:null},rule3:{value:null},turn:{value:null},sees:{value:null},skyA:{value:none},skyB:{value:none},air:{value:skyMap.texture},shade:{value:none},solid:{value:none},mirror:{value:none},cloudy:{value:0},grain:{value:none},rough:{value:0},mild:{value:0},crisp:{value:0},neat:{value:0},snow:{value:0},road:{value:none},field:{value:new T.Vector4(0,0,1,0)},
  toWorld:{value:new T.Matrix4},open:{value:new T.Vector2},clip:{value:new T.Vector2},screen:{value:new T.Vector2},linear:{value:0},gain:{value:new T.Vector3(1,1,1)},lift:{value:new T.Vector3},
  mode:{value:new T.Vector4},dusk:{value:0}/* share of the painted look over the look with a sun, for the time around sunset */,sunTo:{value:new T.Vector3(0,1,0)},sunLight:{value:new T.Vector3},skyLight:{value:new T.Vector3},wb:{value:new T.Vector3(1,1,1)},expose:{value:1},shadeOf:{value:new T.Matrix4},shadeSize:{value:new T.Vector4},
  cars:{value:Array.from({length:CARS},()=>new T.Vector4)},box:{value:Array.from({length:CARS},()=>new T.Vector4)},tall:{value:new Float32Array(CARS)},who:{value:new Int32Array(CARS)},count:{value:0},
  haze:{value:new T.Vector4},wet:{value:0},pond:{value:new T.Vector4(0,1,0,0)}/* the plane that mirrors: direction away from it, and its place */,time:{value:0},lights:{value:Array.from({length:LIGHTS},()=>new T.Vector4)},lightDir:{value:Array.from({length:LIGHTS},()=>new T.Vector4(0,-1,0,-2))},lightHue:{value:Array.from({length:LIGHTS},()=>new T.Vector3)},lightCount:{value:0}}
 const material=new T.ShaderMaterial({name:'real-light',glslVersion:T.GLSL3,uniforms:U,depthTest:true,depthWrite:true,transparent:true,blending:T.NoBlending,toneMapped:false,fog:false,vertexShader:FULL,fragmentShader:`precision highp float;precision highp int;
#define SKY ${SKY}
uniform sampler2D film,plate,rule0,rule1,rule2,rule3,turn,sees,skyA,skyB,air,shade,solid,mirror,road,grain;uniform vec4 field;uniform mat4 toWorld,shadeOf;uniform vec2 open,clip,screen;uniform vec3 gain,lift,sunTo,sunLight,skyLight,wb;uniform vec4 mode,shadeSize,haze,pond;uniform float dusk,linear,expose,wet,time,cloudy,snow,rough,mild,crisp,neat,tall[${CARS}];
uniform vec4 cars[${CARS}],box[${CARS}],lights[${LIGHTS}],lightDir[${LIGHTS}];uniform vec3 lightHue[${LIGHTS}];uniform int who[${CARS}],count,lightCount;out vec4 result;
${CAMERA}
${MEET}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1),vec2(127.1,311.7))))*43758.5453);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
vec2 around(vec3 e){return vec2(atan(e.x,-e.z)/6.2831853+.5,.5+asin(clamp(e.y,-1.,1.))/3.14159265);}
vec3 clearSky(vec3 e){float y=max(e.y,0.);vec3 c=textureLod(air,vec2(atan(e.x,-e.z)/6.2831853+.5,asin(min(y,1.))/1.57079633),0.).rgb;float a=degrees(acos(clamp(dot(e,sunTo),-1.,1.)));c+=(clamp((.45-a)/.2,0.,1.)*60.+.9*exp(-a/1.1)+.22*exp(-a/4.))*sunLight*.6;c*=SKY;
 // small clouds, lit by the same sun and sky (a card has only 16 places for pictures: the mirror of a wet road and the clouds share one)
 if(cloudy>0.&&e.y>.02){vec2 m=textureLod(mirror,around(e),0.).rg;c=mix(c,(sunLight*(.62+.5*pow(max(dot(e,sunTo),0.),6.))*(.35+.65*m.g)+skyLight*.42)*1.15,m.r*cloudy*smoothstep(.02,.07,e.y));}
 return camera(c*wb*expose);}
// way to the sun inside a box on the road (half width, half length, height)
float inside(vec3 o,vec3 d,vec3 b){vec3 k=1./(abs(d)+1e-5)*sign(d+1e-9),a=(vec3(-b.x,.12,-b.y)-o)*k,c=(vec3(b.x,b.z,b.y)-o)*k,n=min(a,c),f=max(a,c);return max(0.,min(f.x,min(f.y,f.z))-max(0.,max(n.x,max(n.y,n.z))));}
// a measured wall is crumpled by some decimetres; under a flat sun it would shade itself, so the look for blockers starts further away from it, and much further where the wall disagrees with itself (a short turn, real/light.py)
// 0: in the shade, 1: the sun gets here. Edges are softer far from what throws the shadow
bool exact=false; // a modelled body: its surface is where it says, only plants need room
float sunny(vec3 X,vec3 N,int id,float ground,float sure){
 vec4 q=shadeOf*vec4(exact?X+N*.09+sunTo*mix(1.5,.10,smoothstep(.6,.9,sure)):X+N*mix(.35+1.1*(1.-smoothstep(.05,.75,dot(N,sunTo))),.10,ground)+sunTo*(id>0?.05:mix(mix(1.8,.85,smoothstep(.66,.95,sure)),.12,ground)),1.);vec3 s=q.xyz/q.w*.5+.5;float turnBy=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),block=0.,n=0.;
 if(s.x<=0.||s.y<=0.||s.x>=1.||s.y>=1.||s.z>=1.)return 1.;
 for(int i=0;i<8;i++){float r=sqrt((float(i)+.5)/8.),a=turnBy+float(i)*2.39996323,z=textureLod(shade,s.xy+vec2(cos(a),sin(a))*r*.7*shadeSize.xy,0.).r;if(z<s.z){block+=s.z-z;n+=1.;}}
 if(n<.5)return 1.;float wide=clamp(.05+block/n*shadeSize.z*.024,mix(.22,.07,ground),.75),v=0.;
 for(int i=0;i<24;i++){float r=sqrt((float(i)+.5)/24.),a=turnBy+float(i)*2.39996323;v+=step(s.z,textureLod(shade,s.xy+vec2(cos(a),sin(a))*r*wide*shadeSize.xy,0.).r);}
 return smoothstep(.04,.96,v/24.);}
// place of the modelled surface in a dot of its picture, and its exact direction there: from the nearer neighbour on both sides, so that edges stay edges
vec3 firm(ivec2 a,vec3 E){vec2 z=vec2(textureSize(solid,0));vec2 u=(vec2(a)+.5)/z;return E+mat3(toWorld)*vec3((u*2.-1.)*open,-1.)*(clip.x/((texelFetch(solid,a,0).r*2.-1.)-clip.y));}
vec3 facing(ivec2 a,vec3 E){vec3 o=firm(a,E),r=firm(a+ivec2(2,0),E)-o,l=o-firm(a-ivec2(2,0),E),u=firm(a+ivec2(0,2),E)-o,b=o-firm(a-ivec2(0,2),E);vec3 n=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(u,u)<dot(b,b)?u:b));return dot(n,o-E)>0.?-n:n;}
void main(){
 vec2 s=gl_FragCoord.xy/screen;vec3 v=mat3(toWorld)*vec3((s*2.-1.)*open,-1.),E=toWorld[3].xyz,e=normalize(v);vec4 D=textureLod(plate,s,0.);vec3 F=textureLod(film,s,0.).rgb;
 // a little sharper, but never beyond the colours next to it
 if(crisp>0.){vec2 o=1./screen;vec3 a=textureLod(film,s+vec2(o.x,0.),0.).rgb,b=textureLod(film,s-vec2(o.x,0.),0.).rgb,g=textureLod(film,s+vec2(0.,o.y),0.).rgb,h=textureLod(film,s-vec2(0.,o.y),0.).rgb;F=clamp(F+crisp*(F-(a+b+g+h)*.25),min(F,min(min(a,b),min(g,h))),max(F,max(max(a,b),max(g,h))));}ivec2 pt=ivec2(s*vec2(textureSize(plate,0)));vec4 D0=texelFetch(plate,pt,0);
 float cov=D.w,d=D0.w>.02?D0.x/D0.w:1e4;int id=D0.y>.5*D0.w?int(D0.z/D0.y*255.+.5):0;
 // the points of a filmed car lie loosely around it: its measured box says how near it can be
 if(id>0)for(int i=0;i<count;i++)if(who[i]==id){vec4 k=cars[i],b=box[i];vec2 o=E.xz-k.xy;vec3 l=vec3(o.x*k.w+o.y*k.z,E.y-b.z,o.x*k.z-o.y*k.w),q=1./(vec3(v.x*k.w+v.z*k.z,v.y,v.x*k.z-v.z*k.w)+1e-6),n=(vec3(-b.x,-.1,-b.y)-l)*q,f=(vec3(b.x,tall[i],b.y)-l)*q,lo=min(n,f),hi=max(n,f);float a=max(lo.x,max(lo.y,lo.z)),z=min(hi.x,min(hi.y,hi.z));if(a>0.&&z>a)d=clamp(d,a,z);}
 gl_FragDepth=d>9e3?1.:clamp((clip.x/max(.02,d*.985-.04)+clip.y)*.5+.5,0.,1.);
 vec3 filmSky=max(textureLod(skyA,around(e),0.).rgb*gain+lift,0.),newSky=mode.y>.5?enc(clearSky(e)):textureLod(skyB,around(e),0.).rgb;if(dusk>0.)newSky=mix(newSky,textureLod(skyB,around(e),0.).rgb,dusk);
 // edges against the sky: a pixel that has the colour of the filmed sky and lies next to it is sky
 float low=cov;for(int i=0;i<12;i++){float a=float(i)*2.39996323,r=i<6?5.:13.;low=min(low,textureLod(plate,s+vec2(cos(a),sin(a))*r*screen.y/1080./screen,0.).w);}
 // round a filmed vehicle its loose points carry more of the filmed sky
 float like=1.-smoothstep(.035,id>0?.30:.17,distance(F,filmSky)),al=cov*(1.-like*smoothstep(.97,id>0?.80:.72,low));
 vec3 c=al>.02?clamp((F-(1.-al)*filmSky)/max(al,.2),0.,1.):F,L=c;if(al<=.02){vec3 k=mix(filmSky,newSky,mode.z);if(haze.w>0.)k=mix(k,haze.rgb,clamp((1.-exp(-haze.w*160.))*exp(-max(e.y,0.)*2.2),0.,1.));result=vec4(linear>.5?lin(k):k,1.);return;}
 vec4 Q=textureLod(turn,s,0.),R=textureLod(sees,s,0.);float w=max(Q.w,.02),len=length(Q.xyz)/w,sure=clamp(len*1.15,0.,1.),sky=R.x/w,cloud=max(R.y/w*1.25,.13),tar=R.z/w;vec3 N=len>.05?normalize(Q.xyz):vec3(0.,1.,0.),X=E+v*d;
 // the points tell only roughly how far a pixel is; the measured surface knows it. A point behind that surface can not be right
 // (a modelled body, real-houses.js, is exact: neither its depth nor what is road has to be guessed)
 float mine=1.-smoothstep(.12,.35,D0.y/max(D0.w,.02)),body=clamp(-D0.z/max(D0.w,.02),0.,1.)*mine,same=0.,d1=1e9;vec3 Y=X;if(id==0&&body<.5&&(mode.y>.5||snow>0.||wet>0.||rough>0.)){float z1=texelFetch(solid,ivec2(s*vec2(textureSize(solid,0))),0).r*2.-1.;d1=clip.x/(z1-clip.y);if(z1<.9999&&(d1<d||d1-d<.4+.08*d)){same=1.;Y=E+v*d1;}}
 exact=body>.5;if(neat>.5&&same>.5&&d1<120.&&abs(d1-d)<.45+.03*d){N=facing(ivec2(s*vec2(textureSize(solid,0))),E);sure=1.;len=1.;exact=true;} // a filmed wall in front of its model: the points say the colour, the model says where it faces
 vec3 G=Y;if(body>.5)tar*=smoothstep(.55,.8,N.y);if(id==0&&body<.5&&(snow>0.||wet>0.||rough>0.)){float g=meet(E,v,d);if(g<1e8){tar=max(tar,max(smoothstep(.84,.92,d/g),smoothstep(.10,.05,abs(d1/g-1.))));if(tar>.4)G=E+v*g;}
  // where the film did not measure the road surface, the road map says what is paved (pavedMap in src/real-world.js); the closing surface lies 8 cm deeper
  // (loose points of the film can float up to 2 m before the road; there the road counts, too)
  if(id==0&&v.y<-.012&&(same>.5||d1<4e2&&d1>d&&d1-d<1.9+.08*d)){vec3 W=E+v*d1;vec2 q=vec2(W.x-field.x,field.y-W.z)/field.z;ivec2 a=ivec2(floor(q));vec2 f=q-vec2(a);vec3 h=mix(mix(texelFetch(road,a,0).xyz,texelFetch(road,a+ivec2(1,0),0).xyz,f.x),mix(texelFetch(road,a+ivec2(0,1),0).xyz,texelFetch(road,a+ivec2(1,1),0).xyz,f.x),f.y);float m=smoothstep(.35,.7,h.z)*smoothstep(.35,.2,abs(W.y+.08-h.x));if(m>tar){tar=m;G=E+v*d1*(1.-.08/max(.2,E.y-W.y));}
   N=normalize(mix(N,vec3(0.,1.,0.),m*.9));len=max(len,m);sky=max(sky,m*.75);}}
 // plain grey tar has no colour of its own: what is left of it comes from the phone
 float grey=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.85*mode.z*min(rough,1.)*clamp(tar,0.,1.)*(1.-smoothstep(.03,.075,grey)));L=c;
 // the rule of this place
 if(mode.x>.5){float w=max(D.w,.02);vec3 a=textureLod(rule0,s,0.).xyz/w,b=textureLod(rule1,s,0.).xyz/w,g=textureLod(rule2,s,0.).xyz/w,o=textureLod(rule3,s,0.).xyz/w;L=clamp(a*c.r+b*c.g+g*c.b+o,0.,1.);}
 vec3 painted=L;if(dusk>0.)L=c;
 if(mode.y>.5){
  float nl=mix(.5,max(dot(N,sunTo),0.),sure),lit=nl>.001?sunny(Y,N*sure,id,tar,sure):0.;
  // between a tree and the house behind it a dot carries a mixture of both distances: a place in the air, where the sun would shine. It gets the darker one of its two neighbours
  if(id==0&&!exact&&lit>.02){float lo=d,hi=d;for(int i=0;i<14;i++){float a=float(i)*2.39996323,r=i<5?6.:i<9?14.:26.;vec4 q=textureLod(plate,s+vec2(cos(a),sin(a))*r*screen.y/1080./screen,0.);if(q.w>.5){float k=q.x/q.w;lo=min(lo,k);hi=max(hi,k);}}
   float gap=hi-lo;if(gap>.5+.07*d&&d-lo>.12*gap&&hi-d>.12*gap)lit=min(lit,min(sunny(E+v*lo,N*sure,id,tar,sure),sunny(E+v*hi,N*sure,id,tar,sure)));}
  if(lit>0.)for(int i=0;i<count;i++){if(who[i]==id&&id>0)continue;vec4 k=cars[i],b=box[i];vec2 o=X.xz-k.xy;if(dot(o,o)>b.w*b.w)continue;vec3 l=vec3(o.x*k.w+o.y*k.z,X.y-b.z,o.x*k.z-o.y*k.w),q=vec3(sunTo.x*k.w+sunTo.z*k.z,sunTo.y,sunTo.x*k.z-sunTo.z*k.w);lit*=1.-smoothstep(.02,.5,max(inside(l,q,vec3(b.xy,tall[i]*.62)),inside(l+vec3(0.,0.,b.y*.08),q,vec3(b.x*.86,b.y*.6,tall[i]))));}
  float back=max(cloud-.95*sky,0.)/.95;vec3 light=sunLight*(nl*lit)+skyLight*sky+back*(sunLight*(.5+.2*sunTo.y)+skyLight);L=enc(camera(lin(L)*light*wb*(expose*.95*mode.w)/cloud));}
 if(dusk>0.)L=mix(L,painted,dusk);
 // lamps: on the filmed colour, so that a white line shines and tar stays dark
 if(lightCount>0){vec3 sum=vec3(0.);for(int i=0;i<lightCount;i++){vec3 o=lights[i].xyz-X;float d2=dot(o,o);if(d2>lights[i].w*lights[i].w)continue;vec3 l=o*inversesqrt(d2);float cone=lightDir[i].w<-1.?1.:smoothstep(lightDir[i].w,mix(lightDir[i].w,1.,.9),dot(-l,lightDir[i].xyz)),n2=mix(.45,max(dot(N,l),0.)+.06,sure),fade=1.-d2/(lights[i].w*lights[i].w);sum+=lightHue[i]*((lightDir[i].w>.5?cone*cone*9./(1.+l.y*l.y*494.)*2.2/(d2+30.)*mix(.35,1.,smoothstep(.006,-.016,-l.y)):cone/(d2+1.5))*n2*fade*fade);}vec3 back=lin(c)/cloud;back*=min(1.,mix(.14,.85,smoothstep(.5,.8,len))/max(max(back.r,back.g),max(back.b,.01)));L=enc(1.-exp(-(lin(L)+back*sum*1.15)*1.02));} // no surface sends back more light than fresh snow, and twigs and leaves (a short turn) much less
 // stones and tar of the road: the film of a moving car never shows them sharp. Fixed to the measured road (real/asphalt.py)
 vec2 stone=vec2(0.);if(rough>0.&&tar>.4&&id==0){
  float t=(G.y-E.y)/min(v.y,-1e-4);vec3 vx=mat3(toWorld)*vec3(2.*open.x/screen.x,0.,0.),vy=mat3(toWorld)*vec3(0.,2.*open.y/screen.y,0.);vec2 px=(vx.xz-v.xz*vx.y/min(v.y,-1e-4))*t,py=(vy.xz-v.xz*vy.y/min(v.y,-1e-4))*t;
  // two turned layers, mixed by a slow pattern, so that nothing repeats
  const mat2 turned=mat2(.819,.574,-.574,.819);float a=smoothstep(.3,.7,noise(G.xz*.6)),k=1./sqrt(a*a+(1.-a)*(1.-a));vec2 p=G.xz/2.048,q=turned*G.xz/2.048+.37,gx=px*(1.+mild)/2.048,gy=py*(1.+mild)/2.048;vec2 s0=textureGrad(grain,p,gx,gy).rg,s1=textureGrad(grain,q,turned*gx,turned*gy).rg; // mild: a lens never draws a stone on one pixel alone
  stone=vec2(((s0.r-.502)*(1.-a)+(s1.r-.502)*a)*k*2.,mix(s0.g,s1.g,a));stone.r*=1.-.65*smoothstep(.40,.58,max(c.r,max(c.g,c.b))); // paint and kerb stones hide the stones of the tar
  float plain=1.-smoothstep(.10,.24,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));L*=max(0.,1.+rough*plain*smoothstep(.4,.8,tar)*stone.r);
  float violet=max(0.,min(L.r,L.b)-L.g);L-=vec3(.9,0.,.9)*violet*smoothstep(.4,.8,tar);} // the points and the ground picture have a slight violet touch that the film does not have
 // grass and fallen leaves of the clean ground: blades and tufts, by the same picture at two larger scales
 else if(rough>0.&&body>.5&&id==0&&tar<.4&&N.y>.7&&v.y<0.){
  float t=(G.y-E.y)/min(v.y,-1e-4);vec3 vx=mat3(toWorld)*vec3(2.*open.x/screen.x,0.,0.),vy=mat3(toWorld)*vec3(0.,2.*open.y/screen.y,0.);vec2 px=(vx.xz-v.xz*vx.y/min(v.y,-1e-4))*t,py=(vy.xz-v.xz*vy.y/min(v.y,-1e-4))*t;
  const mat2 turned=mat2(.819,.574,-.574,.819);float s0=textureGrad(grain,G.xz/3.1,px/3.1,py/3.1).r-.502,s1=textureGrad(grain,turned*G.xz/9.7+.37,turned*px/9.7,turned*py/9.7).r-.502,green=smoothstep(.03,.08,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)))*step(c.b,max(c.r,c.g))*smoothstep(.4,.2,tar);
  // a red cycle path is painted tar: red with as much green as blue, unlike leaves and dry grass
  float red=smoothstep(.07,.14,c.r-c.g)*(1.-smoothstep(.25,.5,(c.g-c.b)/max(c.r-c.g,.02)));green*=1.-red;if(red>0.)L*=max(0.,1.+rough*red*2.*(textureGrad(grain,G.xz/2.048,px/2.048,py/2.048).r-.502));
  L*=clamp(1.+rough*green*(2.8*s0+2.5*s1),.25,2.2);}
 // fresh snow on all that looks up to an open sky; on the road the wheels take half of it away
 if(snow>0.){const vec3 lw=vec3(.3,.59,.11);float was=dot(c,lw),most=was*1.25+.05,have=dot(L,lw);if(have>most)L=mix(L,mix(L*most/have,c*most/max(was,.03),.5),snow); // the rule of a snowy place must not brighten tyres, windows and walls
  float own=step(1.5,-D0.z/max(D0.w,.02))*step(.5,mine),lies=clamp(-D0.z/max(D0.w,.02)-2.,0.,1.); // the clean street says itself how much snow lies (real-street.js): wheels, slush, kerb
  L*=mix(1.,.66,snow*own*tar*(1.-lies));
  float g=noise(G.xz*.9)*.5+noise(G.xz*3.7)*.3+noise(G.xz*13.)*.2,up=smoothstep(.30,.72,N.y*min(1.,len*1.2)+(g-.5)*.35),free=smoothstep(.22,.55,sky),m=snow*mix(up*free,smoothstep(.10,.35,sky)*lies,own)*mix(.93,.30+.55*smoothstep(.35,.62,g),step(.5,tar)*(1.-own));vec3 white=enc(vec3(.74,.775,.82)*pow(clamp(cloud,.2,1.1),.8)*(.93+.14*noise(G.xz*21.)));L=mix(L,white*mix(1.,clamp(.72+.45*dot(c,vec3(.333)),0.,1.),.35),m);}
 // wet road: darker, and a mirror at flat angles; water stands where the road is low
 if(tar>.5&&mine>.5&&D0.z<-1.5*max(D0.w,.02)){float dull=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));L=mix(L,dot(L,vec3(.3,.59,.11))*vec3(1.012,1.,.975),(lightCount>0?.65:1.)*.72*(1.-smoothstep(.05,.13,dull)));} // tar is grey in every light, a warm sun tints it only a little
 if(wet>0.&&tar>.1){float dull=max(L.r,max(L.g,L.b))-min(L.r,min(L.g,L.b));L=mix(L,dot(L,vec3(.3,.59,.11))*vec3(.98,1.,1.03),.8*tar*(1.-smoothstep(.05,.13,dull))); // wet tar is grey: a violet or brown tint of the colour rule does not belong to it
  float flat1=1.-clamp(-e.y,0.,1.),grain=noise(G.xz*2.3)*.5+noise(G.xz*.7+3.)*.5,pool=smoothstep(.48,.80,noise(G.xz*.23+11.)*.55+noise(G.xz*1.1+7.)*.3+noise(G.xz*4.)*.15),f=.02+.98*pow(flat1,5.),m=clamp(tar*wet*f*mix(mix(.75,1.3,grain),1.7,pool),0.,.92);
  // rough tar smears what it mirrors into upright streaks; standing water shows it clearly
  // where the road lies higher or lower than the mirroring plane, the picture is read higher or lower, so that wheels touch their mirror image
  float lie=clamp(dot(vec4(G,1.),pond),-.4,.4)*length(v)/(max(length(G-E),2.)*open.y);
  vec3 M=vec3(0.);float tall=mix(.030,.004,pool);for(int i=0;i<7;i++){float a=float(i)/3.-1.;M+=textureLod(mirror,vec2(s.x,1.-s.y+lie)+vec2((noise(G.xz*11.+float(i)*5.)-.5)*.003,a*tall),mix(2.4,1.2,pool)).rgb/7.;}{float dull=max(M.r,max(M.g,M.b))-min(M.r,min(M.g,M.b));M=mix(M,dot(M,vec3(.3,.59,.11))*vec3(.98,1.,1.03),.8*(1.-smoothstep(.06,.2,dull)));}
  // the road below a car mirrors its dark floor, not the sky behind it (who -1: our own car, not in the picture of its cameras)
  for(int i=0;i<count;i++){if(who[i]<0)continue;vec4 k=cars[i],b=box[i];vec2 o=G.xz-k.xy;if(dot(o,o)>40.||abs(G.y-b.z)>.6)continue;vec2 q=abs(vec2(o.x*k.w+o.y*k.z,o.x*k.z-o.y*k.w))-b.xy;M*=1.-.9*smoothstep(.12,-.22,max(q.x,q.y));}
  L=mix(L*mix(1.,.66,tar*wet*mix(.6,1.,pool)),enc(M),m);}
 L=mix(c,L,mode.z);vec3 k=mix(filmSky,newSky,mode.z);
 if(haze.w>0.){L=mix(L,haze.rgb,1.-exp(-haze.w*d));k=mix(k,haze.rgb,clamp((1.-exp(-haze.w*160.))*exp(-max(e.y,0.)*2.2),0.,1.));}
 vec3 o=mix(k,L,al);result=vec4(linear>.5?lin(o):o,1.);}`})
 const quad=new T.Mesh(tri,material);quad.frustumCulled=false;quad.renderOrder=-3;quad.visible=false;quad.name='real-light';quad.onBeforeRender=r=>{const t=r.getRenderTarget(),v=r.getCurrentViewport(new T.Vector4);U.screen.value.set(t?t.width:v.z,t?t.height:v.w);U.linear.value=t?1:0;material.uniformsNeedUpdate=true}
 // the whole sky as a camera would show it, for meshes that mirror it
 const lookU={...U},lookScene=new T.Scene,lookQuad=new T.Mesh(tri,new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:lookU,depthTest:false,depthWrite:false,vertexShader:FULL,fragmentShader:`precision highp float;uniform sampler2D air;uniform vec3 sunTo,sunLight,wb;uniform float expose;out vec4 o;${CAMERA}
void main(){vec2 s=gl_FragCoord.xy/vec2(1024.,512.);float a=(s.x-.5)*6.2831853,y=(s.y-.5)*3.14159265;vec3 e=vec3(cos(y)*sin(a),sin(y),-cos(y)*cos(a)),c=textureLod(air,vec2(s.x,max(y,0.)/1.57079633),0.).rgb;float t=degrees(acos(clamp(dot(e,sunTo),-1.,1.)));c+=(.9*exp(-t/1.1)+.22*exp(-t/4.))*sunLight*.6;o=vec4(enc(camera(c*wb*expose*${SKY})),1.);}`}));lookQuad.frustumCulled=false;lookScene.add(lookQuad)
 let key='',now=null,front=null
 /** Distance of the measured surface for this eye. */
 function before(cam,w,h){if(!caster||U.mode.value.y<.5&&!U.snow.value&&!U.wet.value&&!U.rough.value)return;if(!front||front.width!==w||front.height!==h){front?.dispose();front=new T.WebGLRenderTarget(w,h,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)})}const leaves=bodies?.leaves;if(leaves)leaves.visible=false;caster.visible=!(U.neat.value&&bodies);into(front,shadeScene,cam);caster.visible=true;if(leaves)leaves.visible=!!leaves.geometry.index.count;U.solid.value=front.depthTexture}
 const into=(target,scene,cam)=>{const old=renderer.getRenderTarget(),auto=renderer.autoClear,tone=renderer.toneMapping,sh=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;renderer.toneMapping=T.NoToneMapping;renderer.autoClear=true;renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,cam);renderer.setRenderTarget(old);renderer.autoClear=auto;renderer.toneMapping=tone;renderer.shadowMap.autoUpdate=sh}
 /** Puts the sun: azimuth in degrees from east over north, height in degrees. */
 // neat: only the modelled bodies throw shadows (free driving on the clean street); the measured shell has wavy edges
 function sun(azimuth,height,exposure=1,neat=false){
  neat=neat&&!!bodies;const k=[azimuth,height,exposure,neat,caster?.uuid,bodies?.whole.uuid].join();if(k===key)return now;key=k;const a=azimuth*PI/180,h=max(1.5,height)*PI/180,d=[cos(h)*cos(a),sin(h),-cos(h)*sin(a)];now=shot(d,exposure)
  U.sunTo.value.set(...d);U.sunLight.value.set(...now.light);U.skyLight.value.set(...now.open);U.wb.value.set(...now.wb);U.expose.value=now.e;airU.sun.value.set(...d);airU.direct.value.set(...now.light);into(skyMap,airScene,flat);into(skyLook,lookScene,flat)
  if(caster){
   // the picture from the sun just holds the street: 7 cm per dot, or as fine as the card allows
   if(bodies)bodies.leaves.material.uniforms.sunTo.value.set(...d)
   const b=caster.geometry.boundingBox,L=new T.Vector3(...d),R=new T.Vector3(-d[2],0,d[0]).normalize(),V=new T.Vector3().crossVectors(L,R),lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],p=new T.Vector3
   // turn around the sun until the picture is smallest
   let best=1e18,turn=0;const corner=i=>p.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z);for(let q=0;q<180;q+=3){const c=cos(q*PI/180),s=sin(q*PI/180);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;const P=caster.geometry.attributes.position;for(let i=0;i<P.count;i+=997){p.fromBufferAttribute(P,i);const x=p.dot(R),y=p.dot(V),u=x*c+y*s,w=y*c-x*s;x0=min(x0,u);x1=max(x1,u);y0=min(y0,w);y1=max(y1,w)}const f=(x1-x0)*(y1-y0);if(f<best){best=f;turn=q*PI/180}}
   const A=R.clone().multiplyScalar(cos(turn)).addScaledVector(V,sin(turn)),B=V.clone().multiplyScalar(cos(turn)).addScaledVector(R,-sin(turn));for(let i=0;i<caster.geometry.attributes.position.count;i+=7){p.fromBufferAttribute(caster.geometry.attributes.position,i);[A,B,L].forEach((q,k)=>{const v=p.dot(q);lo[k]=min(lo[k],v);hi[k]=max(hi[k],v)})}
   for(const q of bodies?.box??[]){p.set(...q);[A,B,L].forEach((a,k)=>{const v=p.dot(a);lo[k]=min(lo[k],v);hi[k]=max(hi[k],v)})}
   const w=hi[0]-lo[0]+4,g=hi[1]-lo[1]+4,z=hi[2]-lo[2]+4,big=min(8192,renderer.capabilities.maxTextureSize),dot=max(.07,w/big,g/big),W=ceil(w/dot),G=ceil(g/dot);shade?.dispose();shade=new T.WebGLRenderTarget(W,G,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthTexture:new T.DepthTexture(W,G,T.UnsignedIntType)})
   Object.assign(shadeCam,{left:-w/2,right:w/2,top:g/2,bottom:-g/2,near:0,far:z});shadeCam.updateProjectionMatrix();const mid=new T.Vector3().addScaledVector(A,(lo[0]+hi[0])/2).addScaledVector(B,(lo[1]+hi[1])/2).addScaledVector(L,hi[2]+2);shadeCam.matrixAutoUpdate=false;shadeCam.matrix.makeBasis(A,B,L).setPosition(mid);shadeCam.matrixWorldNeedsUpdate=true;shadeCam.updateMatrixWorld(true);caster.visible=!neat;into(shade,shadeScene,shadeCam);caster.visible=true;U.shade.value=shade.depthTexture;U.shadeOf.value.multiplyMatrices(shadeCam.projectionMatrix,shadeCam.matrixWorldInverse);U.shadeSize.value.set(1/w,1/g,z,dot)}
  return now
 }
 return {quad,uniforms:U,load,more,sun,before,skyLook:skyLook.texture,get size(){return shade?[shade.width,shade.height,U.shadeSize.value.w]:null},into,dispose(){load(null);shade?.dispose();front?.dispose();skyMap.dispose();skyLook.dispose();material.dispose();tri.dispose()}}
}
