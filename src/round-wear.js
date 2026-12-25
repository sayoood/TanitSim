// Use the very same tangent radii and splitter stations as the route and
// contact geometry. Units are metres. No texture allocation per camera.
import {hub,zc,lane,splitter} from './round.js'
const f=n=>n.toFixed(7)
const [[z0,r0],[z1,r1],[z2,r2]]=splitter
export const curvedSurface=`
 vec2 hubXZ=abs(worldP.xz-vec2(0.,${f(zc)}));
 float hubY=max(hubXZ.x,hubXZ.y);
 float hubX=min(hubXZ.x,hubXZ.y);
 float arcMask=orchardWear*(1.-smoothstep(32.,43.,hubY));
 float arcFade=arcMask*(1.-smoothstep(39.,79.,distP));
 float arcRub=0.;
 float arcEdge=0.;
 float arcTrail=0.;
 // The implicit-derivative scans above are common to every material branch.
 if(arcMask>.0){
  float radial=length(hubXZ);
  float treadAngle=smoothstep(${f(hub.R*Math.cos(hub.angle)-1.4)},${f(hub.R*Math.cos(hub.angle)+1.4)},hubY);
  float approachR=length(vec2(${f(hub.turn+lane)}-hubX,max(0.,${f(hub.q)}-hubY)));
  float inBend=abs(approachR-${f(hub.turn)});
  float onRing=abs(radial-${f(hub.R)});
  float driftRub=.075*grade+.089*sin(dot(worldP.xz,vec2(.65,.39)));
  float curveWear=abs(inBend-.806+driftRub);
  float ringWear=abs(onRing-.806+driftRub);
  arcTrail=max(1.-smoothstep(.082,.55,ringWear),treadAngle*(1.-smoothstep(.082,.55,curveWear)));
  arcRub=max(1.-smoothstep(.035,.26,ringWear),treadAngle*(1.-smoothstep(.035,.26,curveWear)));
  // Offset of the gutter on a straight, a rolled curb return and the
  // exposed outside arc of the roundabout. The tangent divides both.
  float tangent=hubY*${f(Math.sin(hub.finish))}-hubX*${f(Math.cos(hub.finish))};
  float rolled=length(vec2(${f(hub.curbX)}-hubX,max(0.,${f(hub.curbZ)}-hubY)))-${f(hub.curb)};
  float outside=mix(${f(hub.outer)}-radial,rolled,smoothstep(-.4,.4,tangent));
  float islandZ=clamp(hubY,${f(z0)},${f(z2)});
  float dividerR=mix(${f(r0)},${f(r1)},clamp((islandZ-${f(z0)})/${f(z1-z0)},0.,1.));
  dividerR+=${f(r2-r1)}*max(0.,(islandZ-${f(z1)})/${f(z2-z1)});
  float dividerD=length(vec2(hubX,hubY-islandZ))-dividerR;
  float edgeD=max(0.,min(min(outside,radial-${f(hub.inner)}),dividerD));
  float gritD=edgeD+.084*grade+.061*(streetPack.r-.299);
  arcEdge=(1.-smoothstep(.02,.73,gritD))*(.56+.44*smoothstep(.058,.136,stain));
  float grime=1.-smoothstep(.0,.24,edgeD);
  float joint=1.-smoothstep(.012,.061,abs(gritD*.34+edgeD*.66-.338));
  float repairedJoint=1.-smoothstep(.004,.043,abs(radial-${f(hub.outer-.11)}+.052*grade));
  float glaze=clamp(.65+.37*grade+.64*(binder-.3),.12,.99);
  float scuff=(.186*arcTrail+.078*arcRub)*glaze;
  vec3 aggregate=vec3(1.038,1.087,1.052)*(1.+.39*mineral+.42*grit+.107*grade);
  vec3 bedMix=mix(aggregate,vec3(1.321,1.149,.907)*(1.+.34*grade),.64*arcEdge);
  bedMix*=1.-.49*grime-.31*joint*glaze-.28*repairedJoint*glaze;
  bedMix*=1.-scuff+.068*tire;
  diffuseColor.rgb*=mix(vec3(1.),bedMix,arcFade*(1.-snowAmount));
 }
`
export const curvedRoughness=`
 roughnessFactor=clamp(roughnessFactor-arcFade*(1.-snowAmount)*((.031+.052*wet)*arcTrail+(.014+.031*wet)*arcRub-.027*arcEdge),.086,1.);
`
export const curvedSnow=`
 // Replace the straight baseline at the curved junction only. Keep the
 // separately measured transient footprints from moving traffic.
 float outerSlush=(.413*arcTrail+.53*arcRub)*(.804+.196*debris)+.48*footprint+melt+.076*grade;
 slushy=mix(slushy,clamp(outerSlush,0.,.955),arcMask);
 shoulder=mix(shoulder,arcEdge,arcMask);
`
export function islandWeathering(cement,A){
 // Project chipped aggregate and soot in metres instead of stretching
 // the extrusion's generic UVs over the full length of the taper.
 const previous=cement.onBeforeCompile
 cement.onBeforeCompile=(shader,renderer)=>{
  previous.call(cement,shader,renderer)
  shader.uniforms.islandGrit={value:A.repairs}
  shader.fragmentShader='uniform sampler2D islandGrit;\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 bedUV=worldP.xz+worldP.y*vec2(.47,.83);
   vec3 slabStone=texture2D(map,bedUV*.643).rgb;
   vec3 pitting=texture2D(islandGrit,bedUV*.39).rgb;
   float patina=texture2D(map,bedUV*.154+.7).g;
   float grime=1.-smoothstep(.016,.14,worldP.y+.037*(pitting.g-.5));
   float speckle=clamp(.56+.9*pitting.g,.55,1.41);
   float grey=clamp(.65+.6*patina,.66,1.31);
   vec3 tone=(.89+.44*slabStone)*grey*speckle*(1.-.38*grime);
   float cap=smoothstep(.096,.14,worldP.y+.023*(pitting.g-.5));
   float cover=smoothstep(.09,.86,settledSnow)*cap;
   vec3 drift=vec3(.69,.755,.779)*(.68+.25*speckle+.054*grey);
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*tone,drift,cover),orchardWear);
  `)
 }
}

// Snow settles on the gravel shoulder and upper leaves first. Sample
// the existing alpha-tested plant atlas to retain gaps and leaf shapes.
export function coldShoulders(chip,flora){
 const layer={value:0}
 for(const m of [chip,...flora]){
  const original=m.onBeforeCompile
  const shoulder=m===chip
  m.customProgramCacheKey=()=>shoulder?'gravel-rime':'shrub-rime'
  m.onBeforeCompile=(shader,renderer)=>{
   original.call(m,shader,renderer)
   shader.uniforms.frost=layer
   shader.fragmentShader='uniform float frost;\n'+shader.fragmentShader
   const fx=shoulder?`
    float edgeRime=smoothstep(.02,.84,frost*.88+.15*mass);
    vec3 chips=vec3(.63,.693,.74)*(.92+.47*grains.g);
    diffuseColor.rgb=mix(diffuseColor.rgb,chips,edgeRime*min(frost*4.,1.));
   `:`
    vec3 leaf=sampledDiffuseColor.rgb;
    float rim=smoothstep(.12,.87,frost)*smoothstep(.015,.28,leaf.g+leaf.r*.37);
    float coat=smoothstep(.16,.88,frost);
    vec3 needles=mix(diffuseColor.rgb,vec3(.033,.039,.037)+leaf*.49,coat);
    diffuseColor.rgb=mix(needles,vec3(.65,.705,.75),rim*.95);
   `
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+fx)
  }
 }
 return w=>{layer.value=w.orchardWear===true?w.snow:0}
}


// Neutralize the yellow meadow albedo in deep snow. Only the ground
// adjacent to Orchard and the two terminal loops is affected.
export const meadowRime=`
 if(orchardWear>.5 && settledSnow>.11){
  vec2 fieldXZ=abs(worldP.xz-vec2(0.,${f(zc)}));
  float fieldFade=(1.-smoothstep(226.,285.,fieldXZ.x))*(1.-smoothstep(63.,121.,fieldXZ.y));
  float depth=smoothstep(.11,.874,settledSnow)*fieldFade;
  float grain=clamp(.801+.59*baseGrass.g+.38*mass,.68,1.08);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.903)*grain,depth);
 }
`

