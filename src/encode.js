let canvas,context
function paint(bitmap,fresh){
 if(fresh||!canvas||canvas.width!==bitmap.width||canvas.height!==bitmap.height){
  canvas=new OffscreenCanvas(bitmap.width,bitmap.height)
  context=canvas.getContext('2d',{alpha:false})
  context.globalCompositeOperation='copy';context.imageSmoothingEnabled=false
 }
 context.drawImage(bitmap,0,0)
}
self.onmessage=async({data:{id,bitmap,quality=.91}})=>{
 let stage='draw'
 try{
  for(let attempt=0;attempt<2;attempt++){
   try{
    stage='draw'
    paint(bitmap,attempt>0)
    stage='JPEG conversion'
    const blob=await canvas.convertToBlob({type:'image/jpeg',quality})
    stage='JPEG read'
    const buffer=await blob.arrayBuffer()
    self.postMessage({id,buffer,retried:attempt>0},[buffer])
    return
   }catch(err){
    if(attempt||stage==='draw'||err.name!=='NotReadableError')throw err
    // Keep ownership of the exact source image until all bytes are read.
    // Other jobs can repaint the shared canvas while this one awaits I/O.
    await new Promise(resolve=>setTimeout(resolve,16))
   }
  }
 }catch(err){
  self.postMessage({id,error:stage+' · '+err.name+' · '+err.message})
 }finally{bitmap.close()}
}
