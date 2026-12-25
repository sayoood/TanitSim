import test from 'node:test'
import assert from 'node:assert/strict'
const stub=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:stub(),apply:()=>stub(),set:()=>true});globalThis.document??={createElement:stub}
const {house}=await import('../src/houses.js')
const {WALL}=await import('../src/site-materials.js')
// A kit that only counts what each mesher receives.
const sink=()=>{const log=[];const h={log};for(const k of ['quad','tri','box','tube','v'])h[k]=(...a)=>{log.push([k,JSON.stringify(a)]);return 0};return h}
const kit=()=>({W:{buildings:[]},walls:sink(),panes:sink(),steel:sink(),solid:sink(),boards:{}})
const sig=k=>JSON.stringify(Object.fromEntries(['walls','panes','steel','solid'].map(n=>[n,k[n].log])))
test('houses are the same for the same seed and all layers exist',()=>{
 for(const style of ['de','us','cn'])for(const seed of [3,18,41]){
  const b={style,seed,x:0,z:0,y:0,h:.3,w:12,l:9,floors:4,shop:seed%2===0},a=kit(),c=kit()
  house(a,b);house(c,b)
  assert.equal(sig(a),sig(c))
  assert.ok(a.walls.log.length>50)
  const layers=new Set(a.walls.log.flatMap(([,s])=>[...s.matchAll(/"tint":\[[^\]]*?,(\d+(?:\.\d+)?)\]/g)].map(m=>Math.floor(+m[1]))))
  for(const l of layers)assert.ok(l<=15||l>=WALL.stain,'layer '+l)
 }
})
