import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {photoPass} from './photo-pass.mjs'
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',webp:'image/webp',hdr:'application/octet-stream',svg:'image/svg+xml',woff2:'font/woff2',glb:'model/gltf-binary',wasm:'application/wasm',bin:'application/octet-stream',webm:'video/webm',mp4:'video/mp4',json:'application/json',tsr:'application/octet-stream'}
export function serve(port=4173){
 const server=http.createServer(async(req,res)=>{
  const raw=req.url.split('?')[0],path=raw==='/'?'/index.html':raw
  if(req.method==='POST'&&raw==='/photo-pass')return photoPass(req,res)
  if(req.method!=='GET'||!/^\/(?:index\.html|gym\.html|rig\.html|look\.html|truck\.html|camera\.html|ops\.html|(?:src|public|vendor)\/[A-Za-z0-9_.-]+\.(?:png|jpg|webp|hdr|css|js|svg|woff2|glb|wasm|bin|webm|mp4)|public\/real\/[a-z0-9-]+\/[A-Za-z0-9_-]+\.(?:json|bin|tsr|jpg|png))$/.test(path)){
   res.writeHead(404).end();return
  }
  try{
   const data=await fromDisk(place(path))
   res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[path.split('.').at(-1)],'X-Content-Type-Options':'nosniff',...(/^\/(?:(?:gym|rig|look|truck)\.html|src\/(?:gym|rig|look|truck)-[a-z-]+\.js)$/.test(path)?{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}:{}),'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: http://127.0.0.1:8787 ws://127.0.0.1:8795 ws://localhost:8795; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"})
   res.end(data)
  }catch(e){res.writeHead(GONE.includes(e.code)?404:503).end()}
 })
 return server.listen(port,'127.0.0.1')
}
// A folder in the cloud can be slow for a moment. That is not a missing file: it is read again, and the answer is never 404.
const GONE=['ENOENT','EISDIR','ENOTDIR']
// TANI_REAL=<folder>: the filmed streets lie there instead of in public/real, for example on a fast local disk (the path was checked before: no dots, no other folders)
const place=path=>process.env.TANI_REAL&&path.startsWith('/public/real/')?process.env.TANI_REAL.replace(/[\\/]+$/,'')+path.slice('/public/real'.length):new URL('.'+path,import.meta.url)
async function fromDisk(url){for(let k=0;;k++)try{return await readFile(url)}catch(e){if(k>3||GONE.includes(e.code))throw e;await new Promise(go=>setTimeout(go,300*2**k))}}
// TaniWorld 0.20 servers still read these assets from disk. Recognise those
// instances too, without depending on a new health endpoint or a process ID.
async function matchesInstallation(port){
 const signal=AbortSignal.timeout(2400)
 const base='http://127.0.0.1:'+port
 try{
  for(const path of ['/src/build.js','/index.html','/','/src/main.js','/src/sim.js']){
   const expected=await readFile(new URL(path==='/'?'./index.html':'.'+path,import.meta.url))
   const response=await fetch(base+path,{signal,redirect:'error',cache:'no-store'})
   if(response.status!==200||!response.body)return false
   let n=0
   for await (const chunk of response.body){
    if(n+chunk.length>expected.length||!expected.subarray(n,n+chunk.length).equals(chunk))return false
    n+=chunk.length
   }
   if(n!==expected.length)return false
  }
  return true
 }catch{return false}
}
export async function startOrReuse(port=4173){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Choose a TCP port from 1 to 65535.')
 const server=serve(port)
 try{
  await new Promise((ok,fail)=>{
   const failed=e=>{server.off('listening',ready);fail(e)}
   const ready=()=>{server.off('error',failed);ok()}
   server.once('listening',ready).once('error',failed)
  })
  return {server,port,reused:false}
 }catch(err){
  if(err.code!=='EADDRINUSE')throw err
  if(await matchesInstallation(port))return {server:null,port,reused:true}
  throw Error('Port '+port+' is occupied and did not return this TaniWorld build. No process was stopped. Retry after checking the other application. For an isolated simulator use node server.mjs '+(port===65535?4173:port+1)+' --open and start the bridge with --ui-port '+(port===65535?4173:port+1)+'. Saved drives belong to their original port.')
 }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  const {port,reused}=await startOrReuse(Number(process.argv[2]||4173))
  const url='http://127.0.0.1:'+port+'/'
  if(reused)console.log('Reusing the running TaniWorld server. Keep the original server window open.')
  console.log('TaniWorld   '+url)
  if(process.platform==='win32'&&process.argv.includes('--open')){
   const browser=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'})
   browser.on('error',()=>console.log('Open the link above in Chrome.'))
   browser.unref()
  }
 }catch(err){
  console.error('TaniWorld startup failed. '+err.message)
  process.exitCode=1
 }
}

