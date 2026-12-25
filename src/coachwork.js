// Two passes over the fixed topology. Reject neighbours across a crease,
// bound the physical smoothing radius and keep the original silhouette.
export function panelNormals(pos,norm,ix){
 let n=new Float32Array(norm)
 const accum=new Float32Array(norm.length)
 for(let pass=0;pass<2;pass++){
  accum.set(n)
  for(let k=0;k<ix.length;k+=3)for(let j=0;j<3;j++){
   const a=ix[k+j]*3,b=ix[k+(j+1)%3]*3
   const dot=norm[a]*norm[b]+norm[a+1]*norm[b+1]+norm[a+2]*norm[b+2]
   if(dot<=.873)continue
   const d=(pos[a]-pos[b])**2+(pos[a+1]-pos[b+1])**2+(pos[a+2]-pos[b+2])**2
   const weight=(dot-.873)*6/(1+128*d)
   for(let i=0;i<3;i++){accum[a+i]+=weight*n[b+i];accum[b+i]+=weight*n[a+i]}
  }
  for(let i=0;i<accum.length;i+=3){
   const inv=1/(Math.sqrt(accum[i]**2+accum[i+1]**2+accum[i+2]**2)||1)
   for(let k=0;k<3;k++)n[i+k]=accum[i+k]*inv
  }
 }
 return Int16Array.from(n,t=>Math.round(t*32767))
}
// The rear and side profiles are fitted in normalized vehicle coordinates
// (metres). Rear sill, top, half widths; Z intercept, slope and crown;
// forward and rear side-window edges at the belt and roof, then lamp
// inner edge, outer edge, centre height and height. Cargo doors are solid.
export const panels={
 'realistic-modern-car':[[1.138,1.365,.607,.504],[1.94,3.32,.71,0],[-.784,-.27,1.439,.904],[.488,.877,.862,.135]],
 'black-car':[[1.054,1.322,.632,.519],[1.964,3.53,.54,0],[-.764,-.277,1.388,.83],[.504,.87,.873,.146]],
 'luxury-station-wagon':[[1.029,1.343,.655,.568],[2.242,1.136,.343,1],[-.781,-.284,1.812,1.491],[.447,.888,.889,.153]],
 'cream-hatchback-car':[[1.042,1.292,.666,.532],[1.921,1.233,.512,1],[-.683,-.206,1.423,1.055],[.584,.84,.891,.149]],
 'brown-hatchback-car':[[1.049,1.323,.64,.528],[1.918,1.28,.499,1],[-.697,-.196,1.45,1.026],[.547,.838,.904,.161]],
 'white-delivery-van':[[2.6,2.9,.05,.05],[2.46,.06,.085,2],[-1.53,-1.132,-.46,-.47],[.729,.906,.917,.599]]
}
export const surfaceHeader=`
 uniform vec4 rearRim, rearFit, sideRim, tailSpec;
 uniform float localReflections,fittedTrim,braking,blinker,runningTail;
 varying vec3 carRight, fairN;
 float rimInside(float sdf,float aa){return smoothstep(-aa,aa,sdf);}
 float paneDist(float x,float y,float r){
   vec2 q=vec2(x,y)-r;
   return min(max(-q.x,-q.y),0.)*-1.+r-length(max(-q,vec2(0.)));
 }
`
// Build a separate clear optical surface, unperturbed by the normal map
// on the underlying scan. The colour and depth passes use the same shell.
export const surfaceBase=`
 float ax=abs(shell.x),y=shell.y,z=shell.z;
 float aa=clamp(length(vViewPosition)*.00069,.00135,.019);
 vec2 lampFoot=clamp(fwidth(shell.xy),vec2(.0002),vec2(.16));
 float cargo=step(1.5,rearFit.w);
 float rearT=clamp((y-rearRim.x)/(rearRim.y-rearRim.x),0.,1.);
 float halfRear=mix(rearRim.z,rearRim.w,rearT)+.021*sin(3.14159*rearT);
 float rearZ=rearFit.x-rearFit.y*(y-rearRim.x)-rearFit.z*ax*ax;
 float rearEdge=paneDist(halfRear-ax,min(y-rearRim.x-.036*ax*ax,rearRim.y-y-.045*ax*ax),.039);
 float rearSupport=(1.-smoothstep(.107,.20,abs(z-rearZ)))*(1.-cargo);
 float backPane=rearSupport*rimInside(rearEdge,aa);
 float sideFloor=mix(rimY.x-.018,1.206,cargo)+.019*z+.022*max(0.,z-.42);
 float sideTop=rimY.y-.009-.029*(z-.42)*(z-.42);
 float sideT=clamp((y-sideFloor)/max(.09,sideTop-sideFloor),0.,1.);
 float fore=mix(sideRim.x,sideRim.y,sideT);
 float aft=mix(sideRim.z,sideRim.w,sideT);
 float sideDist=paneDist(min(z-fore,aft-z),min(y-sideFloor,sideTop-y),.05);
 float onSide=smoothstep(.538,.612,ax)*(1.-smoothstep(.833+.046*cargo,.858+.042*cargo,ax));
 float bar=abs(z-.118-.076*sideT)-.047;
 float small=abs(z-(sideRim.z-.407)+.107*sideT)-.019;
 float post=mix(min(bar,small),1.,cargo);
 float sideMask=onSide*rimInside(sideDist,aa);
 float sidePane=sideMask*rimInside(post,aa);
 float frontUnit=clamp((y-rimY.x)/(rimY.y-rimY.x),0.,1.);
 float frontZ=slopeZ.x+slopeZ.y*(frontUnit-.29*frontUnit*(1.-frontUnit))+ax*ax*slopeZ.z;
 float frontEdge=paneDist(mix(rimY.z,rimY.w,frontUnit)-ax,min(y-rimY.x,rimY.y-y-.044*ax*ax),.044);
 float frontSupport=1.-smoothstep(.065,.13,abs(z-frontZ));
 float frontPane=frontSupport*rimInside(frontEdge,aa);
 float glazing=max(frontPane,max(backPane,sidePane));
 float surround=max(onSide*rimInside(sideDist+.024,aa),max(rearSupport*rimInside(rearEdge+.021,aa),frontSupport*rimInside(frontEdge+.019,aa)));
 float seal=clamp(surround-glazing,0.,1.);
 float doorEdge=min(abs(z-.207+.034*(1.-y)),abs(z+.823-.067*(1.-y)*(1.-y)));
 float trailingCut=mix(1.076,1.249,step(1.6,sideRim.z))-.256*(1.-smoothstep(.403,.824,y));
 doorEdge=min(doorEdge,abs(z-trailingCut));
 float sideSheet=smoothstep(.722,.804,ax)*(1.-cargo)*(1.-surround);
 float doorBase=.286+.019*z*z;
 float doorSill=abs(y-doorBase);
 float doorBand=smoothstep(doorBase-.012,doorBase+.005,y)*(1.-smoothstep(sideFloor-.025,sideFloor,y));
 float doorCut=min(doorEdge,max(doorSill,max(z-trailingCut,-.82-z)));
 float gapWidth=clamp(.65*max(fwidth(z),fwidth(y)),aa,.041);
 float brightEdge=onSide*rimInside(sideDist+.024,aa)*(1.-rimInside(sideDist+.014,aa))*(1.-cargo);
 float exposed=1.-smoothstep(.91,.935,roughnessFactor);
 vec3 geometric=normalize(nonPerturbedNormal);
 vec3 scanN=normal;
 vec3 right=normalize(carRight);
 mat3 basis=mat3(right,vec3(0.,1.,0.),vec3(-right.z,0.,right.x));
 vec3 backNormal=normalize(vec3(2.*rearFit.z*shell.x,rearFit.y*(.94+.132*rearT),1.));
 vec3 sideNormal=normalize(vec3(sign(shell.x),mix(.386+.107*sideT,.106,cargo),.063*(z-.29)));
 vec3 frontNormal=normalize(vec3(2.*slopeZ.z*shell.x,slopeZ.y*(.71+.58*frontUnit)/(rimY.y-rimY.x),-1.));
 vec3 paneNormal=backPane>max(frontPane,sidePane)?backNormal:frontPane>sidePane?frontNormal:sideNormal;
 vec3 opticN=normalize(mat3(viewMatrix)*basis*paneNormal);
 float lensX=clamp((ax-tailSpec.x)/(tailSpec.y-tailSpec.x),0.,1.);
 float lensY=tailSpec.z+(.036*lensX-.016)*(1.-cargo);
 float wing=(1.-cargo)*(.056-.132*lensX+.079*lensX*lensX);
 lensY+=wing+mix(-.016,.019,step(1.09,rearRim.x))*lensX;
 float lensSpan=mix(.24+.215*lensX,.476,cargo);
 float ledge=paneDist(min(ax-tailSpec.x,tailSpec.y-ax),tailSpec.w*lensSpan-abs(y-lensY),.018);
 float tailSurface=smoothstep(rearFit.x-.411,rearFit.x-.244,z);
 float housing=tailSurface*rimInside(ledge+.006,aa);
 float tail=housing*rimInside(ledge,aa);
 float lower=1.-smoothstep(.25,.55,y);
 float wheel=(1.-smoothstep(.52,.764,y))*smoothstep(.55,.76,ax)*smoothstep(.81,1.09,abs(z));
 float rubber=wheel*(1.-smoothstep(.015,.074,dot(diffuseColor.rgb,vec3(.333))));
 float shellPaint=exposed*(1.-max(max(surround,housing),max(wheel,lower)));
 if(photoGloss>.5&&coatTint.w>.5){
  // Undo the tint of the original mode, then recoat painted sheet metal.
  // Trim, tyres and glass are dark in the scan and keep their colour.
  vec3 scanC=diffuseColor.rgb/max(diffuse,vec3(.02));
  float scanL=dot(scanC,vec3(.2126,.7152,.0722));
  vec2 hubA=vec2(z-coatAxle.x,y-coatAxle.z),hubB=vec2(z-coatAxle.y,y-coatAxle.z);
  float painted=smoothstep(.09,.30,scanL)*smoothstep(.97,1.0,sqrt(min(dot(hubA,hubA),dot(hubB,hubB)))/coatAxle.z);
  // Compress baked shading so that dark coats keep clean panels.
  vec3 fresh=coatTint.rgb*scanC*mix(1.,.55/max(.22,scanL),.6);
  diffuseColor.rgb=mix(scanC,fresh,painted);
 }
 float bodyWeight=clamp(.17+.37*shellPaint,.0,.58);
 normal=normalize(mix(geometric,scanN,mix(1.-bodyWeight,.095,shellPaint)));
 // Broad pressed panels retain the sharp stamped edges, without the
 // rippled highlights of the baked details in the low-poly normal map.
 vec3 localN=transpose(basis)*inverseTransformDirection(geometric,viewMatrix);
 float straightPanel=pow(max(abs(localN.x),max(localN.y,abs(localN.z))),9.);
 vec3 fair=normalize(mix(geometric,normalize(mat3(viewMatrix)*fairN),shellPaint*.78*straightPanel));
 normal=normalize(mix(normal,fair,shellPaint*.83));
 normal=normalize(mix(normal,opticN,glazing*exposed));
 roughnessFactor=mix(roughnessFactor,clamp(.32+.31*roughnessFactor,.369,.56),shellPaint);
 roughnessFactor=mix(roughnessFactor,.81,rubber);
 metalnessFactor*=1.-.75*shellPaint;
 metalnessFactor=mix(metalnessFactor,.0,max(rubber,surround*exposed));
 roughnessFactor=mix(roughnessFactor,.285,glazing*exposed);
 roughnessFactor=mix(roughnessFactor,.585,seal*exposed);
 // Keep base pigment from the scan. Separate the rubber surround,
 // satin aluminium reveal and the polycarbonate lamp cover.
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.014,.017),seal*exposed);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.168,.181,.186),brightEdge*exposed*.88);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.007,.011,.014),glazing*exposed);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017,.006,.007),housing*exposed);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.219,.004,.006),tail*exposed);
 metalnessFactor=mix(metalnessFactor,.08,housing*exposed);
 roughnessFactor=mix(roughnessFactor,.31,housing*exposed);
`
// The glass is opaque to depth and ID rendering. Approximate transmission
// with dark cabin occlusion and attenuation rather than a second scene pass.
export const surfaceLayer=`
 if(glazing*exposed>.001){
  vec3 ray=normalize(shell-eyeInCar);
  vec2 uv=vec2(fract(.5+(atan(R.z,R.x)+paneTurn)*.15915494),.5+asin(clamp(R.y,0.,1.))*.31830989);
  vec3 blue=photoGloss>.5?sky:mix(sky,min(texture2D(paneSky,uv,1.4).rgb,vec3(1.7)),day*(1.-haze)*.68);
  float occlusion=inside*max(wall.a*valid,tree.a*canopy);
  vec3 reflected=mix(mix(outside,env,inside),blue,upward*(1.-occlusion)*day*.78);
  if(inDeck>.5)reflected=deckReflection;
  float fresnel=.043+.957*grazing;
  float edge=min(min(abs(rearEdge)+1.-backPane,abs(sideDist)+1.-sidePane),abs(frontEdge)+1.-frontPane);
  float transmission=mix(.19,1.,smoothstep(.0,.034,edge));
  vec3 tintGlass=vec3(.69,.85,.89);
  vec3 shade=vec3(.01,.014,.017)*(.26+.74*day);
  float seatZ=z+ray.z*.46;
  vec2 rest=vec2(abs(seatZ-.456)-.515,y-1.11+ray.y*.46);
  float chairs=softBox(rest,vec2(.115,.101),.039,aa)*sidePane;
  float pathDepth=min(3.,.835/max(.28,-ray.z));
  vec2 rearSeat=vec2(abs(shell.x+ray.x*pathDepth)-.412,y+ray.y*pathDepth-1.118);
  chairs=max(chairs,softBox(rearSeat,vec2(.132,.088),.037,aa)*backPane);
  vec3 cabin=mix(shade*(.66+.6*sideT),shade*.21,chairs);
  float film=(2.*fresnel/(1.+fresnel));
  vec3 optical=mix(cabin*transmission,reflected*tintGlass,film);
  if(fittedTrim>.5){
   // Black ceramic border and a satin glazing channel in vehicle metres.
   // Preserve the Fresnel response of the pane away from the border.
   float frit=1.-smoothstep(.013-aa,.026+aa,edge);
   float bead=1.-smoothstep(.001,.0035+aa,abs(edge-.005));
   float silver=bead*min(1.,.0035/aa);
   vec3 binding=(.22+.78*day)*vec3(.006,.008,.01)+reflected*(.019+.1*grazing);
   optical=mix(optical,binding,frit*.92);
   optical+=vec3(.078,.08,.08)*silver*(.045+.955*day);
   // Shading from the lining above side glass and a rear parcel shelf.
   float rail=sidePane*smoothstep(.70,1.,sideT)+backPane*(1.-smoothstep(.02,.24,rearT));
   optical*=1.-.24*rail;
   float sedan=1.-step(.5,rearFit.w);
   float stripHeight=mix(rearRim.y-.025,rearRim.x+.039,sedan);
   vec2 offset=vec2(shell.x,y-stripHeight-.012*shell.x*shell.x);
   float surroundLens=softBox(offset,vec2(.219,.022),.017,aa);
   float third=softBox(offset,vec2(.184,.009),.007,aa);
   vec3 diffuser=vec3(.118,.004,.002)*(.055+.945*day)+(1.-rearOptics)*braking*vec3(1.62,.007,.004);
   vec3 box=mix(binding,diffuser,third);
   optical=mix(optical,box,backPane*surroundLens*.92);
  }
  // Fine demister conductors disappear as soon as they become subpixel.
  float wire=abs(fract(rearT*11.)-.5);
  float spacing=max(.001,fwidth(rearT*11.));
  float trace=(1.-smoothstep(.014,.014+spacing,wire))*(1.-smoothstep(.10,.36,spacing));
  optical=mix(optical,vec3(.142,.068,.025)*(.13+.87*day),trace*backPane*.174*transmission);
  outgoingLight=mix(outgoingLight,optical,glazing*exposed*.957);
 }
 if(housing>.001){
  float t=(y-lensY)/tailSpec.w;
  float bars=.5+.5*cos(lensX*133.+t*4.);
  float facets=.5+.5*sin(191.*t);
  float flute=(.45*facets+.55*bars)*(1.-smoothstep(.003,.011,aa));
  float blade=abs(t-.126+.132*pow(lensX,3.));
  float bright=1.-smoothstep(.014,.049+aa*3.,min(blade,abs(t-.019+.14*pow(lensX,3.))));
  float redLine=bright*rimInside(ledge-.011,aa);
  float pale=softBox(vec2(lensX-.248,t+.139),vec2(.167,.050),.011,aa*3.);
  vec3 reflector=vec3(.221,.014,.012)*(.08+.92*day);
  vec3 cover=mix(vec3(.021,.004,.006),vec3(.091,.118,.145),smoothstep(.106,.29,t))*(.026+.974*day);
  vec3 optics=redLine*reflector*(.51+.65*flute)+pale*vec3(.167,.16,.152)*(.017+.983*day)*(.36+.83*flute);
  outgoingLight=mix(outgoingLight,outgoingLight*(.59+.22*flute)+optics+cover*.59,tail*exposed);
  if(fittedTrim>.5&&rearOptics<.5){
   // Emit only from the actual lens. Keep the indicator optically
   // separate so its amber pulse remains distinct during braking.
   float fit=rimInside(ledge-.006,aa);
   float stop=1.-smoothstep(.056,.123+aa*4.,abs(t-.078+.124*pow(lensX,3.)));
   float turn=step(.51,sign(shell.x)*blinker);
   float signalBand=turn*mix(smoothstep(.35,.48,lensX),1.,cargo)*(1.-smoothstep(.033,.077+aa*4.,abs(t+.175)));
   vec3 glowing=vec3(1.,.007,.004)*(braking*(.31+1.24*stop+.56*redLine)+runningTail*(.094+.52*redLine));
   glowing=mix(glowing,vec3(3.35,.71,.008),signalBand);
   outgoingLight+=glowing*(.72+.35*flute)*fit*tail*exposed;
  }
 }
 if(exposed>.001){
  float gap=(1.-smoothstep(.0012,.0036+gapWidth,doorCut))*min(1.,.0048/gapWidth);
  float fine=min(1.,.0033/aa);
  float door=sideSheet*doorBand*(1.-smoothstep(.36,.92,wheel));
  float rearHalf=.641+.031*smoothstep(.452,1.05,y);
  float bottom=.496+.027*ax*ax;
  float boot=paneDist(rearHalf-ax,y-bottom,.054);
  float hatch=tailSurface*(1.-cargo)*(1.-smoothstep(rearRim.x-.019,rearRim.x+.019,y));
  float seam=hatch*(1.-smoothstep(.0013,.0033+aa,abs(boot)));
  float returnLight=hatch*(1.-smoothstep(.001,.0024+aa,abs(boot+.005)));
  float trim=hatch*(1.-smoothstep(.001,.004+aa,abs(y-.468+.014*ax)))*smoothstep(.57,.706,ax);
  outgoingLight+=vec3(.026,.028,.03)*returnLight*fine*day;
  outgoingLight*=1.-max(max(gap*door,seam),trim)*fine*.736*exposed;
 }
`
