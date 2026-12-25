// Use the browser's own Three.js build for Node-based geometry checks.
import {registerHooks} from 'node:module'
registerHooks({resolve(id,context,next){
 if(id==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
 return next(id,context)
}})
