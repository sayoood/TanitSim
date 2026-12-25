// Match the browser import map so the installed simulator can run the
// scene tests from a clean checkout without a downloaded node_modules.
import {registerHooks} from 'node:module'
const three=new URL('../vendor/three.module.min.js',import.meta.url).href
registerHooks({resolve(id,context,next){
 if(id==='three')return {url:three,shortCircuit:true}
 return next(id,context)
}})
