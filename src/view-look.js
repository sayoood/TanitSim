// The view on the screen as a real camera would show it: lens, colour fringe, blur, sharpening and sensor noise of a chosen camera (src/camera-look.js).
// Works on the finished picture, so every view and every world can use it. Costs one copy and one pass; nothing at all when it is off.
import * as T from 'three'
import {lookGLSL,lookUniforms,onScreen,readLook,setLook} from './camera-look.js'
export function viewLook(renderer){
 let copy=null,scene=null,frame=0
 const u={a:{value:null},...lookUniforms(T)},cam=new T.OrthographicCamera(-1,1,1,-1,0,1),at=new T.Vector2()
 function make(){
  const m=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,toneMapped:false,vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D a;varying vec2 coord;'+lookGLSL+`
   // from the screen back to light and forth again (the same curve both ways, so without noise nothing changes)
   vec3 toLight(vec3 c){c=pow(c,vec3(2.2))*.985;return (.03-.59*c-sqrt(max(vec3(0.),(.59*c-.03)*(.59*c-.03)+.56*c*(2.51-2.43*c))))/(2.*(2.43*c-2.51));}
   vec3 toScreen(vec3 x){return pow(clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14)/.985,0.,1.),vec3(1./2.2));}
   void main(){gl_FragColor=vec4(toScreen(lkSensor(toLight(clamp(lkGather(a,coord),0.,1.)),gl_FragCoord.xy)),1.);}`})
  scene=new T.Scene();const q=new T.Mesh(new T.PlaneGeometry(2,2),m);q.frustumCulled=false;scene.add(q)
 }
 return {
  // what the user has chosen for the screen; recordings do not depend on it
  choice:readLook(),
  // choice: {preset, amounts}; camera: with which the picture was drawn; dark: 0 day to 1 night
  draw(choice,camera,W,H,dark=0){
   if(!choice||choice.preset==='off')return false
   if(!scene)make()
   if(copy?.image.width!==W||copy.image.height!==H){copy?.dispose();copy=new T.FramebufferTexture(W,H);copy.minFilter=copy.magFilter=T.LinearFilter;copy.generateMipmaps=false}
   const ty=Math.tan(camera.fov*Math.PI/360),L=onScreen(choice,{width:W,height:H,tx:ty*W/H,ty,dark});if(!L.on)return false
   renderer.copyFramebufferToTexture(copy,at);u.a.value=copy;setLook(u,L,++frame);const auto=renderer.autoClear;renderer.autoClear=false;renderer.render(scene,cam);renderer.autoClear=auto;return true
  },
  dispose(){copy?.dispose();copy=null}
 }
}
