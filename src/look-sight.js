// Hall 4: the robot that is shown sees with the real detector. The picture of its eye goes to a web worker with the network, the answer goes to its memory in the engine.
import * as T from 'three'
import {EW,EH} from './look-eye.js'
import {lookGLSL,lookUniforms,lookOf,setLook} from './camera-look.js'
import {K,RIG} from './look-geometry.js'
import {OPEN,ROWPX} from './look-street.js'
import {EYE_HALF} from './look-hall.js'
import {NB} from './look-street.js'
export const EVERY=.1      // seconds between two pictures for the detector
export class Sight{
 constructor(hall,{base='public/',onError=()=>{}}={}){this.hall=hall;this.onError=onError;this.on=true;this.found=[];this.ms=0;this.count=0;this.busy=false;this.last=-1;this.row=-1
  const f=(w,h,o={})=>new T.WebGLRenderTarget(w,h,o);this.small=f(EW,EH,{type:T.HalfFloatType,depthBuffer:false});this.pic=f(EW,EH,{depthBuffer:false});this.look=lookUniforms(T)
  const vertexShader='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',o={depthTest:false,depthWrite:false}
  this.shrink=new T.ShaderMaterial({uniforms:{a:{value:null},d:{value:new T.Vector2(1/EW/3,1/EH/3)}},vertexShader,fragmentShader:'uniform sampler2D a;uniform vec2 d;varying vec2 u;void main(){vec3 c=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=texture2D(a,u+vec2(float(i),float(j))*d).rgb;gl_FragColor=vec4(c/9.,1.);}',...o})
  this.film=new T.ShaderMaterial({uniforms:{a:{value:null},lift:{value:1},...this.look},vertexShader,fragmentShader:'uniform sampler2D a;uniform float lift;varying vec2 u;'+lookGLSL+'void main(){vec3 c=lkSensor(lkGather(a,u)*lift,gl_FragCoord.xy)*1.02;vec2 d=u-.5;if(lkLens.w<.5)c*=1.-.35*dot(d,d);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}',...o})
  this.worker=new Worker(new URL('./look-eye-worker.js',import.meta.url),{type:'module'});this.worker.onmessage=({data:m})=>this.answer(m);this.worker.onerror=e=>this.fail(e.message);this.worker.postMessage({op:'load',base:new URL(base,document.baseURI).href})}
 fail(t){this.on=false;this.ready=false;this.found=[];this.show?.own(this.row,0);this.onError('The detector stopped: '+t)}
 // called after the eye picture was drawn. alpha: place between the two last steps of the engine
 look_(alpha,show){
  this.show=show;const h=this.hall,i=h.eyeRow;if(this.row!==i){if(this.row>=0)show.own(this.row,0);this.row=i;this.found=[];this.last=-9;this.worker.postMessage({op:'forget'});if(this.ready&&this.on)show.own(i,1)}
  if(!this.ready||!this.on||this.busy||!h.eyePoseNow)return
  const at=NB*8+24,l=ROWPX*4,A=h.U.poseA.value.image.data,B=h.U.poseB.value.image.data,o=i*l+at,cut=Math.abs(A[o+15]-B[o+15])>.5,g=k=>cut?B[o+k]:A[o+k]+(B[o+k]-A[o+k])*alpha,t=g(14);if(B[o+15]!==this.scene){this.scene=B[o+15];this.last=-9;this.worker.postMessage({op:'forget'})}if(t-this.last<EVERY-.005&&t>=this.last)return
  const r=h.renderer,sky=B[o+40]|0,L=lookOf(h.camera2.preset==='off'?{preset:'robot',amounts:{noise:0,lens:0,fringe:0,corner:0,blur:0,sharp:0}}:h.camera2,{width:EW,height:EH,fov:2*EYE_HALF,dark:[0,.5,1,.25,.1][sky]}),p=h.eyePoseNow.at;this.last=t;this.busy=true
  this.shrink.uniforms.a.value=h.eyeRaw.texture;h.eq.material=this.shrink;r.setRenderTarget(this.small);r.render(h.es,h.ec);setLook(this.look,L,h.frame);this.film.uniforms.a.value=this.small.texture;this.film.uniforms.lift.value=OPEN[sky];h.eq.material=this.film;r.setRenderTarget(this.pic);r.render(h.es,h.ec);r.setRenderTarget(null)
  const s={t,scene:this.scene,i,yaw:h.eyePoseNow.yaw,psi:g(2),v:g(3),x:g(0),y:g(1),half:EYE_HALF,L,at:[p.x,p.y,p.z]},buf=this.spare??new Uint8Array(EW*EH*4);this.spare=null;r.readRenderTargetPixelsAsync(this.pic,0,0,EW,EH,buf).then(()=>this.worker.postMessage({op:'see',s,buf},[buf.buffer])).catch(e=>this.fail(e.message))
 }
 answer(m){
  if(m.op==='ready'){this.ready=true;if(this.row>=0&&this.on)this.show?.own(this.row,1);return}if(m.op==='error')return this.fail(m.text)
  this.busy=false;this.spare=m.buf;this.ms+=(m.ms-this.ms)*.1;this.count++;if(m.s.i!==this.row||!this.on)return;this.found=m.found;this.things=m.rows.length;this.show?.sense(m.s.i,m.rows,m.sign,m.s.t,m.s.scene)
 }
 set(on){this.on=on;this.found=[];if(this.row>=0)this.show?.own(this.row,on&&this.ready?1:0)}
 dispose(){this.worker.terminate();this.small.dispose();this.pic.dispose()}
}
