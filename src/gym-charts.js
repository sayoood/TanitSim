// Small charts of TanitRLGym. One line per chart, one axis, a value at the pointer.
const mint='#57e0bd',ink='#e8eef0',soft='#93a1a9',grid='rgba(255,255,255,.09)',font='11px "Segoe UI",Arial,sans-serif'
function prepare(c){const k=Math.min(devicePixelRatio||1,2),w=c.clientWidth||280,h=c.clientHeight||72;if(c.width!==Math.round(w*k)||c.height!==Math.round(h*k)){c.width=Math.round(w*k);c.height=Math.round(h*k)}const g=c.getContext('2d');g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,w,h);g.font=font;g.lineJoin='round';g.lineCap='round';return [g,w,h]}
const clock=s=>s<90?Math.round(s)+' s':(s/60).toFixed(s<600?1:0)+' min',num=(v,u)=>(Math.abs(v)>=100||Number.isInteger(v)?v.toFixed(0):v.toFixed(Math.abs(v)<10?2:1).replace(/0$/,''))+u
export function lineChart(c,x,y,{unit='',min=0,max=1}={}){
 c.chart={x,y,unit,min,max};if(!c.hooked){c.hooked=true;c.addEventListener('pointermove',e=>{c.at=e.offsetX;const q=c.chart;lineChart(c,q.x,q.y,q)});c.addEventListener('pointerleave',()=>{c.at=null;const q=c.chart;lineChart(c,q.x,q.y,q)})}
 const [g,w,h]=prepare(c),L=34,R=8,T=8,B=16,top=Math.max(min+1e-6,Math.min(max,Math.max(...y,min)*1.1||max)),X=v=>L+(w-L-R)*v/Math.max(x.at(-1)??1,1e-6),Y=v=>T+(h-T-B)*(1-(Math.max(min,Math.min(top,v))-min)/(top-min))
 g.strokeStyle=grid;g.lineWidth=1;g.fillStyle=soft;g.textAlign='right';g.textBaseline='middle';for(const v of [min,(min+top)/2,top]){g.beginPath();g.moveTo(L,Math.round(Y(v))+.5);g.lineTo(w-R,Math.round(Y(v))+.5);g.stroke();g.fillText(num(+v.toPrecision(2),''),L-6,Y(v))}
 g.textBaseline='alphabetic';if(x.length>1){g.fillText(clock(x.at(-1)),w-R,h-2);g.textAlign='left';g.fillText('0',L,h-2);g.strokeStyle=mint;g.lineWidth=2;g.beginPath();x.forEach((v,i)=>i?g.lineTo(X(v),Y(y[i])):g.moveTo(X(v),Y(y[i])));g.stroke()}else{g.textAlign='center';g.fillText('No training yet',L+(w-L-R)/2,h/2)}
 if(c.at!=null&&x.length>1){let k=0;x.forEach((v,i)=>{if(Math.abs(X(v)-c.at)<Math.abs(X(x[k])-c.at))k=i});const px=X(x[k]),py=Y(y[k]);g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=1;g.beginPath();g.moveTo(px,T);g.lineTo(px,h-B);g.stroke();g.fillStyle='#10171b';g.beginPath();g.arc(px,py,6,0,7);g.fill();g.fillStyle=mint;g.beginPath();g.arc(px,py,4,0,7);g.fill();const t=num(y[k],unit)+' after '+clock(x[k]),tw=g.measureText(t).width+12,tx=Math.max(L,Math.min(w-R-tw,px-tw/2));g.fillStyle='rgba(8,13,16,.94)';g.fillRect(tx,0,tw,18);g.fillStyle=ink;g.textAlign='left';g.fillText(t,tx+6,13)}
}
// target (white) and robot (mint) over the last seconds
export function traceChart(c,rows,k,{min,max,unit}){
 const [g,w,h]=prepare(c),n=420,X=i=>w*(1-(rows.length-1-i)/n),Y=v=>3+(h-6)*(1-(v-min)/(max-min));g.strokeStyle=grid;g.lineWidth=1;const z=Math.round(Y(min<0?0:min))+.5;g.beginPath();g.moveTo(0,z);g.lineTo(w,z);g.stroke();if(!rows.length)return
 for(const [j,col,lw] of [[k+1,'rgba(255,255,255,.8)',1.5],[k,mint,2]]){g.strokeStyle=col;g.lineWidth=lw;g.beginPath();rows.forEach((r,i)=>i&&Math.abs(r[0]-rows[i-1][0])<1?g.lineTo(X(i),Y(r[j])):g.moveTo(X(i),Y(r[j])));g.stroke()}
 const r=rows.at(-1),o=c.parentElement.querySelector('output');if(o)o.textContent=r[k].toFixed(0)+unit+' of '+r[k+1].toFixed(0)+unit
}
