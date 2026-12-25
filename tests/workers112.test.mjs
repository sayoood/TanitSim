// A module worker has no import map, so a bare import of three stops it before
// its first line. Replay (scan.js) and the RL Lab (rl-worker.js) broke this way.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
const dir=new URL('../src/',import.meta.url),read=f=>readFile(new URL(f,dir),'utf8')
const imports=s=>[...s.matchAll(/^\s*(?:import|export)\b[^'"\n]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)].map(m=>m[1]??m[2])
test('no worker of the page imports a bare module, directly or through others',async()=>{
 const files=(await readdir(dir)).filter(f=>f.endsWith('.js')),workers=new Set()
 for(const f of files)for(const m of (await read(f)).matchAll(/new Worker\(new URL\('\.\/([\w.-]+)'/g))workers.add(m[1])
 assert.ok(workers.has('scan.js')&&workers.has('rl-worker.js')&&workers.size>=5)
 for(const root of workers){
  const from=new Map([[root,null]]),todo=[root]
  while(todo.length){const f=todo.shift();for(const m of imports(await read(f))){
   const chain=[];for(let q=f;q;q=from.get(q))chain.push(q)
   assert.ok(m.startsWith('.'),root+' reaches "'+m+'" through '+chain.join(' < '))
   if(m.startsWith('./')&&!from.has(m.slice(2))){from.set(m.slice(2),f);todo.push(m.slice(2))}
  }}
 }
})
