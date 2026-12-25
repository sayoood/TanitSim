// Objects of a scenario: speed signs, an opened car door, cones, boxes and
// stationary obstacles with the dimensions given in the scenario file.
import * as T from 'three'
import {propMesh} from './site-props.js'
import {signFace} from './site-signs.js'
import {Mesher,plainAttributes} from './mesher.js'
export function storyThing(a,k){
 const q=new T.Group(),{plain,metal,illuminance}=k,limit=/^speed-(\d+)$/.exec(a.model??''),w=a.w??.4,l=a.l??.4,h=a.height??.5
 if(limit){
  // The plate faces the traffic that drives along the heading of the sign.
  const s=signFace({name:'limit',value:+limit[1]},{sun:'de',plain,metal,illuminance});q.add(s)
 }else if(a.model==='door'){
  const m=new Mesher(plainAttributes),paint={color:[.52,.53,.55]},dark={color:[.03,.03,.035]}
  m.box(0,.62,0,.07,.62,l,0,paint);m.box(0,1.10,-.02,.03,.36,l*.86,0,dark);m.box(-.03,.62,0,.05,.5,l*.9,0,dark)
  const o=m.mesh(plain,{x:0,y:0,z:0},true);q.add(o)
 }else if(a.model==='box'||w>1||l>1){
  const m=new Mesher(plainAttributes);m.box(0,h/2,0,w,h,l,0,{color:[.40,.33,.22]});m.box(0,h*.5,0,w*1.004,h*.08,l*1.004,0,{color:[.55,.47,.30]})
  q.add(m.mesh(plain,{x:0,y:0,z:0},true))
 }else{const o=propMesh({kind:'cone',x:0,y:0,z:0,h:0},k);o.scale.setScalar(Math.max(.6,Math.min(1.6,h/.5)));q.add(o)}
 return q
}
