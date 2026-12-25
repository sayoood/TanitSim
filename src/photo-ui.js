// Photo panel: the view on screen as a photograph made by Nano Banana 3.
// Nothing is sent before the button is pressed. The result is marked as a
// generated picture and never enters recordings or labels.
const price={'1K':.034,'2K':.05,'4K':.113}
export function photoPanel({panel,add,select,on,toast,shot}){
 const st={size:'2K',busy:false},names=Object.keys(price)
 panel('Photo','<p>Turns the picture on screen into a photograph with the Google model Nano Banana 3. The picture is sent to Google when you press the button. Your key stays on this computer.</p>')
 select('Size',names.map(n=>n+' · about $'+price[n].toFixed(2)),names.indexOf(st.size),i=>{st.size=names[i]})
 add('<div class="split"><button class="primary" id="photoGo">Make photo</button><button id="photoLarge" disabled>Large</button><button id="photoSave" disabled>Save</button></div><p id="photoState"></p><div id="photoPair" style="position:relative;display:none;touch-action:none;cursor:ew-resize"><img id="photoB" style="width:100%;display:block" alt="Generated photograph"><img id="photoA" style="position:absolute;inset:0;width:100%;height:100%" alt="Rendered view"><div id="photoCut" style="position:absolute;top:0;bottom:0;width:2px;background:#fff"></div></div>')
 const $=id=>document.getElementById(id),cut=x=>{$('photoA').style.clipPath=`inset(0 ${100-100*x}% 0 0)`;$('photoCut').style.left=100*x+'%'}
 let url=null
 const slide=e=>{const r=$('photoPair').getBoundingClientRect();cut(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)))}
 $('photoPair').onpointerdown=e=>{$('photoPair').setPointerCapture(e.pointerId);slide(e)};$('photoPair').onpointermove=e=>{if(e.buttons)slide(e)}
 on('photoGo',async()=>{
  if(st.busy)return
  st.busy=true;$('photoGo').disabled=true;$('photoState').textContent='Working. This takes 15 to 60 seconds.'
  try{
   const frame=await shot(),r=await fetch('/photo-pass?size='+st.size,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:frame.blob})
   if(!r.ok)throw Error((await r.json().catch(()=>({}))).error??'Status '+r.status)
   const blob=await r.blob();if(!$('photoB'))return
   if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob)
   $('photoB').src=url;$('photoA').src=frame.url;$('photoPair').style.display='block';cut(.5);$('photoSave').disabled=$('photoLarge').disabled=false
   $('photoState').textContent='Left: rendered view. Right: generated photograph. Drag the line. Small things in the distance can differ from the simulation.'
  }catch(e){if($('photoState'))$('photoState').textContent=e.message;toast('Photo not made · '+e.message,5000)}
  finally{st.busy=false;if($('photoGo'))$('photoGo').disabled=false}
 })
 // The large view lies over the street. A click on it moves the line, Escape or
 // the button closes it.
 const small=$('photoPair').style.cssText,big=open=>{const p=$('photoPair');if(!p)return;p.style.cssText=open?'position:fixed;z-index:60;touch-action:none;cursor:ew-resize;left:50%;top:50%;transform:translate(-50%,-50%);width:min(96vw,calc(88vh*16/9));aspect-ratio:16/9;box-shadow:0 0 0 100vmax #000d':small.replace('none','block');p.dataset.big=open?'1':'';(open?document.body:$('photoState').parentNode).append(p)}
 const keys=e=>{if(e.key==='Escape')big(false)};addEventListener('keydown',keys);addEventListener('pointerdown',e=>{const p=$('photoPair');if(p?.dataset.big&&!p.contains(e.target)){e.stopPropagation();e.preventDefault();big(false)}},true)
 on('photoLarge',()=>big(true));$('photoPair').ondblclick=()=>big(!$('photoPair').dataset.big)
 on('photoSave',()=>{const a=document.createElement('a');a.href=url;a.download='taniworld-photo-generated.jpg';a.click()})
}
