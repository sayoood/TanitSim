// Serve an archived set of source modules only in the comparison tab.
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
export async function avenueReference(page,version=42){
 const snapshot=JSON.parse(await readFile(new URL('./avenue-modules.json',import.meta.url),'utf8'))
 const selected=snapshot[version]
 assert.ok(selected)
 return serveModules(page,selected,['world','orchard','lighting'])
}
export async function display71(page){
 const snapshot=JSON.parse(await readFile(new URL('./display-71.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
}
export async function display70(page){
 await display71(page)
 const snapshot=JSON.parse(await readFile(new URL('./display-70.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
}
export async function display69(page){
 await display70(page)
 const snapshot=JSON.parse(await readFile(new URL('./display-69.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
}
export async function display68(page,version=68){
 await display69(page)
 const snapshot=JSON.parse(await readFile(new URL('./display-68.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
}
export async function display66(page,version=66){
 await display68(page)
 const snapshot=JSON.parse(await readFile(new URL('./display-66.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<66)return display65(page,version)
}
export async function display65(page,version=65){
 const snapshot=JSON.parse(await readFile(new URL('./display-65.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<65)return display64(page,version)
}
export async function display64(page,version=64){
 const snapshot=JSON.parse(await readFile(new URL('./display-64.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<64)return display63(page,version)
}
export async function display63(page,version=63){
 const snapshot=JSON.parse(await readFile(new URL('./display-63.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<63)return display62(page,version)
}
export async function display62(page,version=62){
 const snapshot=JSON.parse(await readFile(new URL('./display-62.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<62)return display61(page,version)
}
export async function display61(page,version=61){
 const snapshot=JSON.parse(await readFile(new URL('./display-61.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<61)return display60(page,version)
}
export async function display60(page,version=60){
 const snapshot=JSON.parse(await readFile(new URL('./display-60.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<60)return display59(page,version)
}
export async function display59(page,version=59){
 const snapshot=JSON.parse(await readFile(new URL('./display-59.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<59)return display58(page,version)
}
export async function display58(page,version=58){
 const snapshot=JSON.parse(await readFile(new URL('./display-58.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<58)return display57(page,version)
}
export async function display57(page,version=57){
 const snapshot=JSON.parse(await readFile(new URL('./display-57.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<57)return display56(page,version)
}
export async function display56(page,version=56){
 const snapshot=JSON.parse(await readFile(new URL('./display-56.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<56)return display55(page,version)
}
export async function display55(page,version=55){
 const snapshot=JSON.parse(await readFile(new URL('./display-55.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<55)return display54(page,version)
}
export async function display54(page,version=54){
 const snapshot=JSON.parse(await readFile(new URL('./display-54.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<54)return display53(page,version)
}
export async function display53(page,version=53){
 const snapshot=JSON.parse(await readFile(new URL('./display-53.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<53)return display52(page,version)
}
export async function display52(page,version=52){
 const snapshot=JSON.parse(await readFile(new URL('./display-52.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,Object.keys(snapshot))
 if(version<52)return display51(page,version)
}
export async function display51(page,version=51){
 const snapshot=JSON.parse(await readFile(new URL('./display-51.json',import.meta.url),'utf8'))
 const before=JSON.parse(await readFile(new URL('./expressway-51.json',import.meta.url),'utf8'))
 await serveModules(page,before,['expressway'])
 if(version<51){
  await serveModules(page,snapshot,['world','signal-head','sim','data','timeline'])
  return display50(page,version)
 }
 return serveModules(page,snapshot,Object.keys(snapshot))
}
export async function display50(page,version=50){
 if(version<50)return display49(page,version)
 const snapshot=JSON.parse(await readFile(new URL('./display-50.json',import.meta.url),'utf8'))
 return serveModules(page,snapshot,Object.keys(snapshot))
}
export async function display49(page,version=49){
 if(version<49)return display48(page,version)
 const snapshot=JSON.parse(await readFile(new URL('./display-49.json',import.meta.url),'utf8'))
 return serveModules(page,snapshot,['street-glass','data','timeline','view','main','build'])
}
export async function display48(page,version=48){
 const snapshot=JSON.parse(await readFile(new URL('./display-48.json',import.meta.url),'utf8'))
 if(version<46)return display45(page,version)
 await serveModules(page,snapshot,['world','lighting'])
 if(version<48)return display47(page,version)
 return serveModules(page,snapshot,['street-glass','data','timeline','view','main','build'])
}
export async function display47(page,version=47){
 const snapshot=JSON.parse(await readFile(new URL('./display-47.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,['street-glass'])
 if(version===46)return display46(page)
 return serveModules(page,snapshot,['data','timeline','view','main','build'])
}
export async function display46(page){
 const snapshot=JSON.parse(await readFile(new URL('./display-46.json',import.meta.url),'utf8'))
 return serveModules(page,snapshot,['data','timeline','view','main','build'])
}
export async function display45(page,version=45){
 const snapshot=JSON.parse(await readFile(new URL('./display-45.json',import.meta.url),'utf8'))
 await serveModules(page,snapshot,['data','timeline','view','world','lighting'])
 if(version===44)return display44(page)
 return serveModules(page,snapshot,['main','build'])
}
export async function display44(page){
 const snapshot=JSON.parse(await readFile(new URL('./display-44.json',import.meta.url),'utf8'))
 return serveModules(page,snapshot,['main','build'])
}
async function serveModules(page,selected,names){
 for(const name of names){
  const {body,sha256}=selected[name]
  assert.equal(createHash('sha256').update(body).digest('hex'),sha256)
  await page.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
 }
}
