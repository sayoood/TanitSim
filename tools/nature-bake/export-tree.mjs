// node export-tree.mjs <id> <pubdir>  -> writes nat-<id>-near.glb and prints the data record
import fs from 'node:fs'
import {writeGlb} from './glb.mjs'
const [id,pub]=process.argv.slice(2),m=JSON.parse(fs.readFileSync('out/'+id+'.meta.json'))
const g=m.near.geo,w=m.near.wood,tv=m.near.woodTrunkVerts
const f=a=>Float32Array.from(a)
const trunkIdx=[],boughIdx=[];for(let i=0;i<w.idx.length;i+=3){const a=w.idx[i];(a<tv?trunkIdx:boughIdx).push(w.idx[i],w.idx[i+1],w.idx[i+2])}
const meshes=[{name:'cards',attrs:{POSITION:f(g.pos),NORMAL:f(g.nor),TEXCOORD_0:f(g.uv),_CARD:f(g.card)},index:Uint32Array.from(g.idx)},
 {name:'trunk',attrs:{POSITION:f(w.pos),NORMAL:f(w.nor),TEXCOORD_0:f(w.uv)},index:Uint32Array.from(trunkIdx)},
 {name:'boughs',attrs:{POSITION:f(w.pos),NORMAL:f(w.nor),TEXCOORD_0:f(w.uv)},index:Uint32Array.from(boughIdx)}]
const bytes=writeGlb(pub+'/nat-'+id+'-near.glb',meshes)
console.log(JSON.stringify({id,bytes,H:m.H,Rmax:m.Rmax,cards:m.near.cards,tris:{cards:g.idx.length/3,trunk:trunkIdx.length/3,boughs:boughIdx.length/3},far:{frame:m.far.frame,cols:m.far.cols,frames:m.far.frames.length,az:m.far.frames.filter(f=>f[1]<.3).length,cell:m.far.cell}}))
