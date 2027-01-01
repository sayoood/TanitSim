import * as T from 'three'
// Number plates (0.112): German EU plate, French SIV plate, US plates of four states, Chinese blue and green new-energy plates.
// Characters are drawn from stroke outlines (squared, chamfered grotesque in the spirit of the German plate script), not a font,
// so the picture is the same on every machine. The plate follows the country where the car lives: see regionOf() in actors.js.
const {PI,floor,min,max}=Math
const G={ // 4 x 6 grid, polylines; arrays of arrays of [x,y]
 0:[[[1,0],[3,0],[4,1],[4,5],[3,6],[1,6],[0,5],[0,1],[1,0]]],1:[[[1,1.2],[2.2,0],[2.2,6]]],
 2:[[[0,1],[1,0],[3,0],[4,1],[4,2.5],[0,6],[4,6]]],3:[[[0,0],[4,0],[2,2.6],[3,2.6],[4,3.6],[4,5],[3,6],[1,6],[0,5]]],
 4:[[[3,6],[3,0],[0,4],[4,4]]],5:[[[4,0],[0,0],[0,2.8],[3,2.8],[4,3.8],[4,5],[3,6],[1,6],[0,5]]],
 6:[[[4,1],[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5],[4,3.8],[3,2.8],[0,2.8]]],7:[[[0,0],[4,0],[1.5,6]]],
 8:[[[1,0],[3,0],[4,1],[4,2],[3,3],[1,3],[0,2],[0,1],[1,0]],[[1,3],[0,4],[0,5],[1,6],[3,6],[4,5],[4,4],[3,3]]],
 9:[[[0,5],[1,6],[3,6],[4,5],[4,1],[3,0],[1,0],[0,1],[0,2.2],[1,3.2],[4,3.2]]],
 A:[[[0,6],[0,1.5],[1.5,0],[2.5,0],[4,1.5],[4,6]],[[0,3.5],[4,3.5]]],B:[[[0,6],[0,0],[3,0],[4,1],[4,2],[3,3],[0,3]],[[3,3],[4,4],[4,5],[3,6],[0,6]]],
 C:[[[4,1],[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5]]],D:[[[0,0],[3,0],[4,1],[4,5],[3,6],[0,6],[0,0]]],
 E:[[[4,0],[0,0],[0,6],[4,6]],[[0,3],[3,3]]],F:[[[4,0],[0,0],[0,6]],[[0,3],[3,3]]],
 G:[[[4,1],[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5],[4,3],[2,3]]],H:[[[0,0],[0,6]],[[4,0],[4,6]],[[0,3],[4,3]]],
 I:[[[2,0],[2,6]]],J:[[[4,0],[4,5],[3,6],[1,6],[0,5]]],K:[[[0,0],[0,6]],[[4,0],[0,3.4],[4,6]]],L:[[[0,0],[0,6],[4,6]]],
 M:[[[0,6],[0,0],[2,3],[4,0],[4,6]]],N:[[[0,6],[0,0],[4,6],[4,0]]],O:null,
 P:[[[0,6],[0,0],[3,0],[4,1],[4,2.5],[3,3.5],[0,3.5]]],Q:[[[1,0],[3,0],[4,1],[4,5],[3,6],[1,6],[0,5],[0,1],[1,0]],[[2.5,4.5],[4.2,6.2]]],
 R:[[[0,6],[0,0],[3,0],[4,1],[4,2.5],[3,3.5],[0,3.5]],[[2,3.5],[4,6]]],S:[[[4,1],[3,0],[1,0],[0,1],[0,2],[1,3],[3,3],[4,4],[4,5],[3,6],[1,6],[0,5]]],
 T:[[[0,0],[4,0]],[[2,0],[2,6]]],U:[[[0,0],[0,5],[1,6],[3,6],[4,5],[4,0]]],V:[[[0,0],[2,6],[4,0]]],W:[[[0,0],[1,6],[2,3],[3,6],[4,0]]],
 X:[[[0,0],[4,6]],[[4,0],[0,6]]],Y:[[[0,0],[2,3],[4,0]],[[2,3],[2,6]]],Z:[[[0,0],[4,0],[0,6],[4,6]]]
}
G.O=G[0]
// Draw a string with its top-left at (x,y): glyph height ch, glyph width gw (stroke included), gap between glyphs. Returns the end x.
function text(c,str,x,y,ch,gw,gap,color,swr=.14){
 const sw=ch*swr,kx=(gw-sw)/4,ky=(ch-sw)/6
 c.strokeStyle=color;c.lineWidth=sw;c.lineJoin='miter';c.lineCap='butt';c.miterLimit=3
 for(const chr of str){
  const gl=G[chr]
  if(gl){for(const pl of gl){c.beginPath();pl.forEach((p,i)=>{const px=x+sw/2+p[0]*kx,py=y+sw/2+p[1]*ky;i?c.lineTo(px,py):c.moveTo(px,py)});c.stroke()}}
  x+=gw+gap
 }
 return x-gap
}
const span=(n,gw,gap)=>n?n*gw+(n-1)*gap:0
const L26='ABCDEFGHJKLMNPRSTUVWXYZ' // without I, O, Q for the plates that exclude them
const h32=n=>{let x=Math.imul((n|0)^0x9e3779b9,0x85ebca6b);x^=x>>>13;x=Math.imul(x,0xc2b2ae35);x^=x>>>16;return x>>>0}
const pickL=(id,s)=>L26[h32(id*7+s)%L26.length]
const digs=(id,n,s)=>{let t='';for(let i=0;i<n;i++)t+=h32(id*13+s+i*5)%10;return t}
function star(c,x,y,r,col){c.fillStyle=col;c.beginPath();for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,rr=i%2?r*.4:r;c.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}c.closePath();c.fill()}
function grain(c,w,h,amount,seed){let s=seed*7919+1;c.save();for(let i=0;i<w*h/90;i++){s=(Math.imul(s,1103515245)+12345)>>>0;const x=(s&0xffff)/65535*w;s=(Math.imul(s,1103515245)+12345)>>>0;const y=(s&0xffff)/65535*h;c.fillStyle=`rgba(${s&1?40:230},${s&1?36:226},${s&1?30:220},${amount*((s>>8&7)/7)})`;c.fillRect(x,y,1.6,1.6)}c.restore()}
function dirt(c,w,h,id){const g=c.createLinearGradient(0,h*.45,0,h);g.addColorStop(0,'rgba(70,58,44,0)');g.addColorStop(1,`rgba(70,58,44,${.10+.12*((id*31)%7)/7})`);c.fillStyle=g;c.fillRect(0,0,w,h)}
const rr=(c,x,y,w,h,r)=>{c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
const CITY=['B','M','HH','K','F','S','H','DD','L','N','MS','HB','KA','AC','HD','WI','BN','DO','E','BO']
function german(c,w,h,id,ev){
 // 520 x 110 mm at 2 px per mm
 c.fillStyle='#16171a';rr(c,0,0,w,h,16);c.fill()
 c.fillStyle='#f2f2ee';rr(c,3,3,w-6,h-6,13);c.fill()
 c.strokeStyle='#18191c';c.lineWidth=3.2;rr(c,9,9,w-18,h-18,9);c.stroke()
 const band=76
 c.save();rr(c,3,3,w-6,h-6,13);c.clip();c.fillStyle='#1c3f9c';c.fillRect(3,3,band,h-6);c.restore()
 for(let i=0;i<12;i++){const a=i*PI/6;star(c,3+band/2+Math.cos(a)*17,34+Math.sin(a)*17,3.8,'#f1cf33')}
 c.fillStyle='#eef1f8';c.font='bold 40px Arial,sans-serif';c.textAlign='center';c.textBaseline='alphabetic';c.fillText('D',3+band/2,100)
 const city=CITY[h32(id*3)%CITY.length],nl=1+h32(id*5)%2,ln=[...Array(nl)].map((_,i)=>pickL(id,i+20)).join('')
 const nd=max(1,min(4,8-city.length-nl,1+h32(id*11)%4)),dg=String(1+h32(id*17)%9)+digs(id,nd-1,40)+(ev?'E':'')
 const ch=136,gw=ch*.64,gap=ch*.14,top=(h-ch)/2+2
 const total=span(city.length,gw,gap)+14+92+14+span(ln.length,gw,gap)+ch*.30+span(dg.length,gw,gap)
 let x=band+3+(w-band-6-total)/2
 x=text(c,city,x,top,ch,gw,gap,'#16171a')+14
 // two seals stacked: state seal above, inspection sticker below
 const sx=x+23
 c.fillStyle='#8f9296';c.beginPath();c.arc(sx,h/2-27,23,0,2*PI);c.fill();c.fillStyle='#f2f2ee';c.beginPath();c.arc(sx,h/2-27,19.5,0,2*PI);c.fill()
 c.fillStyle='#6d7176';c.beginPath();c.moveTo(sx-9,h/2-37);c.lineTo(sx+9,h/2-37);c.lineTo(sx+9,h/2-24);c.quadraticCurveTo(sx,h/2-12,sx-9,h/2-24);c.closePath();c.fill()
 c.fillStyle='#d9b232';c.fillRect(sx-5,h/2-34,10,4)
 const hu=['#e48a1e','#2b6cb8','#e3c21c','#7a5232','#2f9a4a','#d06a9a'][h32(id)%6]
 c.fillStyle='#3b3d40';c.beginPath();c.arc(sx,h/2+27,23,0,2*PI);c.fill();c.fillStyle=hu;c.beginPath();c.arc(sx,h/2+27,20,0,2*PI);c.fill()
 c.fillStyle='rgba(255,255,255,.9)';c.beginPath();c.arc(sx,h/2+27,10.5,0,2*PI);c.fill()
 const mo=1+h32(id*3)%12
 text(c,String(mo),sx-(mo>9?9:4.5),h/2+20,14,9,2,'#202225',.2)
 x=sx+23+14
 x=text(c,ln,x,top,ch,gw,gap,'#16171a')+ch*.30
 text(c,dg,x,top,ch,gw,gap,'#16171a')
 dirt(c,w,h,id)
}
function french(c,w,h,id,ev){
 c.fillStyle='#16171a';rr(c,0,0,w,h,16);c.fill();c.fillStyle='#f4f4f0';rr(c,3,3,w-6,h-6,13);c.fill()
 c.save();rr(c,3,3,w-6,h-6,13);c.clip();c.fillStyle='#1c3f9c';c.fillRect(3,3,64,h-6);c.fillRect(w-67,3,64,h-6);c.restore()
 c.fillStyle='#eef1f8';c.font='bold 36px Arial,sans-serif';c.textAlign='center';c.fillText('F',35,102)
 for(let i=0;i<12;i++){const a=i*PI/6;star(c,35+Math.cos(a)*15,32+Math.sin(a)*15,3.4,'#f1cf33')}
 c.fillText(String(75+h32(id)%20),w-35,102);c.fillStyle='#e8c53a';c.beginPath();c.arc(w-35,38,16,0,2*PI);c.fill()
 const ch=h*.62,gw=ch*.64,gap=ch*.14,top=(h-ch)/2+2,n2=a=>pickL(id,a)+pickL(id,a+1),hy=ch*.34
 const total=span(2,gw,gap)*2+span(3,gw,gap)+2*hy
 let x=67+(w-134-total)/2
 x=text(c,n2(60),x,top,ch,gw,gap,'#16171a')+gap
 c.fillStyle='#16171a';c.fillRect(x,h/2-3,hy-2*gap,6);x+=hy
 x=text(c,digs(id,3,70),x,top,ch,gw,gap,'#16171a')+gap
 c.fillStyle='#16171a';c.fillRect(x,h/2-3,hy-2*gap,6);x+=hy
 text(c,n2(80),x,top,ch,gw,gap,'#16171a')
 dirt(c,w,h,id)
}
const STATES=[
 {name:'SUNSET',bg:['#f6f4ea','#d8e6f3'],head:'#1d3f86',ink:'#1b2a5c',fmt:id=>String(1+h32(id)%9)+pickL(id,1)+pickL(id,2)+pickL(id,3)+digs(id,3,9)},
 {name:'LONE STAR',bg:['#f4f2ea','#e1e3e6'],head:'#222a35',ink:'#2a2f3a',fmt:id=>pickL(id,1)+pickL(id,2)+pickL(id,3)+'4'+digs(id,3,9)},
 {name:'EMPIRE',bg:['#efe9d6','#f6f3e8'],head:'#183a73',ink:'#183a73',fmt:id=>pickL(id,1)+pickL(id,2)+pickL(id,3)+digs(id,4,9)},
 {name:'HARBOR',bg:['#fbeedc','#f6f6f0'],head:'#c4551a',ink:'#2d2d30',fmt:id=>pickL(id,1)+pickL(id,2)+digs(id,2,9)+pickL(id,4)+pickL(id,5)}
]
function american(c,w,h,id){
 const S=STATES[h32(id)%STATES.length]
 c.fillStyle='#5a5d62';rr(c,0,0,w,h,26);c.fill()
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,S.bg[0]);g.addColorStop(1,S.bg[1])
 c.fillStyle=g;rr(c,5,5,w-10,h-10,22);c.fill()
 c.strokeStyle=S.head;c.lineWidth=5;rr(c,15,15,w-30,h-30,14);c.stroke()
 c.fillStyle=S.head;c.font='bold 46px Arial,sans-serif';c.textAlign='center';c.textBaseline='alphabetic';c.fillText(S.name,w/2,76)
 const t=S.fmt(id),ch=h*.40,gap=ch*.12,gw=min(ch*.62,((w-90)-(t.length-1)*gap)/t.length),tw=span(t.length,gw,gap),top=h*.40
 text(c,t,(w-tw)/2,top,ch,gw,gap,S.ink,.15)
 c.fillStyle='rgba(0,0,0,.45)';for(const x of [w*.18,w*.82]){c.beginPath();c.arc(x,h*.1,7,0,2*PI);c.fill()}
 c.fillStyle=S.head;c.font='22px Arial,sans-serif';c.fillText('EST. '+(1845+h32(id)%30),w/2,h-26)
 dirt(c,w,h,id)
}
const PROV=['\u6caa','\u82cf','\u6d59','\u4eac','\u7ca4','\u6d25','\u5ddd','\u9c81']
function chinese(c,w,h,id,green){
 const cn='"Microsoft YaHei","Noto Sans CJK SC","PingFang SC","SimHei",sans-serif'
 const pr=PROV[h32(id*3)%PROV.length],la=pickL(id,3)
 if(green){
  const g=c.createLinearGradient(0,0,w*.5,h);g.addColorStop(0,'#e4f4d2');g.addColorStop(.5,'#8fd18f');g.addColorStop(1,'#43b66b')
  c.fillStyle='#1d3a2a';rr(c,0,0,w,h,20);c.fill();c.fillStyle=g;rr(c,4,4,w-8,h-8,17);c.fill()
  c.strokeStyle='#1d3a2a';c.lineWidth=3;rr(c,12,12,w-24,h-24,11);c.stroke()
 }else{
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#2349ad');g.addColorStop(1,'#16358c')
  c.fillStyle='#e9eef8';rr(c,0,0,w,h,20);c.fill();c.fillStyle=g;rr(c,5,5,w-10,h-10,17);c.fill()
  c.strokeStyle='#eef2fb';c.lineWidth=4;rr(c,14,14,w-28,h-28,11);c.stroke()
 }
 const ink=green?'#102a1c':'#f3f6fc',ch=h*.58,gw=ch*.50,gap=ch*.10,top=(h-ch)/2+4,cw=ch*.92
 const body=green?(h32(id)&1?'D':'F')+digs(id,5,50):[...Array(5)].map((_,i)=>h32(id*5+i)%3?String(h32(id*9+i)%10):pickL(id,i+90)).join('')
 const total=cw+gap+span(1,gw,gap)+ch*.5+span(body.length,gw,gap)
 let x=(w-total)/2
 c.fillStyle=ink;c.font='bold '+Math.round(cw*1.02)+'px '+cn;c.textAlign='left';c.textBaseline='alphabetic'
 c.fillText(pr,x-cw*.02,top+ch*.88)
 x+=cw+gap
 x=text(c,la,x,top,ch,gw,gap,ink,.15)
 c.fillStyle=ink;c.beginPath();c.arc(x+ch*.25,h/2+4,6.5,0,2*PI);c.fill();x+=ch*.5+gap
 text(c,body,x,top,ch,gw,gap,ink,.15)
 c.fillStyle=green?'#3a6a4a':'#9ab0e0';for(const xx of [w*.37]){c.beginPath();c.arc(xx,h*.16,4,0,2*PI);c.fill()}
 dirt(c,w,h,id)
}
// textures are cached by region, id and style; front and rear carry the same plate
const cache=new Map()
export const plateSize={eu:[.52,.11],fr:[.52,.11],us:[.305,.152],cn:[.44,.14],cng:[.48,.14]}
export function plateRegion(region,ev){return region==='cn'&&ev?'cng':region}
export function plateTexture(region,id,ev=false){
 const reg=plateRegion(region,ev),k=reg+'|'+id+(ev?'|ev':'')   // electric cars have an E on it
 if(cache.has(k))return cache.get(k)
 const dims={eu:[1040,220],fr:[1040,220],us:[612,306],cn:[880,280],cng:[960,280]}[reg]??[1040,220]
 const cv=document.createElement('canvas');cv.width=dims[0];cv.height=dims[1];const c=cv.getContext('2d')
 if(reg==='us')american(c,...dims,id)
 else if(reg==='cn')chinese(c,...dims,id,false)
 else if(reg==='cng')chinese(c,...dims,id,true)
 else if(reg==='fr')french(c,...dims,id,ev)
 else german(c,...dims,id,ev)
 grain(c,dims[0],dims[1],.05,id)
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
 const m=new T.MeshStandardMaterial({map:t,roughness:.42,metalness:0,envMapIntensity:.55})
 cache.set(k,m);return m
}
