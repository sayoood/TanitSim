// A walk through the page of the camera converter for the film: a visible mouse pointer uses the real page, every step is photographed. Waiting for the graphics card is cut out.
//   node tools/convert-film-walk.mjs <work folder>      writes <work folder>/walk/*.jpg and walk.json {secs, frames:[{t,file}], says:[{t,d,s}]}
// Lists that the browser itself opens (choice of imager) cannot be photographed; the film shows the click and the new choice.
import {mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {lab} from './convert-lab.mjs'
const work=process.argv[2],dir=work+'/walk';rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true})
const FPS=15,l=await lab({page:'/camera.html',width:1707,height:960,scale:1.5}),p=l.page,frames=[],says=[];let t=0,n=0,at=[1000,560]
await p.waitForTimeout(800)
await p.evaluate(()=>{const d=document.createElement('div');d.id='hand_';d.style.cssText='position:fixed;left:0;top:0;z-index:99;pointer-events:none;width:0;height:0';d.innerHTML='<i style="position:absolute;left:-26px;top:-26px;width:52px;height:52px;border-radius:50%;border:4px solid #65f1d2;opacity:0;box-sizing:border-box"></i><svg style="position:absolute;left:-3px;top:-2px;filter:drop-shadow(0 2px 4px #000a)" width="30" height="38" viewBox="0 0 15 19"><path d="M1 1v14.2l3.7-3.4 2.4 5.8 2.7-1.1-2.4-5.7h5.1z" fill="#fff" stroke="#0a1014" stroke-width="1.1" stroke-linejoin="round"/></svg>';document.body.append(d);globalThis.hand_=(x,y,r)=>{d.style.transform=`translate(${x}px,${y}px)`;d.firstChild.style.opacity=r?1-r:0;d.firstChild.style.transform=`scale(${.4+.8*r})`}})
const shoot=async()=>{const file=`walk/${String(n++).padStart(4,'0')}.jpg`;await p.screenshot({path:work+'/'+file,type:'jpeg',quality:90});frames.push({t:+t.toFixed(3),file});t+=1/FPS}
const settle=()=>p.evaluate(()=>converterPage.set({})),ease=x=>x*x*(3-2*x),hand=(r=0)=>p.evaluate(([x,y,r])=>hand_(x,y,r),[...at,r])
const middle=async s=>{const b=await p.locator(s).boundingBox();return [b.x+b.width/2,b.y+b.height/2]}
const go=async(to,secs=.7,each)=>{const a=[...at],m=Math.round(secs*FPS);for(let i=1;i<=m;i++){const q=ease(i/m);at=[a[0]+(to[0]-a[0])*q,a[1]+(to[1]-a[1])*q];await p.mouse.move(...at);await each?.();await hand();await shoot()}}
const ring=async()=>{for(const r of [.15,.45,.75]){await hand(r);await shoot()}await hand()}
const hold=async secs=>{await shoot();t+=secs-1/FPS}
const say=(s,d)=>says.push({t:+t.toFixed(3),d,s})
const choose=async(sel,value)=>{await go(await middle(sel));await ring();await p.selectOption(sel,value);await settle();await p.waitForTimeout(250)}
const press=async sel=>{await go(await middle(sel));await ring();await p.locator(sel).click();await p.waitForTimeout(150);await settle();await p.waitForTimeout(250)}
await hand();say('Open a video. It stays on this computer',3);await hold(1);await go(await middle('#example2'));await ring();await p.click('#example2');await p.waitForFunction(()=>converterPage.study,null,{timeout:180000});await settle();await p.waitForTimeout(600)
say('Sharpening, sharpness and noise of the video are measured',3.2);await hold(1);await go(await middle('#mNoise'),.8);await hold(1.2)
say('Left the video, right the automotive camera',3.4);{const b=await p.locator('#bar').boundingBox(),s=await p.locator('#view').boundingBox(),y=s.y+s.height*.55,x=b.x+b.width/2;await go([x,y],.8);await ring();await p.mouse.down();await go([s.x+s.width*.2,y],1.2);await go([s.x+s.width*.75,y],1.5);await go([s.x+s.width*.45,y],.8);await p.mouse.up()}
say('Choose one of sixteen imagers',3);await choose('#tKey','imx728');await hold(1.8)
say('Choose the light: the exposure follows',3.4);await choose('#tScene','street');await hold(2)
say('Raw pixels, as the chip counts them',3.6);await press('[data-view=raw]');{const s=await p.locator('#view').boundingBox();await go([s.x+s.width*.62,s.y+s.height*.47],.6);for(let i=0;i<16;i++){await p.mouse.wheel(0,-120);await p.waitForTimeout(60);await hand();await shoot()}await hold(1.6);for(let i=0;i<22;i++)await p.mouse.wheel(0,120);await p.waitForTimeout(200)}
say('Weak spots: where the video is not good enough',3.8);await press('[data-view=weak]');await hold(1);await choose('#tScene','cloud');await hold(1.6)
say('Every picture gets an estimate of how true it is',3.4);{const b=await p.locator('#proof').boundingBox();await go([b.x+b.width*.12,b.y+b.height*.55],.7);await go([b.x+b.width*.88,b.y+b.height*.55],1.6);await hold(1)}
await p.click('[data-view=wipe]');await settle();say('Save the video, raw pictures or all settings',3);await go(await middle('#saveVideo'),.8);await hold(1.6)
writeFileSync(work+'/walk.json',JSON.stringify({secs:+t.toFixed(2),frames,says},null,1));console.log(frames.length,'pictures',t.toFixed(1),'s','errors',l.errors);await l.close()
