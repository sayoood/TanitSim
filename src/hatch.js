import * as T from 'three'

// y, z, tilt in radians. tools/plate66.py clips all rear triangles to
// the projected plate face before choosing the six millimetre clearance.
export const mounts={
 'realistic-modern-car':[.812,2.216181,-.483851],
 'black-car':[.748,2.237996,-.445248],
 'luxury-station-wagon':[.764,2.286199,-.299621],
 'cream-hatchback-car':[.768,1.994488,.041026],
 'brown-hatchback-car':[.776,1.981180,-.154766]
}
function plateFrame(){
 // Use the border texel for all four lips and the backing. The front
 // keeps the full number texture. One draw call, shared by every plate.
 const g=new T.BoxGeometry(.53,.116,.027).translate(0,0,-.0135)
 const uv=g.getAttribute('uv'),n=g.getAttribute('normal')
 for(let i=0;i<uv.count;i++)if(n.getZ(i)<.99)uv.setXY(i,.002,.5)
 g.clearGroups()
 return g
}
// The original lamp ellipsoids sit outside the shell. Switch just the
// rear emitters to the body shader, retaining the front beams and signals.
export function alignLamps(vehicle,enabled){
 const state=vehicle.userData
 if(!state.turns||!!state.embedded===enabled)return
 state.embedded=enabled
 const groups=[state.turns[1],state.turns[-1],vehicle.getObjectByName('brake'),vehicle.getObjectByName('running')]
 for(const group of groups)for(const part of group.children)if(part.position.z>0)part.visible=!enabled
}
let carrier
export function alignPlate(vehicle,enabled){
 const fit=mounts[vehicle.userData.variant]
 if(!fit)return
 const plate=vehicle.children[1]
 if(enabled){
  if(plate.userData.originalPlate)return
  plate.userData.originalPlate={geometry:plate.geometry,y:plate.position.y,z:plate.position.z}
  plate.geometry=carrier??=plateFrame()
  plate.position.set(0,fit[0],fit[1])
  plate.rotation.x=fit[2]
 }else if(plate.userData.originalPlate){
  const original=plate.userData.originalPlate
  plate.position.set(0,original.y,original.z)
  plate.geometry=original.geometry
  plate.rotation.x=0
  delete plate.userData.originalPlate
 }
}
