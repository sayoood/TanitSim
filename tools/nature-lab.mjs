// Pictures of the vegetation studio and of the real worlds.
//   node tools/nature-lab.mjs --views=road,near --out=<folder> --tag=a [--opts='{"fog":.002}']
import http from 'node:http'
import {once} from 'node:events'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url)),stage=path.resolve(here,'..'),project=path.resolve(stage,'..')
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',glb:'model/gltf-binary'}
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const server=http.createServer(async(req,res)=>{
 const raw=decodeURIComponent(req.url.split('?')[0])
 if(raw==='/studio.html'){res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script><body style="margin:0;background:#222"><script type="module" src="/tools/nature-studio.js"></script>');return}
 const ok=/^\/(?:(?:src|public|vendor|tools)\/[A-Za-z0-9_.-]+\.(?:png|jpg|js|glb))$/.test(raw)
 if(!ok){res.writeHead(404).end();return}
 for(const root of [stage,project]){const f=path.join(root,raw);if(existsSync(f)){res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[raw.split('.').at(-1)]});res.end(await readFile(f));return}}
 res.writeHead(404).end()
}).listen(0,'127.0.0.1');await once(server,'listening')
const req=createRequire(pathToFileURL(path.join(process.env.TANI_MODULES,'x.js')))
const {chromium}=req('playwright-core')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1600,height:900}})
page.on('pageerror',e=>console.error('PAGE',String(e).slice(0,1200)));page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,1500))})
const out=path.resolve(arg('out','.')),tag=arg('tag','n');await mkdir(out,{recursive:true})
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/studio.html')
 await page.waitForFunction(()=>window.ready,null,{timeout:120000})
 const opts=JSON.parse(arg('opts','{}'));if(arg('pre',''))await page.evaluate(arg('pre',''))
 for(const v of arg('views','road').split(';')){
  const [name,o]=v.includes('@')?[v.split('@')[0],JSON.parse(v.split('@')[1])]:[v,{}]
  const r=await page.evaluate(([n,o])=>window.shot(n,o),[name,{...opts,...o}])
  await writeFile(path.join(out,tag+'-'+(o.tag??name)+'.jpg'),Buffer.from(r.url.split(',')[1],'base64'));const {url,...rest}=r;console.log(name,JSON.stringify(rest))
 }
}finally{await browser.close();server.close()}
