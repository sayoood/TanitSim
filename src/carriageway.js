// Main-road paint is sampled in the very same transverse / longitudinal
// coordinates as the wearing course. No separate coplanar stripe meshes.
import {crosses,length,zones} from './sim.js'
const fp=x=>x.toFixed(5)
export const crossingBars=Array.from({length:15},(_,i)=>(i-7)*1.01)
export const highwayEnd=zones[4].s-90,stoneStart=zones[5].s-75,stoneEnd=length-320
export const paintHeader=`
 varying float stripSpan;
 uniform float bareLane,oneLane,campusActive;
 float pigment(float x,float halfSize,float footprint){
  return clamp((halfSize+.5*footprint-abs(x))/footprint,0.,min(1.,2.*halfSize/footprint));
 }
 // Integral over a periodic rectangular dash train. Works across seams.
 float dashIntegral(float s,float cycle,float onLength){
  return floor(s/cycle)*onLength+min(mod(s,cycle),onLength);
 }
 float dashes(float s,float cycle,float onLength,float footprint){
  float t=mod(s,cycle);
  return (dashIntegral(t+.5*footprint,cycle,onLength)-dashIntegral(t-.5*footprint,cycle,onLength))/footprint;
 }
`
export const paintLayer=`
 {
  float station=roadCoords.y;
  float lateral=abs(roadCoords.x);
  float crossWidth=max(fwidth(lateral),.0005);
  float ds=clamp(fwidth(station),.0005,36.);
  float edgeU=stripSpan-lateral;
  float edgeWidth=max(fwidth(edgeU),.0005);
  float crossGap=min(min(abs(station-${fp(crosses[0])}),abs(station-${fp(crosses[1])})),abs(station-${fp(crosses[2])}));
  bool bare=bareLane>.5&&station>${fp(stoneStart)}&&station<${fp(stoneEnd)};
  float curbDistance=-stripSpan-lateral;
  float curbWidth=max(.0005,fwidth(curbDistance));
  // Promenade UVs use the edge of the continuous centre refuge as zero.
  if(stripSpan< -1.){
   float spread=clamp((-stripSpan-7.5)/3.8,0.,1.);
   float gutter87=pigment(curbDistance-.224,.077,curbWidth);
   float separator=pigment(lateral-3.70,.068,crossWidth)*dashes(station-10060.5,10.92,3.64,ds);
   float divider87=pigment(lateral-.18,.057,crossWidth);
   if(spread<.86)divider87*=dashes(station-10060.5,10.92,1.82,ds);
   else separator=0.;
   float opacity87=max(.52*gutter87,max(separator,divider87));
   vec3 tint87=mix(vec3(.58,.55,.49),vec3(.52,.319,.082),spread>.86?divider87:0.);
   diffuseColor.rgb=mix(diffuseColor.rgb,tint87,opacity87*clamp(.65+.44*sector+.21*stain-.28*heavy,.39,1.)*(1.-smoothstep(.2,.83,snowAmount))*(1.-.30*wet));
  }
  if(stripSpan>1.&&!bare&&crossGap>13.12){
   bool townLane=station<290.||station>${fp(length-241)};
   bool dual=station>655.&&station<${fp(highwayEnd)};
   bool rightBank=roadCoords.x>0.;
   bool works=rightBank&&station>298.&&station<414.;
   float edgePaint=pigment(edgeU-.24,.066,edgeWidth);
   if(townLane)edgePaint*=dashes(station,6.,3.7,ds);
   if(works)edgePaint=0.;
   float median=dual?pigment(lateral-.63,.071,crossWidth):
     pigment(lateral-.112,.052,crossWidth);
   // A through vehicle stays at 1.85 m when the outer lane merges.
   // Terminate the dashed separator instead of bending it into its path.
   if(abs(station-oneLane)<29.)median=0.;
   float div=0.;
   if(stripSpan>=7.08&&(!rightBank||station<271.||station>602.)){
    div=pigment(lateral-3.70,.072,crossWidth)*dashes(station,dual?13.:10.,dual?4.7:3.4,ds);
   }
   float stripe=max(max(edgePaint,median),div);
   if(campusActive>.5&&abs(station-464.)<3.7){
    float band=pigment(abs(fract(lateral)-.5),.25,crossWidth);
    float span=pigment(station-464.,1.72,ds);
    stripe=max(band*span,edgePaint);
   }
   float caution=0.;
   if(works){
    float slope=station<335.?.12:0.;
    float along=3.55+.12*max(0.,335.-station);
    caution=pigment(lateral-along,.072,crossWidth+slope*ds)*smoothstep(298.,300.,station);
   }
   float wearFactor=clamp(.65+.44*sector+.21*stain-.28*heavy,.39,1.);
   if(photoSurface>.5){
    float stoneW=texture(surfaceSet,vec3(worldP.xz*.5,0.)).a,coarseW=texture(surfaceSet,vec3(mat2(.6,.8,-.8,.6)*worldP.xz*.23+.37,0.)).a;
    float goneW=.42*smoothstep(.25,.85,coarseW),farW=smoothstep(18.,60.,distP),softW=.09+.8*fwidth(stoneW);
    wearFactor=mix(smoothstep(goneW-softW,goneW+softW,stoneW+.02),1.-goneW,farW)*(.90+.10*coarseW);
   }
   float coverage87=wearFactor*(1.-smoothstep(.2,.83,snowAmount+grade*.08))*(1.-.30*wet);
   vec3 trafficColour=mix(vec3(.58,.55,.49),vec3(.86,.526,.025),caution);
   diffuseColor.rgb=mix(diffuseColor.rgb,trafficColour,coverage87*max(stripe,caution));
  }
 }`
