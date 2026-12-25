// Neutral scan rigs. The shoe transform is rigid up to the ankle. Blend the
// shins toward a bent knee and distribute its displacement up to the hip.
// Shared deformation for colour, distance, instance masks and shadows.
// Inner arm limits sampled at the waist of each scan. A pocket, crossed
// arms or a fused shirt needs to turn with the chest rather than stretch.
const arms={
 'man-in-shorts':[.222,.222,1,1],
 'chinese-man-in-casual-clothes':[.199,.199,.63,.63],
 'female-office-worker':[.19,.201,.75,0],
 'man-in-jeans':[.205,.196,0,.76]
}
export function casualGait(material,pose,[name,,height]){
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,pose,{stature:{value:height},sleeve95:{value:arms[name]??[.2,.2,0,0]}})
  shader.vertexShader=`
   uniform vec4 bootA,bootB,feet,motion,plant;
   uniform float stature;
   uniform vec4 sleeve95;
   mat2 rotate95(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
   float side95(vec3 p){
    float w=.003+.076*smoothstep(.22,.44,p.y/stature);
    return smoothstep(-w,w,p.x);
   }
  `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   float shoe95=side95(position);
   vec2 cs=mix(bootB.xy,bootA.xy,shoe95);
   float shin95=1.-smoothstep(.14,.46,position.y);
   objectNormal.yz=mix(objectNormal.yz,mat2(cs.x,cs.y,-cs.y,cs.x)*objectNormal.yz,shin95);
   objectNormal.xz=rotate95(shin95*mix(plant.w,plant.z,shoe95))*objectNormal.xz;
  `).replace('#include <begin_vertex>',`
   float lead=side95(position);
   float legY=position.y/stature;
   vec4 boot=mix(bootB,bootA,lead);
   float forward=mix(feet.y,feet.x,lead),side=mix(feet.w,feet.z,lead);
   float bend=mix(motion.w,motion.z,lead);
   vec3 ankle=position;
   ankle.x+=side;
   ankle.yz=mat2(boot.x,boot.y,-boot.y,boot.x)*position.yz+boot.zw;
   vec2 pivot=vec2(mix(plant.y,plant.x,lead),-forward);
   ankle.xz=pivot+rotate95(mix(plant.w,plant.z,lead))*(ankle.xz-pivot);
   float stride95=feet.x-feet.y;
   float limit95=mix(sleeve95.x,sleeve95.y,lead)-.19*max(legY-.524,0.);
   float arm=smoothstep(limit95-.021,limit95+.021,abs(position.x))*smoothstep(.341,.389,legY)*(1.-smoothstep(.58,.785,legY));
   float thigh=smoothstep(.257,.439,legY);
   vec3 trunk=position;
   trunk.z-=.026*motion.x*smoothstep(.48,.83,legY);
   trunk.x+=.028*stride95;
   trunk.y+=.023*(motion.z+motion.w-.52*motion.x);
   vec2 shoulder=vec2(.773*stature,0.);
   trunk.yz=shoulder+rotate95(-arm*sign(position.x)*.43*stride95*mix(sleeve95.z,sleeve95.w,lead))*(trunk.yz-shoulder);
   trunk.xz=rotate95(smoothstep(.45,.75,legY)*(.122*stride95+.063*motion.y))*trunk.xz;
   vec3 knee=position+vec3(side*.48,.035*bend,-forward*.51-.144*bend);
   vec3 transformed=mix(ankle,mix(knee,trunk,max(thigh,arm)),smoothstep(.081,.277,legY));
  `)
 }
 material.customProgramCacheKey=()=>'casual95'
 return material
}
