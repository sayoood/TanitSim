// Arrows, words and symbols painted on roads, drawn in metres after the
// German, American and Chinese patterns. One coverage texture for all.
import * as T from 'three'
const {PI,abs}=Math
const SCALE=104,W=2048,H=2048,GAP=10
const poly=(g,p)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
const line=(g,w,...p)=>{g.lineWidth=w;g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()}
// Long slender arrows. L = length, a = factor of the width, parts = directions.
// Seen from the driver's seat they shrink to normal arrows.
function european(g,parts,L,a){
 const s=parts.includes('straight'),r=parts.includes('right'),l=parts.includes('left'),n=parts.length,q=L/5,w=.075
 const x0=n>1?(s&&r&&l||!s?0:r?-.20:.20):r?-.26:.26
 const P=(m,x,y)=>[m*x*a,y*q]
 if(s){const o=n>1?x0:0;poly(g,[P(1,o-w,0),P(1,o+w,0),P(1,o+w*.8,3.35),P(1,o-w*.8,3.35)]);poly(g,[P(1,o-.23,3.25),P(1,o+.23,3.25),P(1,o,5)])}
 for(const m of [r&&1,l&&-1]){
  if(!m)continue
  // The shaft bends outwards and ends in a head with an upright base.
  const o=x0*m,b=o+(n>1?.30:.34),tip=b+.34,mid=n>1?2.35:3.55,hh=n>1?1.02:1.25,t=n>1?.20:.24,y0=n>1?.55:1.15
  poly(g,[P(m,b,mid-hh),P(m,tip,mid+.12),P(m,b,mid+hh)])
  g.beginPath();g.moveTo(...P(m,o-w,0));g.lineTo(...P(m,o-w,y0));g.bezierCurveTo(...P(m,o-w,mid-.35),...P(m,o+.02,mid+t),...P(m,b+.01,mid+t));g.lineTo(...P(m,b+.01,mid-t));g.bezierCurveTo(...P(m,o+.15,mid-t),...P(m,o+w,mid-.95),...P(m,o+w,y0-.1));g.lineTo(...P(m,o+w,0));g.closePath();g.fill()
 }
}
// Broad arrows with a round bend and an equal head.
function american(g,parts){
 const s=parts.includes('straight'),n=parts.length,x0=s||n>1?0:parts[0]==='right'?-.42:.42,w=.13
 if(s){poly(g,[[-w,0],[w,0],[w,n>1?2.75:2.1],[-w,n>1?2.75:2.1]]);const y=n>1?2.7:2.05;poly(g,[[-.42,y],[.42,y],[0,y+.95]])}
 for(const m of [parts.includes('right')&&1,parts.includes('left')&&-1]){
  if(!m)continue
  const o=x0*m,y=n>1?1.45:1.75,R=.52,b=o+(n>1?.55:.72)
  g.lineWidth=2*w;g.beginPath();g.moveTo(m*o,0);g.lineTo(m*o,y-R);g.quadraticCurveTo(m*o,y,m*(o+R),y);g.lineTo(m*(b+.02),y);g.stroke()
  poly(g,[[m*b,y-.47],[m*b,y+.47],[m*(b+.78),y]])
 }
}
const digits={
 0:g=>{g.beginPath();g.ellipse(.5,.5,.38,.44,0,0,2*PI);g.stroke()},
 3:g=>{g.beginPath();g.ellipse(.47,.72,.34,.215,0,PI*1.15*-1+PI*2,-PI*.42,true);g.stroke();g.beginPath();g.ellipse(.47,.29,.38,.225,0,PI*.42,PI*1.15,true);g.stroke()},
 6:g=>{g.beginPath();g.ellipse(.5,.32,.37,.26,0,0,2*PI);g.stroke();g.beginPath();g.moveTo(.14,.36);g.quadraticCurveTo(.16,.86,.74,.93);g.stroke()}
}
function number(g,text,h,w){let x=-text.length*w/2;for(const c of text){g.save();g.translate(x+w*.06,h*.032);g.scale(w*.88,h*.936);g.lineWidth=.17;digits[c](g);g.restore();x+=w}}
function only(g){
 const h=2.44,w=.44,k=.13,o=k/2;let x=-2*w-.12
 g.lineJoin='miter';g.lineCap='butt'
 g.lineWidth=k;g.beginPath();g.ellipse(x+w/2,h/2,w/2-o,h/2-o,0,0,2*PI);g.stroke();x+=w+.08
 line(g,k,[x+o,0],[x+o,h]);line(g,k,[x+w-o,0],[x+w-o,h]);line(g,k*1.05,[x+o,h-.05],[x+w-o,.05]);x+=w+.08
 line(g,k,[x+o,0],[x+o,h]);line(g,k*1.6,[x,k*.8],[x+w,k*.8]);x+=w+.06
 line(g,k,[x+w/2,0],[x+w/2,h*.47]);line(g,k,[x+.03,h],[x+w/2,h*.44]);line(g,k,[x+w-.03,h],[x+w/2,h*.44])
}
function bicycle(g){
 const y=.42;g.lineCap='round'
 for(const x of [-.52,.52]){g.lineWidth=.075;g.beginPath();g.ellipse(x,y,.31,.38,0,0,2*PI);g.stroke()}
 line(g,.07,[-.52,y],[-.18,1.18],[.36,1.2],[-.02,.42],[-.52,y]);line(g,.07,[-.02,.42],[-.23,1.34]);line(g,.07,[.52,y],[.33,1.45],[.52,1.5]);line(g,.09,[-.36,1.38],[-.1,1.38])
}
const sets=[['straight'],['right'],['left'],['straight','right'],['straight','left'],['right','left'],['straight','right','left']]
const plan=[]
for(const [r,w,h,draw] of [['de',1.5,5,(g,p)=>european(g,p,5,1.1)],['cn',2,6,(g,p)=>european(g,p,6,1.5)],['us',2.7,3.75,american]])for(const p of sets)plan.push({name:r+':'+[...p].sort().join('+'),w:p.length===1&&p[0]==='straight'?w*.62:w,h:p.length===1&&r==='us'?3.05:h,draw:g=>draw(g,p)})
plan.push({name:'only',w:2.2,h:2.5,draw:only},{name:'30',w:2,h:3.6,draw:g=>number(g,'30',3.6,1)},{name:'60',w:2,h:3.6,draw:g=>number(g,'60',3.6,1)},{name:'bike',w:1.9,h:1.7,draw:bicycle},
 {name:'diamond',w:1.7,h:3.1,draw:g=>{g.lineJoin='miter';g.lineWidth=.19;g.beginPath();g.moveTo(0,.2);g.lineTo(.68,1.55);g.lineTo(0,2.9);g.lineTo(-.68,1.55);g.closePath();g.stroke()}},
 {name:'tooth',w:.7,h:.95,draw:g=>poly(g,[[-.3,.92],[.3,.92],[0,.03]])})
// Shelves, tallest first.
export const glyphs={}
{let x=GAP,y=GAP,row=0
 for(const p of [...plan].sort((a,b)=>b.h-a.h||a.name.localeCompare(b.name))){
  const w=Math.ceil(p.w*SCALE),h=Math.ceil(p.h*SCALE)
  if(x+w+GAP>W){x=GAP;y+=row+GAP;row=0}
  if(y+h>H)throw Error('Road glyphs do not fit')
  glyphs[p.name]={w:p.w,h:p.h,x,y,u0:x/W,u1:(x+w)/W,v0:1-(y+h)/H,v1:1-y/H,draw:p.draw};x+=w+GAP;row=Math.max(row,h)
 }}
export const arrowOf=(region,turns)=>glyphs[(region==='us'||region==='cn'?region:'de')+':'+[...turns].sort().join('+')]
export function glyphTexture(){
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,W,H)
 for(const q of Object.values(glyphs)){g.save();g.beginPath();g.rect(q.x-2,q.y-2,q.w*SCALE+4,q.h*SCALE+4);g.clip();g.translate(q.x+q.w*SCALE/2,q.y+q.h*SCALE);g.scale(SCALE,-SCALE);g.fillStyle=g.strokeStyle='#fff';g.lineCap='butt';q.draw(g);g.restore()}
 const t=new T.CanvasTexture(c);t.anisotropy=8;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;return t
}
