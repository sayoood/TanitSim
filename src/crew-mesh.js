import * as T from 'three'
import {mesh,contact} from './models.js'
import {variant} from './catalog.js'
import {footPose} from './footfall.js'
const ramp=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
// The two standing worker scans have a neutral stance. Use the same
// world-locked foot targets as pedestrians, without the walking-scan offsets.
export function crewMesh(data,id){
 const obj=new T.Group(),name=variant('person',id),height=id===8701?1.71:1.836
 const parts=data[name].map(({geometry,material})=>{
  const g=geometry.clone()
  const actor=mesh(obj,g,material.clone())
  actor.frustumCulled=false
  const base=geometry.attributes.position.array
  const dest=g.attributes.position
  dest.setUsage(T.DynamicDrawUsage)
  const weights=new Float32Array(base.length)
  for(let i=0;i<base.length;i+=3){
   const y=base[i+1]/height
   // The survey pole is part of the scan, crossing the centre plane.
   // Keep its shaft rigid from the shoe tips up to the two hands.
   const pole=id!==8701&&Math.abs(base[i])<.046&&base[i+2]<-.118
   weights[i]=pole?0:1-ramp((y-.13)/.37)
   weights[i+1]=id!==8701?0:ramp((Math.abs(base[i])-.129)/.091)*ramp((y-.39)/.14)*(1-ramp((y-.58)/.24))
   weights[i+2]=ramp((y-.77)/.13)
  }
  return {base,dest,weights}
 })
 const spots=[1,-1].map(side=>{
  const o=contact(obj,.102*side,0,.346,.491);o.material=o.material.clone();return o
 })
 let previous
 obj.userData.step=(p,terrain)=>{
  const key=[p.stride,p.walk,p.pivot,p.inspect,p.h].join('/')
  if(previous===key)return
  previous=key
  const legs=[footPose(p,0,terrain),footPose(p,1,terrain)]
  for(const [j,l] of legs.entries()){
   const spot=spots[j]
   spot.position.z=-l.forward
   spot.material.opacity=.56*Math.exp(-15*l.lift)
  }
  const bob=.012*(p.walk??0)*Math.cos(2*p.stride)
  const glance=(p.inspect??0)*p.side*.65,cs=Math.cos(glance),sn=Math.sin(glance)
  for(const {base,dest,weights:m} of parts){
   const a=dest.array
   for(let i=0;i<base.length;i+=3){
    const x=base[i],y=base[i+1],z=base[i+2],leg=legs[x<0?1:0],w=m[i],arm=m[i+1],head=m[i+2]
    a[i]=x+head*((cs-1)*x+sn*z)
    a[i+1]=y+w*leg.lift+(1-w)*bob+arm*(.21*leg.forward**2+(x>0?.115*p.inspect:0))
    a[i+2]=z-w*leg.forward-.089*leg.arc*leg.arc*(p.walk??0)*w*(1-w)*4
      +arm*(.56*leg.forward-(x>0?.23*p.inspect:0))+head*((cs-1)*z-sn*x)
   }
   dest.needsUpdate=true
  }
 }
 obj.userData.variant=name
 return obj
}
