// Table of the imagers for the technical report, straight from the data of the program:   node tools/convert-table.mjs > docs/report-convert/tab-imagers.tex
import {IMAGERS} from '../src/convert-imagers.js'
const thin=n=>String(n).replace(/\B(?=(\d{3})+$)/g,'\\,'),mark=l=>`\\,\\textsuperscript{${l}}`,rows=Object.values(IMAGERS).map(m=>[`${m.maker} ${m.name.replace('ISOCELL ','')}`,`${thin(m.px[0])} $\\times$ ${thin(m.px[1])}`,(m.px[0]*m.px[1]/1e6).toFixed(1),m.pitch.toFixed(1),m.fps+mark(m.label.fps),m.db.toFixed(0)+mark(m.label.db),(m.scan*1000).toFixed(1)+mark(m.label.scan)+(m.sideways?'\\,c':''),m.label.caps,m.patterns.join(', ')])
console.log(`% written by tools/convert-table.mjs
\\begin{tabular}{@{}l@{\\hspace{6pt}}r@{\\hspace{8pt}}r@{\\hspace{8pt}}r@{\\hspace{8pt}}r@{\\hspace{8pt}}r@{\\hspace{8pt}}r@{\\hspace{8pt}}c@{\\hspace{8pt}}l@{}}\\toprule
\\textbf{Imager}&\\textbf{Pixels}&\\textbf{MP}&\\textbf{\\textmu m}&\\textbf{1/s}&\\textbf{dB}&\\textbf{Readout, ms}&\\textbf{Electrons}&\\textbf{Filters}\\\\\\midrule
${rows.map(r=>r.join('&')+'\\\\').join('\n')}\\bottomrule
\\end{tabular}`)
