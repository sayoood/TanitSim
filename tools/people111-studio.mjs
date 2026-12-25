// Studio for the people pipeline: serves the project, renders line-ups, walk sheets, slide measurements.
//   TANI_MODULES=... node people111-studio.mjs <job> [out.png] [json options]
import http from 'node:http'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url)),stage=path.resolve(here,'..'),project=path.resolve(stage,'..')
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',svg:'image/svg+xml',glb:'model/gltf-binary'}
export function serve(){
 return http.createServer(async(req,res)=>{
  const name=decodeURIComponent(req.url.split('?')[0])
  if(name==='/studio.html'){res.writeHead(200,{'Content-Type':'text/html'}).end(await readFile(path.join(here,'people111-studio.html')));return}
  if(name==='/studio.js'){res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(path.join(here,'people111-studio.js')));return}
  if(!/^\/(?:src|public|vendor)\/[A-Za-z0-9_.-]+\.(?:png|jpg|hdr|css|js|svg|woff2|glb)$/.test(name)){res.writeHead(404).end();return}
  for(const root of [stage,project]){const f=path.join(root,name);if(existsSync(f)){res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[name.split('.').at(-1)]}).end(await readFile(f));return}}
  res.writeHead(404).end()
 }).listen(0,'127.0.0.1')
}
export async function open({width=1600,height=900}={}){
 const server=serve();await once(server,'listening')
 const {chromium}=createRequire(pathToFileURL(path.join(process.env.TANI_MODULES,'x.js')))('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']})
 const page=await browser.newPage({viewport:{width,height}}),errors=[]
 page.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',String(e).slice(0,800))})
 page.on('console',m=>{const t=m.text();if(m.type()==='error'||m.type()==='warning'||t.startsWith('LOG'))console.log(m.type(),t.slice(0,800))})
 await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html')
 await page.waitForFunction(()=>window.studioReady,null,{timeout:120000})
 return {page,errors,close:async()=>{await browser.close();server.close()}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [job,out,optj]=process.argv.slice(2),opt=optj?JSON.parse(optj):{}
 const s=await open({width:opt.width??1600,height:opt.height??900})
 try{
  const r=await s.page.evaluate(([j,o])=>window.job(j,o),[job,opt])
  if(r?.png){await writeFile(out,Buffer.from(r.png.split(',')[1],'base64'));delete r.png}
  console.log(JSON.stringify(r))
 }finally{await s.close()}
}
