// Weathered metal of 0.112. Three photographed layers (powder coat, zinc,
// rain streaks) shade every plain metal part: signal heads, masts, posts,
// rails. The picture is laid on in world metres from three sides, so parts
// need no texture coordinates. It scales the colour around its own mean.
import * as T from 'three'
const uniforms={patinaMap:{value:null}}
{const flat=new T.DataTexture(new Uint8Array([127,127,127,255]),1,1);flat.needsUpdate=true;uniforms.patinaMap.value=flat}
export const patinaPicture=()=>new T.TextureLoader().loadAsync('public/patina.jpg').then(t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;uniforms.patinaMap.value=t;return t})
export function patina(m,{layer='coat',strength=1,streak=1,tile=.72}={}){
 const prior=m.onBeforeCompile,key=m.customProgramCacheKey,id=`patina-${layer}-${strength}-${streak}-${tile}-`
 m.onBeforeCompile=function(shader,renderer){
  prior.call(m,shader,renderer);shader.uniforms.patinaMap=uniforms.patinaMap
  shader.vertexShader='varying vec3 patinaP,patinaN;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   {
    vec4 pP=vec4(transformed,1.);vec3 nP=objectNormal;
    #ifdef USE_INSTANCING
     pP=instanceMatrix*pP;nP=mat3(instanceMatrix)*(nP/max(vec3(1e-6),vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));
    #endif
    patinaP=mod((modelMatrix*pP).xyz,vec3(${(tile*64).toFixed(3)}));patinaN=mat3(modelMatrix)*nP;
   }`)
  shader.fragmentShader='varying vec3 patinaP,patinaN; uniform sampler2D patinaMap;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float patinaV=1.;
   {
    vec3 aP=abs(patinaN);aP=pow(aP/max(1e-5,max(aP.x,max(aP.y,aP.z))),vec3(6.));aP/=aP.x+aP.y+aP.z;
    vec3 qP=patinaP*${(1/tile).toFixed(4)};
    float bodyP=(texture2D(patinaMap,qP.zy).${layer==='zinc'?'g':'r'}*aP.x+texture2D(patinaMap,qP.xz).${layer==='zinc'?'g':'r'}*aP.y+texture2D(patinaMap,qP.xy).${layer==='zinc'?'g':'r'}*aP.z)*2.;
    float runP=(texture2D(patinaMap,qP.zy*vec2(1.,.5)).b*aP.x+texture2D(patinaMap,qP.xy*vec2(1.,.5)).b*aP.z)*2.+aP.y;
    patinaV=max(.25,1.+(bodyP-1.)*${(1.15*strength).toFixed(3)})*max(.35,1.+min(0.,runP-1.)*${(1.1*streak).toFixed(3)});
    // Dust lifts dark paint and settles on faces that look up.
    float dustP=smoothstep(.2,1.,patinaN.y/max(1e-5,length(patinaN)));
    diffuseColor.rgb=diffuseColor.rgb*patinaV+vec3(.020,.018,.015)*(max(0.,bodyP-.92)*1.6+.9*dustP)*${strength.toFixed(3)};
   }`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+(patinaV-1.)*.45+.05,.05,1.);`)
 }
 m.customProgramCacheKey=()=>id+key.call(m)
 return m
}
