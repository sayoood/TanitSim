// Runs programs for the camera converter inside a real Chrome with the graphics card, without a window. Own small server, only for this computer.
//   import {lab} from './convert-lab.mjs';  const l=await lab();  await l.page.evaluate(...);  await l.close()
import http from 'node:http'
import {createRequire} from 'node:module'
import {stat,writeFile,appendFile} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',mp4:'video/mp4',json:'application/json',wasm:'application/wasm',woff2:'font/woff2',webm:'video/webm',glb:'model/gltf-binary',bin:'application/octet-stream',hdr:'application/octet-stream'}
// the empty page: getF(name) reads float numbers, put(name, numbers) writes them in parts
const BLANK=`<!doctype html><title>lab</title><link rel="icon" href="data:,"><script>
async function getF(n){return new Float32Array(await (await fetch('/data/'+n)).arrayBuffer())}
async function rgba(n,W,H){const a=await getF(n),o=new Float32Array(W*H*4);for(let i=0;i<W*H;i++){o[4*i]=a[3*i];o[4*i+1]=a[3*i+1];o[4*i+2]=a[3*i+2]}return o}
async function put(n,a){const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),S=8<<20;for(let i=0;i<b.length;i+=S)await fetch('/save/'+n+(i?'?more':''),{method:'POST',body:b.slice(i,i+S)})}
</script><body></body>`
// files.save: folder into which the page may write with POST /save/<name>. files: more folders that the page may read, e.g. {data:'C:/work/runs/cam/x'} -> /data/...
export function serveLab(port=0,files={}){
 const server=http.createServer(async(q,s)=>{const p=decodeURIComponent(q.url.split('?')[0]),m=/^\/([a-z0-9]+)\/([A-Za-z0-9_.\/-]+)$/.exec(p);let file=null;if(q.method==='POST'){const w=/^\/save\/([A-Za-z0-9_.-]+)$/.exec(p);if(!w||!files.save)return s.writeHead(403).end();const d=[];for await(const b of q)d.push(b);await (/more/.test(q.url)?appendFile:writeFile)(path.join(files.save,w[1]),Buffer.concat(d));return s.writeHead(204).end()}if(p==='/blank')return s.writeHead(200,{'Content-Type':'text/html'}).end(BLANK)
  if(!p.includes('..')){if(m&&files[m[1]])file=path.join(files[m[1]],m[2]);else if(/^\/(?:[a-z]+\.html|(?:src|public|vendor)\/[A-Za-z0-9_.\/-]+)$/.test(p))file=path.join(root,p)}if(!file)return s.writeHead(404).end()
  try{const size=(await stat(file)).size,t={'Content-Type':types[file.split('.').at(-1)]??'application/octet-stream','Cache-Control':'no-cache','Accept-Ranges':'bytes'},r=/bytes=(\d+)-(\d*)/.exec(q.headers.range??'');if(r){const a=+r[1],b=r[2]?+r[2]:size-1;s.writeHead(206,{...t,'Content-Length':b-a+1,'Content-Range':`bytes ${a}-${b}/${size}`});return createReadStream(file,{start:a,end:b}).pipe(s)}s.writeHead(200,{...t,'Content-Length':size});createReadStream(file).pipe(s)}catch{s.writeHead(404).end()}})
 return new Promise(r=>server.listen(port,'127.0.0.1',()=>r(server)))
}
export async function lab({files={},page:first='/blank',width=1280,height=720,scale=1,headless=true,profile=null}={}){
 const {chromium}=createRequire(path.join(root,'x.js'))('playwright-core'),server=await serveLab(0,files),url='http://127.0.0.1:'+server.address().port,go={channel:'chrome',headless,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling']},view={viewport:{width,height},deviceScaleFactor:scale},browser=profile?await chromium.launchPersistentContext(profile,{...go,...view}):await chromium.launch(go)      // profile: a folder that keeps compiled graphics programs
 const page=profile?browser.pages()[0]??await browser.newPage():await (await browser.newContext(view)).newPage();page.setDefaultTimeout(0);const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('page error:',e.message.slice(0,1500))});page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('page:',m.text().slice(0,1500))}});await page.goto(url+first)
 return {page,browser,server,url,errors,close:async()=>{await browser.close();server.close()}}
}
