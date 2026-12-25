// Mill Road tower, in metres. Only the four sails and shaft rotate.
// Separate static and moving batches keep the per-camera draw count bounded.
import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
const {cos,sin,PI}=Math,turn=2*PI
export function canvasPanel(){
 const cloth=new T.PlaneGeometry(1,1,10,42),p=cloth.attributes.position
 for(let k=0;k<p.count;k++){
  const u=p.getX(k)+.5,v=p.getY(k)+.5
  const billow=.135*sin(PI*u)*(.9+.1*sin(6*PI*v))
  const fold=.021*sin(14*PI*v)*sin(PI*u)
  p.setXYZ(k,.135+1.55*u,2.52+7.37*v,.09+u*(.21-.15*v)+billow+fold)
 }
 cloth.computeVertexNormals()
 return cloth
}
function batch(root,material,label){
 const parts=[]
 function add(g,x,y,z,color,ax=0,ay=0,az=0){
  const rgb=new T.Color(color),colors=new Float32Array(g.attributes.position.count*3)
  for(let k=0;k<colors.length;k+=3)rgb.toArray(colors,k)
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.rotateZ(az).rotateX(ax).rotateY(ay).translate(x,y,z)
  parts.push(g)
 }
 function box(w,h,d,...args){add(new T.BoxGeometry(w,h,d),...args)}
 function finish(){
  const joined=mergeGeometries(parts)
  if(!joined)throw Error('Incompatible mill meshes')
  const obj=new T.Mesh(joined,material)
  obj.name=label
  obj.castShadow=obj.receiveShadow=true
  root.add(obj)
  return obj
 }
 return {add,box,finish}
}
export function stoneMill(A){
 const group=new T.Group(),wheel=new T.Group()
 group.name='Mill Road • masonry tower'
 wheel.name='Mill Road • rotor'
 wheel.position.set(0,11.971,5.51)
 group.add(wheel)
 const stone=new T.MeshStandardMaterial({map:A.stone.clone(),normalMap:A.stoneN.clone(),
  normalScale:new T.Vector2(.79,.79),roughness:.92,color:0xfff3df})
 stone.map.repeat.set(6,3);stone.normalMap.repeat.copy(stone.map.repeat)
 const tower=new T.Mesh(new T.CylinderGeometry(3.42,4.417,12.9,64,1,true),stone)
 tower.castShadow=tower.receiveShadow=true
 tower.position.y=6.45;tower.name='Limestone'
 group.add(tower)
 const satin=new T.MeshStandardMaterial({vertexColors:true,roughness:.79})
 const fixed=batch(group,satin,'Masonry trim, windows and weather vane')
 const dark=0x302b26,oak=0x6a4830,iron=0x333632,ivory=0xcbbba1
 const ring=(r1,r2,h,y,tint)=>fixed.add(new T.CylinderGeometry(r1,r2,h,56,1,true),0,y,0,tint)
 ring(4.466,4.51,.49,.245,0x84775f)
 ring(4.435,4.477,.1,.521,0xb7aa96)
 ring(3.55,3.575,.28,12.65,0xac9f87)
 ring(3.91,3.75,.26,12.9,dark)
 fixed.add(new T.CylinderGeometry(3.99,3.96,.14,56),0,13.07,0,oak)
 const wood=new T.MeshStandardMaterial({map:A.wood,vertexColors:true,roughness:.89})
 const roof=batch(group,wood,'Stepped timber cap')
 for(let j=0;j<20;j++){
  const r=4-j*.195
  roof.add(new T.CylinderGeometry(r-.212,r,.269,56,1,true),0,13.236+.239*j,0,j%3===0?0xb79277:0xa77b60)
 }
 // Central spindle, finial, copper arrow and counterweight.
 fixed.add(new T.CylinderGeometry(.038,.062,1.73,10),0,18.42,0,iron)
 fixed.add(new T.SphereGeometry(.187,12,8),0,17.92,0,0x705543)
 fixed.box(1.79,.037,.04,0,18.91,0,iron)
 fixed.add(new T.ConeGeometry(.15,.43,4),.84,18.91,0,0x736047,0,0,-PI/2)
 fixed.box(.48,.36,.043,-.79,18.91,0,0x5a6e63)
 // Individual limestone jambs, projecting sills and plank shutters.
 for(let i=0;i<8;i++){
  const a=i*turn/8
  for(const height of [2.4,6.7,10.66]){
   if(i%2===0&&height>9)continue
   const door=height<3&&i===0,y=door?1.56:height
   const w=door?1.55:.88,h=door?2.91:1.39
   function tile(dx,dy,d,b,t,z,c){
    const r=4.417-.077*(y+dy)+d
    fixed.box(b,t,z,sin(a)*r+cos(a)*dx,y+dy,cos(a)*r-sin(a)*dx,c,-.077,a)
   }
   tile(0,0,.056,w,h,.14,door?dark:0x283337)
   tile(0,h/2+.116,.046,w+.53,.22,.33,ivory)
   tile(0,-h/2-.078,.114,w+.55,.145,.49,0xaba18e)
   for(const side of [-1,1]){
    for(let n=0,N=door?9:5;n<N;n++)tile(side*(w/2+.103),h*((n+.5)/N-.5),.05,.206,h/N-.012,.258,(n+i)%3?ivory:0xbdae95)
   }
   if(door){
    for(let j=0;j<9;j++)tile((j-4)*.17,0,.154,.159,h-.015,.078,j%3===0?0x795237:oak)
    for(const dy of [-.99,.99])tile(0,dy,.214,w,.086,.073,iron)
    tile(.55,-.26,.241,.077,.336,.105,iron)
   }else{
    for(const dy of [-.223,.223])tile(0,dy,.15,w,.047,.067,0x908571)
    tile(0,0,.15,.051,h,.066,0x908571)
    if(i%2===0)for(const side of [-1,1]){
     const dx=side*.891
     tile(dx,0,-.011,.425,h,.115,0x415853)
     for(const dy of [-.456,.456])tile(dx,dy,.055,.428,.069,.051,iron)
    }
   }
  }
 }
 fixed.finish();roof.finish()
 const spars=batch(wheel,satin,'Timber stocks, clamps and shaft')
 const fabric=batch(wheel,new T.MeshStandardMaterial({vertexColors:true,map:A.forms,roughness:.94,side:T.DoubleSide}),'Tensioned sailcloth')
 function axis(r,h,z,tint){spars.add(new T.CylinderGeometry(r,r,h,18),0,0,z,tint,PI/2)}
 axis(.395,3.74,-1.62,iron);axis(.619,.52,.163,oak);axis(.51,.084,.458,iron);axis(.17,.18,.53,0x98633e)
 for(let i=0;i<4;i++){
  const a=i*PI/2
  const bar=(x,y,z,w,h,d,c)=>spars.box(w,h,d,x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z,c,0,0,a)
  bar(0,5,0,.245,10,.232,dark)
  for(const x of [-.54,.858,1.71])bar(x,6.066,-.081,.084,7.44,.102,oak)
  for(let k=0;k<15;k++)bar(.57,2.41+.524*k,-.05,2.43,.08,.102,oak)
  for(const y of [.8,1.09,2.11,4.2,6.3,8.4,9.81])bar(0,y,0,.29,.097,.28,iron)
  // Lines tie the outer hem to the lattice. The sail has real camber.
  for(let k=0;k<8;k++)bar(1.69,2.52+k*1.048,.079,.053,.056,.47-.022*k,0x7d694d)
  fabric.add(canvasPanel(),0,0,0,i%2?0xffead1:0xf9e1c4,0,0,a)
 }
 spars.finish();fabric.finish()
 return {group,wheel}
}
