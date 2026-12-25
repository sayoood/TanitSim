import {first,last} from './court-layout.js'

// Road coordinates are lateral offset and station in metres. Only the
// narrow route changes pitch. Fade before the transitions to the wider roads.
export const weatherSurface=`
 float valley=roadWeather*smoothstep(${first.toFixed(5)},${(first+18).toFixed(5)},roadCoords.y)
                *(1.-smoothstep(${(last-18).toFixed(5)},${last.toFixed(5)},roadCoords.y));
 float pitch=3.7-.66*valley;
 float channel=mod(abs(roadCoords.x),pitch)-.5*pitch;
 float bend=.044*sin(roadCoords.y*.227+.93*sign(roadCoords.x))+.053*sin(roadCoords.y*.072);
 float groove=abs(abs(channel+bend)-.793);
 float waterLevel=0.;
 if(roadWeather>.5 && wet>.0){
  // Use two physical asphalt scans to break up water on the crowned
  // surface. Repairs stand proud. Wear and channel depressions collect water.
  float trough=1.-smoothstep(.04,.375,groove);
  float lower=clamp(.65*corr+.30*grade+.73*grit+.18*mineral,-.47,.47);
  float runoff=valley*smoothstep(2.84,3.32,abs(roadCoords.x));
  float level=wet+.25*trough+.23*runoff+lower-.22*newP+.19*damageP+.05*seamP;
  waterLevel=smoothstep(.83,1.30,level);
  diffuseColor.rgb*=1.+(1.-photoSurface)*wet*(.21-.53*waterLevel+.19*mineral);
 }
`
export const wetRoughness=`
 if(roadWeather>.5 && wet>.0){
  float dampStone=clamp(.46+.085*mineral+.098*grade,.30,.62);
  roughnessFactor=mix(roughnessFactor,mix(dampStone,.115,waterLevel),smoothstep(.06,.68,wet));
 }
`
export const wetMirror=`
 if(roadWeather>.5){
  // The planar pass contains the incident radiance. Vary reflection
  // strength and spread, so only collected water gives a clear image.
  float cosV=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  float F=.0204+.9796*pow(1.-cosV,5.);
  float spread=mix(.013,.0011,waterLevel);
  vec2 du=spread*vec2(.55*mineral+.12*grade,.77*grade+.31*grit);
  vec2 q=vec2(uv.x,1.-uv.y)+du;
  vec2 dy=vec2(0.,spread*1.52);
  vec3 r=texture2D(reflection,q).rgb*.44+
         (texture2D(reflection,q+dy).rgb+texture2D(reflection,q-dy).rgb)*.28;
  float weight=mix(.058,.54,waterLevel)*(.19+.81*F);
  outgoingLight=mix(outgoingLight,r,wet*weight*(1.-snowAmount));
 }else`
export const snowTexture=`
 if(roadWeather>.5){
  // Broad, weathered wheel paths with narrower compressed patches.
  // Local short-lived wheel imprints also appear where traffic changes lane.
  float dirt=texture2D(snowGrain,roadCoords/2.4).r-.634;
  float salt=texture2D(snowGrain,roadCoords*vec2(1.09,.62)+vec2(.34,.95)).r-.634;
  float granules=clamp(.84*dirt+.55*salt+.064*grade,-.37,.285);
  float glaze=1.-smoothstep(.036,.235,groove+.17*granules);
  float wide=1.-smoothstep(.152,.485,groove+.33*granules);
  float raised=1.-smoothstep(.045,.147,abs(groove-.353+.16*granules));
  float gravel=texture2D(snowGrain,roadCoords*vec2(.31,.113)+vec2(.62,.21)).r-.63;
  float traffic=clamp(.649+.117*sin(roadCoords.y*.078+sign(roadCoords.x)*3.11)+.15*debris+.13*grade+.88*gravel,.34,1.);
  float remnant=.07*swept+.047*debris+.055*rime;
  float packed=(.272*glaze+.45*wide)*traffic+.39*footprint+remnant;
  float exposed=clamp(packed+.96*granules*wide+.135*grade*glaze+.173*(speck-.46)*wide,.0,.94);
  // Retain the radial wear on the roundabout and avoid painting
  // longitudinal wheel tracks across junctions without road coordinates.
  float align=valley*(1.-arcMask);
  slushy=mix(slushy,exposed,align);
  shoulder=mix(shoulder,smoothstep(2.7,3.3,abs(roadCoords.x)),align);
  crust=clamp(crust+.52*granules+.047*raised*align+.064*grade*wide,.26,.95);
  vec3 compact=mix(vec3(.139,.134,.122),vec3(.078,.074,.073),glaze*align);
  ice=mix(vec3(.905,.955,.987)*crust,compact*clamp(1.01+granules+.15*grade,.49,1.31),slushy);
 }
`
