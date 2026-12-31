// Photographic surfaces, build 0.110. Shared uniforms and shader blocks that
// replace the look of road, foliage and lamp light in the photographic mode.
// Every block sits behind the uniform photoSurface, so the original mode
// keeps its own arithmetic.
import * as T from 'three'

export const surfaceUniforms={
 photoSurface:{value:0},
 surfaceSet:{value:null},landSet:{value:null},landSnow:{value:0},rainClock:{value:0},rainFall:{value:0}
}
// One array texture for asphalt, its normals and turf. The road material is
// already close to the sixteen samplers that WebGL guarantees, so everything
// that a road needs shares it. Alpha of the asphalt: how long road paint
// survives there. Layers 3 and 4: eight aerial pictures of used asphalt.
export async function surfaceAssets(){
 const files=['tarmac.jpg','tarmac-n.jpg','turf.jpg'],size=2048,layers=7
 const [paint,wear,road,...images]=await Promise.all(['site-paint.jpg','site-wear.jpg','site-road.jpg',...files].map(f=>new T.ImageLoader().loadAsync('public/'+f)))
 const data=new Uint8Array(size*size*4*layers),c=document.createElement('canvas')
 c.width=c.height=size
 const g=c.getContext('2d',{willReadFrequently:true})
 // Bottom row first, as an ordinary flipped texture upload.
 g.setTransform(1,0,0,-1,0,size)
 const pixels=(...draw)=>{g.drawImage(...draw);return g.getImageData(0,0,size,size).data}
 images.forEach((image,i)=>data.set(pixels(image,0,0,size,size),i*size*size*4))
 const lay=(source,layer,channel)=>{for(let k=0,o=layer*size*size*4+channel;k<size*size*4;k+=4)data[o+k]=source[k]}
 lay(pixels(paint,0,0,size,size),0,3)
 const tile=wear.width;for(let i=0;i<8;i++)lay(pixels(wear,0,i*tile,tile,tile,0,0,size,size),3+(i>>2),i&3)
 // Eight wearing courses of 1 m x 1 m, four times on a layer, brightness only.
 const metre=road.width,four=i=>{for(const [x,y] of [[0,0],[1,0],[0,1]])g.drawImage(road,0,i*metre,metre,metre,x*size/2,y*size/2,size/2,size/2);return pixels(road,0,i*metre,metre,metre,size/2,size/2,size/2,size/2)}
 for(let i=0;i<8;i++)lay(four(i),5+(i>>2),i&3)
 const t=new T.DataArrayTexture(data,size,size,layers)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 t.onUpdate=()=>{t.image.data=null;t.onUpdate=null}
 return t
}
// Six aerial pictures of ground, 6 x 6 m each: track dry, muddy, stony,
// forest clearing, meadow, dry verge. Two more hold the stains of pavements,
// European and American, as brightness around a mean of .214.
export async function landAssets(){
 const [image,walks]=await Promise.all(['public/land-c.jpg','public/walk-c.jpg'].map(f=>new T.ImageLoader().loadAsync(f))),Q=1280,n=8,A=new Uint8Array(Q*Q*4*n),c=document.createElement('canvas');c.width=c.height=Q
 const g=c.getContext('2d',{willReadFrequently:true});g.setTransform(1,0,0,-1,0,Q)
 for(let i=0;i<n;i++){i<6?g.drawImage(image,i%3*Q,(i/3|0)*Q,Q,Q,0,0,Q,Q):g.drawImage(walks,(i-6)*Q,0,Q,Q,0,0,Q,Q);A.set(g.getImageData(0,0,Q,Q).data,i*Q*Q*4)}
 const t=new T.DataArrayTexture(A,Q,Q,n);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.MirroredRepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 t.onUpdate=()=>{t.image.data=null;t.onUpdate=null};return t
}
export const landGLSL=`
 // Two turned copies hide the tile. rgb: colour, a: brightness as height.
 vec4 landAt(vec2 p,float layer,float pick){
  vec2 q=mat2(.799,.602,-.602,.799)*p*.151+vec2(.37,.71);
  vec3 a=texture(landSet,vec3(p/6.,layer)).rgb,b=texture(landSet,vec3(q,layer)).rgb;
  float la=dot(a,vec3(.3,.6,.1)),lb=dot(b,vec3(.3,.6,.1)),k=smoothstep(-.12,.12,pick-.5+(lb-la)*1.2);
  vec3 c=mix(a,b,k);return vec4(c,clamp(mix(la,lb,k)*4.,0.,1.));
 }
`
export function installSurfaces(t,land){surfaceUniforms.surfaceSet.value=t;surfaceUniforms.landSet.value=land}

// Road history. Each place has four pictures and a length of one stretch. Two
// overlapping rows of stretches fade into each other, mirrored at random.
// Profiles: German, American, Chinese street, motorway, race track, junction,
// test city, service area.
export const roadHistory=`
   const int wearPick[32]=int[32](0,1,1,3, 2,3,1,3, 4,4,1,4, 5,5,5,4, 6,6,5,6, 7,1,4,7, 4,5,4,1, 1,3,4,1);
   const float wearRun[8]=float[8](13.,15.,31.,43.,26.,8.,29.,17.);
   float mirrorG(float x){return abs(fract(x*.5)*2.-1.);}
   float wearG(vec2 p,int prof){
    float run=wearRun[prof],v=0.,tri=1.-abs(2.*fract(p.y/run)-1.),w=smoothstep(.12,.30,tri);
    vec2 q=p/8.,dx=dFdx(q),dy=dFdy(q);
    for(int k=0;k<2;k++){
     float a=k==0?w:1.-w;if(a<.004)continue;
     float id=floor(p.y/run+.5*float(k))+37.*float(k);
     float h=pickLight(vec2(id,float(prof)*13.+5.)),j=pickLight(vec2(id*3.,float(prof)*7.+61.));
     int tile=wearPick[prof*4+int(fract(h*7.31+j*3.7)*3.999)],part=tile&3;
     vec4 all4=textureGrad(surfaceSet,vec3(mirrorG(q.x+h*2.),mirrorG(q.y+j*2.),float(3+(tile>>2))),dx,dy);
     v+=a*log(max((part==0?all4.r:part==1?all4.g:part==2?all4.b:all4.a)*1.992,.06));
    }
    return exp(v);
   }
`
export const roadHeader=`
 uniform sampler2DArray surfaceSet;
 uniform float photoSurface,rainClock,rainFall;
 float clearS=0.,slushS=0.;
 vec3 tarmacAt(vec2 p){return texture(surfaceSet,vec3(p,0.)).rgb;}
 float relativeLuma(float c){return 4.*c*c;}
 ${roadHistory}
 float fieldP(vec2 p){vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);return mix(mix(pickLight(i),pickLight(i+vec2(1.,0.)),f.x),mix(pickLight(i+vec2(0.,1.)),pickLight(i+1.),f.x),f.y);}
 // Expanding ring normals from drops that hit standing water.
 vec2 ripples(vec2 p,float t){
  vec2 slope=vec2(0.);
  for(int k=0;k<3;k++){
   vec2 q=p*(3.1+1.7*float(k))+vec2(17.3,5.1)*float(k),id=floor(q);
   vec3 h=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9))))*43758.5453);
   float age=fract(t*(.9+.5*h.z)+h.x);
   vec2 d=fract(q)-.25-.5*h.xy;
   float r=length(d),w=(r-.42*age)*38.;
   slope+=d/max(r,.01)*sin(clamp(w,-9.42,9.42))*exp(-w*w*.06)*(1.-age)*(1.-age)*step(.25,h.y);
  }
  return slope;
 }
`
// Neutral, aged asphalt in measured albedo. Two rotated copies of a 2 m scan
// cross-fade by a slow field, which removes the visible tile. Cracks, seals and
// patches come from photographs, not from the drawn ones of the first course.
export const roadAlbedo=`
 vec2 photoSlope=vec2(0.);
 float photoWater=0.,photoRough=.9,settP=0.;
 if(photoSurface>.5){
  vec2 gm=worldP.xz;
  const mat2 turnP=mat2(.799,.602,-.602,.799);
  float broadP=relativeLuma(tarmacAt(gm*.0171+.41).g);
  float mottleP=relativeLuma(tarmacAt(gm*.083+.17).g);
  float selectP=smoothstep(.94,1.06,relativeLuma(tarmacAt(gm.yx*.047+.63).g));
  vec2 ua=gm*.5,ub=turnP*gm*.437+vec2(.37,.71);
  vec3 scanA=tarmacAt(ua),scanB=tarmacAt(ub);
  vec3 scanP=mix(scanA,scanB,selectP);
  float aggregateP=relativeLuma(scanP.r);
  vec2 slopeA=texture(surfaceSet,vec3(ua,1.)).xy*2.-1.,slopeB=(texture(surfaceSet,vec3(ub,1.)).xy*2.-1.)*turnP;
  photoSlope=mix(slopeA,slopeB,selectP)*1.25;
  newP=0.;seamP=0.;crackP=0.;damageP*=.3;
  float oldP=wearG(roadCoords,highwayP>.5?3:country>.5?0:7),sealP=smoothstep(.36,.20,oldP);
  // Resurfaced lengths of one to two blocks differ in age and tone.
  float span87=roadCoords.y/93.+.31*step(0.,roadCoords.x);
  float ageP=pickLight(vec2(floor(span87)+19.,step(0.,roadCoords.x)*7.+3.));
  float jointP=1.-smoothstep(.02,.06+fwidth(roadCoords.y),abs(fract(span87)-.0004)*93.);
  vec3 stoneP=mix(vec3(.103,.1015,.0985),vec3(.121,.1195,.1155),highwayP);
  stoneP=mix(stoneP,vec3(.113,.1085,.100),country);
  stoneP*=vec3(.97,.955,.93)*mix(.90,1.09,ageP);
  // Traffic polishes two tracks per lane and leaves an oil line between them.
  float trackP=(1.-smoothstep(.10,.52,path))*(1.-smoothstep(11.9,13.2,abs(roadCoords.x)));
  float oilP=exp(-lane*lane*7.)*(.35+.65*smoothstep(.93,1.07,mottleP))*(1.-smoothstep(11.9,13.2,abs(roadCoords.x)));
  float shadeP=(1.+.55*(broadP-1.))*(1.+.55*(mottleP-1.))*oldP;
  shadeP*=1.-.12*trackP-.19*oilP-.12*jointP;
  // Rare braking marks in single wheel paths.
  vec2 skidCell=vec2(floor(abs(roadCoords.x)/3.7)*sign(roadCoords.x)+31.,floor(roadCoords.y/23.));
  float skidA=pickLight(skidCell+vec2(3.,71.)),skidF=fract(roadCoords.y/23.);
  float skidP=step(.86,skidA)*(1.-smoothstep(.055,.105,abs(path-.02)))*smoothstep(.12,.42,skidF)*(1.-smoothstep(.62,.66+.2*skidA,skidF));
  shadeP*=1.-.42*skidP*(.6+.4*aggregateP)*smoothstep(3.7,2.,0.);
  vec3 baseP=stoneP*shadeP;
  // Fresh repairs are bituminous and dark, older ones bleach.
  vec3 repairP=mix(vec3(.056,.0565,.058),vec3(.112,.1105,.108),smoothstep(.45,.89,bP))*mix(1.,mottleP,.25);
  baseP=mix(baseP,repairP,newP*.92);
  aggregateP=mix(aggregateP,1.+.8*(aggregateP-1.),newP);
  baseP*=mix(1.,pow(aggregateP,1.22),.93);
  baseP*=(1.-.62*seamP)*(1.-.74*crackP);
  baseP*=mix(1.,clamp(.66+4.4*(spallP.g-.5),.42,1.65),damageP);
  baseP*=1.-.24*gutter*city;
  // Outside the town no kerb holds the border. It crumbles, soil and grass
  // creep over it, and site traffic drags mud onto the road.
  float openP=stripSpan>1.?stripSpan-abs(roadCoords.x):99.,outsideP=smoothstep(286.,292.,roadCoords.y)*(1.-smoothstep(4480.,4600.,roadCoords.y));
  if(outsideP>.01&&openP<4.6){
   float n1=fieldP(gm*1.7),n2=fieldP(gm*7.9+3.),n3=fieldP(gm*.37+11.),siteP=step(0.,roadCoords.x)*smoothstep(292.,304.,roadCoords.y)*(1.-smoothstep(408.,424.,roadCoords.y));
   vec3 soilP=vec3(.150,.126,.095)*mix(1.,aggregateP,.8)*(.8+.4*n2);
   vec3 blade1=texture(surfaceSet,vec3(gm*.53,2.)).rgb,blade2=texture(surfaceSet,vec3(gm.yx*.171+.3,2.)).rgb;
   vec3 grassP=mix(vec3(.172,.138,.077),vec3(.080,.101,.031),clamp(.6+.9*(blade1.g-.42)+.9*(blade2.g-.42),0.,1.))*mix(1.,4.*blade1.r*blade1.r,.8);
   float d=openP-outsideP*((highwayP>.5?.10:.22)*n1*n1+.09*n2+siteP*.55*n3*n1);
   float bare=1.-smoothstep(-.02,.03+fwidth(openP),d),dust=(1.-smoothstep(0.,mix(.7,2.6,siteP),d))*(.2+.65*n1*mix(1.,n3*1.5,siteP));
   baseP*=1.-.30*(1.-smoothstep(0.,.09,d));
   float e=max(bare,dust*smoothstep(.38,.74,scanP.r*.9+.3*n2))*outsideP;
   baseP=mix(baseP,mix(soilP,grassP,bare*smoothstep(.40,.62,n1+.25*n2-.35*siteP)),e);sealP*=1.-e;
   float mudP=siteP*smoothstep(.45,.8,n3+.25*n2)*(.35+.65*trackP)*(1.-smoothstep(3.,4.6,openP));
   baseP=mix(baseP,soilP,mudP*.62*smoothstep(.30,.62,scanP.r+.2*n1));
  }
  // One block of the boulevard keeps its granite setts, laid in courses
  // across the carriageway with bituminous joints.
  settP=step(abs(worldP.x),8.62)*step(worldP.z,-88.)*step(-168.,worldP.z);
  if(settP>.5){
   vec2 footS=fwidth(gm);float rowS=floor(gm.y/.125),shiftS=pickLight(vec2(rowS+400.,17.));
   float colS=(gm.x+20.)/.185+shiftS*7.;float widthS=.5+.16*(pickLight(vec2(floor(colS),rowS+400.))-.5);
   vec2 inS=vec2(fract(colS)-.5,fract(gm.y/.125)-.5)*vec2(.185,.125);
   vec2 halfS=vec2(.185*widthS-.005,.0565),dS=halfS-abs(inS);
   float idS=pickLight(vec2(floor(colS)+3.,rowS+911.)),fadeS=1.-smoothstep(.035,.11,max(footS.x,footS.y));
   float bodyS=smoothstep(-.004,.009+max(footS.x,footS.y)*.6,min(dS.x,dS.y));
   vec3 graniteS=mix(vec3(.125,.121,.115),vec3(.215,.207,.196),idS)*mix(vec3(1.),mix(vec3(1.10,.97,.88),vec3(.92,.98,1.05),pickLight(vec2(rowS+70.,floor(colS)))),.6);
   graniteS*=mix(1.,aggregateP,.6)*(1.+1.2*(broadP-1.))*(1.+.9*(mottleP-1.))*(1.-.10*trackP-.15*oilP);
   baseP=mix(vec3(.142,.138,.131)*(1.+1.2*(broadP-1.))*(1.+.9*(mottleP-1.)),mix(vec3(.040,.039,.037),graniteS,bodyS),fadeS);
   vec2 domeS=smoothstep(vec2(.030),vec2(0.),dS)*sign(inS);
   photoSlope=mix(photoSlope*.5,photoSlope*.7+domeS*.62+(vec2(idS,pickLight(vec2(floor(colS),rowS+55.)))-.5)*.12,fadeS*.9);
  }
  // Water darkens the pores first, then collects in tracks, gutters and
  // broad depressions.
  float hollowP=1.9*(1.-broadP)+1.5*(1.-mottleP)+.10*trackP+.26*gutter*city+.30*damageP-.16*newP;
  photoWater=smoothstep(.93,1.16,wet+hollowP+.05*(1.-aggregateP))*smoothstep(.12,.4,wet);
  baseP*=mix(1.,mix(.47,.38,photoWater),smoothstep(0.,.45,wet));
  // The original pass keeps its own snow cover arithmetic.
  diffuseColor.rgb=mix(baseP,diffuseColor.rgb,smoothstep(0.,.12,snowAmount));
  photoRough=mix(.70-.14*settP+.28*scanP.b,.84,.3)-.055*trackP-.05*oilP;photoRough=mix(photoRough,.44,sealP*(1.-settP));
  photoSlope*=(1.-.7*sealP)*(1.-smoothstep(0.,.3,snowAmount));
 }
`
export const roadRoughness=`
 if(photoSurface>.5){
  float filmP=smoothstep(.05,.6,wet);
  roughnessFactor=mix(photoRough,mix(.40,.055,photoWater),filmP*(1.-snowAmount));
  roughnessFactor=mix(roughnessFactor,mix(mix(.93,.62,slushS),.30,clearS),smoothstep(.05,.4,snowAmount));
 }
`
// The road is a horizontal plane, so world x/z are its tangent frame.
export const roadNormal=`
 if(photoSurface>.5){
  vec2 slopeP=photoSlope*mix(1.,mix(.55,.05,photoWater),smoothstep(.05,.5,wet));
  if(photoWater>.05&&rainFall>.01&&distP<24.)slopeP+=ripples(worldP.xz,rainClock)*.13*photoWater*rainFall*(1.-distP/24.);
  normal=normalize((viewMatrix*vec4(normalize(vec3(slopeP.x,1.,slopeP.y)),0.)).xyz);
 }
`
// Wet asphalt reflects the planar pass. The lobe of a rough film is far
// longer than wide at grazing view, so the taps spread along the vertical.
export const roadMirror=`
 if(photoSurface>.5&&wet>.001){
  vec2 q=vec2(gl_FragCoord.x/resolution.x,1.-gl_FragCoord.y/resolution.y);
  float cosP=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  // Stones stand out of the thin film. Their tilt keeps the grazing
  // reflection far below the one of a closed water surface.
  float fresnelP=.02+.98*pow(1.-sqrt(min(1.,cosP*cosP+.034*(1.-photoWater))),5.);
  float filmP=smoothstep(.05,.6,wet)*(1.-smoothstep(.05,.4,snowAmount));
  vec3 nW=inverseTransformDirection(normal,viewMatrix);
  vec2 bendP=vec2(dot(nW.xz,vec2(viewMatrix[0][0],viewMatrix[2][0])),dot(nW.xz,-vec2(viewMatrix[0][2],viewMatrix[2][2])));
  q+=bendP*vec2(.05,.30);
  float spreadP=mix(.17,.008,photoWater),lodP=clamp(log2(spreadP*108.),.3,3.7);
  float startP=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*.3-.15;
  vec3 mirrorP=vec3(0.);float sumP=0.;
  for(int i=0;i<7;i++){
   float t=(float(i)-3.+startP)/3.5,g=exp(-2.2*t*t);
   mirrorP+=min(textureLod(reflection,clamp(q+vec2(startP*.012*spreadP,t*spreadP),vec2(.002),vec2(.998)),lodP).rgb,vec3(14.))*g;sumP+=g;
  }
  mirrorP/=sumP;
  // A rough film scatters part of the lobe back into the pores.
  float strengthP=filmP*mix(.62,1.,photoWater);
  outgoingLight-=reflectedLight.indirectSpecular*strengthP;
  outgoingLight=max(outgoingLight,vec3(0.))*(1.-fresnelP*strengthP)+mirrorP*fresnelP*strengthP;
 }else `
