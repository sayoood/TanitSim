// Headless-Chrome studio for the robots: project sky.hdr light, sun with shadows, asphalt floor. Used by the robots111 verification scripts.
// const s=await studio({width,height}); await s.set({...}); await s.save('x.png'); await s.close()
import http from 'node:http'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL,fileURLToPath} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url)),stage=path.resolve(here,'..'),project=path.resolve(stage,'..')
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',svg:'image/svg+xml',glb:'model/gltf-binary'}
export function serve(extraRoots=[]){
 return http.createServer(async(req,res)=>{
  const name=decodeURIComponent(req.url.split('?')[0])
  if(!/^\/(?:index\.html|(?:src|public|vendor)\/[A-Za-z0-9_.-]+\.(?:png|jpg|hdr|css|js|svg|glb))$/.test(name)){res.writeHead(404).end();return}
  for(const root of [...extraRoots,stage,project]){
   const f=path.join(root,name);if(!existsSync(f))continue
   res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[name.split('.').at(-1)]});res.end(await readFile(f));return
  }
  res.writeHead(404).end()
 }).listen(0,'127.0.0.1')
}
const PAGE=`<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script>
<style>body{margin:0;background:#000}</style><canvas id="c"></canvas>
<script type="module">
import * as T from 'three'
import {HDRLoader} from './vendor/HDRLoader.js'
import {robots} from './src/robots.js'
import * as W from './src/robot-walk.js'
const c=document.querySelector('#c'),renderer=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true})
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.05,300)
const sky=await new HDRLoader().loadAsync('public/sky.hdr');sky.mapping=T.EquirectangularReflectionMapping
const pm=new T.PMREMGenerator(renderer);const env=pm.fromEquirectangular(sky).texture
scene.environment=env;scene.background=sky;scene.backgroundBlurriness=.04
const tex=await new T.TextureLoader().loadAsync('public/asphalt_02.jpg');tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(40,40);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
const floor=new T.Mesh(new T.PlaneGeometry(120,120),new T.MeshStandardMaterial({map:tex,roughness:.92,color:0xb8b8b8}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor)
const sun=new T.DirectionalLight(0xfff1dc,3.4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.02
Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:1,far:40});scene.add(sun,sun.target)
const lamp=new T.PointLight(0xffd6a0,0,30,1.6);lamp.castShadow=false;scene.add(lamp)
const rig=robots(),list={}
window.S={T,W,rig,scene,camera,renderer,list}
S.set=o=>{
 const w=o.width||1280,h=o.height||720;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=o.fov||30;camera.updateProjectionMatrix()
 camera.position.set(...o.cam);camera.lookAt(...(o.look||[0,.7,0]));camera.updateMatrixWorld()
 const night=o.night||0,el=(o.elev??42)*Math.PI/180,az=(o.az??-40)*Math.PI/180
 sun.position.set(Math.sin(az)*Math.cos(el)*20,Math.sin(el)*20,Math.cos(az)*Math.cos(el)*20).add(new T.Vector3(...(o.look||[0,0,0])).setY(0));sun.target.position.set(o.look?o.look[0]:0,0,o.look?o.look[2]:0)
 sun.intensity=night?0:3.4;scene.environmentIntensity=night?.035:1;scene.backgroundIntensity=night?.02:1
 scene.background=night?new T.Color(.012,.016,.03):sky
 renderer.toneMappingExposure=o.exposure||1
 lamp.intensity=night?260:0;lamp.position.set(...(o.lamp||[2,5,3]))
 const keep=new Set()
 for(const r of o.robots||[]){
  keep.add(r.key);let g=list[r.key]
  if(!g||g.userData.model!==r.model){if(g)scene.remove(g);g=rig.robot(r.model,r.model);list[r.key]=g;scene.add(g)}
  g.position.set(r.pos[0],r.pos[1]||0,r.pos[2]);g.rotation.y=-(r.h||0)
  g.userData.step({...r.actor,night},r.ground||0)
 }
 for(const k in list)if(!keep.has(k)){scene.remove(list[k]);delete list[k]}
 for(const t of o.extra||[])t(scene)
}
S.ready=async()=>{await rig.preload();await new Promise(r=>setTimeout(r,200))}
S.png=()=>{renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png').split(',')[1]}
window.ready=true
</script>`
export async function studio({width=1280,height=720,roots=[]}={}){
 const server=serve(roots);await once(server,'listening')
 const base=process.env.TANI_MODULES
 const {chromium}=createRequire(pathToFileURL(path.join(base,'x.js')))('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
 const page=await browser.newPage({viewport:{width,height}}),errors=[]
 page.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',String(e).slice(0,800))})
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){errors.push(m.text());console.log(m.type(),m.text().slice(0,600))}})
 await page.route('**/?studio=robots',r=>r.fulfill({contentType:'text/html',body:PAGE}))
 await page.goto('http://127.0.0.1:'+server.address().port+'/?studio=robots')
 await page.waitForFunction(()=>window.ready,null,{timeout:60000})
 await page.evaluate(()=>S.ready())
 const api={page,errors,
  set:o=>page.evaluate(o=>S.set({...o,extra:[]}),{width,height,...o}),
  eval:(f,a)=>page.evaluate(f,a),
  save:async(file,o)=>{if(o)await api.set(o);const b64=await page.evaluate(()=>S.png());await writeFile(file,Buffer.from(b64,'base64'))},
  close:async()=>{await browser.close();server.close()}}
 return api
}
