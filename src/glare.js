import * as T from 'three'
// The depth-tested lamp sprite spreads into free space. The second term
// is evaluated only on the emitting car's own sheet metal, where the body
// is in front of the sprite. Never move its depth towards the observer.
const beam=`
float angularGain(float forward){
 return smoothstep(.08,.75,forward)*(.58+.42*max(forward,.0));
}
`
const kernel=`
float scatterLamp(vec2 p){
 float d2=dot(p,p);
 float core=exp(-d2*95.);
 float skirt=.31*exp(-d2*9.)+.113*exp(-d2*3.1);
 float streak=.153*exp(-p.y*p.y*760.-p.x*p.x*5.);
 return (core+skirt+streak)*(1.-smoothstep(.72,.915,d2));
}
`
const inBody=`
float hostGlow(vec4 lamp,vec3 p){
 if(lamp.w<=0.||lamp.z>=p.z||p.z>=-.05)return 0.;
 // Pinhole projection of the visible fragment onto the sprite plane.
 vec2 q=p.xy*(lamp.z/p.z)-lamp.xy;
 if(dot(q,q)>.92)return 0.;
 return lamp.w*scatterLamp(q);
}
`
export function headlightGlare(){
 const seen=new WeakMap(),additive=new WeakMap(),screen=new WeakMap(),classic=new WeakMap(),recessed=new WeakMap()
 function lens(base,projector=false){
  const variants=projector?screen:additive
  if(variants.has(base))return variants.get(base)
  const m=base.clone()
  // In display space limit the scatter contribution to the remaining
  // headroom in each channel. Both parts of the kernel use this rule.
  if(projector){
   m.blending=T.CustomBlending
   m.blendSrc=T.OneMinusDstColorFactor;m.blendDst=T.OneFactor
   m.blendSrcAlpha=T.ZeroFactor;m.blendDstAlpha=T.OneFactor
  }
  m.customProgramCacheKey=()=>projector?'vehicle-lens-68':'vehicle-lens-2'
  m.onBeforeCompile=shader=>{
   const vars='varying float angularPower;\n'
   shader.vertexShader=vars+beam+shader.vertexShader.replace('#include <fog_vertex>',`
    vec3 forwards=-normalize(modelMatrix[2].xyz);
    vec3 towardsEye=normalize(cameraPosition-modelMatrix[3].xyz);
    angularPower=angularGain(dot(towardsEye,forwards));
    #include <fog_vertex>`)
   shader.fragmentShader=vars+kernel+shader.fragmentShader.replace('#include <map_fragment>',`
    vec2 p=(vMapUv-.5)*vec2(2.42,1.92);
    diffuseColor.a*=angularPower*scatterLamp(p);
   `)
   if(projector)shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>','#include <fog_fragment>\n gl_FragColor.rgb*=clamp(gl_FragColor.a*.64,0.,1.);')
  }
  variants.set(base,m)
  return m
 }
 function finish(base,pair){
  const projector=pair[0].sprite.userData.projector
  const bodies=projector?recessed:classic
  if(bodies.has(base))return bodies.get(base)
  const m=base.clone()
  m.glareSource=base;m.rasterSource=base.rasterSource||base
  const key=base.customProgramCacheKey(),prior=base.onBeforeCompile
  m.customProgramCacheKey=()=>key+(projector?'-lamp-housing-68':'-lamp-housing-2')
  const anchors=pair.map(p=>p.sprite.position.clone())
  const tint=pair[0].original.color.clone()
  m.onBeforeCompile=(shader,renderer)=>{
   prior.call(base,shader,renderer)
   shader.uniforms.lensAnchors={value:anchors}
   shader.uniforms.lensTint={value:tint}
   shader.uniforms.lensStrength={value:pair[0].original.opacity}
   const varying='varying vec4 lampLeft; varying vec4 lampRight;\n'
   shader.vertexShader=varying+beam+`
    uniform vec3 lensAnchors[2];
    vec4 projectedLamp(vec3 pos){
     vec3 eye=(modelViewMatrix*vec4(pos,1.)).xyz;
     return vec4(eye,angularGain(dot(normalize(eye),normalize(modelViewMatrix[2].xyz))));
    }
   `+shader.vertexShader.replace('#include <project_vertex>',`
    lampLeft=projectedLamp(lensAnchors[0]);lampRight=projectedLamp(lensAnchors[1]);
    #include <project_vertex>`)
   shader.fragmentShader=varying+kernel+inBody+'uniform vec3 lensTint; uniform float lensStrength;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
    gl_FragColor.rgb+=${projector?'max(vec3(0.),1.-gl_FragColor.rgb)*.64*':''}linearToOutputTexel(vec4(lensTint,1.)).rgb*lensStrength*(hostGlow(lampLeft,-vViewPosition)+hostGlow(lampRight,-vViewPosition));
    #include <fog_fragment>`)
  }
  bodies.set(base,m)
  return m
 }
 return function update(running,enabled,body=null){
  let pair=seen.get(running)
  if(!pair){
   if(!enabled&&!running.children.some(o=>o.isSprite&&o.userData.projector))return
   pair=running.children.filter(o=>o.isSprite&&o.position.z<0)
     .map(sprite=>({sprite,original:sprite.material,lens:lens(sprite.material)}))
   seen.set(running,pair)
  }
  for(const p of pair){
   p.sprite.visible=enabled||!p.sprite.userData.projector
   p.sprite.material=enabled?(p.sprite.userData.projector?lens(p.original,true):p.lens):p.original
  }
  if(body&&enabled&&running.visible&&pair.length===2)body.material=finish(body.material,pair)
 }
}
