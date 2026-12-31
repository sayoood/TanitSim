// Everything behind the tools. server.mjs answers the first questions of a client without it and loads it meanwhile.
import driving from './tools/driving.mjs'
import fleet from './tools/fleet.mjs'
import learning from './tools/learning.mjs'
import library,{guides} from './tools/library.mjs'
import media from './tools/media.mjs'
import memory from './tools/memory.mjs'
import * as jobs from './jobs.mjs'
import {compare,version} from './home.mjs'
import {get,noteCall} from './store.mjs'
import {all,line} from './lessons.mjs'
import {shut,warm} from './pool.mjs'
const [findIt,inspect,save,give]=library,[test,search,tune,drive,world]=driving,[train,evaluate,job]=learning,[look,convert]=media,[recall,remember]=memory
export const tools=[findIt,recall,test,search,tune,inspect,drive,world,...fleet,train,evaluate,job,save,give,convert,look,remember]
/** What a client may know about the tools before they are loaded: agent/tools.json. */
export const definitions=()=>JSON.parse(JSON.stringify(tools.map(({run,...rest})=>rest)))
export {all,compare,get,guides,jobs,line,noteCall,shut,version,warm}
