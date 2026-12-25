// Review only. The rejected pose may lie between two recorded samples.
import {egoSize} from './catalog.js'
import {slices,islands,curbHit,dividerSigns} from './contact.js'
import {splitterHulls,zc,armLength,rotate} from './round.js'

const {cos,sin,abs}=Math
export function layout(p){
 const island=p.event==='Island'
 const ix=abs(p.x)<armLength/2?0:p.x>0?1:2
 const region=islands[ix]
 const arm=abs(p.x)>abs(p.z-zc)?(p.x>0?1:3):p.z>zc?0:2
 const place=poly=>poly.map(([x,z])=>{const q=rotate(arm,x,z);return [q.x,q.z]})
 const bars=island?region.blocks.map(b=>b.poly):splitterHulls.map(place)
 const signs=island?region.markers:dividerSigns.map(place)
 const steer=p.steer??0
 const key=p.feature==='sign'?'full':island?'rim':p.feature==='nose'||Math.max(abs(p.x),abs(p.z-zc))<23.9?'nose':'stem'
 const hulls=slices(p,steer,key),body=slices(p,steer,'full')[0]
 const section=key==='full'?'Full envelope':key==='rim'?'147.5 mm':key==='nose'?'138 mm':'139 mm'
 const c=cos(p.h),s=sin(p.h)
 const [w,,l]=egoSize(p)
 const box=[[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]].map(([x,z])=>[p.x+x*c-z*s,p.z+x*s+z*c])
 return {island,bars,signs,hulls,body,section,box}
}
// Top view in vehicle coordinates. Shape colors are independent of whether
// a contact was counted by the recording's original simulation build.
export function planView(g,p,W,H,opts={}){
 const {island,bars,signs,hulls,body,box,section}=layout(p)
 const c=cos(p.h),s=sin(p.h),scale=opts.scale??Math.min(W/4.7,H/5.38)
 const cx=opts.origin?.[0]??W/2,cz=opts.origin?.[1]??H/2
 const frame=([x,z])=>[cx+scale*((x-p.x)*c+(z-p.z)*s),cz+scale*((z-p.z)*c-(x-p.x)*s)]
 const polygon=(points,fill,stroke,width=1)=>{
  g.beginPath()
  for(const a of points)g.lineTo(...frame(a))
  g.closePath()
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
 }
 g.save();g.beginPath();g.rect(0,0,W,H);g.clip()
 g.fillStyle='#101d27';g.fillRect(0,0,W,H)
 g.strokeStyle='#92bbcc13';g.lineWidth=1.5
 for(let x=cx%scale;x<W;x+=scale){g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke()}
 for(let y=cz%scale;y<H;y+=scale){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()}
 if(island)polygon(bars.flatMap(b=>[b[2]]),'#465252')
 for(const b of bars)polygon(b,'#73808a','#c2cacc',1.8)
 for(const q of signs)polygon(q,'#5d97dd','#b3dbff',2)
 polygon(body,'#77929a25','#a1b7c194',2)
 for(const [i,h] of hulls.entries()){
  const contact=opts.highlight&&p.part===['body','front left','front right','rear left','rear right'][i]
  polygon(h,contact?'#fa726c82':i?'#62e3cd84':'#62e3cd25',contact?'#ff8b7e':'#64e8cf',2.8)
 }
 g.setLineDash([12,8]);polygon(box,null,'#ffc075',2.4);g.setLineDash([])
 g.beginPath()
 g.moveTo(cx-13,cz-10);g.lineTo(cx,cz-29);g.lineTo(cx+13,cz-10)
 g.lineWidth=4;g.strokeStyle='#d5fff7';g.stroke()
 const bar=.5*scale
 g.fillStyle='#d9e8ef';g.font='600 20px Segoe UI';g.fillText('50 cm',24,H-33)
 g.fillRect(24,H-23,bar,3)
 g.restore()
 return section
}
export function inspector(run,host,jump,again,events){
 host.innerHTML='<button class="secondary" id="backMetrics">Back to analysis</button><h3 id="contactTime"></h3><div id="contactName"></div><canvas id="curbMap" width="640" height="594" aria-label="Top view of the rejected pose against raised islands"></canvas><div class="curbKey"><span>Original box</span><span id="heightCut"></span></div><div class="split"><button id="prevHit">‹ Previous</button><button id="nextHit">Next ›</button></div><p id="curbNote"></p>'
 const $=name=>host.querySelector('#'+name)
 const canvas=$('curbMap')
 $('backMetrics').onclick=again
 let i=events.findIndex(e=>e.index>=run.index)
 if(i<0)i=events.length-1
 const show=()=>{
  const {index}=events[i],hit={...events[i].hit,model:run.meta?.variants?.ego}
  jump(index)
  const section=planView(canvas.getContext('2d'),hit,canvas.width,canvas.height,{highlight:true})
  const time=hit.tick/60-run.rows[0].time
  $('contactTime').textContent=(i+1)+' / '+events.length+'   ·   Tick '+hit.tick+'   ·   '+time.toFixed(3)+' s'
  $('contactName').textContent=hit.event+'  ·  '+(Math.abs(hit.v)*3.6).toFixed(1)+' km/h'
  $('heightCut').textContent='Profile   '+section
  const logged=Number.isFinite(hit.steer)
  let note=logged?('Recorded stop at the '+hit.feature+' with the '+hit.part+(hit.part==='body'?'':' wheel')+'. Steering '+(hit.steer*180/Math.PI).toFixed(1)+'°. '):'Recorded rectangle stop. No attempted steer was saved. The green comparison uses straight wheels. '
  if(logged&&hit.feature==='apron')note+='The drawing shows the outer curb section. The slope test uses several body heights. '
  if(!logged)note+=curbHit(hit)?'The profile also overlaps at zero steer. ':'The profile clears at zero steer. '
  $('curbNote').textContent=note+'Top view shows the rejected pose. The player seeks the next available state. Cyan shows a conservative section swept through tire rotation. The rectangle includes the mirrors. Grid spacing is one metre.'
  $('prevHit').disabled=i===0;$('nextHit').disabled=i+1===events.length
 }
 $('prevHit').onclick=()=>{if(i>0){i--;show()}}
 $('nextHit').onclick=()=>{if(i+1<events.length){i++;show()}}
 show()
}

