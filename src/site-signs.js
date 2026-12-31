// Traffic signs of the second world, drawn after the German (StVO), American
// (MUTCD) and Chinese (GB 5768) catalogues. Faces are 1024 px canvases with the
// licence-clean fonts D-DIN (OFL), Overpass (OFL) and a Noto Sans SC subset (OFL)
// loaded from public/. Texts are redrawn when the fonts have arrived.
import * as T from 'three'
import {Mesher,plainAttributes} from './mesher.js'
const {PI,cos,sin,min,max,hypot,abs}=Math
// ------------------------------------------------------------------ fonts
const files={SignDIN:'sign-din-bold.woff2',SignUS:'sign-overpass-bold.woff2',SignCN:'sign-noto-sc-bold.woff2'}
const FONT={de:'"SignDIN","Arial Narrow",Arial,sans-serif',us:'"SignUS",Arial,sans-serif',cn:'"SignCN","Noto Sans SC","Microsoft YaHei",sans-serif'}
let loaded=false;const later=[]
export const fontsReady=typeof FontFace!=='undefined'&&typeof document!=='undefined'
 ?Promise.all(Object.entries(files).map(async([n,f])=>{try{const ff=new FontFace(n,'url(public/'+f+')',{weight:'700'});await ff.load();document.fonts.add(ff)}catch(e){}})).then(()=>{loaded=true;for(const f of later.splice(0))f()})
 :Promise.resolve()
// ----------------------------------------------------------------- colours
const COL={
 de:{red:'#c8101a',blue:'#0a4f96',yellow:'#f1b400',white:'#f5f5f0',black:'#161616',green:'#0b6b3a'},
 us:{red:'#c4202b',blue:'#0b4f9e',yellow:'#fdc400',white:'#f6f6f1',black:'#151515',green:'#0a6e4f',lime:'#c9e52a',orange:'#f26b21',brown:'#6b3f1f'},
 cn:{red:'#cf1322',blue:'#0b4ea2',yellow:'#ffc20e',white:'#f5f5f0',black:'#151515',green:'#0a7048'}
}
// ----------------------------------------------------------------- helpers
const seedOf=s=>{let h=7;for(const c of String(s))h=Math.imul(h,31)+c.charCodeAt(0)|0;return h>>>0}
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
const poly=(g,pts)=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()}
const ngon=(n,x,y,r,a=0)=>Array.from({length:n},(_,i)=>[x+r*cos(a+i/n*2*PI),y+r*sin(a+i/n*2*PI)])
const rrect=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)}
const disc=(g,x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill()}
const ring=(g,x,y,r,w,c)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r-w/2,0,2*PI);g.stroke()}
// Text that shrinks to fit. c: country font.
function text(g,s,x,y,size,color,c='de',maxW=1e9,align='center',base='middle'){
 g.font='bold '+size+'px '+FONT[c];g.textAlign=align;g.textBaseline=base;g.fillStyle=color
 const w=g.measureText(s).width;if(w>maxW){g.save();g.translate(x,y);g.scale(maxW/w,1);g.fillText(s,0,0);g.restore()}else g.fillText(s,x,y)
}
function arrow(g,x,y,len,th,ang,color,head=2.1){
 g.save();g.translate(x,y);g.rotate(ang);g.fillStyle=color;g.beginPath()
 const h=th*head,w=th/2
 g.moveTo(-len/2,-w);g.lineTo(len/2-h*.9,-w);g.lineTo(len/2-h*.9,-h*.75);g.lineTo(len/2,0);g.lineTo(len/2-h*.9,h*.75);g.lineTo(len/2-h*.9,w);g.lineTo(-len/2,w);g.closePath();g.fill();g.restore()
}
// Pedestrian pictogram, own drawing. h: height. dir: 1 or -1.
function walker(g,x,y,h,color,dir=1){
 g.save();g.translate(x,y);g.scale(dir,1);g.fillStyle=color;g.strokeStyle=color;g.lineCap='round';g.lineJoin='round'
 g.beginPath();g.arc(.06*h,-.42*h,.085*h,0,2*PI);g.fill()
 g.lineWidth=.12*h;g.beginPath();g.moveTo(.03*h,-.30*h);g.lineTo(-.01*h,.04*h);g.stroke()
 g.lineWidth=.10*h;g.beginPath();g.moveTo(-.01*h,.04*h);g.lineTo(.12*h,.24*h);g.lineTo(.15*h,.46*h);g.moveTo(-.01*h,.04*h);g.lineTo(-.16*h,.26*h);g.lineTo(-.24*h,.44*h)
 g.moveTo(.03*h,-.26*h);g.lineTo(.17*h,-.10*h);g.lineTo(.24*h,-.02*h);g.moveTo(.03*h,-.26*h);g.lineTo(-.12*h,-.08*h);g.lineTo(-.20*h,-.10*h);g.stroke();g.restore()
}
function bike(g,x,y,s,color){
 g.save();g.translate(x,y);g.strokeStyle=color;g.fillStyle=color;g.lineWidth=s*.055;g.lineCap='round';g.lineJoin='round'
 for(const k of [-1,1]){g.beginPath();g.arc(k*s*.30,s*.12,s*.19,0,2*PI);g.stroke()}
 g.beginPath();g.moveTo(-s*.30,s*.12);g.lineTo(-s*.04,-s*.14);g.lineTo(s*.22,-s*.14);g.lineTo(s*.30,s*.12);g.moveTo(-s*.04,-s*.14);g.lineTo(s*.03,s*.12);g.lineTo(-s*.30,s*.12);g.moveTo(s*.22,-s*.14);g.lineTo(s*.16,-s*.30);g.lineTo(s*.30,-s*.30)
 g.moveTo(-s*.10,-s*.20);g.lineTo(-s*.02,-s*.20);g.stroke();g.beginPath();g.arc(-s*.02,-s*.38,s*.06,0,2*PI);g.fill();g.lineWidth=s*.07;g.beginPath();g.moveTo(-s*.04,-s*.30);g.lineTo(s*.02,-s*.12);g.stroke();g.restore()
}
const car=(g,x,y,s,color)=>{g.save();g.translate(x,y);g.fillStyle=color;g.beginPath();g.roundRect(-s*.5,-s*.08,s,s*.26,s*.07);g.fill();g.beginPath();g.moveTo(-s*.32,-s*.08);g.lineTo(-s*.2,-s*.3);g.lineTo(s*.2,-s*.3);g.lineTo(s*.34,-s*.08);g.closePath();g.fill();for(const k of [-1,1]){g.fillStyle=color;g.beginPath();g.arc(k*s*.28,s*.18,s*.09,0,2*PI);g.fill()}g.restore()}
// Triangle with rounded corners: up or down, border fraction of the width.
function triangle(g,W,H,up,border,edge,fill,pad=W*.012){
 const P=up?[[W/2,pad],[W-pad,H-pad],[pad,H-pad]]:[[pad,pad],[W-pad,pad],[W/2,H-pad]]
 const cx=(P[0][0]+P[1][0]+P[2][0])/3,cy=(P[0][1]+P[1][1]+P[2][1])/3,k=1-border/ (W*.29)
 g.lineJoin='round';g.fillStyle=edge;g.strokeStyle=edge;g.lineWidth=W*.05;poly(g,P);g.fill();g.stroke()
 const Q=P.map(([x,y])=>[cx+(x-cx)*k,cy+(y-cy)*k]);g.fillStyle=fill;g.strokeStyle=fill;g.lineWidth=W*.035;poly(g,Q);g.fill();g.stroke()
 return {cx,cy,k}
}
// Light wear: dust on the lower edge, faint rain streaks, rarely a sticker. Keeps the alpha edge.
function weather(g,W,H,key,heavy=1){
 const r=rng(seedOf(key));g.save();g.globalCompositeOperation='source-atop'
 const d=g.createLinearGradient(0,H*.7,0,H);d.addColorStop(0,'rgba(120,108,88,0)');d.addColorStop(1,'rgba(120,108,88,'+.20*heavy+')');g.fillStyle=d;g.fillRect(0,0,W,H)
 for(let i=0;i<46;i++){g.fillStyle='rgba('+(70+r()*50|0)+','+(65+r()*40|0)+',55,'+(.03+r()*.05)+')';const s=1+r()*3.5;g.beginPath();g.arc(r()*W,r()*H,s,0,7);g.fill()}
 for(let i=0;i<7;i++){const x=r()*W;g.strokeStyle='rgba(235,235,230,'+.04*heavy+')';g.lineWidth=2+r()*3;g.beginPath();g.moveTo(x,0);g.lineTo(x+r()*10-5,H*(.4+r()*.6));g.stroke()}
 const v=g.createRadialGradient(W/2,H/2,min(W,H)*.35,W/2,H/2,hypot(W,H)*.55);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(40,36,30,.10)');g.fillStyle=v;g.fillRect(0,0,W,H)
 if(r()<.22){g.fillStyle=r()<.5?'rgba(240,240,235,.78)':'rgba(30,90,170,.7)';const w=W*(.05+r()*.04),h=w*.7;g.save();g.translate(W*(.25+r()*.5),H*(.55+r()*.3));g.rotate((r()-.5)*.5);g.fillRect(-w/2,-h/2,w,h);g.restore()}
 g.restore()
}
// ----------------------------------------------------------------- catalogue
// kind(o) -> {w,h,shape,draw(g,W,H,o)}. Sizes in metres after the norms.
const circleBase=(g,W,H,c,ringW=.14)=>{const R=W/2;disc(g,R,R,R,c.red);disc(g,R,R,R*(1-ringW),c.white)}
const warning=(inner,tri='de')=>(g,W,H,o)=>{const c=COL[tri];const q=tri==='de'?triangle(g,W,H,true,W*.085,c.red,c.white):triangle(g,W,H,true,W*.07,c.black,c.yellow,W*.012);inner(g,W,H,o,q,c)}
const kinds={
 de:{
  stop:()=>({w:.9,h:.9,shape:'octagon',draw:(g,W,H,o)=>{const c=COL.de;g.fillStyle=c.white;poly(g,ngon(8,W/2,H/2,W*.5/cos(PI/8)*cos(PI/8),PI/8));g.fill();g.fillStyle=c.red;poly(g,ngon(8,W/2,H/2,W*.47/cos(PI/8)*cos(PI/8),PI/8));g.fill();text(g,'STOP',W/2,H*.52,W*.34,c.white,'de',W*.74)}}),
  yield:()=>({w:.9,h:.78,shape:'triDown',draw:(g,W,H)=>{triangle(g,W,H,false,W*.085,COL.de.red,COL.de.white)}}),
  priority:()=>({w:.63,h:.63,shape:'diamond',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,0);g.save();g.translate(W/2,H/2);g.rotate(PI/4);const q=W*.707;for(const [k,f] of [[1,c.white],[.93,c.black],[.905,c.white],[.70,c.yellow]]){g.fillStyle=f;rrect(g,-q*k/2,-q*k/2,q*k,q*k,q*.07*k);g.fill()}g.restore()}}),
  limit:o=>({w:.75,h:.75,shape:'circle',draw:(g,W,H)=>{circleBase(g,W,H,COL.de,.15);text(g,String(o.value),W/2,H*.53,W*(o.value>99?.37:.5),COL.de.black,'de',W*.62)}}),
  zone:o=>({w:.75,h:.75,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.05);g.fill();g.strokeStyle=c.black;g.lineWidth=W*.012;rrect(g,W*.012,H*.012,W*.976,H*.976,W*.045);g.stroke();ring(g,W/2,H/2,W*.43,W*.07,c.red);text(g,String(o.value||30),W/2,H*.42,W*.34,c.black,'de',W*.5);text(g,'ZONE',W/2,H*.68,W*.13,c.black,'de',W*.4)}}),
  noStop:()=>({w:.75,h:.75,shape:'circle',draw:(g,W,H)=>{const c=COL.de,R=W/2;disc(g,R,R,R,c.red);disc(g,R,R,R*.86,c.blue);g.strokeStyle=c.red;g.lineWidth=W*.085;g.lineCap='butt';g.beginPath();g.moveTo(W*.22,H*.22);g.lineTo(W*.78,H*.78);g.moveTo(W*.78,H*.22);g.lineTo(W*.22,H*.78);g.stroke()}}),
  noPark:()=>({w:.75,h:.75,shape:'circle',draw:(g,W,H)=>{const c=COL.de,R=W/2;disc(g,R,R,R,c.red);disc(g,R,R,R*.86,c.blue);g.strokeStyle=c.red;g.lineWidth=W*.085;g.beginPath();g.moveTo(W*.22,H*.78);g.lineTo(W*.78,H*.22);g.stroke()}}),
  noEntry:()=>({w:.75,h:.75,shape:'circle',draw:(g,W,H)=>{disc(g,W/2,H/2,W/2,COL.de.red);g.fillStyle=COL.de.white;g.fillRect(W*.17,H*.43,W*.66,H*.14)}}),
  parking:o=>({w:.63,h:o.text?1.0:.63,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.05);g.fill();g.fillStyle=c.blue;rrect(g,W*.02,W*.02,W*.96,W*.96,W*.04);g.fill();text(g,'P',W/2,W*.54,W*.74,c.white,'de');if(o.text){g.fillStyle=c.white;rrect(g,W*.02,W*1.02,W*.96,H-W*1.04,W*.04);g.fill();g.strokeStyle=c.black;g.lineWidth=W*.012;rrect(g,W*.04,W*1.04,W*.92,H-W*1.08,W*.03);g.stroke();o.text.split('|').forEach((t,i,a)=>text(g,t,W/2,W*1.04+(H-W*1.08)*(i+.5)/a.length,W*.1,c.black,'de',W*.86))}}}),
  crossing:()=>({w:.63,h:.63,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.05);g.fill();g.fillStyle=c.blue;rrect(g,W*.02,H*.02,W*.96,H*.96,W*.04);g.fill();const q=triangle(g,W*.78,H*.7,true,0,c.white,c.white,0);g.save();g.translate(W*.11,H*.2);g.fillStyle=c.white;poly(g,[[W*.39,0],[W*.78,H*.7],[0,H*.7]]);g.fill();g.restore();walker(g,W*.5,H*.55,H*.30,c.black);g.fillStyle=c.black;for(let i=0;i<5;i++){g.save();g.translate(W*.2+i*W*.13,H*.84);g.transform(1,0,-.4,1,0,0);g.fillRect(0,-H*.08,W*.075,H*.08);g.restore()}}}),
  oneWay:()=>({w:.75,h:.25,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,H*.12);g.fill();g.fillStyle=c.blue;rrect(g,H*.04,H*.04,W-H*.08,H*.92,H*.1);g.fill();arrow(g,W/2,H/2,W*.82,H*.2,0,c.white,2.2)}}),
  town:o=>({w:1.4,h:.72,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.yellow;rrect(g,0,0,W,H,W*.03);g.fill();g.strokeStyle=c.black;g.lineWidth=W*.007;rrect(g,W*.02,W*.02,W*.96,H-W*.04,W*.018);g.stroke();const rows=(o.text||'Tanitstadt').split('|');text(g,rows[0],W/2,H*(rows[1]?.40:.5),W*.14,c.black,'de',W*.88);if(rows[1]){g.fillStyle=c.black;g.fillRect(W*.1,H*.62,W*.8,W*.004);text(g,rows[1],W/2,H*.78,W*.066,c.black,'de',W*.8)}}}),
  townEnd:o=>({w:1.4,h:.72,shape:'rrect',draw:(g,W,H)=>{kinds.de.town(o).draw(g,W,H);const c=COL.de;g.fillStyle=c.black;g.beginPath();g.moveTo(W*.80,H*.04);g.lineTo(W*.90,H*.04);g.lineTo(W*.20,H*.96);g.lineTo(W*.10,H*.96);g.closePath();g.fill()}}),
  warn101:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>{text(g,'!',W/2,H*.64,H*.66,c.black,'de')})}),
  // Uneven road (112): two humps on a base line.
  warn112:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>{g.fillStyle=c.black;g.beginPath();g.moveTo(W*.27,H*.78);g.lineTo(W*.27,H*.70);for(const x of [.385,.615]){g.lineTo(W*(x-.115),H*.70);g.bezierCurveTo(W*(x-.06),H*.70,W*(x-.055),H*.53,W*x,H*.53);g.bezierCurveTo(W*(x+.055),H*.53,W*(x+.06),H*.70,W*(x+.115),H*.70)}g.lineTo(W*.73,H*.78);g.closePath();g.fill()})}),
  warn133:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>walker(g,W*.5,H*.58,H*.36,c.black))}),
  warn136:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>{walker(g,W*.4,H*.58,H*.37,c.black);walker(g,W*.62,H*.64,H*.26,c.black,-1)})}),
  warn123:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>{walker(g,W*.42,H*.56,H*.32,c.black);g.fillStyle=c.black;poly(g,[[W*.52,H*.78],[W*.72,H*.78],[W*.62,H*.62]]);g.fill()})}),
  gate:o=>({w:2.4,h:.8,shape:'rect',draw:(g,W,H)=>{g.fillStyle='#10242b';g.fillRect(0,0,W,H);text(g,o.text||'NCAP CITY',W/2,H*.53,H*.4,'#8ff2dc','de',W*.9)}}),
  bend:o=>({w:1.05,h:.6,shape:'rect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;g.fillRect(0,0,W,H);g.strokeStyle=c.red;g.lineWidth=H*.07;g.strokeRect(H*.035,H*.035,W-H*.07,H-H*.07);g.fillStyle=c.black;poly(g,o.text==='L'?[[W*.7,H*.15],[W*.3,H*.5],[W*.7,H*.85],[W*.5,H*.85],[W*.1,H*.5],[W*.5,H*.15]]:[[W*.3,H*.15],[W*.7,H*.5],[W*.3,H*.85],[W*.5,H*.85],[W*.9,H*.5],[W*.5,H*.15]]);g.fill()}}),
  sharedPath:()=>({w:.6,h:.6,shape:'circle',draw:(g,W,H)=>{const c=COL.de;disc(g,W/2,H/2,W/2,c.white);disc(g,W/2,H/2,W*.485,c.blue);walker(g,W*.44,H*.27,H*.36,c.white);walker(g,W*.60,H*.32,H*.25,c.white,-1);g.fillStyle=c.white;g.fillRect(W*.10,H*.488,W*.80,H*.024);bike(g,W/2,H*.72,W*.50,c.white)}}),
  warn138:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>bike(g,W*.5,H*.66,W*.40,c.black))}),
  // pass on the right side (traffic islands): the arrow points down to the right
  keepRight:()=>({w:.6,h:.6,shape:'circle',draw:(g,W,H)=>{const c=COL.de;disc(g,W/2,H/2,W/2,c.white);disc(g,W/2,H/2,W*.485,c.blue);arrow(g,W*.505,H*.505,W*.72,W*.135,PI/4,c.white,2.3)}}),
  noOvertake:()=>({w:.6,h:.6,shape:'circle',draw:(g,W,H)=>{const c=COL.de;circleBase(g,W,H,c,.15);for(const [x,k] of [[.33,c.red],[.67,c.black]]){car(g,W*x,H*.52,W*.27,k);g.fillStyle=c.white;poly(g,[[W*(x-.055),H*.448],[W*(x+.05),H*.448],[W*(x+.075),H*.492],[W*(x-.075),H*.492]]);g.fill()}}}),
  hazard:o=>({w:.75,h:.75,shape:'rect',draw:(g,W,H)=>{const c=COL.de;g.save();rrect(g,0,0,W,H,W*.03);g.fillStyle=c.white;g.fill();g.clip();g.fillStyle=c.red;const s=o?.value===-1?-1:1,b=W*.355;for(let i=-3;i<4;i++){const x=W/2+i*b*2;poly(g,[[x-s*H/2-b/2,0],[x-s*H/2+b/2,0],[x+s*H/2+b/2,H],[x+s*H/2-b/2,H]]);g.fill()}g.restore()}}),
  // Roundabout (215): three bent arrows, anticlockwise, on a blue disc.
  roundabout:()=>({w:.6,h:.6,shape:'circle',draw:(g,W)=>{
   const c=COL.de,R=W/2;disc(g,R,R,R,c.white);disc(g,R,R,R*.965,c.blue);g.strokeStyle=g.fillStyle=c.white;g.lineWidth=W*.10
   for(let k=0;k<3;k++){const a=-PI/2+k*2*PI/3+.30,b=a-1.38,r=W*.255;g.beginPath();g.arc(R,R,r,a,b,true);g.stroke()
    const x=R+cos(b)*r,y=R+sin(b)*r,t=b-PI/2,h=W*.135;g.beginPath();g.moveTo(x+cos(t)*h*1.25,y+sin(t)*h*1.25);g.lineTo(x+cos(b)*h,y+sin(b)*h);g.lineTo(x-cos(b)*h,y-sin(b)*h);g.closePath();g.fill()}
  }}),
  // The course of the priority road (1002): thick arms have priority. text: angle of each arm to the right of straight on, * for priority.
  bendPlate:o=>({w:.6,h:.45,shape:'rrect',draw:(g,W,H)=>{
   const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,H*.07);g.fill();g.strokeStyle=c.black;g.lineWidth=H*.028;rrect(g,H*.04,H*.04,W-H*.08,H*.92,H*.06);g.stroke()
   const arms=(o?.text??'180*,0*').split(',').map(t=>[parseFloat(t)*PI/180,t.endsWith('*')]),x=W/2,y=H*.52,R=H*.36;g.strokeStyle=c.black;g.lineCap='butt';g.lineJoin='round'
   for(const [a,main] of arms)if(!main){g.lineWidth=H*.065;g.beginPath();g.moveTo(x+sin(a)*H*.10,y-cos(a)*H*.10);g.lineTo(x+sin(a)*R,y-cos(a)*R);g.stroke()}
   const m=arms.filter(q=>q[1]);if(m.length===2){g.lineWidth=H*.17;g.beginPath();g.moveTo(x+sin(m[0][0])*R,y-cos(m[0][0])*R);g.quadraticCurveTo(x,y,x+sin(m[1][0])*R,y-cos(m[1][0])*R);g.stroke()}
  }}),
  plate:o=>({w:.6,h:.33,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,H*.09);g.fill();g.strokeStyle=c.black;g.lineWidth=H*.035;rrect(g,H*.05,H*.05,W-H*.1,H*.9,H*.07);g.stroke();const t=o?.text??'';if(t==='<bike>'){bike(g,W/2,H*.40,H*.72,c.black);arrow(g,W*.29,H*.83,W*.30,H*.07,PI,c.black,2.6);arrow(g,W*.71,H*.83,W*.30,H*.07,0,c.black,2.6)}else if(t==='<>'){arrow(g,W*.31,H*.5,W*.38,H*.13,PI,c.black,2.4);arrow(g,W*.69,H*.5,W*.38,H*.13,0,c.black,2.4)}else text(g,t,W/2,H*.53,H*.62,c.black,'de',W*.84)}}),
  bikePath:()=>({w:.63,h:.63,shape:'circle',draw:(g,W,H)=>{disc(g,W/2,H/2,W/2,COL.de.white);disc(g,W/2,H/2,W*.485,COL.de.blue);bike(g,W/2,H*.54,W*.62,COL.de.white)}}),
  motorwayStart:()=>({w:.9,h:.9,shape:'rrect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.04);g.fill();g.fillStyle=c.blue;rrect(g,W*.02,H*.02,W*.96,H*.96,W*.03);g.fill();g.fillStyle=c.white;poly(g,[[W*.42,H*.12],[W*.58,H*.12],[W*.86,H*.88],[W*.14,H*.88]]);g.fill();g.fillStyle=c.blue;poly(g,[[W*.485,H*.12],[W*.515,H*.12],[W*.53,H*.88],[W*.47,H*.88]]);g.fill();g.fillRect(W*.2,H*.54,W*.6,H*.045);g.fillRect(W*.3,H*.32,W*.4,H*.04)}}),
  exitArrow:o=>({w:1.2,h:1.5,shape:'rect',draw:(g,W,H)=>{const c=COL.de;boardDE(g,W,H);text(g,o.text||'Tanit Ring',W/2,H*.2,H*.09,c.white,'de',W*.86);arrow(g,W*.5,H*.6,H*.62,W*.17,-PI/4,c.white,2.2);text(g,'Ausfahrt',W/2,H*.9,H*.085,c.white,'de',W*.8)}}),
  announce:o=>({w:1.5,h:2.0,shape:'rect',draw:(g,W,H)=>{const c=COL.de,[name,dist,num]=(o.text||'Tanit Ring|1000 m|21').split('|');boardDE(g,W,H);arrow(g,W*.30,H*.28,H*.34,W*.12,-PI/4,c.white,2.2);if(num){ring(g,W*.74,H*.14,W*.1,W*.018,c.white);text(g,num,W*.74,H*.14,W*.1,c.white,'de',W*.14)}text(g,name,W/2,H*.62,H*.095,c.white,'de',W*.88);text(g,dist,W/2,H*.82,H*.12,c.white,'de',W*.8)}}),
  beacon:o=>({w:.4,h:1.0,shape:'rect',draw:(g,W,H)=>{const c=COL.de;g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.blue;g.fillRect(W*.04,H*.02,W*.92,H*.96);g.fillStyle=c.white;const n=o.value||3;for(let i=0;i<n;i++){const y=H*(.18+.26*i);poly(g,[[W*.1,y+H*.15],[W*.9,y-H*.02],[W*.9,y+H*.07],[W*.1,y+H*.24]]);g.fill()}text(g,String(o.value*100),W/2,H*.93,W*.2,c.white,'de',W*.8)}}),
  directionDE:o=>({w:1.8,h:.45+.2*(String(o.text||'').split('|').length-1),shape:'rect',draw:(g,W,H)=>{const c=COL.de,rows=(o.text||'').split('|');g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.yellow;g.fillRect(W*.012,W*.012,W*.976,H-W*.024);g.strokeStyle=c.black;g.lineWidth=W*.006;g.strokeRect(W*.02,W*.02,W*.96,H-W*.04);rows.forEach((t,i)=>{const y=H*(i+.5)/rows.length,d=t[0]==='<'?PI:t[0]==='>'?0:-PI/2,l=t.slice(1);arrow(g,W*.1,y,H*.5/rows.length*1.6,H*.12/rows.length*1.4,d,c.black,2.2);text(g,l,W*.2,y,H*.6/rows.length,c.black,'de',W*.72,'left')})}})
 },
 us:{
  stop:o=>({w:.75,h:.75+(o.text?.includes('ALL')?.28:0),shape:'octagon',plate:!!o.text?.includes('ALL'),draw:(g,W,H)=>{const c=COL.us,S=W;g.fillStyle=c.white;poly(g,ngon(8,S/2,S/2,S*.5/cos(PI/8)*cos(PI/8),PI/8));g.fill();g.fillStyle=c.red;poly(g,ngon(8,S/2,S/2,S*.455/cos(PI/8)*cos(PI/8),PI/8));g.fill();text(g,'STOP',S/2,S*.52,S*.34,c.white,'us',S*.76);if(o.text?.includes('ALL')){g.fillStyle=c.white;rrect(g,S*.1,S*1.02,S*.8,S*.24,S*.03);g.fill();g.fillStyle=c.red;rrect(g,S*.115,S*1.035,S*.77,S*.21,S*.02);g.fill();text(g,'ALL WAY',S/2,S*1.14,S*.12,c.white,'us',S*.72)}}}),
  yield:()=>({w:.9,h:.78,shape:'triDown',draw:(g,W,H)=>{triangle(g,W,H,false,W*.1,COL.us.red,COL.us.white);text(g,'YIELD',W/2,H*.27,W*.14,COL.us.red,'us',W*.4)}}),
  limit:o=>({w:.61,h:.76,shape:'rrect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.07);g.fill();g.strokeStyle=c.black;g.lineWidth=W*.022;rrect(g,W*.035,W*.035,W-W*.07,H-W*.07,W*.05);g.stroke();text(g,'SPEED',W/2,H*.15,W*.2,c.black,'us',W*.8);text(g,'LIMIT',W/2,H*.31,W*.2,c.black,'us',W*.8);text(g,String(o.value),W/2,H*.64,W*.58,c.black,'us',W*.82)}}),
  oneWay:()=>({w:.9,h:.3,shape:'rrect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.white;rrect(g,0,0,W,H,H*.1);g.fill();g.fillStyle=c.black;rrect(g,H*.04,H*.04,W-H*.08,H*.92,H*.08);g.fill();arrow(g,W*.5,H*.5,W*.88,H*.3,0,c.white,2.0);text(g,'ONE WAY',W*.46,H*.5,H*.22,c.black,'us',W*.4)}}),
  noPark:()=>({w:.46,h:.6,shape:'rrect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.06);g.fill();g.strokeStyle=c.black;g.lineWidth=W*.02;rrect(g,W*.04,W*.04,W-W*.08,H-W*.08,W*.05);g.stroke();ring(g,W/2,H*.34,W*.32,W*.06,c.red);text(g,'P',W/2,H*.34,W*.4,c.black,'us');g.strokeStyle=c.red;g.lineWidth=W*.06;g.beginPath();g.moveTo(W*.28,H*.46);g.lineTo(W*.72,H*.22);g.stroke();text(g,'NO',W/2,H*.68,W*.2,c.red,'us');text(g,'PARKING',W/2,H*.82,W*.16,c.red,'us',W*.84)}}),
  crossing:()=>({w:.76,h:.76,shape:'diamond',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.black;poly(g,[[W/2,0],[W,H/2],[W/2,H],[0,H/2]]);g.fill();g.fillStyle=c.lime;poly(g,[[W/2,H*.03],[W*.97,H/2],[W/2,H*.97],[W*.03,H/2]]);g.fill();g.fillStyle=c.black;poly(g,[[W/2,H*.07],[W*.93,H/2],[W/2,H*.93],[W*.07,H/2]]);g.fill();g.fillStyle=c.lime;poly(g,[[W/2,H*.1],[W*.9,H/2],[W/2,H*.9],[W*.1,H/2]]);g.fill();walker(g,W*.5,H*.5,H*.4,c.black)}}),
  school:()=>({w:.76,h:.76,shape:'pent',draw:(g,W,H)=>{const c=COL.us,P=[[W*.5,0],[W,H*.34],[W,H],[0,H],[0,H*.34]];g.lineJoin='round';g.fillStyle=c.black;poly(g,P);g.fill();const k=.9,cx=W/2,cy=H*.62;g.fillStyle=c.lime;poly(g,P.map(([x,y])=>[cx+(x-cx)*k,cy+(y-cy)*k]));g.fill();g.strokeStyle=c.black;g.lineWidth=W*.012;poly(g,P.map(([x,y])=>[cx+(x-cx)*.93,cy+(y-cy)*.93]));g.stroke();walker(g,W*.36,H*.56,H*.34,c.black);walker(g,W*.62,H*.62,H*.27,c.black,-1);g.fillStyle=c.black;g.fillRect(W*.2,H*.84,W*.6,H*.03)}}),
  signalAhead:()=>({w:.76,h:.76,shape:'diamond',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.black;poly(g,[[W/2,0],[W,H/2],[W/2,H],[0,H/2]]);g.fill();g.fillStyle=c.yellow;poly(g,[[W/2,H*.07],[W*.93,H/2],[W/2,H*.93],[W*.07,H/2]]);g.fill();g.fillStyle=c.black;rrect(g,W*.42,H*.22,W*.16,H*.56,W*.03);g.fill();[c.red,c.yellow,c.green].forEach((k,i)=>disc(g,W/2,H*(.31+.19*i),W*.052,k))}}),
  laneArrow:o=>({w:.6,h:.9,shape:'rrect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.06);g.fill();g.strokeStyle=c.black;g.lineWidth=W*.02;rrect(g,W*.04,W*.04,W-W*.08,H-W*.08,W*.05);g.stroke();text(g,'ONLY',W/2,H*.12,W*.2,c.black,'us');arrow(g,W/2,H*.56,H*.62,W*.14,-PI/2,c.black,2.4)}}),
  street:o=>({w:.9,h:.23,shape:'rect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.green;g.fillRect(W*.008,W*.008,W-W*.016,H-W*.016);text(g,(o.text||'Main St'),W/2,H*.52,H*.46,c.white,'us',W*.9)}}),
  town:o=>({w:1.1,h:.9,shape:'rect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.white;g.fillRect(0,0,W,H);g.strokeStyle=c.black;g.lineWidth=W*.014;g.strokeRect(W*.03,W*.03,W-W*.06,H-W*.06);const r=(o.text||'LIBERTY').split('|');text(g,r[0],W/2,H*.34,W*.16,c.black,'us',W*.88);text(g,r[1]||'CITY LIMIT',W/2,H*.62,W*.1,c.black,'us',W*.8);if(r[2])text(g,r[2],W/2,H*.82,W*.075,c.black,'us',W*.8)}}),
  shield:o=>({w:.9,h:.9,shape:'rect',draw:(g,W,H)=>{const c=COL.us;g.fillStyle=c.black;poly(g,[[W*.5,H*.02],[W*.9,H*.1],[W*.97,H*.5],[W*.8,H*.9],[W*.5,H*.98],[W*.2,H*.9],[W*.03,H*.5],[W*.1,H*.1]]);g.fill();g.fillStyle=c.blue;poly(g,[[W*.5,H*.05],[W*.88,H*.12],[W*.94,H*.5],[W*.78,H*.88],[W*.5,H*.95],[W*.22,H*.88],[W*.06,H*.5],[W*.12,H*.12]]);g.fill();g.fillStyle=c.red;poly(g,[[W*.5,H*.05],[W*.88,H*.12],[W*.89,H*.3],[W*.11,H*.3],[W*.12,H*.12]]);g.fill();text(g,'INTERSTATE',W/2,H*.2,W*.1,c.white,'us',W*.6);text(g,String(o.text||'88'),W/2,H*.62,W*.36,c.white,'us',W*.6)}}),
  guide:o=>({w:2.4,h:1.2,shape:'rect',draw:(g,W,H)=>{const c=COL.us,rows=(o.text||'').split('|');g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.green;rrect(g,W*.012,W*.012,W*.976,H-W*.024,W*.02);g.fill();g.strokeStyle=c.white;g.lineWidth=W*.007;rrect(g,W*.03,W*.03,W*.94,H-W*.06,W*.012);g.stroke();rows.forEach((t,i)=>{const y=H*(i+.5)/rows.length,d=t[0]==='<'?PI:t[0]==='>'?0:-PI/2;arrow(g,W*.1,y,H*.4/rows.length*1.8,H*.1/rows.length*1.6,d,c.white,2.2);text(g,t.slice(1),W*.2,y,H*.5/rows.length,c.white,'us',W*.72,'left')})}})
 },
 cn:{
  stop:()=>({w:.9,h:.9,shape:'octagon',draw:(g,W,H)=>{const c=COL.cn;g.fillStyle=c.white;poly(g,ngon(8,W/2,H/2,W*.5/cos(PI/8)*cos(PI/8),PI/8));g.fill();g.fillStyle=c.red;poly(g,ngon(8,W/2,H/2,W*.455/cos(PI/8)*cos(PI/8),PI/8));g.fill();text(g,'停',W/2,H*.52,W*.62,c.white,'cn',W*.7)}}),
  yield:()=>({w:.9,h:.78,shape:'triDown',draw:(g,W,H)=>{triangle(g,W,H,false,W*.085,COL.cn.red,COL.cn.white);text(g,'让',W/2,H*.33,W*.26,COL.cn.black,'cn',W*.3)}}),
  limit:o=>({w:.8,h:.8,shape:'circle',draw:(g,W,H)=>{circleBase(g,W,H,COL.cn,.14);text(g,String(o.value),W/2,H*.53,W*(o.value>99?.34:.44),COL.cn.black,'cn',W*.6)}}),
  noPark:()=>({w:.8,h:.8,shape:'circle',draw:(g,W,H)=>{const c=COL.cn,R=W/2;disc(g,R,R,R,c.red);disc(g,R,R,R*.84,c.blue);g.strokeStyle=c.red;g.lineWidth=W*.08;g.beginPath();g.moveTo(W*.2,H*.8);g.lineTo(W*.8,H*.2);g.stroke()}}),
  noStop:()=>kinds.cn.noPark(),
  crossing:()=>({w:.8,h:.8,shape:'rrect',draw:(g,W,H)=>{const c=COL.cn;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.06);g.fill();g.fillStyle=c.blue;rrect(g,W*.02,H*.02,W*.96,H*.96,W*.05);g.fill();g.fillStyle=c.white;poly(g,[[W*.5,H*.1],[W*.92,H*.84],[W*.08,H*.84]]);g.fill();walker(g,W*.5,H*.58,H*.34,c.black);g.fillStyle=c.black;for(let i=0;i<5;i++){g.save();g.translate(W*.22+i*W*.13,H*.84);g.transform(1,0,-.4,1,0,0);g.fillRect(0,-H*.07,W*.07,H*.07);g.restore()}}}),
  warnPed:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>walker(g,W*.5,H*.58,H*.36,c.black),'cn')}),
  warnSlow:()=>({w:.9,h:.78,shape:'triUp',draw:warning((g,W,H,o,q,c)=>text(g,'慢',W/2,H*.62,H*.5,c.black,'cn'),'cn')}),
  parking:()=>({w:.7,h:.7,shape:'rrect',draw:(g,W,H)=>{const c=COL.cn;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.06);g.fill();g.fillStyle=c.blue;rrect(g,W*.025,W*.025,W*.95,H*.95,W*.05);g.fill();text(g,'P',W/2,H*.54,W*.7,c.white,'cn')}}),
  oneWay:()=>({w:.9,h:.3,shape:'rrect',draw:(g,W,H)=>{const c=COL.cn;g.fillStyle=c.white;rrect(g,0,0,W,H,H*.1);g.fill();g.fillStyle=c.blue;rrect(g,H*.04,H*.04,W-H*.08,H*.92,H*.08);g.fill();arrow(g,W*.28,H/2,W*.42,H*.2,0,c.white,2.2);text(g,'单向行驶',W*.7,H*.52,H*.42,c.white,'cn',W*.4)}}),
  street:o=>({w:1.2,h:.42,shape:'rect',draw:(g,W,H)=>{const c=COL.cn,[zh,py]=(o.text||'中山大道|Zhongshan Dadao').split('|');g.fillStyle=c.white;rrect(g,0,0,W,H,H*.08);g.fill();g.fillStyle=c.blue;rrect(g,W*.012,W*.012,W*.976,H-W*.024,H*.06);g.fill();text(g,zh,W/2,H*.38,H*.40,c.white,'cn',W*.9);text(g,py,W/2,H*.76,H*.19,c.white,'cn',W*.9)}}),
  town:o=>({w:1.6,h:.8,shape:'rect',draw:(g,W,H)=>{const c=COL.cn,[zh,py]=(o.text||'新城|Xincheng').split('|');g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.green;g.fillRect(W*.012,W*.012,W*.976,H-W*.024);g.strokeStyle=c.white;g.lineWidth=W*.006;g.strokeRect(W*.03,W*.03,W*.94,H-W*.06);text(g,zh,W/2,H*.4,H*.34,c.white,'cn',W*.86);text(g,py,W/2,H*.74,H*.16,c.white,'cn',W*.86)}}),
  direction:o=>({w:2.4,h:.5+.28*(String(o.text||'').split('|').length-1),shape:'rect',draw:(g,W,H)=>{const c=COL.cn,rows=(o.text||'').split('|');g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.blue;g.fillRect(W*.01,W*.01,W*.98,H-W*.02);g.strokeStyle=c.white;g.lineWidth=W*.005;g.strokeRect(W*.022,W*.022,W*.956,H-W*.044);rows.forEach((t,i)=>{const y=H*(i+.5)/rows.length,d=t[0]==='<'?PI:t[0]==='>'?0:-PI/2,[zh,py]=t.slice(1).split('/');arrow(g,W*.09,y,H*.45/rows.length*1.8,H*.1/rows.length*1.6,d,c.white,2.2);text(g,zh,W*.2,y-H*.07/rows.length*1.5,H*.40/rows.length,c.white,'cn',W*.4,'left');text(g,py||'',W*.2,y+H*.22/rows.length,H*.18/rows.length,c.white,'cn',W*.7,'left')})}}),
  laneUse:o=>({w:1.0,h:1.4,shape:'rect',draw:(g,W,H)=>{const c=COL.cn;g.fillStyle=c.white;g.fillRect(0,0,W,H);g.fillStyle=c.blue;g.fillRect(W*.03,W*.03,W*.94,H-W*.06);arrow(g,W/2,H*.5,H*.66,W*.22,-PI/2,c.white,2.2)}})
 }
}
function boardDE(g,W,H){const c=COL.de;g.fillStyle=c.white;rrect(g,0,0,W,H,W*.03);g.fill();g.fillStyle=c.blue;rrect(g,W*.02,W*.02,W-W*.04,H-W*.04,W*.02);g.fill()}
// route shield (A 88) and exit ring for the overhead panels
function shieldA(g,x,y,w,h,label,green=false){const c=COL.de;g.fillStyle=c.white;rrect(g,x-w/2,y-h/2,w,h,h*.12);g.fill();g.fillStyle=green?c.green:c.blue;rrect(g,x-w/2+h*.06,y-h/2+h*.06,w-h*.12,h*.88,h*.08);g.fill();text(g,label,x,y+h*.02,h*.62,c.white,'de',w*.8)}
const alias={direction:{de:'directionDE',us:'guide'},exit:{de:'exitArrow'},chevron:{de:'bend',us:'bend',cn:'bend'}}
const kindOf=(name,c,o)=>{
 const n=alias[name]?.[c]??name,t=(kinds[c]??{})[n]??kinds.de[n]
 return t?t(o):null
}
// ------------------------------------------------------------- face + mounts
const cache=new Map(),shapes=new Map()
function face(key,W,H,draw,o,size=0){
 if(cache.has(key))return cache.get(key)
 const cv=document.createElement('canvas');cv.width=W;cv.height=H
 const g=cv.getContext('2d'),map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const paint=()=>{g.clearRect(0,0,W,H);draw(g,W,H,o);if(size)film(g,W,H,size);weather(g,W,H,key);map.needsUpdate=true}
 paint();if(!loaded)later.push(paint)
 // Retroreflective sheeting is a little glossy and takes light from the lamps.
 const m=new T.MeshStandardMaterial({map,alphaTest:.5,roughness:.38,metalness:0,side:T.FrontSide,vertexColors:!!size});m.userData={lidar:'sign'}
 cache.set(key,m);return m
}
// Silhouette of the sheet with its round corners. inset: metres to the inside.
function outline(shape,w,h,inset=0){
 const s=new T.Shape(),hw=w/2,hh=h/2,R=hw-inset
 const P=(pts,r)=>{
  const c=pts.reduce((o,p)=>[o[0]+p[0]/pts.length,o[1]+p[1]/pts.length],[0,0]),Q=pts.map(([x,y])=>{const d=hypot(x-c[0],y-c[1]),k=1-inset*(pts.length===3?2:pts.length===4?1.42:1.1)/d;return [c[0]+(x-c[0])*k-hw,hh-c[1]-(y-c[1])*k]})
  Q.forEach((p,i)=>{const a=Q[(i+Q.length-1)%Q.length],b=Q[(i+1)%Q.length],to=q=>{const l=hypot(q[0]-p[0],q[1]-p[1]),k=min(.45,r/l);return [p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k]},u=to(a),v=to(b);i?s.lineTo(...u):s.moveTo(...u);s.quadraticCurveTo(...p,...v)});s.closePath()
 }
 if(shape==='circle'){s.absarc(0,0,R,0,2*PI)}
 else if(shape==='octagon')P(ngon(8,w/2,w/2,w*.5,PI/8),.008)
 else if(shape==='triUp')P([[w/2,0],[w,h],[0,h]],w*.075)
 else if(shape==='triDown')P([[0,0],[w,0],[w/2,h]],w*.075)
 else if(shape==='diamond')P([[w/2,0],[w,h/2],[w/2,h],[0,h/2]],w*.05)
 else if(shape==='pent')P([[w*.5,0],[w,h*.34],[w,h],[0,h],[0,h*.34]],w*.03)
 else{const r=shape==='rrect'?w*.04:0;s.moveTo(-hw+r,-hh);s.lineTo(hw-r,-hh);s.lineTo(hw,-hh+r);s.lineTo(hw,hh-r);s.lineTo(hw-r,hh);s.lineTo(-hw+r,hh);s.lineTo(-hw,hh-r);s.lineTo(-hw,-hh+r);s.closePath()}
 return s
}
let rear=null
// Age of one sign: new, a few years, dusty, old with a green film where the water stays. Colours at the top and at the foot of the sheet.
const ages=[[[1,1,1],[1,1,1]],[[.98,.98,.97],[.92,.91,.88]],[[.95,.94,.91],[.80,.77,.70]],[[.90,.90,.86],[.70,.74,.60]]]
const hashOf=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);return (h^h>>>15)>>>0}
function sheet(shape,w,h,age){
 const g=new T.ShapeGeometry(outline(shape,w,h,min(w,h)*.009),16),p=g.attributes.position,n=p.count,uv=new Float32Array(n*2),c=new Float32Array(n*3),[top,foot]=ages[age]
 for(let i=0;i<n;i++){const x=p.getX(i)/w+.5,y=p.getY(i)/h+.5;uv[2*i]=x;uv[2*i+1]=y;for(let k=0;k<3;k++)c[3*i+k]=foot[k]+(top[k]-foot[k])*min(1,y*1.7)}
 g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(c,3));g.userData.shared=true;return g
}
// Cells of the reflective film, 5 mm wide, as fine seams. Seen from near only.
function film(g,W,H,w){
 const a=W/w*.0052,b=a*.866;g.save();g.globalCompositeOperation='source-atop';g.strokeStyle='rgba(255,255,255,.085)';g.lineWidth=max(.8,W/w*.0006);g.beginPath()
 for(let j=0,y=0;y<H+a;j++,y+=b)for(let x=(j%2)*a/2;x<W+a;x+=a){g.moveTo(x-a/2,y+b*.33);g.lineTo(x,y);g.lineTo(x+a/2,y+b*.33);g.moveTo(x,y);g.lineTo(x,y-b*.67)}
 g.stroke();g.restore()
}
const pole=new Map()
const countryOf=(s,district)=>{const c=String(s.country||'').toLowerCase();return ['de','us','cn'].includes(c)?c:['us','cn'].includes(district)?district:'de'}
/** Draws one sign of the catalogue on a canvas, W wide; gives its shape. For streets that bring their own places for signs (real-street.js). */
export function drawSign(g,name,W,H,o={},country='de'){const k=kindOf(name,country,o);k.draw(g,W,H,o);return k.shape}
export function signFace(s,{sun:district='de',plain,metal,illuminance}){
 const c=countryOf(s,district)
 const o={value:s.value,text:s.text}
 const k=kindOf(s.name,c,o)
 if(!k)return null
 if(s.name==='priority'&&c!=='de')return null
 const {w,h,shape,draw,plate}=k,big=w>1.2,q=new T.Group()
 const px=max(w,h)>1.3?1536:1024,W=Math.round(px*w/max(w,h)),H=Math.round(px*h/max(w,h))
 const key=[c,s.name,s.value,s.text].join('|'),fresh=!cache.has(key)
 const m=face(key,W,H,(g,W2,H2)=>draw(g,W2,H2,o),o,w)
 const id=hashOf([s.id,s.name,s.s,s.t].join()),age=[0,1,1,1,2,2,3,0][id%8]
 if(fresh)illuminance.affect(m,'reflector')
 const y=(s.zOffset||2.1)+h/2,ak=['sheet',shape,w,h,age].join(),board=new T.Mesh(shapes.get(ak)??(shapes.set(ak,sheet(shape,w,h,age)),shapes.get(ak)),m);board.position.set(0,y,.062);board.receiveShadow=true;q.add(board)
 // Pressed rear: a shallow tray in the shape of the sign, galvanised grey.
 if(!rear){rear=new T.MeshStandardMaterial({color:0x9aa1a3,roughness:.55,metalness:.55,side:T.DoubleSide});illuminance.affect(rear,'site-plain')}
 const gk=c+s.name+w+h+shape
 if(!shapes.has(gk)){const eg=new T.ExtrudeGeometry(outline(shape,w,h),{depth:.022,bevelEnabled:false,curveSegments:24});eg.userData.shared=true;shapes.set(gk,eg)}
 const tray=new T.Mesh(shapes.get(gk),rear);tray.position.set(0,y,.038);tray.castShadow=true;q.add(tray)
 if(plate){const pl=new T.Mesh(new T.BoxGeometry(w*.82,w*.25,.022),rear);pl.position.set(0,y+h/2-w*1.14,.049);pl.castShadow=true;q.add(pl)}
 const pk=w+'/'+y.toFixed(2)+(big?'b':'')
 if(!pole.has(pk)){
  const b=new Mesher(plainAttributes),top=y+h*.42,grey={color:[.46,.47,.47]},dk={color:[.30,.31,.31]}
  for(const x of big?[-w*.36,w*.36]:[0]){b.tube([x,0,0],[x,top+.04,0],.034,.034,grey,10);b.tube([x,top+.03,0],[x,top+.055,0],.037,.030,dk,10);b.tube([x,top+.055,0],[x,top+.062,0],.030,.0,dk,10)
   // Ground sleeve with its wedge, a collar of mortar around it.
   b.tube([x,-.02,0],[x,.09,0],.047,.047,dk,12);b.tube([x,.09,0],[x,.10,0],.047,.034,dk,12);b.tube([x,-.03,0],[x,.014,0],.12,.10,{color:[.36,.35,.33]},12);b.tube([x,.014,0],[x,.016,0],.10,.0,{color:[.38,.37,.35]},12)
   for(const dy of [-h*.28,h*.28])b.box(x,y+dy,.0185,.09,.045,.04,0,dk)}
  const g=b.geometry();g.userData.shared=true;pole.set(pk,g)
 }
 const p=new T.Mesh(pole.get(pk),plain);p.castShadow=true;p.receiveShadow=true;q.add(p)
 // No sign stands perfectly straight: turned by up to 3 degrees, leaning by up to 1.
 const u=(id>>>4&255)/255-.5,v=(id>>>12&255)/255-.5,e=(id>>>20&255)/255-.5;q.userData.lean=[v*.030,u*.105,e*.030]
 return q
}
// -------------------------------------------------------------- overhead panels
// Blue gantry over the motorway: one arrow per lane, route shield and the exit.
export function gantryFace(o,edge,{plain,metal,illuminance}){
 const q=new T.Group(),b=new Mesher(plainAttributes),grey={color:[.40,.42,.43]},span=edge+1.6,x0=-1.2
 b.tube([span,0,0],[span,7.6,0],.16,.13,grey,10);b.tube([span,7.1,0],[x0+1,7.1,0],.11,.09,grey,8);b.tube([span,6.3,0],[x0+1,6.3,0],.09,.08,grey,8)
 for(let x=x0+2;x<span;x+=1.6)b.tube([x,6.3,0],[x+.8,7.1,0],.035,.035,grey,5)
 const post=new T.Mesh(b.geometry(),metal);post.castShadow=true;q.add(post)
 const c=COL.de
 const panel=(key,w,h,x,draw)=>{
  const fresh=!cache.has(key),W=1536,H=Math.round(W*h/w),m=face(key,W,H,(g,W2,H2)=>{boardDE(g,W2,H2);draw(g,W2,H2)});if(fresh){illuminance.affect(m,'reflector');m.color.setScalar(.6);m.roughness=.55}
  const p=new T.Mesh(new T.PlaneGeometry(w,h),m);p.position.set(x,6.75,.2);q.add(p)
  const back=new T.Mesh(new T.BoxGeometry(w,h,.08),plain);back.geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(back.geometry.attributes.position.count*3).fill(.30),3));back.position.set(x,6.75,.15);back.castShadow=true;q.add(back)
 }
 const lanes=o.lanes??3
 panel('G'+[o.route,...o.ahead,lanes].join(),5.6,2.6,4.7,(g,W,H)=>{
  shieldA(g,W*.1,H*.2,W*.11,H*.17,o.route||'A 88');o.ahead.forEach((t,i)=>text(g,t,W*.56,H*(.17+.19*i),H*.15,c.white,'de',W*.7))
  for(let i=0;i<lanes;i++)arrow(g,W*(.5-.5*.62+.62*(i+.5)/lanes),H*.74,H*.36,W*.055,PI/2,c.white,2.1)
 })
 if(o.exit)panel('X'+[o.exit.name,o.exit.dist,o.exit.num].join(),4.0,2.6,edge-2.6,(g,W,H)=>{
  text(g,'Ausfahrt',W*.42,H*.16,H*.11,c.white,'de',W*.55)
  if(o.exit.num){ring(g,W*.84,H*.16,H*.09,H*.016,c.white);text(g,String(o.exit.num),W*.84,H*.16,H*.09,c.white,'de',W*.1)}
  text(g,o.exit.name,W*.46,H*.40,H*.19,c.white,'de',W*.8);if(o.exit.sub)text(g,o.exit.sub,W*.46,H*.58,H*.11,c.white,'de',W*.8)
  text(g,o.exit.dist,W*.30,H*.86,H*.17,c.white,'de',W*.4);arrow(g,W*.72,H*.74,H*.5,W*.07,PI/4*.82,c.white,2.1)
 })
 return q
}
