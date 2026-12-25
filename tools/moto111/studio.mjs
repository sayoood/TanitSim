// asset studio: node studio.mjs OUTDIR GLBDIR name[,name..] [views] ; views: side,front,rear,q34,top
import http from 'node:http'
import {once} from 'node:events'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
const stage=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),project=stage
const [,,OUT,DIR,names,views='side,q34,front,rear',extra='']=process.argv
const types={html:'text/html',js:'text/javascript',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',glb:'model/gltf-binary'}
const page=`<!doctype html><meta charset=utf8><style>body{margin:0;background:#222}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script>
<body><script type=module>
import * as T from 'three'
import {HDRLoader} from './vendor/HDRLoader.js'
import {GLTFLoader} from './vendor/GLTFLoader.js'
const W=1000,H=700
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W,H);r.setPixelRatio(1)
r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;document.body.append(r.domElement)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(30,W/H,.05,100)
const pm=new T.PMREMGenerator(r)
const hdr=await new HDRLoader().setDataType(T.FloatType).loadAsync('public/sky-base.hdr');hdr.mapping=T.EquirectangularReflectionMapping
const env=pm.fromEquirectangular(hdr).texture;scene.environment=env;scene.background=env;scene.environmentIntensity=1
const ground=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:0x4a4a4a,roughness:.9}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
const sun=new T.DirectionalLight(0xfff4e5,3);sun.position.set(6,9,5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
const sc=sun.shadow.camera;sc.left=-3;sc.right=3;sc.top=3;sc.bottom=-3;sc.near=1;sc.far=40;sun.shadow.bias=-.0004;sun.shadow.normalBias=.02
scene.add(sun)
let cur=null
window.load=async(name,o={})=>{
 if(cur)scene.remove(cur)
 const g=(await new GLTFLoader().loadAsync('public/'+name+'.glb')).scene
 g.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}})
 if(o.steer!=null){const s=g.getObjectByName('steering');if(s)s.rotation.y=o.steer}
 if(o.crank!=null){const c=g.getObjectByName('crank');if(c){c.rotation.x=-o.crank;for(const n of['pedal_l','pedal_r']){const q=g.getObjectByName(n);if(q)q.rotation.x=o.crank}}}
 if(o.parts){const cols={steering:0xff2020,wheel_front:0x2060ff,wheel_rear:0x20c020,body:0xcccccc};g.traverse(m=>{if(m.isMesh){let n=m;while(n&&!cols[n.name])n=n.parent;if(n){m.material=new T.MeshStandardMaterial({color:cols[n.name],roughness:.6})}}})}
 if(o.marks){for(const n of['seat','grip_l','grip_r','peg_l','peg_r']){const e=g.getObjectByName(n);if(e){const s=new T.Mesh(new T.SphereGeometry(.025),new T.MeshBasicMaterial({color:n==='seat'?0xff00ff:n.startsWith('grip')?0x00ff00:0x00ffff,depthTest:false}));s.renderOrder=9;e.add(s)}}}
 scene.add(g);cur=g;return {}
}
window.shot=(v,o={})=>{
 const c=o.center??[0,.55,0],d=o.dist??5
 const dir={side:[1,0,0],front:[0,0,-1],rear:[0,0,1],q34:[.75,.35,-.8],q34r:[.75,.35,.8],top:[0,1,.001],low:[1,.1,-.5]}[v]
 const n=new T.Vector3(...dir).normalize()
 cam.position.set(c[0]+n.x*d,c[1]+n.y*d,c[2]+n.z*d);cam.fov=o.fov??22;cam.lookAt(...c);cam.updateProjectionMatrix()
 for(let i=0;i<3;i++)r.render(scene,cam)
 return {calls:r.info.render.calls,tris:r.info.render.triangles}
}
window.ready=true
</script>`
const server=http.createServer(async(req,res)=>{
 const name=decodeURIComponent(req.url.split('?')[0]),n=name==='/'?'/index.html':name
 if(n==='/index.html'){res.writeHead(200,{'Content-Type':'text/html'}).end(page);return}
 const m=n.match(/^\/(src|public|vendor)\/([A-Za-z0-9_.-]+)$/)
 if(!m){res.writeHead(404).end();return}
 const cand=[...(m[1]==='public'?[path.join(DIR,m[2])]:[]),path.join(stage,m[1],m[2]),path.join(project,m[1],m[2])]
 for(const f of cand)if(existsSync(f)){res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[m[2].split('.').at(-1)]??'application/octet-stream'}).end(await readFile(f));return}
 res.writeHead(404).end()
}).listen(0,'127.0.0.1');await once(server,'listening')
const req=createRequire(pathToFileURL(path.join(process.env.TANI_MODULES,'x.js')))
const {chromium}=req('playwright-core')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']})
const pg=await browser.newPage({viewport:{width:1000,height:700}})
pg.on('pageerror',e=>console.error('PAGE',String(e).slice(0,600)))
pg.on('console',m=>{if(['error'].includes(m.type()))console.log(m.type(),m.text().slice(0,400))})
await pg.goto('http://127.0.0.1:'+server.address().port+'/')
await pg.waitForFunction(()=>window.ready,null,{timeout:120000})
await mkdir(OUT,{recursive:true})
try{
for(const nm of names.split(',')){
 const opt=extra?JSON.parse(extra):{}
 await pg.evaluate(([n,o])=>window.load(n,o),[nm,opt])
 for(const v of views.split(',')){
  const info=await pg.evaluate(([v,o])=>window.shot(v,o),[v,opt])
  await pg.screenshot({path:path.join(OUT,nm+'_'+v+'.jpg'),type:'jpeg',quality:90})
  if(v===views.split(',')[0])console.log(nm,JSON.stringify(info))
 }
}
}finally{await browser.close();server.close()}
