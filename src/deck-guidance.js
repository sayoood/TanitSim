// s = +1 at the south end of the aisle. Signs face back along the
// approaching lane. The lift bank is west and the ramp mouths are east.
export function deckGuidance(level,s){
 const north=s===-1,target=level+s
 const open=target>=0&&target<3
 const levelText='P'+(level+1)
 const lift=north?'←   ASCENSEURS':'ASCENSEURS   →'
 const turn=north?'←':'→'
 const next=open?'P'+(target+1):null
 return {
  yaw:north?0:Math.PI,target:next,outbound:north?0:-13.5,inbound:north?-13.5:0,
  aisle:!open?lift:north?'←   ASC.      '+next+'   →':'←   '+next+'      ASC.   →',
  approach:open?(north?'RAMPE   '+next+'   →':'←   RAMPE   '+next):levelText+'     '+lift,
  landing:north?turn+'     '+levelText+'    /    A · B':levelText+'    /    A · B     '+turn,
  turn
 }
}
export function chevrons(forward){
 return [-1,1].map(side=>({x:side*.232,z:-forward*.57,yaw:forward*side*.646}))
}
