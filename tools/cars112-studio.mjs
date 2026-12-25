// Studio for the 0.111 cars: serves the project (and --extra dirs for fresh GLBs) and shoots every car
// at 3/4 front, 3/4 rear and side, at 6 m and 30 m, noon / dusk / night, lit by public/sky-base.hdr.
// 0.112 copy: --id, --region, --parked, --tag; side view from the driver side (-x) and the far side.
//   TANI_MODULES=<node_modules with playwright-core> node cars111-studio.mjs --keys a,b --out DIR [--extra DIR] [--times noon,dusk,night]
import http from 'node:http'
import {once} from 'node:events'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL,fileURLToPath} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url)),stage=path.resolve(here,'..'),project=path.resolve(stage,'..')
const arg=(n,d)=>{const i=process.argv.indexOf('--'+n);return i<0?d:process.argv[i+1]}
const out=arg('out','shots'),extra=arg('extra',''),keys=(arg('keys','')).split(',').filter(Boolean)
const times=arg('times','noon,dusk,night').split(','),views=arg('views','front34,rear34,side').split(','),dists=arg('dist','6,30').split(',').map(Number)
const sid=+arg('id','3'),sregion=arg('region','eu'),sparked=arg('parked','0')==='1',tag=arg('tag','')
const [W,H]=arg('size','800x500').split('x').map(Number)
const types={html:'text/html',js:'text/javascript',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',glb:'model/gltf-binary',css:'text/css'}
const page=`<!doctype html><meta charset=utf8><style>body{margin:0;background:#222}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script>
<body><script type=module>
import * as T from 'three'
import {HDRLoader} from './vendor/HDRLoader.js'
import {garage,KIT} from './src/cars.js'
window.KIT=KIT
const W=${W},H=${H}
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W,H);r.setPixelRatio(1)
r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;document.body.append(r.domElement)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(38,W/H,.1,400)
const pm=new T.PMREMGenerator(r)
const hdr=await new HDRLoader().setDataType(T.FloatType).loadAsync('public/sky-base.hdr')
hdr.mapping=T.EquirectangularReflectionMapping
const env=pm.fromEquirectangular(hdr).texture
scene.environment=env;scene.background=env
const ground=new T.Mesh(new T.PlaneGeometry(400,400),new T.MeshStandardMaterial({color:0x2b2b2c,roughness:.92}))
ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
const sun=new T.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
const sc=sun.shadow.camera;sc.left=-8;sc.right=8;sc.top=8;sc.bottom=-8;sc.near=1;sc.far=60;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03
scene.add(sun,sun.target)
const fill=new T.PointLight(0xaac4ff,0,60);scene.add(fill)
const g=garage()
window.g=g
let car=null
const timeSet={noon:{sun:3.2,el:58,az:140,env:1,col:0xfff4e5,lamps:false,bg:1},dusk:{sun:1.1,el:7,az:250,env:.35,col:0xffa060,lamps:true,bg:.35},night:{sun:0,el:10,az:0,env:.025,col:0x000000,lamps:true,bg:.02}}
window.shoot=async(key,o)=>{
 if(car){scene.remove(car)}
 car=g.vehicle(o.id??3,{key,region:o.region,classIndex:o.classIndex,parked:!!o.parked,livery:o.livery})
 scene.add(car)
 await car.userData.ready()
 const t=timeSet[o.time]
 scene.environmentIntensity=t.env;scene.backgroundIntensity=t.bg
 const el=t.el*Math.PI/180,az=t.az*Math.PI/180
 sun.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)).multiplyScalar(30);sun.intensity=t.sun;sun.color.set(t.col)
 sun.visible=t.sun>0
 fill.intensity=o.time==='night'?900:0;fill.position.set(-14,7,-9)
 if(o.paint!=null)car.userData.paint(o.paint)
 const lamps=o.lamps??t.lamps
 for(const n of['running'])car.getObjectByName(n).visible=lamps
 car.getObjectByName('brake').visible=!!o.brake
 car.userData.turns[o.turn??0]&&(car.userData.turns[o.turn].visible=true)
 car.userData.wheels(o.roll??0.7,o.steer??0)
 if(o.dents)car.userData.dents=o.dents
 if(o.siren)car.userData.siren(true,o.siren)
 if(o.crack)car.userData.crack(o.crack)
 if(o.broken)car.userData.breakLamp(o.broken)
 const [bw,bh,bl]=car.userData.box
 const az2={front34:-.62,rear34:Math.PI+.62,side:Math.PI/2*-1+.0,side2:Math.PI/2,front:0,rear:Math.PI}[o.view]
 const d=o.focus?o.dist:o.dist*Math.max(1,bl/4.7)
 const F=o.focus,tx=F?F[0]:0,ty=F?F[1]:bh*.45,tz=F?F[2]:0
 const ex=Math.sin(az2),ez=-Math.cos(az2)
 const hgt=d<10?1.35:d<20?1.7:2.1
 cam.position.set(tx+ex*d,F?F[1]+.25:hgt,tz+ez*d);cam.lookAt(tx,ty,tz)
 cam.fov=F?30:d<10?40:d<20?26:14;cam.updateProjectionMatrix()
 car.userData.lod(d)
 sc.left=-bl;sc.right=bl;sc.top=bl;sc.bottom=-bl;sc.updateProjectionMatrix()
 sun.target.position.set(0,0,0);sun.target.updateMatrixWorld()
 for(let i=0;i<3;i++){r.render(scene,cam);await new Promise(rs=>requestAnimationFrame(rs))}
 return {lod:car.userData.lod(d),info:renderer_info()}
}
let oldData=null
window.shootOld=async(index,o)=>{
 const F=await import('./src/fleet.js')
 if(!oldData)oldData=await F.fleetAssets()
 if(car)scene.remove(car)
 car=F.vehicle(oldData,o.id??3,false,index)
 scene.add(car)
 const t=timeSet[o.time]
 scene.environmentIntensity=t.env;scene.backgroundIntensity=t.bg
 const el=t.el*Math.PI/180,az=t.az*Math.PI/180
 sun.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)).multiplyScalar(30);sun.intensity=t.sun;sun.color.set(t.col);sun.visible=t.sun>0
 fill.intensity=o.time==='night'?900:0;fill.position.set(-14,7,-9)
 car.getObjectByName('running')&&(car.getObjectByName('running').visible=t.lamps)
 const [bw,bh,bl]=car.userData.box
 const az2={front34:-.62,rear34:Math.PI+.62,side:-Math.PI/2}[o.view];const d=o.dist
 cam.position.set(Math.sin(az2)*d,d<10?1.35:1.7,-Math.cos(az2)*d);cam.lookAt(0,bh*.45,0);cam.fov=d<10?40:26;cam.updateProjectionMatrix()
 sc.left=-bl;sc.right=bl;sc.top=bl;sc.bottom=-bl;sc.updateProjectionMatrix()
 for(let i=0;i<3;i++){r.render(scene,cam);await new Promise(rs=>requestAnimationFrame(rs))}
 return {info:renderer_info()}
}
// Traffic benchmark: n cars along a street (6..90 m ahead), shadows on, 1080p-like load; returns ms per frame (GPU-synced).
window.bench=async(kind,n,frames=90)=>{
 if(car)scene.remove(car);car=null
 const F=kind==='old'?await import('./src/fleet.js'):null
 if(F&&!oldData)oldData=await F.fleetAssets()
 const grp=new T.Group();scene.add(grp)
 const keys=kind==='old'?null:window.benchKeys
 const lods={0:0,1:0,2:0}
 for(let i=0;i<n;i++){
  const lane=(i%3-1)*3.4,dist=7+i*3.4
  const c=kind==='old'?F.vehicle(oldData,i,false,i%6):g.vehicle(i,{key:keys[i%keys.length]})
  c.position.set(lane,0,-dist);c.rotation.y=i%2?0:Math.PI;grp.add(c)
  if(c.userData.lod)lods[c.userData.lod(dist)]++
 }
 if(kind!=='old')await Promise.all(grp.children.map(c=>c.userData.ready()))
 if(kind!=='old')grp.children.forEach((c,i)=>{c.userData.lod(7+i*3.4);c.userData.wheels(i,0)})
 r.setSize(1920,1080);cam.aspect=1920/1080;cam.fov=45;cam.position.set(0,1.4,4);cam.lookAt(0,1,-40);cam.updateProjectionMatrix()
 const t=timeSet.noon;scene.environmentIntensity=1;sun.intensity=3;sun.position.set(20,40,10);sc.left=-60;sc.right=60;sc.top=60;sc.bottom=-60;sc.updateProjectionMatrix()
 const gl=r.getContext(),px=new Uint8Array(4)
 for(let i=0;i<20;i++)r.render(scene,cam)
 gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
 const t0=performance.now()
 for(let i=0;i<frames;i++){r.render(scene,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)}
 const ms=(performance.now()-t0)/frames
 const info={calls:r.info.render.calls,tris:r.info.render.triangles}
 scene.remove(grp);r.setSize(W,H);cam.aspect=W/H;cam.updateProjectionMatrix()
 return {kind,n,ms:Math.round(ms*100)/100,info,lods}
}
function renderer_info(){return {calls:r.info.render.calls,tris:r.info.render.triangles,geos:r.info.memory.geometries,progs:r.info.programs?.length}}
window.ready=true
</script>`
function overlay(){
 return http.createServer(async(req,res)=>{
  const name=decodeURIComponent(req.url.split('?')[0]),n=name==='/'?'/index.html':name
  if(n==='/index.html'){res.writeHead(200,{'Content-Type':'text/html'}).end(page);return}
  const m=n.match(/^\/(src|public|vendor)\/([A-Za-z0-9_.-]+)$/)
  if(!m){res.writeHead(404).end();return}
  const cand=[path.join(stage,m[1],m[2]),...(extra?[path.join(path.resolve(extra),m[2])]:[]),path.join(project,m[1],m[2])]
  for(const f of cand)if(existsSync(f)){res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[m[2].split('.').at(-1)]??'application/octet-stream'}).end(await readFile(f));return}
  res.writeHead(404).end()
 }).listen(0,'127.0.0.1')
}
export async function open({width=W,height=H}={}){
 const server=overlay();await once(server,'listening')
 const base=process.env.TANI_MODULES
 const req=createRequire(base?pathToFileURL(path.join(base,'x.js')):import.meta.url)
 const {chromium}=req('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']})
 const pg=await browser.newPage({viewport:{width,height}})
 const errors=[]
 pg.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',String(e).slice(0,800))})
 pg.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,600))})
 await pg.goto('http://127.0.0.1:'+server.address().port+'/')
 await pg.waitForFunction(()=>window.ready,null,{timeout:120000})
 return {pg,errors,close:async()=>{await browser.close();server.close()}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url&&arg('bench','')){
 const s=await open();const keys=['bmw3','eclass','rs6','astra','fiat500','sprinter','eqe','fabia']
 for(const rep of [0,1])for(const [name,kit] of [['all',{wheels:true,cabin:true,shadow:false}],['nowheels',{wheels:false,cabin:true,shadow:false}],['nocabin',{wheels:true,cabin:false,shadow:false}],['shadow',{wheels:true,cabin:true,shadow:true}]]){
  const r=await s.pg.evaluate(async([k,keys])=>{Object.assign(window.KIT,k);window.benchKeys=keys;return window.bench('new',24,90)},[kit,keys]);console.log(name,r.ms,JSON.stringify(r.info))
 }
 await s.close()
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 await mkdir(out,{recursive:true})
 const s=await open()
 const log=[]
 for(const key of keys)for(const time of times)for(const dist of dists)for(const view of views){
  if(time!=='noon'&&view.startsWith('side'))continue
  const focus=arg('focus','');const o={focus:focus?focus.split(',').map(Number):null,id:sid,region:sregion,parked:sparked,time,dist,view,lamps:time==='noon'?false:undefined,brake:time==='night'&&view==='rear34'}
  const r=await s.pg.evaluate(([k,o])=>window.shoot(k,o),[key,o])
  await s.pg.screenshot({path:path.join(out,`${tag}${key}_${time}_${view}_${dist}.png`)})
  log.push([key,time,view,dist,r])
 }
 await writeFile(path.join(out,'log.json'),JSON.stringify(log))
 console.log('errors',s.errors.length)
 await s.close()
}
