// The report as PDF: TANI_MODULES=<folder with playwright-core> node tools/report120-pdf.mjs <report.html> <report.pdf> [folder for page pictures]
import {createRequire} from 'node:module'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const [,,html,pdf,shots]=process.argv,{chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),b=await chromium.launch({channel:'chrome',headless:true})
try{const p=await b.newPage({viewport:{width:1000,height:1400}});await p.goto(pathToFileURL(path.resolve(html)).href);await p.waitForTimeout(800)
 await p.pdf({path:pdf,preferCSSPageSize:true,printBackground:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="width:100%;font:8px Segoe UI;color:#7b8a92;padding:0 18mm;text-align:right"><span class="pageNumber"></span></div>'});console.log('ok',pdf)
}finally{await b.close()}
