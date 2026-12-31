// Materials of the second world. Photo-scanned layers live in two texture
// arrays per set, so one draw call covers every kind of ground.
import * as T from 'three'
import {surfaceUniforms,roadHistory,landGLSL} from './photo-surface.js'
import {townUniforms} from './paris.js'
import {glyphTexture} from './road-glyphs.js'
import {lookGLSL} from './road-look.js'
export const LAYER={asphalt:0,concrete:1,slabs:2,paving:3,cobbles:4,gravel:5,dirt:6,mud:7,sand:8,rock:9,grass:10,racing:11,forest:12,granite:13,straw:14,brick:15}
const S=1024
async function strip(name,n){
 const load=f=>new T.ImageLoader().loadAsync('public/'+f)
 const [c,m,h]=await Promise.all(['c','n','h'].map(k=>load(name+'-'+k+'.jpg')))
 const canvas=document.createElement('canvas');canvas.width=canvas.height=S
 const g=canvas.getContext('2d',{willReadFrequently:true}),A=new Uint8Array(S*S*4*n),B=new Uint8Array(S*S*4*n)
 for(let i=0;i<n;i++){
  const read=im=>{g.setTransform(1,0,0,-1,0,S);g.drawImage(im,0,i*S,S,S,0,0,S,S);return g.getImageData(0,0,S,S).data}
  const a=new Uint32Array(read(c).buffer.slice(0)),b=new Uint32Array(read(m).buffer.slice(0)),e=read(h),o=i*S*S*4
  // Colour with height in alpha. Normal x, y, roughness and occlusion.
  A.set(new Uint8Array(a.buffer),o);B.set(new Uint8Array(b.buffer),o)
  for(let k=0;k<S*S;k++){A[o+4*k+3]=e[4*k];B[o+4*k+3]=e[4*k+1]}
 }
 const make=(data,srgb)=>{
  const t=new T.DataArrayTexture(data,S,S,n)
  if(srgb)t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
  t.onUpdate=()=>{t.image.data=null;t.onUpdate=null};return t
 }
 return [make(A,true),make(B,false)]
}
let sets=null
// Sixteen photographed rooms, one panorama of 1024 x 512 per layer.
async function rooms(n=16){
 const im=await new T.ImageLoader().loadAsync('public/site-rooms.jpg'),W=1024,H=512,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
 const g=canvas.getContext('2d',{willReadFrequently:true}),A=new Uint8Array(W*H*4*n);g.setTransform(1,0,0,-1,0,H)
 for(let i=0;i<n;i++){g.drawImage(im,0,i*H,W,H,0,0,W,H);A.set(g.getImageData(0,0,W,H).data,i*W*H*4)}
 const t=new T.DataArrayTexture(A,W,H,n);t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true
 t.onUpdate=()=>{t.image.data=null;t.onUpdate=null};return t
}
// Shop window displays: 24 pictures of 512 x 512, eight per district (de, us, cn).
async function displays(n=24){
 const im=await new T.ImageLoader().loadAsync('public/house-shops.jpg'),W=512,H=512,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
 const g=canvas.getContext('2d',{willReadFrequently:true}),A=new Uint8Array(W*H*4*n);g.setTransform(1,0,0,-1,0,H)
 for(let i=0;i<n;i++){g.drawImage(im,0,i*H,W,H,0,0,W,H);A.set(g.getImageData(0,0,W,H).data,i*W*H*4)}
 const t=new T.DataArrayTexture(A,W,H,n);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
 t.onUpdate=()=>{t.image.data=null;t.onUpdate=null};return t
}
const flat=async(name,srgb)=>{const t=await new T.TextureLoader().loadAsync('public/'+name);if(srgb)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=srgb?T.ClampToEdgeWrapping:T.RepeatWrapping;t.anisotropy=8;return t}
export const siteSets=()=>sets??=Promise.all([strip('site-ground',16),strip('site-walls',16),rooms(),flat('site-decals.png',true),displays()]).then(([ground,walls,rooms,decals,shops])=>({ground,walls,rooms,decals,shops,glyphs:glyphTexture()}))
// Tile size in metres, albedo, relief, roughness shift.
const looks=[
 [2.6,[.098,.097,.094],.75,0],[2.4,[.265,.258,.240],.7,.12],[1.75,[.255,.245,.228],.9,0],[2.1,[.245,.225,.205],.8,.05],
 [1.35,[.175,.168,.158],1.6,.12],[1.2,[.275,.260,.232],1.3,.25],[2.2,[.150,.112,.074],1.2,0],[2.4,[.078,.060,.042],1.2,-.12],
 [2,[.330,.270,.190],.9,0],[2.6,[.200,.180,.155],1.6,0],[1.7,[.056,.080,.024],1.1,0],[2.2,[.058,.057,.057],.6,0],
 [1.8,[.092,.070,.047],1.3,0],[1.5,[.330,.320,.300],.5,-.2],[1.6,[.128,.115,.052],1.1,0],[2,[.105,.090,.078],1,0]
]
const f=v=>Number(v).toFixed(4)
// The lighting names its programs by kind only. Two materials of one kind
// would share the first program, so each adds its own name.
function own(m,name){const key=m.customProgramCacheKey;m.customProgramCacheKey=()=>name+key.call(m)}
const glslTable=(name,type,rows)=>`const ${type} ${name}[${rows.length}]=${type}[${rows.length}](${rows.join(',')});\n`
export const clock={siteWet:{value:0},siteSnow:{value:0},siteTime:{value:0},sitePlane:{value:0},resolution:{value:new T.Vector2(1,1)},reflection:{value:null}}
export function groundMaterial(sets,illuminance){
 const m=new T.MeshStandardMaterial({roughness:.9,metalness:0})
 m.userData={siteGround:true,lidar:'road'}
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,surfaceUniforms,clock,{groundMap:{value:sets.ground[0]},groundNormal:{value:sets.ground[1]}})
  shader.vertexShader='attribute vec2 metre; attribute vec4 surf; attribute vec4 cover; attribute float shade; attribute vec3 edge; varying vec2 vMetre; varying vec4 vSurf; varying vec4 vCover; varying float vShade; varying vec3 vEdge;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMetre=metre;vSurf=surf;vCover=cover;vShade=shade;vEdge=edge;')
  shader.fragmentShader=`varying vec2 vMetre; varying vec4 vSurf; varying vec4 vCover; varying float vShade; varying vec3 vEdge;
   uniform sampler2DArray groundMap,groundNormal; uniform sampler2DArray surfaceSet,landSet; uniform sampler2D reflection; uniform vec2 resolution;
   uniform float siteWet,siteSnow,siteTime,photoSurface,rainFall;
   vec2 slopeG=vec2(0.); float roughG=.9,waterG=0.,aoG=1.,distG=0.,poreG=0.,wetG=0.;
   ${glslTable('tileG','float',looks.map(l=>f(1/l[0])))}${glslTable('toneG','vec3',looks.map(l=>'vec3('+l[1].map(f)+')'))}${glslTable('bumpG','float',looks.map(l=>f(l[2])))}${glslTable('mattG','float',looks.map(l=>f(l[3])))}
   struct Ground{vec3 tone;float height;vec2 slope;float rough;float ao;};
   float valueG(vec2 p){vec2 i=floor(p),w=fract(p);w=w*w*(3.-2.*w);return mix(mix(pickLight(i),pickLight(i+vec2(1.,0.)),w.x),mix(pickLight(i+vec2(0.,1.)),pickLight(i+1.),w.x),w.y);}
   Ground sampleG(int k,vec2 p,bool lay){
    // Laid stones follow the road. Loose ground blends two turned copies.
    float s=tileG[k];vec2 a=p*s;vec4 c1=texture(groundMap,vec3(a,k)),n1=texture(groundNormal,vec3(a,k));
    Ground g;
    if(lay){g.tone=c1.rgb*5.;g.height=c1.a;g.slope=n1.xy*2.-1.;g.rough=n1.z;g.ao=n1.w;}
    else{
     const mat2 R=mat2(.7986,.6018,-.6018,.7986);vec2 b=R*p*s*.83+vec2(.37,.71);
     vec4 c2=texture(groundMap,vec3(b,k)),n2=texture(groundNormal,vec3(b,k));
     float q=smoothstep(.38,.62,valueG(p*.37)+.35*(c2.a-c1.a));
     vec4 c=mix(c1,c2,q);vec2 nb=(n2.xy*2.-1.)*R;
     g.tone=c.rgb*5.;g.height=c.a;g.slope=mix(n1.xy*2.-1.,nb,q);g.rough=mix(n1.z,n2.z,q);g.ao=mix(n1.w,n2.w,q);
    }
    g.tone=mix(vec3(dot(g.tone,vec3(.2126,.7152,.0722))),g.tone,.72)*toneG[k];
    g.slope*=bumpG[k];g.rough=clamp(g.rough+mattG[k],.12,1.);return g;
   }
   ${roadHistory}
   ${lookGLSL}
   bool laidG(int k){return k==1||k==2||k==3||k==4||k==13||k==15;}
   // Open land: living and dry grass, then worn ground by weight. The noise
   // breaks up the four-metre grid of the weights.
   ${landGLSL}
   Ground photoG(vec2 p,float layer,float pick){
    vec4 c=landAt(p,layer,pick);Ground g;g.tone=c.rgb;g.height=c.a;g.rough=.94;g.ao=1.;g.slope=vec2(0.);
    if(distG<26.){float e=.012,x=landAt(p+vec2(e,0.),layer,pick).a-c.a,y=landAt(p+vec2(0.,e),layer,pick).a-c.a;g.slope=-vec2(x,y)*1.5*(1.-distG/26.);}
    return g;
   }
   // Forest track along a trail: three pictures in turn, overlapping.
   Ground trackG(vec2 q){
    float run=q.y/19.,f=fract(run),id=floor(run),e=smoothstep(.36,.64,f+.35*(valueG(q*1.7)-.5));
    float a=mod(floor(pickLight(vec2(id,7.))*2.99),3.),b=mod(floor(pickLight(vec2(id+1.,7.))*2.99),3.);
    vec2 u=vec2(q.x/6.+.5,q.y/6.);vec3 c=mix(texture(landSet,vec3(u,a)).rgb,texture(landSet,vec3(u,b)).rgb,e);
    Ground g;g.tone=c;g.height=clamp(dot(c,vec3(.3,.6,.1))*4.,0.,1.);g.rough=.93;g.ao=1.;g.slope=vec2(0.);
    if(distG<26.){vec2 dx=dFdx(q),dy=dFdy(q);float det=dx.x*dy.y-dx.y*dy.x,hx=dFdx(g.height),hy=dFdy(g.height);if(abs(det)>1e-9)g.slope=clamp(-vec2(hx*dy.y-hy*dx.y,hy*dx.x-hx*dy.x)/det*.012,-.7,.7)*(1.-distG/26.);}
    return g;
   }
   Ground landG(vec2 p,vec4 cv,float broad,float mid){
    bool shot=photoSurface>.5;float pick=smoothstep(.3,.7,valueG(p*.19+5.));
    Ground g,d;if(shot){g=photoG(p,4.,pick);d=photoG(p+17.,5.,pick);}else{g=sampleG(10,p,false);d=sampleG(14,p,false);}
    float dry=smoothstep(.50,.86,broad*.62+mid*.42+.14*(g.height-.5));
    if(shot){float k=smoothstep(.30,.70,dry*.75+.35*(valueG(p*.31)-.2)+.3*(d.height-g.height));g.tone=mix(g.tone*mix(vec3(.9,.98,.86),vec3(1.12,1.05,.92),valueG(p*.43)),d.tone,k);g.slope=mix(g.slope,d.slope,k);g.height=mix(g.height,d.height,k);}else{
    g.tone*=mix(vec3(.86,1.,.80),vec3(1.22,1.10,.90),valueG(p*.43));
    // Straw of a green meadow is pale, not orange.
    d.tone=mix(vec3(dot(d.tone,vec3(.2126,.7152,.0722))),d.tone,.55)*vec3(1.,1.03,.92);
    g.tone=mix(g.tone,d.tone,dry*.46);g.slope=mix(g.slope,d.slope,dry*.6);g.rough=.93;}
    int B=6;float w=cv.x;
    if(cv.y>w){B=9;w=cv.y;}if(abs(cv.z)>w){B=cv.z<0.?8:5;w=abs(cv.z);}if(abs(cv.w)>w){B=cv.w<0.?12:2;w=abs(cv.w);}
    if(w>.01){
     float fray=(valueG(p*.8)-.5)*.55+(valueG(p*3.1)-.5)*.35;if(shot&&B==6)w*=.45+1.1*valueG(p*.23+2.);Ground o;if(shot&&B==6)o=photoG(p,3.,pick);else o=sampleG(B,p,laidG(B));if(B==5)o.tone*=vec3(.70,.66,.60);
     float e=smoothstep(0.,1.,clamp((w-.5)*2.4+.5+(B==2?0.:fray)+(o.height-g.height)*.6,0.,1.))*smoothstep(0.,.12,w);
     g.tone=mix(g.tone,o.tone,e);g.slope=mix(g.slope,o.slope,e);g.rough=mix(g.rough,o.rough,e);g.ao=mix(g.ao,o.ao,e);
    }
    return g;
   }
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   int A=int(vSurf.z+.5);int kind=int(vSurf.w+.5);
   distG=length(vViewPosition);
   Ground g=sampleG(A,vMetre,laidG(A));
   float broad=valueG(worldP.xz*.021+3.7),mid=valueG(worldP.xz*.11+9.1);
   bool used=photoSurface>.5&&kind>=1&&kind<=3&&vEdge.z>-.5;
   int road=max(0,int(vEdge.z+.5)),look=photoSurface>.5&&A==0?road>>4:0;road&=15;
   if((A==0||A==11)&&photoSurface>.5){
    // Photographed wearing course: aggregate and its normals.
    vec2 ua=vMetre*.5,ub=mat2(.799,.602,-.602,.799)*vMetre*.437+vec2(.37,.71);float sel=smoothstep(.4,.6,mid);
    vec3 sa=texture(surfaceSet,vec3(ua,0.)).rgb,sb=texture(surfaceSet,vec3(ub,0.)).rgb,sc=mix(sa,sb,sel);
    vec2 na=texture(surfaceSet,vec3(ua,1.)).xy*2.-1.,nb=(texture(surfaceSet,vec3(ub,1.)).xy*2.-1.)*mat2(.799,.602,-.602,.799);
    float big=texture(surfaceSet,vec3(vMetre*.0171+.41,0.)).g,mott=mix(texture(surfaceSet,vec3(vMetre*.083+.17,0.)).g,texture(surfaceSet,vec3(ub*.139+.53,0.)).g,smoothstep(.3,.7,valueG(vMetre*.057+2.)));
    g.tone=(A==11?vec3(.061,.0598,.0580):toneG[0]*vec3(.905,.885,.855))*mix(1.,pow(4.*sc.r*sc.r,1.25),.95)*(1.+.42*(4.*big*big-1.))*(1.+.42*(4.*mott*mott-1.));g.slope=mix(na,nb,sel)*1.25;g.rough=.78+.2*sc.b;g.ao=1.;
    if(look>0){
     // One of eight wearing courses, 1 mm per texel, two turned copies.
     int q=look-1;float la=roadL(ua,q),lb=roadL(ub,q),l=mix(la,lb,sel),far=smoothstep(3.,28.,distG);
     g.tone=roadTone[q]*pow(max(4.*l*l,.02),roadGain[q])*mix(1.,roadFar[q],far)*(1.+.30*(4.*big*big-1.))*(1.+.30*(4.*mott*mott-1.));g.rough=roadRough[q]+.10*(l-.5);g.height=l;
     if(distG<24.){float e=1./2048.;vec2 da=vec2(roadL(ua+vec2(e,0.),q),roadL(ua+vec2(0.,e),q))-la,db=(vec2(roadL(ub+vec2(e,0.),q),roadL(ub+vec2(0.,e),q))-lb)*mat2(.799,.602,-.602,.799);g.slope=clamp(-mix(da,db,sel)*2.6*roadBump[q],-.8,.8)*(1.-distG/24.);}else g.slope=vec2(0.);
    }
   }
   vec3 tone=g.tone;float pool=0.;
   if(kind==9){
    g=landG(vMetre,vCover,broad,mid);tone=g.tone;
   }else if(kind==8){
    // Mixed course: a hard or loose bed with covers that have ragged borders. x earth, y gravel (+) or sand (-), z rock, w grass.
    vec2 wp=worldP.xz*vec2(1.,-1.);bool shot=photoSurface>.5;float pick=smoothstep(.3,.7,valueG(wp*.19+5.));
    float fray=(valueG(wp*1.7)-.5)*.34+(valueG(wp*6.7+3.)-.5)*.34;
    if(A==0&&shot)g.tone*=mix(1.,wearG(vMetre,road),.9);
    if(A==6&&shot)g=photoG(wp,3.,pick);
    if(A==5)g.tone*=vec3(.70,.66,.60);
    if(A==8)g.tone*=vec3(.86,.88,.90);
    if(A==1){
     // Old wheel strips of a farm road: grey, worn, a joint every five metres.
     float jo=(.5-abs(fract(vMetre.y/5.)-.5))*5.,jw=fwidth(vMetre.y);
     g.tone=mix(vec3(dot(g.tone,vec3(.333))),g.tone,.6)*(.46+.16*broad+.10*(mid-.5))*(1.-.35*smoothstep(.55,.85,valueG(wp*.9+11.)));g.tone*=1.-.65*(1.-smoothstep(.006,.012+jw,jo))*min(1.,.02/max(jw,.01));
    }
    int B=6;float w=vCover.x;if(abs(vCover.y)>w){B=vCover.y<0.?8:5;w=abs(vCover.y);}if(vCover.z>w){B=9;w=vCover.z;}
    if(w>.01){
     Ground o;if(shot&&B==6)o=photoG(wp,3.,pick);else o=sampleG(B,wp,laidG(B));if(B==5)o.tone*=vec3(.70,.66,.60);
     float q=clamp((w-.5)*3.+.5+fray+(o.height-g.height)*.4,0.,1.)*smoothstep(0.,.1,w),e=smoothstep(.3,.7,q);
     // The broken rim of a layer of asphalt lies in its own shadow.
     if(A==0)g.tone*=1.-.6*smoothstep(.08,.42,q)*(1.-e);
     g.tone=mix(g.tone,o.tone,e);g.slope=mix(g.slope,o.slope,e);g.rough=mix(g.rough,o.rough,e);g.ao=mix(g.ao,o.ao,e);g.height=mix(g.height,o.height,e);
    }
    if(vCover.w>.01){
     Ground o=landG(wp,vec4(0.),broad,mid);float e=smoothstep(.2,.8,clamp((vCover.w-.5)*2.4+.5+fray+(o.height-g.height)*.6,0.,1.)*smoothstep(0.,.1,vCover.w));
     g.tone=mix(g.tone,o.tone,e);g.slope=mix(g.slope,o.slope,e);g.rough=mix(g.rough,o.rough,e);g.ao=mix(g.ao,o.ao,e);
    }
    pool=smoothstep(.40,.74,vSurf.y+.75*fray*(1.-.6*smoothstep(.8,1.,vSurf.y)));tone=g.tone;
   }else if(kind==4&&photoSurface>.5){
    Ground t=trackG(vec2(vSurf.x+.10*(valueG(vec2(vMetre.y*.13,3.))-.5),vMetre.y)),o=landG(worldP.xz*vec2(1.,-1.),vCover,broad,mid);
    float e=smoothstep(1.35,2.35,abs(vSurf.x)+.9*(valueG(worldP.xz*1.1)-.5)+.35*(o.height-t.height));
    g=t;g.tone=mix(t.tone,o.tone,e);g.slope=mix(t.slope,o.slope,e);g.rough=mix(t.rough,o.rough,e);tone=g.tone;
   }else if(vCover.x>.004){
    int B=int(vCover.y+.5);Ground o;if(kind==4)o=landG(worldP.xz*vec2(1.,-1.),vec4(0.),broad,mid);else o=sampleG(B,vMetre,laidG(B));float e=clamp((vCover.x-.5)*2.2+.5+(o.height-g.height)*.8,0.,1.)*smoothstep(0.,.1,vCover.x);
    tone=mix(tone,o.tone,e);g.slope=mix(g.slope,o.slope,e);g.rough=mix(g.rough,o.rough,e);
   }
   tone*=kind==9?(.92+.16*broad):(.91+.18*broad)*(.94+.12*mid);
   float sealed=0.;
   if(kind>=1&&kind<=3){
    float lo=vSurf.x,halfL=max(vSurf.y,.01),track=1.-smoothstep(.12,.55,abs(abs(lo)-.80)),oil=exp(-lo*lo*6.5);
    bool lane=vSurf.y>.5;
    // Resurfaced lengths, repairs, bitumen-sealed cracks and tyre polish.
    float stretch=vMetre.y/${'71.'}+floor(vMetre.x/7.)*.37,age=pickLight(vec2(floor(stretch),floor(vMetre.x/7.)+5.));
    tone*=used?mix(.93,1.07,age):mix(.82,1.17,age);
    if(lane&&look>0)tone*=(1.+roadTrack[look-1]*track*(.55+.45*mid))*(1.-(look==4?.13:.17)*oil*(.4+.6*mid));
    else if(lane)tone*=1.-(used?.13:.085)*track-(used?.20:.15)*oil*(.4+.6*mid);
    if(kind==1&&!used){
     vec2 cell=floor(vec2(vMetre.x/2.3,vMetre.y/8.7));float pick=pickLight(cell+31.);vec2 in_=fract(vec2(vMetre.x/2.3,vMetre.y/8.7));
     vec2 rim=smoothstep(vec2(0.),vec2(.02,.008),min(in_-vec2(.12,.2*pick),vec2(.9,.55+.35*pick)-in_));
     float patchG=step(.93,pick)*rim.x*rim.y;tone=mix(tone,tone*.68,patchG);g.slope*=1.-.4*patchG;
     vec2 wob=vMetre*vec2(.31,.23)+vec2(valueG(vMetre*.9),valueG(vMetre*1.1+4.))*.33;
     float crack=abs(valueG(wob*1.35+17.)-.5),line=1.-smoothstep(.002,.006+fwidth(crack)*.8,crack);
     sealed=line*smoothstep(.66,.78,valueG(vMetre*.045+40.))*(1.-smoothstep(30.,70.,distG));
     tone*=1.-.62*sealed;
    }
    if(used){
     float old=wearG(vMetre,road);if(look>0)old=mix(1.,old,roadOld[look-1]);tone*=old;sealed=smoothstep(.36,.20,old);
     g.rough=mix(g.rough,.42,sealed);g.slope*=1.-.7*sealed;
    }
    if(look==4){
     // Concrete: slabs of 5 m with a sealed joint across and one beside each line.
     float across=(.5-abs(fract(vMetre.y/5.)-.5))*5.,along=lane?abs(halfL-lo-.09):9.,wy=fwidth(vMetre.y),wx=fwidth(vMetre.x);
     float cut=max((1.-smoothstep(.005,.007+wy,across))*min(1.,.012/max(wy,.004)),(1.-smoothstep(.004,.006+wx,along))*min(1.,.010/max(wx,.004)));
     tone*=(1.-.72*cut)*(.95+.10*pickLight(vec2(floor(vMetre.y/5.),floor(vMetre.x/3.75)+3.)))*(1.-.10*exp(-across*across*30.)*mid);g.slope*=1.-.6*cut;
    }
    if(kind==2&&look!=4){float joint=1.-smoothstep(.015,.05+fwidth(vMetre.x),abs(halfL-abs(lo)));tone*=1.-.22*joint;}
    if(kind==3&&!used){tone*=1.-.35*smoothstep(.45,.9,valueG(vec2(vMetre.x*.33,vMetre.y*.012)+11.));}
   }
   if(used){
    float openD=min(vEdge.x<400.?vEdge.x:99.,vEdge.y<400.?vEdge.y:99.),kerbD=min(vEdge.x>900.?vEdge.x-1000.:99.,vEdge.y>900.?vEdge.y-1000.:99.);
    if(openD<1.1){
     // The border crumbles, soil and grass lie on it.
     float n1=valueG(worldP.xz*1.9),n2=valueG(worldP.xz*8.3+3.),calm=kind==3?.35:1.,d=openD-calm*(.20*n1*n1+.085*n2);
     Ground o=landG(worldP.xz*vec2(1.,-1.),vec4(0.,0.,.8,0.),broad,mid);
     float bare=1.-smoothstep(-.02,.03+fwidth(d),d),dust=calm*(1.-smoothstep(0.,.75,d))*(.25+.6*n1);
     tone*=1.-.30*(1.-smoothstep(.0,.09,d));
     float e=max(bare,dust*smoothstep(.42,.72,o.height+.25*n2));
     tone=mix(tone,o.tone,e);g.slope=mix(g.slope,o.slope,e);g.rough=mix(g.rough,o.rough,e);
    }
    if(kerbD<1.2){
     // Gutter: dark damp line at the stone, washed-up dust beside it.
     float n1=valueG(worldP.xz*1.3+7.),n2=valueG(worldP.xz*6.1);
     tone=mix(tone,vec3(.150,.132,.108),(1.-smoothstep(.05,.62,kerbD+.25*n2))*(.18+.5*n1)*smoothstep(.02,.10,kerbD));
     tone*=1.-.55*exp(-kerbD*kerbD*260.)*(.6+.4*n2);
    }
   }
   if(kind==4&&photoSurface<.5){float rut=1.-smoothstep(.18,.55,abs(abs(vSurf.x)-.82));tone*=1.-.28*rut;g.slope*=1.-.5*rut;}
   if(kind==5){
    // Poured concrete walk with saw-cut joints.
    vec2 j=abs(fract(vMetre/1.52)-.5)*1.52,w=fwidth(vMetre);float cut=1.-smoothstep(.004,.009+max(w.x,w.y),.76-max(j.x,j.y));
    tone*=(1.-.5*cut*(1.-smoothstep(25.,60.,distG)))*(.86+.28*pickLight(floor(vMetre/1.52+.5)));
   }
   float walkD=1000.-min(vEdge.x,vEdge.y);
   if(photoSurface>.5&&(kind==0||kind==5)&&walkD>.1&&walkD<30.){
    // Pavement: photographed gum, stains and dust, a worn line in the
    // middle, dirt at the kerb and against the houses.
    vec3 stainG=mix(landAt(vMetre*(kind==5?2.3:7.3)+3.,kind==5?7.:6.,smoothstep(.3,.7,valueG(vMetre*.23+8.))).rgb,vec3(.214),.12)*4.673;
    tone*=mix(vec3(1.),pow(max(stainG,vec3(.05)),vec3(kind==5?1.05:.55)),1.-.35*smoothstep(60.,140.,distG));
    tone*=1.-.20*exp(-max(0.,walkD-.15)*4.5)*(.5+valueG(vMetre*2.3));
    tone*=.90+.20*valueG(vMetre*vec2(.9,.14)+5.);
   }
   tone*=vShade*mix(1.,g.ao,.6);
   float hollow=1.3*(1.-broad)+1.2*(1.-mid)+.6*(.5-g.height)+(kind>=1&&kind<=3?.14*(1.-smoothstep(.12,.55,abs(abs(vSurf.x)-.80))):0.);
   // Puddles, mud and the ford are wet in dry weather too.
   wetG=max(siteWet,max(pool*.95,kind==8&&A==7?.30+.4*vSurf.y:0.));
   waterG=smoothstep(1.05,1.55,siteWet*1.05+hollow*.62)*smoothstep(.1,.35,siteWet)*(look==3?.35:1.)*(kind==9?.08:kind==4?.10+.5*(1.-smoothstep(.18,.5,abs(abs(vSurf.x)-.82))):1.);
   waterG=max(waterG,pool);
   tone*=mix(1.,mix(kind==9||kind==4||kind==8&&A>4?.58:.47,.38,waterG),smoothstep(0.,.45,wetG));tone=mix(tone,vec3(.074,.061,.043),.72*pool);
   // Soil and grass soak the rain up, only standing water mirrors.
   poreG=kind==9||kind==4||kind==8&&A>4?1.-waterG:0.;
   roughG=mix(g.rough,mix(mix(max(.30,g.rough*.5),.80,poreG),.05,waterG),smoothstep(.05,.6,wetG));
   slopeG=g.slope*(1.-.92*waterG);aoG=g.ao;
   if(siteSnow>.003){
    float bare=kind>=1&&kind<=4?(1.-smoothstep(.10,.50,abs(abs(vSurf.x)-.80)))*step(.5,vSurf.y):0.;
    float cover=smoothstep(.02,.35,siteSnow*1.25-bare*.95-.22*mid+.15*(g.height-.5));
    tone=mix(tone,vec3(.80,.83,.87)*(.93+.1*mid),cover);roughG=mix(roughG,.9,cover);slopeG*=1.-.75*cover;waterG*=1.-cover;
   }
   diffuseColor.rgb=tone;
  `).replace('#include <roughnessmap_fragment>','float roughnessFactor=roughG;')
  .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
   // Grass and soil shade themselves. Without this the meadow turns white towards a low sun.
   {float soft=poreG*(1.-.7*smoothstep(.05,.4,siteSnow));material.specularF90=mix(1.,.06,soft);material.specularColor*=mix(1.,.35,soft);}
  `)
  .replace('#include <normal_fragment_maps>',`
   {
    // Tangent frame from the metre coordinates and the surface normal.
    vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition);vec2 q1=dFdx(vMetre),q2=dFdy(vMetre);
    float dt=q1.x*q2.y-q1.y*q2.x;
    if(abs(dt)>1e-12){
     vec3 tG=normalize((p1*q2.y-p2*q1.y)*sign(dt)),bG=normalize((p2*q1.x-p1*q2.x)*sign(dt));
     vec2 s=slopeG*(1.-smoothstep(40.,120.,distG)*.7);
     #ifdef SITE_RIPPLES
     #endif
     if(waterG>.05&&rainFall>.01&&distG<22.){
      vec2 p=vMetre*4.1,id=floor(p),h=vec2(pickLight(id+3.),pickLight(id+71.)),d=fract(p)-.25-.5*h;float age=fract(siteTime*(.9+.4*h.x)+h.y),r=length(d),w=(r-.42*age)*38.;
      s+=d/max(r,.01)*sin(clamp(w,-9.42,9.42))*exp(-w*w*.06)*(1.-age)*(1.-age)*.14*waterG*rainFall*(1.-distG/22.);
     }
     normal=normalize(normal+tG*s.x+bG*s.y);
    }
   }
  `).replace('#include <opaque_fragment>',`
   // The mirror picture exists only in the wet. On a dry day a puddle mirrors the environment.
   if(siteWet>.02&&photoSurface>.5){
    vec2 q=vec2(gl_FragCoord.x/resolution.x,1.-gl_FragCoord.y/resolution.y);
    float cosP=clamp(dot(normal,normalize(vViewPosition)),0.,1.),fresnel=.02+.98*pow(1.-sqrt(min(1.,cosP*cosP+.034*(1.-waterG))),5.),film=smoothstep(.05,.6,wetG)*(1.-smoothstep(.05,.4,siteSnow));
    float start=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*.3-.15,spread=mix(.17,.008,waterG),lod=clamp(log2(spread*108.),.3,3.7);vec3 mirror=vec3(0.);float sum=0.;
    for(int i=0;i<7;i++){float t=(float(i)-3.+start)/3.5,w=exp(-2.2*t*t);mirror+=min(textureLod(reflection,clamp(q+vec2(slopeG.x*.02,t*spread+slopeG.y*.05),vec2(.002),vec2(.998)),lod).rgb,vec3(14.))*w;sum+=w;}
    float k=fresnel*film*mix(.62,1.,waterG)*(1.-.88*poreG);
    outgoingLight=max(outgoingLight-reflectedLight.indirectSpecular*film*mix(.62,1.,waterG),vec3(0.))*(1.-k)+mirror/sum*k;
   }
   #include <opaque_fragment>
  `)
 }
 illuminance.affect(m,'road')
 own(m,'site-ground112')
 return m
}
// Road paint. Coverage comes from the line or symbol, wear from a photographed
// old marking: the paint leaves the stones first and cracks last.
export function paintMaterial(sets,illuminance){
 const m=new T.MeshStandardMaterial({roughness:.62,transparent:true,polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-4,alphaTest:.02})
 m.userData={lidar:'paint'}
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,surfaceUniforms,clock,{groundMap:{value:sets.ground[0]},glyphMap:{value:sets.glyphs}})
  shader.vertexShader='attribute vec4 ink; attribute vec4 mark; varying vec4 vInk; varying vec4 vMark;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvInk=ink;vMark=mark;')
  shader.fragmentShader='varying vec4 vInk; varying vec4 vMark; uniform sampler2DArray groundMap,surfaceSet; uniform sampler2D glyphMap; uniform float siteWet,siteSnow,photoSurface;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   float dG=length(vViewPosition),wide=texture(groundMap,vec3(worldP.xz*.043,6.)).a,far=smoothstep(18.,60.,dG);
   vec2 pq=worldP.xz*.5;float stone=texture(surfaceSet,vec3(pq,0.)).a,coarse=texture(surfaceSet,vec3(mat2(.6,.8,-.8,.6)*worldP.xz*.23+.37,0.)).a;
   float edgeP,aaP;
   if(vMark.w<.5){aaP=fwidth(vMark.x)+.0008;edgeP=vMark.y-abs(vMark.x)-.009*smoothstep(.35,0.,stone);}
   else{float q=texture(glyphMap,vMark.xy).r;aaP=max(fwidth(q),.06);edgeP=q-.5;}
   float shape=clamp(edgeP/aaP+.5,0.,1.);
   // Share of the paint that is gone.
   float gone=clamp(vInk.w*(.05+.95*smoothstep(.25,.85,wide*.65+coarse*.45)),0.,.92);
   float soft=.09+.8*fwidth(stone),keep=smoothstep(gone-soft,gone+soft,stone+.1*(1.-smoothstep(0.,.05,gone)));
   keep=mix(keep,1.-gone,far);
   vec3 toneP=vInk.rgb*(.74+.30*wide)*mix(.80+.24*stone,.92,far)*(1.-.20*vInk.w*(1.-coarse));
   toneP=mix(toneP,toneP*vec3(.93,.90,.84),.6*coarse);
   diffuseColor=vec4(toneP*mix(1.,.74,smoothstep(0.,.5,siteWet)),shape*keep*(1.-smoothstep(.04,.22,siteSnow-.1*stone)));
  `).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.60,.20,siteWet);').replace('#include <normal_fragment_maps>',`
   {vec2 sP=(texture(surfaceSet,vec3(worldP.xz*.5,1.)).xy*2.-1.)*.55*(1.-far)*(1.-.7*siteWet);normal=normalize(normal+(viewMatrix*vec4(sP.x,0.,-sP.y,0.)).xyz);}
  `)
 }
 illuminance.affect(m,'mark')
 own(m,'site-paint112')
 return m
}
// Lidar and label passes draw with depth materials. This one cuts the lines
// and symbols out, so an arrow returns light as an arrow, not as a rectangle.
export function paintCut(sets){
 const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 d.onBeforeCompile=shader=>{
  shader.uniforms.glyphMap={value:sets.glyphs}
  shader.vertexShader='attribute vec4 mark; varying vec4 vMark;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMark=mark;')
  shader.fragmentShader='varying vec4 vMark; uniform sampler2D glyphMap;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>','#include <alphatest_fragment>\nif(vMark.w<.5?abs(vMark.x)>vMark.y:texture2D(glyphMap,vMark.xy).r<.5)discard;')
 }
 d.customProgramCacheKey=()=>'site-paint-cut'
 return d
}
// Covers, gullies and leaves on the road, cut out of photographs.
export function decalMaterial(sets,illuminance,kind='site'){
 const m=new T.MeshStandardMaterial({roughness:.6,metalness:.15,transparent:true,polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-3,alphaTest:.02})
 m.userData={lidar:'road'}
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,clock,{decalMap:{value:sets.decals}})
  shader.vertexShader='attribute vec3 spot; varying vec3 vSpot;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSpot=spot;')
  shader.fragmentShader='varying vec3 vSpot; uniform sampler2D decalMap; uniform float siteWet,siteSnow;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec4 cD=texture(decalMap,vSpot.xy);
   cD.rgb=${kind==='site'?'vSpot.x>.5&&vSpot.x<.75&&vSpot.y<.5?mix(vec3(dot(cD.rgb,vec3(.3,.6,.1))),cD.rgb,.38)*vec3(.52,.50,.44):mix(vec3(dot(cD.rgb,vec3(.3,.6,.1))),cD.rgb,.35)*.50':'mix(vec3(dot(cD.rgb,vec3(.3,.6,.1))),cD.rgb,.55)*(vSpot.y>.5?.36:.56)'};
   diffuseColor=vec4(cD.rgb*vSpot.z*mix(1.,.62,smoothstep(0.,.5,siteWet)),cD.a*(1.-smoothstep(.05,.25,siteSnow)));
  `).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.58,.22,siteWet);')
 }
 illuminance.affect(m,'mark')
 own(m,'site-decal112'+kind)
 return m
}
// Walls, roofs and stone. "look" holds layer, tile size and tint strength.
const wallTiles=[1.25,1.35,1.6,2.4,2.2,3.2,1.5,2.3,1.6,2.4,4,4,2.2,1.5,3.6,2.6]
export const WALL={brick:0,darkBrick:1,tanBrick:2,plaster:3,sandstone:4,concrete:5,clay:6,slate:7,wood:8,tile:9,plasterA:10,plasterB:11,block:12,tileCn:13,panelCn:14,concreteA:15,stain:20}
export function wallMaterial(sets,illuminance){
 const m=new T.MeshStandardMaterial({roughness:.85})
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,clock,{wallMap:{value:sets.walls[0]},wallNormal:{value:sets.walls[1]}})
  shader.vertexShader='attribute vec2 metre; attribute vec4 tint; varying vec2 vMetre; varying vec4 vTint; varying vec3 vFace;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMetre=metre;vTint=tint;vFace=normal;')
  shader.fragmentShader=`varying vec2 vMetre; varying vec4 vTint; varying vec3 vFace; uniform sampler2DArray wallMap,wallNormal; uniform float siteWet,siteSnow; vec2 slopeW; float roughW;
   ${glslTable('tileW','float',wallTiles.map(v=>f(1/v)))}
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   int L=int(vTint.w+.5);bool stainW=L>=20;if(stainW)L=11;vec2 pW=vMetre*tileW[L];if(!stainW&&fract(vTint.w)>.1)pW.x=-pW.x;
   if(stainW){
    // Dark water run under a sill: dithered coverage fades down the wall.
    float len=vTint.w-20.,sx=min(fract(vMetre.x),1.-fract(vMetre.x)),tex=texture(wallMap,vec3(vec2(vMetre.x*1.4,vMetre.y*.09),11)).g*5.;
    float cov=pow(clamp(1.-vMetre.y/len,0.,1.),.9)*smoothstep(0.,.2,sx)*clamp(tex*1.6-.1,0.,1.)*.92*(1.-smoothstep(18.,50.,length(vViewPosition)));
    if(cov<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
   }
   vec4 cW=texture(wallMap,vec3(pW,L)),nW=texture(wallNormal,vec3(pW,L));
   float sat=L==3||L==5?.35:L==0||L==1||L==2||L==6?.80:L>=10?.8:.9;
   vec3 toneW=mix(vec3(dot(cW.rgb,vec3(.2126,.7152,.0722))),cW.rgb,sat)*5.;if(L==3)toneW=mix(vec3(1.),toneW,.55);
   float cloud=texture(wallMap,vec3(vMetre*.071+.3,3)).g*5.,run=texture(wallMap,vec3(vMetre*vec2(.31,.024)+.7,3)).g*5.;
   // Rain streaks and splash dirt near the ground.
   toneW*=mix(1.,cloud,L==3?.16:.30)*mix(1.,run,L==3?.14:.25)*mix(1.,nW.w,.5);
   if(L>=10&&!stainW)toneW*=mix(1.,texture(wallMap,vec3(pW.yx*.31+.43,L)).g*5.,.6);
   if(!stainW&&L!=6&&L!=7&&L!=8&&vFace.y<.5){
    // Weathering in wall metres: splash and damp at the foot, long runs from the eaves, patchy sun fade.
    float hy=vMetre.y,fade=mix(1.,cloud,.8),runs=run,splash=smoothstep(1.5,0.,hy)*(.45+.55*clamp(cloud,0.,1.5)),damp=smoothstep(.55,0.,hy);
    toneW*=mix(1.,runs,.5)*(1.-.34*splash)*(1.-.22*damp)*mix(1.,fade,.35);
    toneW=mix(toneW,vec3(dot(toneW,vec3(.33))),.12*smoothstep(0.,6.,hy)*clamp(fade,0.,1.5));
    toneW=mix(toneW,toneW*vec3(.80,.86,.76),.55*damp*clamp(cloud-.4,0.,1.));
   }
   if(stainW)toneW=vec3(.8+.4*cW.g*5.);
   diffuseColor.rgb=toneW*vTint.rgb;
   diffuseColor.rgb*=mix(1.,.72,siteWet*(.35+.65*smoothstep(.4,1.,vFace.y)));
   if(siteSnow>.02)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.83,.87),smoothstep(.25,.7,vFace.y)*smoothstep(.03,.3,siteSnow+.1*(cW.a-.5)));
   slopeW=(nW.xy*2.-1.)*(L==4||L==6?1.4:L==10||L==11?.09:L>=10?.2:1.);roughW=clamp(nW.z*(1.-.45*siteWet*smoothstep(.2,1.,vFace.y)),.1,1.);
  `).replace('#include <roughnessmap_fragment>','float roughnessFactor=roughW;').replace('#include <normal_fragment_maps>',`
   {
    vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition);vec2 q1=dFdx(vMetre),q2=dFdy(vMetre);float dt=q1.x*q2.y-q1.y*q2.x;
    if(abs(dt)>1e-12)normal=normalize(normal+(normalize((p1*q2.y-p2*q1.y)*sign(dt))*slopeW.x+normalize((p2*q1.x-p1*q2.x)*sign(dt))*slopeW.y)*(1.-smoothstep(45.,140.,length(vViewPosition))));
   }
  `)
 }
 illuminance.affect(m,'site-wall')
 own(m,'site-wall')
 return m
}
// Window panes with a room behind them. "room" = pane size and identity,
// "metre" = position on the pane in metres from its lower left corner.
export function glassMaterial(sets,illuminance){
 const m=new T.MeshStandardMaterial({roughness:.08,metalness:0,color:0x0c0f12})
 m.userData={lidar:'glass'}
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,townUniforms,{photoSurface:surfaceUniforms.photoSurface,roomSet:{value:sets.rooms},dispSet:{value:sets.shops}})
  shader.vertexShader='attribute vec2 metre; attribute vec4 room; varying vec2 vMetre; varying vec4 vRoom; varying vec3 vOut; varying vec3 vWorldQ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMetre=metre;vRoom=room;vOut=normalize(mat3(modelMatrix)*normal);vWorldQ=(modelMatrix*vec4(position,1.)).xyz;')
  shader.fragmentShader=`varying vec2 vMetre; varying vec4 vRoom; varying vec3 vOut; varying vec3 vWorldQ; uniform sampler2D townPano; uniform sampler2DArray roomSet,dispSet; uniform vec3 townWall; uniform float townDay,photoSurface;
   float hashQ(vec2 p){vec3 k=fract(vec3(p.xyx)*vec3(.1137,.1379,.1140));k+=dot(k,k.yzx+19.19);return fract((k.x+k.y)*k.z);}
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   // Frames, casements and mullions drawn on the pane.
   vec2 sizeF=vRoom.xy,m0=min(vMetre,sizeF-vMetre);float kindF=vRoom.w,aaF=max(fwidth(vMetre.x),fwidth(vMetre.y));
   float edgeF=kindF>.5&&kindF<2.5?.045:.062,near=min(m0.x,m0.y);
   if(kindF<.5&&sizeF.x>.8)near=min(near,abs(vMetre.x-sizeF.x*.5)-.004);
   if(kindF>.5&&kindF<1.5&&sizeF.x>1.7){float s=sizeF.x/floor(sizeF.x/1.45+.5);near=min(near,(.5-abs(fract(vMetre.x/s)-.5))*s);near=min(near,abs(vMetre.y-2.35));}
   if(kindF>1.5&&kindF<2.5)near=min(near,abs(vMetre.x-sizeF.x*.5));
   float frameF=1.-smoothstep(edgeF-aaF*.7,edgeF+aaF*.7,near);
   vec3 frameC=kindF<.5?mix(vec3(.56,.55,.52),vec3(.13,.09,.06),step(.8,hashQ(vec2(floor(floor(vRoom.z*10.+.5)*.0021),2.)))):vec3(.045,.047,.05);
   if(kindF>2.5){
    // Solid doors: panelled wood, or a ribbed sectional gate.
    frameF=1.;frameC=kindF>3.5?vec3(.42,.43,.43)*(1.-.35*smoothstep(.42,.5,abs(fract(vMetre.y/.55)-.5))):mix(vec3(.09,.12,.09),vec3(.17,.09,.055),step(.5,hashQ(vec2(vRoom.z,5.))))*(1.-.4*smoothstep(.02,.0,abs(min(abs(vMetre.x-sizeF.x*.5)-.36,.3-abs(fract(vMetre.y*.95)-.5)))));
   }
   diffuseColor.rgb=mix(vec3(.012),frameC,frameF);
  `).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.07,.55,frameF);').replace('#include <opaque_fragment>',`
   if(frameF<.995){
    vec3 lit=outgoingLight;
    vec3 N=normalize(vOut),R3=normalize(cross(vec3(0.,1.,0.),N)),I=normalize(vWorldQ-cameraPosition);
    vec2 size=vRoom.xy;float id=floor(vRoom.z*10.+.5)*.1,shop=vRoom.w;
    vec3 r=vec3(dot(I,R3),I.y,max(.02,-dot(I,N)));
    // Interior box: 4 m deep room (shops 7 m) that the ray crosses.
    float depth=shop>.5?6.5:3.6;vec2 roomSize=shop>.5?vec2(max(size.x,4.),size.y+.5):vec2(max(2.6,size.x+1.1),2.6);
    vec2 at=vMetre+(roomSize-size)*vec2(.5,.25);
    vec3 t=vec3((step(0.,r.x)*roomSize.x-at.x)/(abs(r.x)<1e-4?1e-4:r.x),(step(0.,r.y)*roomSize.y-at.y)/(abs(r.y)<1e-4?1e-4:r.y),depth/r.z);
    float d=min(min(t.x,t.y),t.z);vec3 hit=vec3(at+r.xy*d,r.z*d);
    vec3 wall=mix(vec3(.52,.47,.40),vec3(.60,.60,.58),hashQ(vec2(id,3.)));if(hashQ(vec2(id,8.))>.75)wall*=vec3(.75,.86,.95);
    vec3 surface=wall;
    if(d==t.y)surface=r.y>0.?vec3(.72):vec3(.20,.15,.10);
    // A photographed room, projected from its centre onto the box.
    float pickR=hashQ(vec2(id,53.)),layerR=shop<.5?8.+floor(pickR*5.99):shop<1.5?floor(pickR*7.99):14.+step(.5,pickR);
    vec3 dirR=hit-vec3(roomSize.x*.5,1.45,depth*.5);
    vec2 uvR=vec2(atan(dirR.x,dirR.z)*.15915494+hashQ(vec2(id,59.)),.5+asin(clamp(dirR.y/length(dirR),-1.,1.))*.31830989);
    vec3 photoR=textureLod(roomSet,vec3(uvR,layerR),clamp(log2(length(vViewPosition)*.05),0.,5.)).rgb;
    surface=mix(photoR*1.9,photoR*surface*3.,shop>.5?.12:.3);
    // Shop windows show a photographed display 0.5 m behind the glass.
    vec3 dispC=vec3(0.);vec2 pD=vec2(.5);float isDisp=0.;
    if(shop>.5&&shop<1.5){
     float layerD=floor((shop-1.)*100.+.5)-1.;
     // The square picture covers the pane without stretching. Each pane shows its own
     // part of it, and the shift behind the glass ends softly before the picture does.
     float spanD=max(size.x,size.y)*1.22;vec2 roomD=(1.-size/spanD)*.5,seatD=(vec2(hashQ(vec2(id,89.)),.35)-.5)*2.*max(roomD-.09,vec2(0.)),leftD=roomD-abs(seatD);
     pD=.5+seatD+(vMetre-size*.5)/spanD+leftD*tanh(r.xy*(.32/r.z)/spanD/leftD);
     dispC=textureLod(dispSet,vec3(clamp(pD,.002,.998),layerD),clamp(log2(aaF/spanD*512.)-.7,0.,6.)).rgb;isDisp=1.;
    }
    float inner=mix(.9,.30,smoothstep(0.,depth,hit.z));
    float on=shop>.5?1.:step(hashQ(vec2(id,17.)),.46);
    vec3 lampC=mix(vec3(1.,.70,.40),vec3(.92,.96,1.),step(.72,hashQ(vec2(id,23.))));
    // Window dressing by pane identity: nets, drapes, roller blinds, plants, or nothing.
    float cv=shop>.5?2.:hashQ(vec2(id,31.)),cov=0.,hueC=hashQ(vec2(id,61.)),fold=.5+.5*sin(vMetre.x*(24.+20.*hashQ(vec2(id,63.)))+hashQ(vec2(id,67.))*6.);
    vec3 cloth=vec3(.72,.70,.64);float glassK=1.,roomK=1.,sashK=0.;
    if(cv<.30){float dz=min(vMetre.x,size.x-vMetre.x)/max(.4,size.x);cov=smoothstep(.0,.04,.12+.30*hashQ(vec2(id,37.))-dz)*.92;cloth=mix(vec3(.62,.60,.54),.55+.35*vec3(hueC,fract(hueC*3.7),fract(hueC*7.1)),step(.45,hueC))*(.7+.3*fold);}
    else if(cv<.52){float net=.5+.5*sin(vMetre.y*140.)*sin(vMetre.x*110.);cov=(.58+.22*net)*smoothstep(-.02,.05,size.y*.93-vMetre.y);cloth=vec3(.78,.77,.73)*(.82+.2*fold);}
    else if(cv<.63){float lev=size.y*(.25+.6*hashQ(vec2(id,71.)));cov=smoothstep(.02,-.01,vMetre.y-(size.y-lev))*.96;cloth=mix(vec3(.74,.70,.60),vec3(.62,.64,.66),step(.5,hueC))*(.86+.14*step(.5,fract(vMetre.y*22.)));}
    else if(cv<.72){float lf=.26+.22*hashQ(vec2(id,73.)),h=vMetre.y/size.y,b=h-lf+.06*sin(vMetre.x*(17.+10.*hueC)+id)+.05*sin(vMetre.x*41.+id*3.);cov=smoothstep(.02,-.02,b)*smoothstep(-.05,.02,vMetre.y-.04)*step(.35,hashQ(vec2(floor(vMetre.x*9.),id)));cloth=vec3(.045,.10,.03)*(.6+.8*hashQ(floor(vMetre*vec2(37.,31.))));}
    if(cv>=.72&&cv<.80){glassK=.45;sashK=smoothstep(.03,.0,abs(vMetre.y-size.y*.55))*.8;}
    else if(cv>=.80&&cv<.86){float oh=step(vMetre.x,size.x*.5);glassK=mix(1.,.12,oh);roomK=mix(1.,1.7,oh);sashK=smoothstep(.04,.015,abs(vMetre.x-size.x*.5));}
    else if(cv>=.86&&cv<.93){float ox=floor(vMetre.x/max(.2,size.x/3.)),oh2=.08+.3*hashQ(vec2(id+ox,79.)),ow=hashQ(vec2(id+ox,83.));float inO=step(abs(fract(vMetre.x/max(.2,size.x/3.))-.5),.05+.1*ow)*step(vMetre.y,oh2)*step(.04,vMetre.y);cov=inO;cloth=.15+.6*vec3(hashQ(vec2(ox,id)),hashQ(vec2(ox,id+1.)),hashQ(vec2(ox,id+2.)));}
    vec3 dayIn=surface*townWall*.115*townDay*inner*smoothstep(4.5,0.,hit.z);
    vec3 nightIn=surface*lampC*on*(shop>.5?.34:.17)*inner*(photoSurface>.5?.16:1.);
    vec3 room=dayIn+nightIn*mix(1.,.55,townDay);
    room=mix(room,cloth*(townWall*.30*townDay+lampC*on*.05*(photoSurface>.5?.2:1.)),cov);room*=roomK;
    if(isDisp>.5)room=dispC*mix(vec3(1.),lampC,.3)*(.40+.16*(1.-townDay))*(photoSurface>.5?.6:1.);
    // Slightly uneven panes break up the reflected sky.
    vec2 skew=vec2(hashQ(vec2(id,41.)),hashQ(vec2(id,43.)))-.5;
    vec3 Nr=normalize(N+R3*skew.x*.05+vec3(0.,skew.y*.03,0.)),Rf=reflect(I,Nr);float cosT=clamp(-dot(I,Nr),0.,1.),F=(.075+.94*pow(1.-cosT,5.))*(.85+.3*sin(vMetre.x*3.1+id*7.)*sin(vMetre.y*2.3+id*3.));
    vec3 sky=photoSurface>.5?textureLod(townPano,vec2(fract(.5+atan(Rf.z,Rf.x)*.15915494),.5+asin(clamp(Rf.y,-1.,1.))*.31830989),1.).rgb:mix(vec3(.55,.62,.68),vec3(.35,.5,.75),clamp(Rf.y,0.,1.))*townDay;
    float roof=(13.-vWorldQ.y)/30.,open=smoothstep(-.05,.08,Rf.y/max(.05,length(Rf.xz))-roof);
    // Fronts across the street: storeys and bays in the mirrored direction.
    vec2 dir=vec2(atan(Rf.z,Rf.x)*9.,Rf.y/max(.12,length(Rf.xz))*7.+vWorldQ.y*.33);vec2 cl=fract(dir)-.5;
    float hole=smoothstep(.31,.20,abs(cl.x))*smoothstep(.38,.26,abs(cl.y))*(.5+.5*hashQ(floor(dir)+3.));vec3 across=townWall*mix(.3,1.,townDay)*(.55+.55*hashQ(vec2(floor(dir.x/4.),3.)))*mix(1.,.34,hole);
    F*=glassK;outgoingLight=mix(mix(room*(1.-F)+mix(across,sky,open)*(F*1.5+.03*glassK)+reflectedLight.directSpecular,vec3(.5,.49,.45)*(townWall*.35*townDay+.03),sashK),lit,frameF);
   }
   #include <opaque_fragment>
  `)
 }
 m.customProgramCacheKey=()=>'site-glass'
 return m
}
