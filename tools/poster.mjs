// node tools/poster.mjs <poster.html> <out without ending>: PDF in A1 and a PNG
import {createRequire} from 'node:module';import path from 'node:path';import {pathToFileURL} from 'node:url'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES??process.cwd(),'x.js'))('playwright-core'),[,,src,out]=process.argv
const b=await chromium.launch({channel:'chrome',headless:true}),p=await b.newPage({viewport:{width:2900,height:4101}});await p.goto(pathToFileURL(path.resolve(src)).href);await p.waitForTimeout(1200)
console.log(JSON.stringify(await p.evaluate(()=>({height:document.body.scrollHeight,last:Math.round(document.querySelector('.foot').getBoundingClientRect().bottom),wide:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>2806).slice(0,5).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right))}))))
await p.screenshot({path:out+'.png'});await p.pdf({path:out+'.pdf',width:'594mm',height:'841mm',scale:2245/2900,printBackground:true,pageRanges:'1',margin:{top:0,right:0,bottom:0,left:0}});await b.close()
