import * as T from 'three'
import {clamp,rad} from './sim.js'

// Equirectangular cloud radiance plus an analytic sky gradient, daylight,
// dusk, a directional solar disc and horizon extinction.
export function makeSky(scene,map){
 const uniforms={
  hdrTex:{value:map},sunDir:{value:new T.Vector3()},
  clear:{value:new T.Color()},horizon:{value:new T.Color()},
  skyRotation:{value:0},cloudiness:{value:0},haze:{value:0},
  skyClimate:{value:new T.Vector2()},solarGain:{value:1},dusk:{value:0},day:{value:0}
 }
 const mat=new T.ShaderMaterial({
  uniforms,depthTest:true,depthWrite:false,fog:false,side:T.BackSide,
  vertexShader:`
   varying vec3 skyDir;
   void main(){
    skyDir=position;
    vec4 projected=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=projected.xyww;
   }`,
  fragmentShader:`
   varying vec3 skyDir;
   uniform sampler2D hdrTex; uniform vec2 skyClimate;
   uniform vec3 horizon,clear,sunDir;
   uniform float skyRotation,cloudiness,haze,solarGain,dusk,day;
   void main(){
    vec3 dir=normalize(skyDir);
    float h=max(dir.y,0.);
    float a=atan(dir.z,dir.x)+skyRotation;
    vec2 uv=vec2(fract(.5+a*.15915494),.5+asin(clamp(h,0.,1.))*.31830989);
    vec3 hdr=texture2D(hdrTex,uv).rgb;
    float cloudBand=smoothstep(.04,.31,hdr.r-.4*hdr.b);
    float greyness=1.-clamp((hdr.b-hdr.r)*2.9,0.,1.);
    float clouds=clamp(.45*cloudBand+.55*greyness,0.,1.);
    vec3 base=mix(horizon,clear,smoothstep(.004,.68,pow(h,.67)));
    vec3 daylight=mix(base,hdr*(.94-.32*haze),smoothstep(.0,.27,cloudiness));
    vec3 shade=mix(vec3(.139,.177,.254),vec3(.69,.743,.82),clamp(dot(hdr,vec3(.28,.55,.17)),0.,1.));
    float heavy=smoothstep(.42,.95,cloudiness);
    daylight=mix(daylight,shade,heavy);
    float nearSun=max(0.,dot(dir,sunDir));
    vec3 low=mix(vec3(.068,.095,.197),vec3(.23,.27,.39),clouds);
    float bands=exp(-h*5.5);
    low+=bands*vec3(.93,.225,.048)*(.5+pow(nearSun,2.)*1.3)*(1.-heavy*.7);
    low+=vec3(.68,.27,.14)*clouds*pow(nearSun,3.);
    vec3 diffuse=mix(daylight,low,dusk);
    vec3 night=mix(vec3(.003,.007,.02),vec3(.018,.035,.065),bands);
    night+=shade*.027*clouds;
    vec3 urbanSky=vec3(.013,.009,.005)+vec3(.042,.023,.004)*(.29+heavy)*(.42*clouds+bands);
    night=mix(night,urbanSky,skyClimate.x);
    vec3 blanket=mix(vec3(.44,.55,.603),vec3(.821,.935,.906),bands);
    diffuse=mix(diffuse,blanket+.082*shade,smoothstep(.24,.924,skyClimate.y));
    vec3 sky=mix(night,diffuse,day);
    float glare=pow(nearSun,26.)*.24+pow(nearSun,235.)*.53+pow(nearSun,2850.)*2.;
    float disc=smoothstep(.999976,.999995,nearSun);
    float shadeClouds=clamp(1.-clouds*cloudiness*.9,0.,1.);
    sky+=solarGain*day*(glare+disc*14.)*shadeClouds*mix(vec3(1.,.844,.666),vec3(1.,.315,.096),dusk);
    float blend=1.-smoothstep(-.018,.12+.098*haze,h);
    sky=mix(sky,horizon,blend*(.5+.45*haze));
    gl_FragColor=vec4(sky,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const dome=new T.Mesh(new T.SphereGeometry(3,40,28),mat)
 dome.frustumCulled=false;dome.renderOrder=-9999
 scene.add(dome)
 const paint=(w,day,dusk,haze,direction,townGlow=0)=>{
  uniforms.skyClimate.value.set(townGlow,w.snow)
  uniforms.day.value=day;uniforms.dusk.value=dusk
  uniforms.clear.value.set(0x45b2dc);uniforms.horizon.value.copy(scene.fog.color)
  uniforms.haze.value=haze;uniforms.skyRotation.value=scene.environmentRotation.y
  uniforms.cloudiness.value=clamp(w.clouds+w.snow*.58+w.rain*.58,0,1)
  uniforms.solarGain.value=w.sun*(1.-haze*.94)
  uniforms.sunDir.value.copy(direction).normalize()
 }
 paint.dome=dome
 return paint
}
