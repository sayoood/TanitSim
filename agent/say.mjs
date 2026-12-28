// The answers of the tools are short plain lines: a model reads them faster and cheaper than JSON.
export const pct=x=>x==null?'–':(100*x).toFixed(1)+' %'
export const signed=(x,d=1)=>(x>=0?'+':'')+x.toFixed(d)
export const num=x=>typeof x==='number'?+x.toFixed(3):x
export const tokens=s=>Math.ceil(String(s).length/4)
export const LIMIT=6000
/** Never more than the limit: the end is cut at a line and the reader is told how to get the rest. */
export function fit(text,limit=LIMIT,more='Ask for less: fewer fields, a part or a smaller limit.'){
 if(tokens(text)<=limit)return text
 const cut=text.slice(0,limit*4-160),n=cut.lastIndexOf('\n');return cut.slice(0,n>0?n:cut.length)+'\n… cut here, '+(tokens(text)-limit)+' tokens more. '+more
}
export const join=(...parts)=>parts.flat(9).filter(x=>x!==null&&x!==undefined&&x!==false&&x!=='').join('\n')
export const rowText=(name,r)=>r.error?name+' → error: '+r.error:name+' → '+(r.hit!==null&&r.hit!==undefined?'hit '+(r.with??'')+' at '+r.hit+' km/h, t='+r.t+' s':r.alarm?'false alarm: braked with '+r.brake+' m/s2 for nobody':r.points<1?'criteria not met':'ok, closest '+(r.gap??'–')+' m')
