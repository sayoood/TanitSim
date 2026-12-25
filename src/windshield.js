// Approximate windshield envelope in the normalized vehicle coordinate system.
// [lower rim y, upper rim y, bottom half width, top half width,
//  front z at the bottom, depth to the top, side curvature, seat distance].
// tools/windshield-profile.py samples the original six textured GLBs.
export const windshields={
 'realistic-modern-car':[1.079,1.385,.679,.53,-1.05,.657,.365,1.215],
 'black-car':[1.008,1.335,.672,.535,-1.036,.67,.402,1.196],
 'luxury-station-wagon':[1.069,1.412,.685,.548,-1.012,.616,.332,1.17],
 'cream-hatchback-car':[1.008,1.324,.675,.518,-.955,.568,.284,1.125],
 'brown-hatchback-car':[1.026,1.369,.672,.525,-.925,.599,.314,1.112],
 'white-delivery-van':[1.28,1.796,.817,.701,-1.802,.498,.257,1.25]
}
export const paneFunctions=`
 uniform sampler2D paneSky;
 uniform vec4 rimY, slopeZ;
 uniform float paneTurn, paneMode;
 varying vec3 eyeInCar;
 float softBox(vec2 p,vec2 size,float r,float aa){
  vec2 b=abs(p)-(size-r);
  float sdf=length(max(b,vec2(.0)))+min(max(b.x,b.y),0.)-r;
  return 1.-smoothstep(-aa,aa,sdf);
 }
`
export const panePass=`
 {
  // Local envelope rejects the hood, side windows, pillars and dark tyres.
  float height=rimY.y-rimY.x;
  vec3 ray=normalize(shell-eyeInCar);
  float scale=clamp(length(vViewPosition)*.00078,.002,.025);
  float relative=shell.y-rimY.x;
  float unit=clamp(relative/height,0.,1.);
  float width=mix(rimY.z,rimY.w,unit);
  float curve=shell.x*shell.x*slopeZ.z;
  float zAtGlass=slopeZ.x+slopeZ.y*(unit-.29*unit*(1.-unit))+curve;
  vec2 edge=vec2(width-abs(shell.x),min(relative-.009*curve,height-relative-.044*curve));
  float seal=min(edge.x,edge.y);
  float weight=smoothstep(-scale,scale,seal)*(1.-smoothstep(.056,.102,abs(shell.z-zAtGlass)))
             *smoothstep(.22,.62,ray.z)*smoothstep(.12,.49,day)
             *(1.-smoothstep(.83,.936,roughnessFactor));
  if(paneMode>.5 && weight>.0){
   // Intersect the inward ray with planes at distinct distances. Moving
   // observers see the mirror cross the seats independently of the dash.
   vec3 path=ray/max(.11,ray.z);
   vec2 cabin=shell.xy-vec2(0.,rimY.x);
   float Z=slopeZ.x-shell.z;
   vec2 seat=cabin+path.xy*(Z+slopeZ.w);
   vec2 dash=cabin+path.xy*max(.025,Z+.43);
   vec2 mirror=cabin+path.xy*(Z+slopeZ.y+.077);
   vec2 farPane=cabin+path.xy*(Z+2.18);
   float back=softBox(farPane-vec2(0.,height*.43),vec2(.594,height*.44),.067,scale*2.);
   float rearPillars=1.-smoothstep(.0,.034,abs(abs(farPane.x)-.469));
   vec3 through=mix(vec3(.012,.017,.021),vec3(.096,.132,.155),back*(1.-rearPillars));
   vec2 chair=vec2(abs(seat.x)-.373,seat.y);
   float cushion=softBox(chair-vec2(0.,-.039),vec2(.211,height*.461),.093,scale);
   float head=softBox(chair-vec2(0.,height*.576),vec2(.122,.091),.049,scale);
   float post=softBox(vec2(abs(chair.x)-.064,chair.y-height*.332),vec2(.008,.066),.004,scale);
   float satin=smoothstep(.02,.115,chair.x)*.012+.006*smoothstep(0.,height,chair.y);
   through=mix(through,vec3(.005,.007,.009)+satin,max(max(head,cushion),post));
   float dashTop=.037-.052*abs(dash.x)+.046*exp(-65.*(dash.x+.368)*(dash.x+.368));
   through=mix(through,vec3(.021,.026,.029),1.-smoothstep(dashTop-scale,dashTop+scale,dash.y));
   float stem=softBox(mirror-vec2(0.,height*.937),vec2(.012,.043),.006,scale);
   float m=softBox(mirror-vec2(0.,height*.831),vec2(.107,.032),.016,scale);
   through=mix(through,vec3(.003,.004,.005),max(m,stem));
   float frit=smoothstep(.0,.012+scale,seal);
   through*=.31+.69*frit;
   vec2 uv=vec2(fract(.5+(atan(R.z,R.x)+paneTurn)*.15915494),.5+asin(clamp(R.y,0.,1.))*.31830989);
   vec3 clouds=min(texture2D(paneSky,uv).rgb,vec3(3.2));
   vec3 skyView=mix(clouds,sky,smoothstep(.22,.85,haze));
   float skyVisible=upward*(1.-inside*wall.a*valid)*(1.-inside*canopy*tree.a);
   vec3 localSky=mix(mix(sky,env,inside),skyView,.91*skyVisible);
   // Schlick reflectance with two air/glass interfaces. The existing surface
   // carries the fine texture and any residual spot light on the panel.
   if(inDeck>.5)localSky=deckReflection;
   float F=.041+.959*grazing;
   float dual=2.*F/(1.+F);
   vec3 sampleLight=mix(through,localSky*vec3(.75,.92,1.),dual);
   vec3 laminated=mix(sampleLight,outgoingLight,.147);
   outgoingLight=mix(outgoingLight,laminated,weight);
  }
 }
`
