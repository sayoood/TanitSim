// One regular canvas per in-flight view. No ImageBitmap, unbounded queue,
// changing GPU precision or exposure carry-over. A readback is still
// synchronous, but the GPU can work on later draws during the first JPEG.
export function jpegSurface({width,height},offscreen=false){
 const canvas=offscreen?new OffscreenCanvas(width,height):document.createElement('canvas')
 if(!offscreen){canvas.width=width;canvas.height=height}
 const cc=canvas.getContext('2d',{alpha:false})
 if(!cc)return null
 cc.globalCompositeOperation='copy'
 cc.imageSmoothingEnabled=false
 return cc
}

export function jpegURL(cc,quality){
 const url=cc.canvas.toDataURL('image/jpeg',quality)
 if(!url.startsWith('data:image/jpeg;base64,/9j/'))throw Error('Missing sensor JPEG')
 return url
}

// Limit staging to C1 dimensions and four simultaneous cameras. Acquire
// every surface before drawing so fallback cannot advance an exposure twice.
export function rigPool(make=jpegSurface){
 let slots=[]
 function clear(){
  for(const cc of slots)cc.canvas.width=0
  slots=[]
 }
 function prepare(cams){
  if(cams.length!==4||cams.some(c=>c.width!==960||c.height!==512))return false
  if(slots.length===4)return true
  try{
   for(const c of cams){
    const cc=make(c)
    if(!cc){clear();return false}
    slots.push(cc)
   }
  }catch{clear();return false}
  return true
 }
 function capture(cams,draw,serial){
  if(!prepare(cams))return Object.fromEntries(cams.map(c=>[c.name,serial(c)]))
  for(let i=0;i<4;i++)draw(cams[i],slots[i])
  return Object.fromEntries(cams.map((c,i)=>[c.name,jpegURL(slots[i],.92)]))
 }
 return {capture,clear}
}
