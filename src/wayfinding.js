// Frames are rotations about +Y. The readable face is +Z, the printed
// arrow points along +X. Drivers circulate from south to east to north.
const half=Math.PI/2
export const destinations=['Centre-ville','Les Vergers','Lyon','Le Moulin']
export function exits(arm){
 return [1,2,3].map(skip=>destinations[(arm+skip)%4])
}
export function armSigns(arm){
 const a=arm*half
 // Aim toward the driver's eye in the approach lane and the preceding
 // quadrant. The old exit normal looked into the following quadrant.
 return {map:a+Math.atan2(1.85-6.981,24),
  yield:a+Math.atan2(1.85-7.592,12),splitter:a+.085,
  exit:a+Math.PI+Math.atan2(16.48*Math.sin(.91)-7.32,21.66-16.48*Math.cos(.91)),
  island:a+.118}
}
// The sign is fixed to a roadside pole. View-independent wear is stamped
// once in texture space. Keep the signs legible at sensor resolution.
export function enamel(map){
 const canvas=map.image
 if(!canvas?.getContext||map.userData.enamel)return
 map.userData.enamel=true
 const c=canvas.getContext('2d'),{width:w,height:h}=canvas
 let seed=w*221+h*43+891
 const unit=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 c.save();c.globalCompositeOperation='source-atop'
 const fade=c.createLinearGradient(0,0,w*.04,h)
 fade.addColorStop(0,'#2c282117');fade.addColorStop(.12,'#eff7ff01')
 fade.addColorStop(.88,'#795b3c05');fade.addColorStop(1,'#482a1d21')
 c.fillStyle=fade;c.fillRect(0,0,w,h)
 for(let i=0;i<Math.floor(w*h*.008);i++){
  c.fillStyle=unit()<.52?'#45342120':'#ffffee16'
  c.fillRect(w*unit(),h*unit(),.35+unit()*1.7,.45+unit())
 }
 for(let i=0;i<w/33;i++){
  const x=w*unit(),y=h*(.82+.14*unit())
  c.fillStyle='#624d3211';c.fillRect(x,y,1+unit()*1.3,unit()*h*.12)
 }
 c.restore()
 map.anisotropy=8;map.needsUpdate=true
}
