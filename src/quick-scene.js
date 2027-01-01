import * as T from 'three'
// Three.js recalculates the place of every object in every picture, hidden ones
// included. Parked spare cars, far level-of-detail parts and other hidden groups
// make up most of the scene. Here a hidden object keeps its own place up to date
// and its children wait until it is shown again. updateMatrixWorld(true) still
// updates everything.
// What is shown mostly stands still inside its parent, such as the parts of a car.
// Place, turn and size are compared with those of the last picture, and only a
// change is worked out (build 0.121). The result is the same to the last bit.
const plain=T.Object3D.prototype.updateMatrixWorld
function moved(o){
 const p=o.position,q=o.quaternion,s=o.scale,k=o.placed
 if(k&&o.placedIn===o.parent&&k[0]===p.x&&k[1]===p.y&&k[2]===p.z&&k[3]===q.x&&k[4]===q.y&&k[5]===q.z&&k[6]===q.w&&k[7]===s.x&&k[8]===s.y&&k[9]===s.z)return false
 const n=k??(o.placed=new Float64Array(10));n[0]=p.x;n[1]=p.y;n[2]=p.z;n[3]=q.x;n[4]=q.y;n[5]=q.z;n[6]=q.w;n[7]=s.x;n[8]=s.y;n[9]=s.z;o.placedIn=o.parent;return true
}
function own(o,force){
 if(o.matrixAutoUpdate&&moved(o))o.updateMatrix()
 if(!o.matrixWorldNeedsUpdate&&!force)return false
 if(o.matrixWorldAutoUpdate){if(o.parent)o.matrixWorld.multiplyMatrices(o.parent.matrixWorld,o.matrix);else o.matrixWorld.copy(o.matrix)}
 o.matrixWorldNeedsUpdate=false;return true
}
function walk(o,force){
 // What never moves (o.still, set by the builder of the map) needs its place once.
 if(o.still&&!force&&!o.childrenWait)return
 if(!o.visible){if(!o.children.length||own(o,force))o.childrenWait=true;return}   // without children nothing depends on it: its place waits too
 if(o.childrenWait){force=true;o.childrenWait=false}
 else if(o.calm&&!force&&o.placedIn===o.parent)return   // fixed to its parent (o.calm, set by the builder of a car)
 // Cameras, skins and a few others do more than this. They keep their own way.
 if(o.updateMatrixWorld!==plain){o.updateMatrixWorld(force);return}
 if(own(o,force))force=true
 const c=o.children;for(let i=0;i<c.length;i++)walk(c[i],force)
}
export function skipHidden(scene){
 scene.updateMatrixWorld=force=>{
  if(force)return plain.call(scene,true)
  const moved=own(scene,false);for(const c of scene.children)walk(c,moved)
 }
 return scene
}
