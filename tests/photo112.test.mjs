import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {serve} from '../server.mjs'
test('112 • the photo pass answers only to its own page and never shows the key',async()=>{
 const server=serve(0);await once(server,'listening');const port=server.address().port,at='http://127.0.0.1:'+port
 const post=(headers,path='/photo-pass')=>fetch(at+path,{method:'POST',headers,body:Buffer.from('x')})
 try{
  assert.equal((await post({'Content-Type':'image/jpeg'})).status,403,'no origin')
  assert.equal((await post({'Content-Type':'image/jpeg',Origin:'https://example.com'})).status,403,'foreign page')
  assert.equal((await post({'Content-Type':'text/plain',Origin:at})).status,403,'wrong type')
  assert.equal((await post({'Content-Type':'image/jpeg',Origin:at},'/photo-pass?size=99K')).status,400,'unknown size')
  assert.equal((await fetch(at+'/photo-pass')).status,404);assert.equal((await fetch(at+'/photo-pass.mjs')).status,404);assert.equal((await fetch(at+'/Keys.txt')).status,404)
 }finally{server.close()}
 const ui=await readFile(new URL('../src/photo-ui.js',import.meta.url),'utf8');assert.ok(!/AIza|goog-api-key/.test(ui))
})
