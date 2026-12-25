import * as T from 'three'
import {patina} from './patina.js'
import {LED,ledVertex,ledStart} from './led-flicker.js'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'

// Radial lens response and a triangular LED grid. Preserve mean radiance
// when the pitch projects below a pixel, including for the sensor rig.
export function lens(){
 const lamp=new T.MeshBasicMaterial({color:0x151518,toneMapped:false})
 lamp.onBeforeCompile=shader=>{
  shader.uniforms.uLed=LED
  shader.vertexShader='varying vec3 signalUV;\n'+ledVertex+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   signalUV=vec3(uv*2.-1.,abs(normal.y));
  `+ledStart)
  shader.fragmentShader='varying vec3 signalUV;varying float vLed;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   diffuseColor.rgb*=vLed;
   vec2 v=signalUV.xy;
   float radius=length(v);
   float aa=min(.25,fwidth(radius)*.54);
   vec2 lattice=v*vec2(8.7,10.);
   float detail=1.-smoothstep(.38,1.26,max(fwidth(lattice.x),fwidth(lattice.y)));
   lattice.x+=mod(floor(lattice.y),2.)*.5;
   float led=1.-smoothstep(.215,.442,length(fract(lattice)-.5));
   float activeLamp=smoothstep(.04,.72,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
   float lensEdge=1.-smoothstep(.92-aa,1.052+aa,radius);
   float glass=pow(max(0.,1.-length((v-vec2(-.21,.51))*vec2(.93,3.8))),2.);
   float facet=1.+detail*(led-.35)*1.13;
   vec3 shell=vec3(.007,.009,.012);
   vec3 light=diffuseColor.rgb*(1.15-.26*radius*radius)*facet;
   light+=activeLamp*vec3(.085,.056,.028)*max(0.,1.-radius)*facet;
   light+=vec3(.73,.88,1.)*(.081*glass+.019*pow(radius,4.));
   light+=vec3(.004,.006,.009)*(1.-activeLamp)*(v.y+.96);
   diffuseColor.rgb=mix(shell,light,lensEdge*signalUV.z);
  `)
 }
 return lamp
}

// One instanced part per three-aspect signal. The hood projects farther
// at its crown than at the sides. The opening faces local +Z.
export function hardware(geom,put,illuminance){
 const pieces=[]
 for(let i=0;i<3;i++){
  const y=.438*(1-i)
  const rim=new T.TorusGeometry(.181,.021,7,24).translate(0,y,.033)
  const shade=new T.CylinderGeometry(.201,.201,.30,20,1,true,Math.PI*.446,Math.PI*1.108)
  const pos=shade.attributes.position
  for(let k=0;k<pos.count;k++){
   const crown=Math.max(0,-pos.getZ(k)/.201)
   if(pos.getY(k)>0)pos.setY(k,-.15+.094+.205*Math.pow(crown,.69))
  }
  shade.rotateX(Math.PI/2).translate(0,y,.176)
  shade.computeVertexNormals()
  pieces.push(rim,shade)
  for(const sign of [-1,1])pieces.push(new T.CylinderGeometry(.012,.012,.024,6).rotateX(Math.PI/2).translate(sign*.222,y-.152,.008))
 }
 geom.visors=mergeGeometries(pieces)
 const cast=new T.MeshStandardMaterial({color:0x343b40,roughness:.48,metalness:.28,side:T.DoubleSide})
 illuminance.affect(cast);patina(cast)
 return (x,y,z,rotation=0,scale=1)=>put('visors',cast,x,y,z,scale,scale,scale,rotation)
}
