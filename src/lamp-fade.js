// The last available slot sets a continuous radius in world metres.
// Distances use the simulator pose, so lighting is identical across a rig
// and independent of seek order. Positive and negative power encode CCT.
export function lampWeight(distance2,last2){
 if(!(distance2<16900))return 0
 const edge=Math.sqrt(Math.min(16900,last2))
 const u=Math.min(1,Math.max(0,(edge-Math.sqrt(distance2))/Math.max(.001,Math.min(16,edge*.39))))
 return u*u*(3-2*u)
}
