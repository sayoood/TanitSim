import * as T from 'three'
import {surfaceUniforms,landGLSL} from './photo-surface.js'
import {fieldWidth,fieldDepth,bakeField} from './factors.js'
import {nearInAtlas} from './sun-shadow.js'
import {streetGLSL} from './street-light.js'

function reflectance(m){
 const c=document.createElement('canvas'),s=48,ctx=c.getContext('2d',{willReadFrequently:true})
 c.width=c.height=s
 const {image,offset,repeat}=m.map
 ctx.drawImage(image,image.width*offset.x,image.height*(1-offset.y-repeat.y),image.width*repeat.x,image.height*repeat.y,0,0,s,s)
 const pixels=ctx.getImageData(0,0,s,s).data,sum=[0,0,0]
 for(let i=0;i<pixels.length;i+=4)for(let k=0;k<3;k++){
  const u=pixels[i+k]/255
  sum[k]+=(u<.04045?u/12.92:((u+.055)/1.055)**2.4)/(s*s)
 }
 return sum
}

const params=`
 uniform sampler2D urbanAtlas;
 uniform vec2 dayProfile;
 uniform vec2 airProfile;
 uniform vec4 photoAir; // active, extinction per metre, fade start, fade end
 uniform vec3 photoSun,photoAway;
 uniform vec2 photoAzimuth;
 uniform sampler2D photoVeil;
 uniform vec4 lampField[12];
 uniform vec3 fieldWarm,fieldCold;
 uniform vec2 fieldPower; // darkness, power
 ${streetGLSL}
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
 #endif
`
// The additive term is diffuse irradiance and enters before each material's
// BRDF. Screen edges, camera identity and exposure have no role in this field.
const energy=`
 #if NUM_DIR_LIGHTS > 0 && defined(RE_IndirectDiffuse)
 {
  vec3 p=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  if(fieldLand.x>.5)streetBounce(p,inverseTransformDirection(normal,viewMatrix),inverseTransformDirection(directionalLights[0].direction,viewMatrix),directionalLights[0].color*sunShare,dayProfile.x,irradiance,iblIrradiance);else{
  vec2 fieldScale=vec2(${fieldWidth}.0,${fieldDepth}.0);
  vec2 xy=p.xz/fieldScale+.5;
  float fade=(1.-smoothstep(.436,.494,max(abs(xy.x-.5),abs(xy.y-.5))))*(1.-smoothstep(2.,11.,p.y));
  if(fade*dayProfile.x>.001){
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   vec3 L=inverseTransformDirection(directionalLights[0].direction,viewMatrix);
   vec4 a=textureLod(urbanAtlas,.5*xy,0.);
   vec4 b=textureLod(urbanAtlas,.5*xy+vec2(.5,0.),0.);
   vec4 c=textureLod(urbanAtlas,.5*xy+vec2(0.,.5),0.);
   vec4 d=textureLod(urbanAtlas,.5*xy+.5,0.);
   vec4 seen=vec4(a.w,b.w,c.w,d.w)/1.56;
   float coverage=clamp(dot(seen,vec4(1.)),0.,.94);
   // Ground factors are exact for the isolated rectangle. Attenuate them
   // above the pavement and turn toward the emitting half-space on cars.
   vec4 normalWeight=clamp(vec4(-N.x,N.x,-N.z,N.z)*.96+.435+.565*N.y,0.,1.22);
   vec4 sunDot=max(vec4(L.x,-L.x,L.z,-L.z),vec4(0.));
   vec4 illuminated=min(sunDot,vec4(max(0.,2.08*L.y)));
   vec3 reflected=(mat4(a,b,c,d)*(normalWeight*illuminated)).rgb*.25;
   float strength=dayProfile.x*fade;
   float visibility=1.-min(.572,.63*strength*coverage);
   irradiance*=visibility;
   iblIrradiance*=visibility;
   irradiance+=strength*reflected*directionalLights[0].color;
   float spill=dot(seen*seen,normalWeight);
   irradiance+=strength*dayProfile.y*vec3(2.89,1.58,.736)*spill;
  }
  }
 }
 #endif
`
// The photographic mode supplies diffuse skylight from harmonics of the
// measured sky for every material model. Avoid counting it twice.
const measured=`
 #if defined( RE_IndirectDiffuse )
  iblIrradiance*=1.-photoAir.x;
 #endif
`
// Store the direct share of the light in alpha for opaque surfaces. The
// screen-space occlusion then acts on indirect light only.
const share=`
 #ifdef OPAQUE
  if(photoAir.x>.5){
   float indirectP=dot(reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular,vec3(.3333));
   gl_FragColor.a=clamp(1.-indirectP/max(.0001,dot(outgoingLight,vec3(.3333))),0.,1.);
  }
 #endif
`
// Street lamps for every material outside the original lamp shader: moving
// vehicles, foliage, planting and the ego body. The pavement returns part of
// the light, so undersides and crowns above the lamps are not black. The tall
// lamps of the second world aim at the road, so leaves get no more than here.
const lampLight=leafy=>`
 #if defined(RE_Direct)
 if(photoAir.x>.5&&fieldPower.x>.003){
  vec3 lampPos=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  vec3 lampN=inverseTransformDirection(normal,viewMatrix);
  vec3 bounced=vec3(0.);
  for(int i=0;i<8;i++){
   vec4 source=lampField[i];
   if(source.w==0.)break;
   vec3 toLamp=source.xyz-lampPos;
   vec3 tone=(source.w<0.?fieldCold:fieldWarm)*${leafy?'min(271.,abs(source.w))':'abs(source.w)'}*fieldPower.x*fieldPower.y;
   float below=dot(toLamp.xz,toLamp.xz)+lampPos.y*lampPos.y;
   if(below>1600.)continue;
   bounced+=tone*${leafy?'.62':'.30'}/(below+46.)*(.62-.38*lampN.y);
   float d2=dot(toLamp,toLamp);
   if(toLamp.y<${leafy?'-3.5':'0.'}||d2>1375.)continue;
   vec3 dirW=toLamp*inversesqrt(max(d2,.01));
   IncidentLight lampRay;
   lampRay.visible=true;
   lampRay.color=tone*min(4.5,3.14159265*${leafy?'max(.10*smoothstep(-.5,.1,dirW.y),smoothstep(.0,.72,dirW.y))':'smoothstep(.116,.72,dirW.y)'}/(d2+1.)*70.)/70.;
   lampRay.direction=normalize((viewMatrix*vec4(dirW,0.)).xyz);
   RE_Direct(lampRay,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  }
  irradiance+=bounced;
 }
 #endif
`
// Leaves pass about as much light as they reflect, shifted towards yellow.
const transmitted=`
 #if NUM_DIR_LIGHTS > 0 && defined(RE_Direct)
 if(photoAir.x>.5){
  float behind=max(0.,.12-dot(normal,directLight.direction))/1.12;
  reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(diffuseColor.rgb*vec3(1.02,1.10,.42))*behind*.62;
 }
 #endif
`
// Photographed summer foliage is darker and far less saturated than the
// painted leaf atlas. Autumn colour keeps its chroma.
const leafTone=`
 if(photoAir.x>.5){
  float leafL=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float greenP=smoothstep(.02,.35,(diffuseColor.g-max(diffuseColor.r,diffuseColor.b))/max(.004,diffuseColor.g));
  vec3 calm=mix(vec3(leafL),diffuseColor.rgb,.78)*vec3(1.02,.88,.80);
  diffuseColor.rgb=mix(diffuseColor.rgb,calm,greenP);
 }
`
// Photographed turf for lawns, verges and hills. Living and dry cover vary
// over metres. Paths, soil and snow keep the original material.
const turf=kind=>`
 if(photoAir.x>.5){
  vec3 groundP=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  vec2 g1=groundP.xz${kind===2?'*.16':''},g2=mat2(.77,.638,-.638,.77)*g1;
  vec3 near1=texture(surfaceSet,vec3(g1*.53,2.)).rgb,near2=texture(surfaceSet,vec3(g2*.171+.3,2.)).rgb;
  vec3 wide=texture(surfaceSet,vec3(g2*.0313+.71,2.)).rgb;
  float broad=texture(surfaceSet,vec3(g1*.0137+.21,0.)).g*2.;
  float alive=clamp(.62+.9*(near1.g-.42)+.75*(near2.g-.42)+1.1*(wide.g-.42)+1.5*(broad-1.),.06,1.);
  float pickL=smoothstep(.35,.65,texture(surfaceSet,vec3(g2*.043+.2,0.)).g);
  vec4 greenL=landAt(g1,4.,pickL),dryL=landAt(g1+17.,5.,pickL);
  float bladeL=mix(4.*near1.b*near1.b,4.*near1.r*near1.r,alive);
  float clumpL=4.*near2.r*near2.r;
  vec3 turfC=mix(vec3(.172,.138,.077),mix(vec3(.060,.084,.024),vec3(.092,.116,.037),smoothstep(.6,1.5,broad*wide.r*2.)),alive);
  turfC*=mix(1.,bladeL,.8)*mix(1.,clumpL,.55);
  // Aerial photographs of meadow and dry verge carry the near and middle field.
  turfC=mix(turfC,mix(dryL.rgb,greenL.rgb,smoothstep(.25,.75,alive+.5*(greenL.a-dryL.a)))*mix(1.,clumpL,.35)*(1.+.5*(broad-1.)),.86);
  float legacyL=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float greenP=${kind===2?'1.-smoothstep(.3,.6,legacyL)':'smoothstep(.03,.30,(diffuseColor.g-max(diffuseColor.r*.94,diffuseColor.b))/max(.004,diffuseColor.g))*(1.-smoothstep(.3,.6,legacyL))'};
  diffuseColor.rgb=mix(diffuseColor.rgb,turfC,.93*greenP);
  // Snow fills the grass from the ground up, tufts look out of thin cover.
  float coverL=smoothstep(.02,.55,landSnow*1.25-.35*bladeL*.5-.25*(broad-1.));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.70,.75)*(.92+.08*clumpL),coverL*${kind===2?'.8':'.94'});
 }
`
// Beer-Lambert extinction with in-scattered horizon light that brightens
// towards the sun. Geometry dissolves before the streaming distance.
const air=`
 #ifdef USE_FOG
 if(photoAir.x>.5){
  vec3 rayP=(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  float farP=length(rayP);
  float towardP=pow(.5+.5*dot(rayP.xz/max(.01,length(rayP.xz)),photoAzimuth),3.);
  vec3 scatterP=mix(photoAway,photoSun,towardP);
  // Haze lies near the ground and gets thinner upwards (to 1/e in 70 m): the mean along the ray, 1 for a level one
  float riseP=clamp(rayP.y/70.,-1.5,6.),thinP=abs(riseP)>.001?(1.-exp(-riseP))/riseP:1.;
  vec3 throughP=exp(-farP*photoAir.y*thinP*vec3(.82,1.,1.24));
  gl_FragColor.rgb=mix(scatterP,gl_FragColor.rgb,throughP);
  if(farP>photoAir.z){
   vec3 veilP=textureLod(photoVeil,vec2(.5+atan(rayP.z,rayP.x)*.15915494,asin(clamp(rayP.y/farP,0.,1.))*1.27323954),0.).rgb;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,veilP,smoothstep(photoAir.z,photoAir.w,farP));
  }
 }else{
  #include <fog_fragment>
 }
 #endif
`
// Equal path-length strata and a deterministic screen-space offset avoid
// horizontal bands while keeping a replay independent of image order.
const shafts=`
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && NUM_DIR_LIGHTS > 0
 {
  vec3 ray=-vViewPosition;
  float D=length(ray),mu=dot(ray,directionalLights[0].direction)/max(.001,D);
  float intensity=airProfile.x*smoothstep(-.16,.65,mu);
  if(intensity>.000005&&D>.38){
   vec4 entry=directionalShadowMatrix[0]*vec4(cameraPosition,1.);
   vec3 deltaS=vDirectionalShadowCoord[0].xyz-entry.xyz;
   float reach=min(D,54.);
   float steps=airProfile.y;
   float jitter=.465+.07*fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
   vec3 ds=deltaS*(reach/(D*steps));
   vec3 pos=entry.xyz+jitter*ds;
   float lit=0.;
   vec2 pupil=vec2(.352,.774);
   vec2 pitch=1./directionalLightShadows[0].shadowMapSize,atlas=${nearInAtlas};
   for(int i=0;i<24;i++){
    if(float(i)>=steps)break;
    float inside=1.-smoothstep(.437,.497,max(abs(pos.x-.5),abs(pos.y-.5)));
    inside*=smoothstep(0.,.022,min(pos.z,1.-pos.z));
    // Integrate the visible fraction of this depth interval exactly
    // for a locally parallel occluder instead of a binary point test.
    // A small, rotating footprint approximates the finite solar disc
    // and avoids tracing the exact same texel up an entire camera ray.
    float radius=.47+min(2.5,reach*(float(i)+.5)*.064/steps);
    float shadowZ=unpackRGBAToDepth(texture2D(directionalShadowMap[0],(pos.xy+pitch*pupil*radius)*atlas));
    pupil=mat2(-.737368879,.675490294,-.675490294,-.737368879)*pupil;
    float openRay=clamp(.5+(shadowZ-pos.z+.000071)/max(.000001,abs(ds.z)),0.,1.);
    lit+=inside*openRay;
    pos+=ds;
   }
   const float g=.641;
   float v=1.+g*g-2.*g*min(1.,mu);
   float phase=(1.-g*g)*.07957747/(v*sqrt(v));
   float scattered=1.-exp(-intensity*reach);
   outgoingLight+=directionalLights[0].color*phase*scattered*lit/steps*sunLeft(cameraPosition,inverseTransformDirection(directionalLights[0].direction,viewMatrix));
  }
 }
 #endif
`
export function daylight(walls,faces,illuminance){
 const start=performance.now(),colors=faces.map(reflectance)
 const bytes=bakeField(walls,colors)
 const tex=new T.DataTexture(bytes,fieldWidth*2,fieldDepth*2,T.RGBAFormat,T.UnsignedByteType)
 tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 const stats={bakeMs:performance.now()-start,bytes:bytes.byteLength,walls:walls.length,colors}
 const profile=new T.Vector2(),airDepth=new T.Vector2()
 const field={atlas:{value:tex},frame:{value:new T.Vector4()},land:{value:new T.Vector2()}}
 const values={urbanAtlas:field.atlas,fieldFrame:field.frame,fieldLand:field.land,dayProfile:{value:profile},airProfile:{value:airDepth},photoAir:{value:new T.Vector4()},photoSun:{value:new T.Vector3()},photoAway:{value:new T.Vector3()},photoAzimuth:{value:new T.Vector2(1,0)},photoVeil:{value:null},
  lampField:illuminance.sources,fieldWarm:illuminance.uniforms.lampWarm,fieldCold:illuminance.uniforms.lampCold,fieldPower:{value:new T.Vector2()}}
 const seen=new WeakSet()
 // Vehicles that load later were never part of the façade field. They only
 // join it in the photographic mode, so earlier recordings stay unchanged.
 function affect(m,late=false){
  if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial))return
  seen.add(m)
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
  const unlit=!illuminance.has(m),leafy=m.isMeshLambertMaterial&&m.alphaTest>0,ground=m.userData.turf??0
  m.customProgramCacheKey=()=>key+(late?'-daylight110late':'-daylight110')+(unlit?'l':'')+(leafy?m.userData.sprays?'s':'f':'')+(ground?'g'+ground:'')
  m.onBeforeCompile=(shader,renderer)=>{
   prior.call(m,shader,renderer)
   Object.assign(shader.uniforms,values)
   shader.fragmentShader=params+shader.fragmentShader
    .replace('#include <lights_fragment_end>',(late?'if(photoAir.x>.5){'+energy+'\n}':energy)+measured+(unlit?lampLight(leafy):'')+(leafy?transmitted:'')+'\n#include <lights_fragment_end>')
    .replace('#include <opaque_fragment>',(late?'if(photoAir.x>.5){'+shafts+'\n}':shafts)+'\n#include <opaque_fragment>'+share)
    .replace('#include <fog_fragment>',air)
   if(ground){
    shader.uniforms.surfaceSet=surfaceUniforms.surfaceSet;shader.uniforms.landSet=surfaceUniforms.landSet;shader.uniforms.landSnow=surfaceUniforms.landSnow
    shader.fragmentShader='uniform sampler2DArray surfaceSet,landSet; uniform float landSnow;\n'+landGLSL+shader.fragmentShader.replace('#include <alphatest_fragment>','#include <alphatest_fragment>\n'+turf(ground))
   }
   if(leafy&&!m.userData.sprays)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>','#include <alphatest_fragment>\n'+leafTone)
  }
 }
 function attach(obj,late=false){
  obj.traverse(o=>{
   if(Array.isArray(o.material))o.material.forEach(m=>affect(m,late))
   else affect(o.material,late)
  })
 }
 function update(w,quality,day,haze){
  const off=quality==='Eco'
  profile.set(off?0:Math.min(2,Math.max(0,w.bounce??0)),1-day)
  const mist=.00081+.0102*w.fog+.0026*w.rain+.0034*w.snow
  airDepth.set(off?0:day*(1-.5*haze)*mist*Math.min(2,Math.max(0,w.shafts??0)),quality==='Ultra'?24:14)
 }
 function photo(state,w,far){
  values.fieldPower.value.set(illuminance.uniforms.dark.value,illuminance.uniforms.lampPower.value)
  if(!state){values.photoAir.value.set(0,0,1,2);return}
  // The measured horizon already contains most of the forward scatter.
  airDepth.x*=.4
  const fog=w.fog??0
  const extinction=.00036+.034*fog**2.2+.0027*(w.rain??0)+.0032*(w.snow??0)
  values.photoAir.value.set(1,extinction,(far+100)*.78,(far+100)*.97)
  values.photoVeil.value=state.veil
  values.photoSun.value.fromArray(state.hazeSun);values.photoAway.value.fromArray(state.hazeAway)
  values.photoAzimuth.value.set(Math.cos(state.azimuth),Math.sin(state.azimuth))
 }
 /** The field of the large map (street-light.js), or null for the first town. ground: height of the street. */
 function streets(walls,ground=0){field.atlas.value=walls?walls.texture:tex;field.land.value.set(walls?1:0,ground);if(walls)field.frame.value.copy(walls.frame)}
 return {stats,attach,update,photo,streets}
}
