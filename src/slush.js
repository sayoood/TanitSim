import * as T from 'three'
import {snowTexture} from './road-weather.js'
import {curvedSnow} from './round-wear.js'
import {strokes} from './imprints.js'
export function treadTexture(){
 // Keep this off the dry path, including the 4 MiB texture allocation.
 let last=null,g=null
 const width=1024,metres=100,scale=width/metres
 const empty=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1)
 empty.needsUpdate=true
 const wheelMap={value:empty},wheelOrigin={value:new T.Vector3()}
 function update(sim,snow){
  const records=sim.snowTracks
  if(!snow||!records?.length){
   last=null;wheelOrigin.value.z=0;return
  }
  const sample=records.at(-1)
  if(last===sample)return
  last=sample
  if(!g){
   const sheet=document.createElement('canvas')
   sheet.width=sheet.height=width
   g=sheet.getContext('2d',{alpha:false})
   const texture=new T.CanvasTexture(sheet)
   texture.anisotropy=4
   wheelMap.value=texture
  }
  const x=sample.tracks[0][1]*.01,z=sample.tracks[0][2]*.01
  const left=Math.round(x*scale)-width/2,top=Math.round(z*scale)-width/2
  wheelOrigin.value.set(left/scale,top/scale,1/metres)
  g.setTransform(1,0,0,1,0,0);g.fillStyle='black';g.fillRect(0,0,width,width)
  g.setTransform(scale,0,0,scale,-left,-top)
  g.lineCap='round';g.lineJoin='round'
  // Lighten compositing keeps the densest imprint; overlapping segments
  // from one tire should not make a string of dark dots at low speed.
  g.globalCompositeOperation='lighten'
  strokes(records,(x,z,u,v,age,dual)=>{
   const p=Math.round(255*Math.min(1,(1-age)*2.12))
   g.beginPath();g.moveTo(x,z);g.lineTo(u,v)
   g.lineWidth=dual?.493:.306
   g.strokeStyle='rgb('+Math.floor(p*.37)+',0,0)';g.stroke()
   g.lineWidth=dual?.317:.182
   g.strokeStyle='rgb('+p+',0,0)';g.stroke()
  })
  g.globalCompositeOperation='source-over'
  wheelMap.value.needsUpdate=true
 }
 return {update,uniforms:{wheelOrigin,wheelMap}}
}
export const slushPass=`
 if(snowAmount>.0001){
  float trackLane=floor(roadCoords.x/3.7);
  float inset=roadCoords.x-3.7*(trackLane+.5);
  float drift=.163*sin(.117*roadCoords.y+trackLane*15.128)+.13*sin(.036*roadCoords.y+trackLane*2.821);
  float rut=abs(abs(inset+drift)-.814);
  float powder=clamp(.634+1.6*(stain-.126)+grade*.172,.2,.972);
  float worn=(1.-smoothstep(.102,.614,abs(rut+grade*.028)))*(.4+.56*powder);
  float rime=texture2D(distress,worldP.xz*.052+vec2(.73,.225)).r;
  float slush=clamp(.23*tire+.17*worn+.4*newP+.075*rime,.0,.38);
  vec2 spot=(worldP.xz-wheelOrigin.xy)*wheelOrigin.z;
  vec2 pad=abs(spot-.5);
  float footprint=texture2D(wheelMap,vec2(spot.x,1.-spot.y)).r;
  footprint*=1.-smoothstep(.405,.498,max(pad.x,pad.y));
  // Patchy compacted base plus actual ground traffic from the last six seconds.
  // Dirty, granular meltwater in wheel channels exposes the aggregate.
  // Patch positions use world metres so all cameras see the same tracks.
  float speck=texture2D(distress,worldP.xz*.424).r;
  float grain=clamp((grains.g-.093)*1.6+(speck-.5)*.24,-.18,.19);
  float polished=1.-smoothstep(.067,.248,rut+.141*grain);
  float wheelFlow=clamp(.59+.34*sin(9.741*trackLane+.042*roadCoords.y)+.93*stain,.36,1.);
  float lateRut=abs(abs(inset+.235*cos(.061*roadCoords.y+4.112*trackLane))-.753);
  float grey=texture2D(wear,roadCoords*vec2(.362,.118)+vec2(0.,.37)).g;
  float debris=smoothstep(.029,.186,grey);
  float swept=(1.-smoothstep(.096,.588,lateRut+.061*grain))*(debris*.23+.202);
  float melt=.046+.159*debris+.074*grain+.082*rime;
  float slushy=clamp((.274*worn+.309*polished+.148*tire+swept+.21*slush)*wheelFlow+
   .48*footprint+melt+.067*grade,0.,.955);
  float shoulder=smoothstep(1.21,1.77,abs(inset));
  ${curvedSnow}
  float crust=.598+.158*shoulder+.32*grain+.14*powder;
  vec3 ice=mix(vec3(.888,.965,.977)*crust,vec3(.119,.108,.089)*(.78+.93*speck),slushy);
  ${snowTexture}
  if(photoSurface>.5){
   // Salted and driven: two dark, wet tracks per lane, brown slush beside
   // them, thin white ridges between lanes and at the edges.
   float laneS=abs(inset),edgeS=smoothstep(1.05,1.72,laneS);
   float n1=texture2D(snowGrain,worldP.xz*.41).r-.634,n2=texture2D(snowGrain,worldP.xz*vec2(.131,.067)+.31).r-.634,n3=texture2D(snowGrain,worldP.xz*vec2(.031,.012)+.77).r-.634;
   float roughS=clamp(1.1*n1+1.5*n2+1.7*n3+(relativeLuma(tarmacAt(worldP.xz*.083+.17).g)-1.)*.8,-.6,.6);
   float wheelS=1.-smoothstep(.05,.95,rut+.30*roughS);
   float amount=mix(.24,-.24,smoothstep(.45,1.,snowAmount));
   clearS=smoothstep(.22,.86,.80*wheelS+.34*(1.-edgeS)+.45*footprint+amount+.55*roughS-.34*edgeS-.10);
   float slurry=smoothstep(.0,.75,.80*wheelS+.36*(1.-edgeS)+amount+.7*roughS-.25*edgeS+.10);
   float aggregateS=relativeLuma(tarmacAt(worldP.xz*.5).r);
   vec3 tarS=vec3(.043,.0425,.042)*mix(1.,aggregateS,.8);
   vec3 greyS=mix(vec3(.52,.53,.54),vec3(.20,.195,.187),slurry)*(1.+.9*n1);
   vec3 freshS=vec3(.70,.725,.76)*(1.+.55*n1+.25*n2);
   ice=mix(mix(freshS,greyS,smoothstep(.0,.35,slurry)),tarS,clearS);
   slushS=slurry*(1.-clearS);
  }
  diffuseColor.rgb=mix(diffuseColor.rgb,ice,smoothstep(.05,mix(.926,.6,photoSurface),snowAmount));
 }
`

