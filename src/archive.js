import {zipSync,strToU8} from '../vendor/fflate.js'

// The completed JPEG buffers are transferred to this worker. Only the Blob
// handle returns to the display thread, avoiding a second main-thread archive.
self.onmessage=({data:{files,meta}})=>{
 try{
  files['manifest.json']=strToU8(JSON.stringify(meta))
  const bytes=zipSync(files,{level:0})
  self.postMessage({archive:new Blob([bytes],{type:'application/zip'})})
 }catch(error){self.postMessage({error:error.message})}
}
