import {encodeMap,decodePair} from './raster.js'
self.onmessage=({data:{id,rgba,width,height,z,ids}})=>{
 try{
  if(z){
   const result=decodePair(z,ids,width,height)
   self.postMessage({id,...result},[result.depth.buffer,result.instance.buffer])
   return
  }
  const depth=encodeMap(rgba,width,height,0)
  const instance=encodeMap(rgba,width,height,2)
  self.postMessage({id,depth,instance},[depth.buffer,instance.buffer])
 }catch(error){self.postMessage({id,error:error.message})}
}
