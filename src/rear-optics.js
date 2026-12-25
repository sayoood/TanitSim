// Rear lamp optics inside the existing fitted covers in coachwork.js.
// Integrate the overlap of a camera pixel with each emitter in metres.
// The tail and stop bands have separate areas, even when JPEG clips red.
export const rearHeader=`
 uniform float rearOptics;
 float guideArea(float u,float halfWidth,float pixel){
  float hi=min(halfWidth,u+.5*pixel);
  float lo=max(-halfWidth,u-.5*pixel);
  return max(0.,hi-lo)/pixel;
 }
`
export const rearLayer=`
 if(rearOptics>.5&&z>1.17&&y>.47&&y<2.22&&
    (runningTail+braking+abs(blinker))>.5){
  vec3 direction=normalize(eyeInCar-shell);
  float cone=smoothstep(.03,.81,direction.z)*(1.-.56*smoothstep(.16,.58,abs(direction.y)));
  vec3 redLED=vec3(1.,.006,.002);
  vec3 emission=vec3(0.);
  if(tailSurface>.0&&abs(y-lensY)<.39&&ax>.31&&ax<1.03){
   float px=lampFoot.x,py=lampFoot.y;
   float x0=tailSpec.x+.012,x1=tailSpec.y-.014;
   float width=x1-x0;
   float u=ax-x0,dy=y-lensY;
   float fraction=clamp(u/width,0.,1.);
   float strip=guideArea(u-.5*width,.5*width,px);
   float stop,guide,turn,scatter;
   if(cargo>.5){
    // Paired vertical pipes mounted on the van's rear pillars.
    float pipe=guideArea(dy-.067,.184,py);
    float rail=abs(u-.5*width)-.047;
    guide=pipe*guideArea(rail,.016,px)+strip*guideArea(dy-.25,.015,py);
    stop=strip*guideArea(dy-.093,.133,py);
    turn=strip*guideArea(dy+.192,.044,py);
    scatter=strip*pipe*exp(-abs(rail)*35.);
   }else{
    // An upper swept light guide, return at the outer edge, separate
    // segmented stop bank and a lower clear amber section.
    float tip=fraction*fraction*fraction;
    float sweep=.014+.013*fraction-.031*tip;
    float beam=dy-sweep;
    float blade=guideArea(beam,.014,py);
    float upright=guideArea(u-width+.014,.013,px)*guideArea(beam-.02,.022,py);
    guide=max(strip*blade,upright);
    float phase=fract(10.*fraction);
    float segmentation=mix(smoothstep(.025,.092,phase)*(1.-smoothstep(.908,.975,phase)),.88,smoothstep(.004,.027,px));
    stop=strip*guideArea(beam+.024,.022,py)*(.42+.66*segmentation);
    turn=guideArea(u-.638*width,.346*width,px)*guideArea(dy+.032,.014,py);
    scatter=strip*exp(-abs(beam)*43.);
   }
   float indicate=step(.51,sign(shell.x)*blinker);
   float amber=indicate*turn;
   // Account for partial pixel coverage once. Suppress spill across the cover on close passes.
   float clipLens=smoothstep(-max(px,py)*.55-.002,.002,ledge);
   float level=runningTail*(1.95*guide+.117*scatter)+braking*(3.45*stop+1.34*guide+.37*scatter);
   float transmitted=level/(1.+.08*level);
   emission=tailSurface*clipLens*(redLED*transmitted*(1.-amber)+vec3(3.21,1.23,.006)*amber);
  }
  if(braking>.5&&ax<.32){
   float center=mix(rearRim.x+.039,rearRim.y-.025,step(.5,rearFit.w));
   float high=mix(center+.012*shell.x*shell.x,2.035,cargo);
   float mount=mix(rearSupport,smoothstep(2.07,2.24,z),cargo);
   float row=guideArea(shell.x,.194,lampFoot.x);
   float height=guideArea(y-high,.014,lampFoot.y);
   emission+=redLED*mount*row*(4.1*height+.34*exp(-abs(y-high)*46.));
  }
  outgoingLight+=emission*cone*exposed;
 }
`