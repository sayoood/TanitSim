// Houses of a filmed street as clean bodies (blender/houses.py, real/houses.py), painted with straightened film pictures.
// The film sees every house from one side only. These bodies show the rest: seen from behind, from the side and from above. Within the way the film looked they are not
// drawn at all, so the filmed views stay exactly as they were. They lie in the same depth picture as the points, so both hide each other correctly.
import * as T from 'three'
import {bring} from './real-world.js'
import {loadStreet,realStreet,replaced} from './real-street.js'
/** houses.bin: head as text, then corners (place, picture place, turn, way of the film with its limit, light, rule), triangles. */
export function parseHouses(buf){
 const d=new DataView(buf);if(d.getUint32(0,true)!==0x31534f48)throw Error('Not a file with houses')
 const l=d.getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,l)));let at=8+l;at+=(4-at%4)%4
 const get=(C,n)=>{const a=new C(buf,at,n);at+=a.byteLength;at+=(4-at%4)%4;return a},n=head.corners
 const parts={head,pos:get(Float32Array,n*3),uv:get(Float32Array,n*3),turn:get(Int8Array,n*4),aim:get(Int8Array,n*4),light:get(Uint8Array,n*4),card:get(Float32Array,n*2),rule:get(Uint32Array,n),index:get(Uint32Array,head.triangles*3)};parts.tone=head.tone?get(Uint8Array,n*4):new Uint8Array(n*4).fill(128);return parts
}
/** How much of a body shows for an eye: 0 within the limit around the way of the film, 1 from ten degrees outside, and 1 where the eye is nearer than the film ever was (close, metres; 0: no such rule). */
export function showing(to,aim,limit,close=0){
 const a=Math.hypot(...aim);if(a<1e-6)return 1
 if(close>0){const w=close>8?.06:.14,f=Math.max(0,Math.min(1,(Math.hypot(...to)-close*(1-w))/(close*w))),n=1-f*f*(3-2*f);return Math.max(n,showing(to,aim,limit))}
 const c=(to[0]*aim[0]+to[1]*aim[1]+to[2]*aim[2])/(a*Math.hypot(...to)),k=Math.max(0,Math.min(1,(Math.acos(Math.max(-1,Math.min(1,c)))-limit)/.1745));return k*k*(3-2*k)
}
const VERTEX=`precision highp float;precision highp int;in vec3 position;in vec3 place;in vec4 turn,aim,light;in vec2 card;in vec4 tone;out vec3 tint;uniform mat4 viewMatrix;uniform mat4 modelViewMatrix,projectionMatrix,modelMatrix;uniform vec3 eye;out vec3 at,world,film,root,front;out float limit;
#ifdef PLATE
out float deep;
#endif
#ifdef LAMP
in uint rule;uniform highp sampler2D rules;uniform int hasRule;out vec3 r0,r1,r2,r3,turnN,seeE;
#endif
out float close,alone;
void main(){close=light.w*255.;alone=turn.w;tint=tone.rgb*(255./128.);world=(modelMatrix*vec4(position,1.)).xyz;root=world;vec3 away=eye-world;
 // plants: a card that turns to the viewer
 if(card.y!=0.||card.x!=0.)world+=card.x*normalize(vec3(away.z,0.,-away.x)+vec3(1e-6))+vec3(0.,card.y,0.);
 vec4 v=viewMatrix*vec4(world,1.);front=v.xyz;gl_Position=projectionMatrix*v;at=place;film=aim.xyz;limit=(aim.w*127.+127.)/254.*3.14159265;
#ifdef PLATE
 deep=-v.z;
#endif
#ifdef LAMP
 // twigs and leaves take light from every side: a short turn says so (real-light.js)
 turnN=dot(turn.xyz,turn.xyz)<.1?.48*normalize(vec3(away.x,.6*length(away),away.z)):normalize(mat3(modelMatrix)*turn.xyz);seeE=light.xyz;r0=vec3(1.,0.,0.);r1=r0.yxy;r2=r0.yyx;r3=vec3(0.);
 if(hasRule>0){int i=int(rule);ivec2 t=ivec2((i%512)*3,i/512);vec4 a=texelFetch(rules,t,0),b=texelFetch(rules,t+ivec2(1,0),0),c=texelFetch(rules,t+ivec2(2,0),0);r0=a.xyz;r1=vec3(a.w,b.xy);r2=vec3(b.zw,c.x);r3=c.yzw;}
#endif
}`
const FRAGMENT=`precision highp float;precision highp int;precision highp sampler2DArray;in vec3 at,world,film,root,tint,front;in float limit,close,alone;uniform vec2 frame;uniform sampler2DArray pages;uniform vec2 leave;uniform vec3 eye,gain,lift;uniform vec4 haze;uniform mat4 whole;uniform vec2 foot;uniform float mixA,linear,snow,clean;
#ifdef PLATE
in float deep;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
#ifdef LAMP
in vec3 r0,r1,r2,r3,turnN,seeE;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;layout(location=4) out vec4 o4;layout(location=5) out vec4 o5;layout(location=6) out vec4 o6;layout(location=7) out vec4 o7;
#endif
#else
out vec4 o0;
#endif
// Ground seen from closer than its picture was made for: a dot covers many pixels, and a kerb becomes a smear. Edges get steeper across their own direction, smooth places stay as they are.
// Not for walls: plaster and moss would look like an oil painting. Not in the exact replay: the fine structure of the film was measured without it
vec3 crisp(vec3 p,vec3 c){
 vec2 size=vec2(textureSize(pages,0).xy),x=dFdx(p.xy)*size,y=dFdy(p.xy)*size;float dots=max(length(x),length(y)),near=1.-smoothstep(.35,.8,dots);if(near<=0.)return c;
 vec2 t=1./size;const vec3 w=vec3(.3,.59,.11);
 #define P(a,b) textureLod(pages,vec3(p.xy+vec2(a,b)*t,p.z),0.).rgb
 // smooth reading (cubic spline from four reads): a slanted line has no steps
 vec2 u=p.xy*size-.5,f=fract(u),o=floor(u)+.5,q=1.-f,w1=(3.*f*f*f-6.*f*f+4.)/6.,w3=f*f*f/6.,h=q*q*q/6.+w1,e0=o-1.+w1/h,e1=o+1.+w3/(1.-h);
 #define Q(a,b) textureLod(pages,vec3(vec2(a,b)*t,p.z),0.).rgb
 c=mix(c,mix(mix(Q(e1.x,e1.y),Q(e0.x,e1.y),h.x),mix(Q(e1.x,e0.y),Q(e0.x,e0.y),h.x),h.y),near);
 vec2 g=vec2(dot(P(1.,0.)-P(-1.,0.),w),dot(P(0.,1.)-P(0.,-1.),w));float l=length(g);if(l<.012)return c;g/=l;
 vec3 a=P(g.x*1.3,g.y*1.3),b=P(-g.x*1.3,-g.y*1.3),d=a-b,r=P(0.,0.);float n=max(dot(d,d),1e-5),k=dot(r-b,d)/n,
  // a real edge goes on beyond its two sides; a line of one or two dots turns back there and would get a double contour, so it stays smooth
  turn=max(dot(a-P(g.x*2.6,g.y*2.6),d),dot(P(-g.x*2.6,-g.y*2.6)-b,d))/n,real=(1.-smoothstep(.12,.45,turn))*(1.-smoothstep(0.,.12,max(k-1.,-k)));k=clamp(k,0.,1.);float s=smoothstep(.5-.5*mix(1.,.42,near),.5+.5*mix(1.,.42,near),k);
 return mix(c,mix(b,a,s),near*real*smoothstep(.012,.05,l));
}
uniform vec4 bare[12];uniform vec2 bareAt[12];uniform int bares;
float openRoad(vec3 w){float k=0.;for(int i=0;i<bares;i++){vec4 b=bare[i];if(abs(w.y-bareAt[i].x)>1.2)continue;vec2 d=b.zw-b.xy;float u=clamp(dot(w.xz-b.xy,d)/max(dot(d,d),1e-4),0.,1.);k=max(k,1.-smoothstep(bareAt[i].y-.35,bareAt[i].y+.15,length(w.xz-b.xy-d*u)));}return k;}
void main(){
 vec3 to=eye-world;float far=length(to);
 // a wide bush or tree hands over as a whole, by the place where it stands
 // the exact replay through the lens of the film: inside the picture everything was filmed, so nothing that stands is drawn. The flat ground stays, but behind all points:
 // a point has one distance for its whole length, and ground at its true place would hide the near half of every long point of the road. So it shows only where no point is.
 // What is nearly level is ground, also on a climbing street: nobody sees a level roof from below. Lower down the bonnet hid the street, the points there are loose, and the ground covers them
 bool under=false;
#ifdef GROUND
 if(clean>fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard; // the clean street takes over (real-street.js)
#endif
#ifdef STILL
 gl_FragDepth=gl_FragCoord.z;
 if(frame.x>0.&&abs(front.x)<-front.z*frame.x&&abs(front.y)<-front.z*frame.y){vec3 n=cross(dFdx(world),dFdy(world));float flatness=n.y/max(length(n),1e-12);if(flatness<(world.y<eye.y?.8:.96))discard;under=true;if(front.y>.19*front.z)gl_FragDepth=1.-(1.-gl_FragCoord.z)*.01;}
#endif
 if(!under&&dot(film,film)>.01&&!(bares>0&&openRoad(world)>.3)){vec3 to=eye-root;float far=length(to);float a=acos(clamp(dot(to,film)/(far*length(film)),-1.,1.)),k=max(smoothstep(limit-leave.x,limit-leave.x+.1745,a),close>0.?1.-smoothstep(close*(close>8.?.94:.86),close,far):0.);if(leave.y>0.)k=max(k,1.-smoothstep(leave.y*.8,leave.y*1.05,far));if(k<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))){
#ifdef STILL
  // free driving on the clean street: where cars stood in the way of the film nothing is known of the distance. There the body shows, but behind every point
  float off=length(eye-world);if(clean>.5&&off>55.&&world.y-eye.y<.06*off)gl_FragDepth=1.-(1.-gl_FragCoord.z)*.01;
#ifndef SOFT
  // the foot of a near garden wall or fence (marked by real/freewalls.py): its film points are thin, the film's ground closed them. On the drawn ground one would look through it, so the modelled wall stands half a metre behind the points
  else if(foot.x>0.&&clean>.5&&off<40.&&world.y-eye.y<-foot.x&&alone>.5)gl_FragDepth=1.-(1.-gl_FragCoord.z)*off/(off+foot.y);
#endif
  else discard;
#else
  discard;
#endif
 }}
 vec4 q=texture(pages,at);if(!under){vec3 n=cross(dFdx(world),dFdy(world));if(n.y>.9*length(n))q.rgb=crisp(at,q.rgb);}vec3 c=min(q.rgb*tint,1.);float a=1.;
#ifdef SOFT
 a=clamp(q.a*1.15,0.,1.);if(a>=.6||a<.03)discard;
#else
 if(q.a<.52)discard;
#endif
#ifdef PLATE
 // the third number says: a body, so the fine structure of the film stays away (real-detail.js)
 // but the road surface under the filmed one (houses.py: a distance without a way of the film) is road like the film points above it, and so is all ground in the exact replay
 o0=vec4(c,1.)*a;o1=vec4(deep,0.,under||close>.5&&dot(film,film)<.01?0.:-1.,1.)*a;
#ifdef LAMP
 o2=vec4(r0,1.)*a;o3=vec4(r1,1.)*a;o4=vec4(r2,1.)*a;o5=vec4(r3,1.)*a;o6=vec4(turnN,1.)*a;o7=vec4(seeE,1.)*a;
#endif
#else
 if(mixA>0.)c=mix(c,clamp((whole*vec4(c,1.)).rgb,0.,1.),mixA);
 c=max(c*gain+lift,0.);if(haze.w>0.)c=mix(c,haze.rgb,1.-exp(-haze.w*far));if(linear>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));o0=vec4(c*a,a);
#endif
}`
// what the bodies hide from the sun: the closed ones as they are, plants and fences with their open places; a plant turns to the sun
const SHADOW=`precision highp float;in vec3 position;in vec3 place;in vec2 card;uniform mat4 viewMatrix,projectionMatrix,modelMatrix;uniform vec3 sunTo;out vec3 at;void main(){vec3 w=(modelMatrix*vec4(position,1.)).xyz;if(card.x!=0.||card.y!=0.)w+=card.x*normalize(vec3(sunTo.z,0.,-sunTo.x)+vec3(1e-6))+vec3(0.,card.y,0.);at=place;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`
const HOLES=`precision highp float;precision highp sampler2DArray;in vec3 at;uniform sampler2DArray pages;out vec4 o;void main(){if(textureLod(pages,at,1.).a<.5)discard;o=vec4(1.);}`
/** U: the values of the points (real-splats.js), which the bodies share: eye, gain, haze, rules. */
export function realHouses(renderer,file,pictures,U,encoded,street=null){
 const {head,pos,uv,turn,aim,light,card,rule,index,tone}=file,g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('place',new T.BufferAttribute(uv,3))
 g.setAttribute('turn',new T.BufferAttribute(turn,4,true));g.setAttribute('aim',new T.BufferAttribute(aim,4,true));g.setAttribute('light',new T.BufferAttribute(light,4,true));g.setAttribute('card',new T.BufferAttribute(card,2));g.setAttribute('tone',new T.BufferAttribute(tone,4,true));const r=new T.BufferAttribute(rule,1);r.gpuType=T.IntType;g.setAttribute('rule',r);g.setIndex(new T.BufferAttribute(index,1));
 // the filmed ground stands apart when a clean street can take its place
 let g4=null;if(street){const a=[],b=[];for(let i=0;i<head.triangles;i++){const t=replaced(street,i)?b:a;t.push(index[i*3],index[i*3+1],index[i*3+2])}g.setIndex(new T.BufferAttribute(new Uint32Array(a),1));g4=new T.BufferGeometry();for(const [k,q] of Object.entries(g.attributes))g4.setAttribute(k,q);g4.setIndex(new T.BufferAttribute(new Uint32Array(b),1))}
 // parts with open places (fences, plants) are drawn twice: what is dense like all others, then the soft edge on top
 const g2=new T.BufferGeometry();for(const [k,a] of Object.entries(g.attributes))g2.setAttribute(k,a);g2.setIndex(new T.BufferAttribute(index.slice((head.triangles-head.soft)*3),1))
 const size=head.page,dots=new Uint8Array(size*size*4*pictures.length),board=new OffscreenCanvas(size,size),draw=board.getContext('2d',{willReadFrequently:true});const take=p=>{draw.drawImage(p,0,0);p.close?.();return draw.getImageData(0,0,size,size).data};pictures.forEach(([p,h],i)=>{const o=i*size*size*4;dots.set(take(p),o);if(h){const a=take(h);for(let k=0;k<a.length;k+=4)dots[o+k+3]=a[k]}})
 const pages=new T.DataArrayTexture(dots,size,size,pictures.length);pages.colorSpace=T.NoColorSpace;pages.format=T.RGBAFormat;pages.minFilter=T.LinearMipmapLinearFilter;pages.magFilter=T.LinearFilter;pages.generateMipmaps=true;pages.anisotropy=renderer.capabilities.getMaxAnisotropy();pages.needsUpdate=true;pages.onUpdate=()=>{pages.image.data=null}
 let still=null // the camera of the exact replay, or nothing. Only there the bodies use the shader that writes its own distance, because that is slower
 let back=false // free driving on the clean street: far bodies fill what the film never saw, behind all points
 const out={get still(){return still},set still(v){still=v;out.pick()},get back(){return back},get foot(){return own.foot}/* metres below the eye from which a near modelled wall stands behind the film points; 0: never */,set back(v){back=!!v;out.pick()},pick(){const k=still||back?1:0;for(const m of all)if(m.material!==m.userData.both[k])m.material=m.userData.both[k]}}
 const own={...U,pages:{value:pages},foot:{value:new T.Vector2(.35,.5)},frame:{value:new T.Vector2}},A=new T.Vector3,B=new T.Vector3,all=[],make=(kind,soft,still,ground)=>new T.RawShaderMaterial({name:'real-houses-'+kind,glslVersion:T.GLSL3,uniforms:own,defines:{...(kind==='lamp'?{PLATE:1,LAMP:1}:kind==='plate'?{PLATE:1}:{}),...(soft?{SOFT:1}:{}),...(still?{STILL:1}:{}),...(ground?{GROUND:1}:{})},vertexShader:VERTEX,fragmentShader:FRAGMENT,side:T.FrontSide,depthTest:true,depthWrite:!soft,...(soft?{transparent:true,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendEquation:T.AddEquation}:{}),toneMapped:false,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:4})
 const one=(kind,soft,ground)=>{const usual=make(kind,soft,false,ground),exact=make(kind,soft,true,ground),m=new T.Mesh(ground?g4:soft?g2:g,usual);m.userData.both=[usual,exact];all.push(m);m.frustumCulled=false;m.name='real-houses';m.renderOrder=soft?-8:-9;m.onBeforeRender=(r,s,cam)=>{cam.getWorldPosition(U.eye.value);const q=out.still;own.frame.value.set(0,0);if(q&&A.setFromMatrixPosition(q.cam.matrixWorld).distanceTo(U.eye.value)<.05&&A.setFromMatrixColumn(q.cam.matrixWorld,2).dot(B.setFromMatrixColumn(cam.matrixWorld,2))>.999)own.frame.value.copy(q.frame);U.linear.value=kind==='film'&&r.getRenderTarget()&&!encoded()?1:0;m.material.uniformsNeedUpdate=true};return m},mesh=kind=>{const q=new T.Group();q.name='real-houses';q.add(one(kind,false));if(g4)q.add(one(kind,false,true));if(head.soft)q.add(one(kind,true));return q}
 const body=mesh('film'),lamp=mesh('lamp'),plate=mesh('plate')
 // for the picture from the sun (real-light.js): closed bodies, and what has open places
 const closed=(head.triangles-(head.soft??0))*3,g3=new T.BufferGeometry();g3.setAttribute('position',g.attributes.position);g3.setIndex(new T.BufferAttribute(index.subarray(0,closed),1))
 const whole=new T.Mesh(g3,new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})),leaves=new T.Mesh(g2,new T.RawShaderMaterial({name:'real-houses-shadow',glslVersion:T.GLSL3,uniforms:{pages:{value:pages},sunTo:{value:new T.Vector3(0,1,0)}},vertexShader:SHADOW,fragmentShader:HOLES,side:T.DoubleSide,colorWrite:false}));whole.frustumCulled=leaves.frustumCulled=false;leaves.visible=!!head.soft
 return Object.assign(out,{mesh:body,lamp,plate,shadow:{whole,leaves,box:head.box},head,pages,dispose(){g4?.dispose();g3.dispose();whole.material.dispose();leaves.material.dispose();g.dispose();g2.dispose();pages.dispose();for(const m of [body,lamp,plate]){m.removeFromParent();for(const c of m.children)for(const q of c.userData.both??[])q.dispose()}}})
}
export async function loadHouses(renderer,base,U,encoded){
 const r=await bring(base+'houses.bin');if(!r)return null
 const street=await loadStreet(base),file=parseHouses(await r.arrayBuffer()),picture=n=>bring(base+n).then(q=>{if(!q)throw Error(n+' is missing');return q.blob()}).then(b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'})),pictures=await Promise.all(file.head.pages.map((n,i)=>Promise.all([picture(n),file.head.holes?.[i]?picture(file.head.holes[i]):null]))); const h=realHouses(renderer,file,pictures,U,encoded,street?.file)
 // 0: the ground as filmed, 1: the clean street
 let now=-1;if(street){const s=h.street=realStreet(renderer,street.file,street.pictures,U,encoded),old=[h.mesh,h.lamp,h.plate].map(g=>g.children[1]);h.mesh.add(s.film);h.lamp.add(s.lamp);h.plate.add(s.plate);const end=h.dispose;h.dispose=()=>{s.dispose();end()};h.clean=v=>{U.clean.value=v;if(v===now)return;now=v;for(const m of old)m.visible=v<1;s.show(v>0)};h.clean(0)}
 return h
}
