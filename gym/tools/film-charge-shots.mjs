// Shots of the film of hall 3, the integration hall. Times in seconds, positions in metres, text positions in a picture of 2560 x 1440.
// set: [robot, part (1 in, 0 drive, -1 out, 2 plug in, 3 finish), plan, second of the plan]. Everything is computed by the same physics as in the training.
const R=20
// point of the car model (forward, left, up) seen from place p: where the camera looks at
const at=`const p=hall.layout.st[${R}],look=(f,l,h,dist,az,el,fov)=>({x:p.x-l,y:h,z:p.z-f,dist,az,el,fov});`
const cam=body=>`(t,T,{ease,mix,hall})=>{${at}${body}}`
const bar=`(t,T,{journey,ease,g})=>{g.globalAlpha=ease((T-.4)/.6);journey(${R},150,70,2260)}`
export const shots=[
 {id:'a-open',secs:12,robots:96,place:'mixed',warm:7,sound:[.85],fadeIn:.7,
  cam:(t,T,{ease,mix,hall})=>{const L=hall.layout,e=ease(t*.98);return {x:mix(3.0,0,e),y:mix(1.0,.7,e),z:mix(L.zMax-6,L.zMax-19,e),dist:mix(6.0,21,e),az:mix(-.95,-.34,e),el:mix(.15,.23,e),fov:mix(48,46,e)}},
  over:(t,T,{ease,text,mint,g,W,H})=>{const a=ease((T-1.2)/.8)*ease((10.6-T)/.8);g.save();g.globalAlpha=a;const q=g.createLinearGradient(0,0,W*.76,0);q.addColorStop(0,'rgba(4,8,10,.88)');q.addColorStop(1,'rgba(4,8,10,0)');g.fillStyle=q;g.fillRect(0,0,W,H);text('TANITRLGYM, HALL 3',170,590,30,{c:mint,w:650,spacing:5});text('Integration hall',164,730,140,{w:640,spacing:-3});text('One robot, one policy, one mission: get in, drive, get out,',170,810,42,{c:'#c3d0d4'});text('charge the car, and put everything back.',170,866,42,{c:'#c3d0d4'});g.restore()}},
 {id:'b-place',secs:19,robots:48,set:[[R,2,0,0]],pace:.25,warm:.1,sound:[.55],chapter:'Training place',title:'A car, a charging station, and physics for both',note:'Door, flap, plug and cable are moved by forces only. Nothing is glued to a hand',
  cam:cam(`const K=[[0,.55,.7,.75,3.9,-1.05,.20,42],[6,.85,.95,.92,2.3,-.75,.16,42],[12,.80,.62,.80,1.75,-1.35,.20,42],[19,.60,.60,.75,3.1,-1.45,.24,42]];let i=0;while(i<K.length-2&&T>K[i+1][0])i++;const a=K[i],b=K[i+1],e=ease((T-a[0])/(b[0]-a[0])),v=k=>mix(a[k],b[k],e);return look(v(1),v(2),v(3),v(4),v(5),v(6),v(7))`),
  over:`(t,T,{callout,ease,g})=>{const a=(f,b)=>ease((T-f)/.6)*ease((b-T)/.5);callout(${R},[1.056,1.012,.834],[640,330],'Plug','CCS shape, held by contact and friction',a(1.4,8.6));callout(${R},[1.072,.718,1.262],[1750,210],'Cable lift','Carries most of the cable',a(2.6,8.6));callout(${R},[1.15,1.10,1.10],[600,640],'Live display','Charge, state, stop button',a(4.2,8.6));callout(${R},[.81,.468,.705],[1700,330],'Charging flap','Springs open when it is pressed',a(11,17.6))}`},
 {id:'c-in',secs:13,robots:48,set:[[R,1,0,0]],warm:.04,pace:1.5,sound:[.72],chapter:'The mission, step 1',title:'Get in and close the door',note:'1.5 times as fast as real time',
  cam:cam(`const e=ease(t);return look(.25,.45,.78,mix(3.9,3.3,e),mix(-1.05,-1.45,e),mix(.20,.26,e),44)`),over:bar},
 {id:'d-drive',secs:8,robots:48,set:[[R,1,0,16.2]],warm:4.5,sound:[.72],chapter:'Step 2',title:'Drive',note:'The film on the screen and the drive come from TaniWorld',
  cam:cam(`const e=ease(t);return look(mix(.35,.40,e),.30,1.0,mix(1.14,1.08,e),mix(.75,.70,e),mix(.16,.15,e),60)`),over:bar},
 {id:'e-out',secs:13,robots:48,set:[[R,-1,2,18]],warm:.04,pace:1.5,sound:[.72],chapter:'Step 3',title:'Get out and close the door',note:'1.5 times as fast as real time',
  cam:cam(`const e=ease(t);return look(.25,.55,.78,mix(3.3,3.9,e),mix(-1.55,-1.15,e),mix(.26,.20,e),44)`),over:bar},
 {id:'f-flap',secs:9,robots:48,set:[[R,2,0,4.4]],warm:.04,sound:[.68],chapter:'Step 4',title:'Open the charging flap',note:'A push with the right hand, the flap springs out, the hand swings it open',
  cam:cam(`const e=ease(t);return look(.78,.52,.76,mix(1.45,1.20,e),mix(-2.98,-2.80,e),mix(.62,.55,e),46)`),over:bar},
 {id:'g-take',secs:8,robots:48,set:[[R,2,0,9.6]],warm:.8,sound:[.68],chapter:'Step 4',title:'Take the plug',note:'It has to be pulled out of its holder',watch:[R],
  cam:cam(`const e=ease(t);return look(.98,.92,.88,mix(1.9,1.55,e),mix(-.95,-.62,e),mix(.30,.40,e),44)`),over:bar},
 {id:'h-plug',secs:12,robots:48,set:[[R,2,0,14.6]],warm:.04,watch:[R],sound:[.7],chapter:'Step 4',title:'Line it up and push it in',note:'The opening forgives 5 mm and 9 degrees. The robot waits in front of it until the plug is in line',
  cam:cam(`const e=ease(t);return look(.80,.56,.76,mix(1.55,1.05,e),mix(-2.95,-2.72,e),mix(.66,.55,e),46)`),
  over:`(t,T,{journey,trace,ease,g})=>{g.globalAlpha=ease((T-.4)/.6);journey(${R},150,70,2260);trace(${R},37,1880,260,520,150,{title:'Hand on the plug',unit:' N',max:120})}`},
 {id:'i-charge',secs:9,robots:48,set:[[R,2,0,19.4]],warm:.04,pace:1.15,sound:[.62],chapter:'Step 5',title:'Watch the battery',note:'Time-lapse: 10 % per second. A real fast charge takes about half an hour',
  cam:cam(`const e=ease(t);return look(1.12,1.04,1.10,mix(1.5,.95,e),mix(-.62,-.42,e),mix(.14,.10,e),40)`),over:bar},
 {id:'j-finish',secs:23,robots:48,set:[[R,3,0,.6]],warm:.04,pace:1.2,watch:[R],sound:[.72],chapter:'Step 6',title:'Stop, unplug, put the plug back, shut the flap',note:'1.2 times as fast as real time',
  cam:cam(`const e=ease(t);return look(.90,.80,.84,mix(2.3,2.7,e),mix(-1.05,-1.55,e),mix(.22,.26,e),44)`),over:bar},
 {id:'k-one',secs:31,robots:48,set:[[20,1,0,0],[21,1,3,0],[28,1,5,0],[29,1,7,0]],warm:.04,pace:4,watch:[20,21,28,29],sound:[.95],
  panels:(t,T,{hall})=>[20,21,28,29].map((r,i)=>{const p=hall.layout.st[r];return {at:[(i%2)*1280+(i%2?6:0),(i>1?726:0),1274,714],view:{x:p.x-.62,y:.80,z:p.z-.50,dist:3.9,az:-1.22,el:.27,fov:44}}}),
  over:(t,T,{text,box,journey,word,info,ease,g,mint})=>{g.globalAlpha=ease((T-.3)/.5);[20,21,28,29].forEach((r,i)=>{const x=(i%2)*1286,y=i>1?726:0,q=info(r);box(x+30,y+568,1214,120,16,'rgba(5,10,13,.80)');text(word(r),x+56,y+616,36,{w:640});text(Math.floor(q[35]*100+.5)+' %',x+1220,y+616,36,{align:'right',w:640,c:mint});journey(r,x+56,y+640,1176,{names:false})});box(845,662,870,116,58,'rgba(5,10,13,.92)');text('Whole mission without a cut, 4 times as fast',1280,734,38,{align:'center',w:620})}},
 {id:'l-grow',secs:17,robots:48,sound:[.62],
  cam:(t,T,{mix,hall})=>({x:0,y:.6,z:0,dist:15,az:mix(-.5,-.3,t),el:.3,fov:44}),
  over:(t,T,{g,W,H,text,box,ease,mint,hall,u})=>{g.fillStyle='rgba(5,10,13,.90)';g.fillRect(0,0,W,H);const a=k=>ease((T-k)/.7);text('HOW IT LEARNS MORE',200,170,28,{c:mint,w:650,spacing:4});text('New skills get new nodes',196,265,80,{w:600,spacing:-1.4});const c=hall.displays.panels.policy.c;g.save();g.globalAlpha=a(.6);g.drawImage(c,190*u,330*u,1500*u,937*u);g.restore()
   ;[['1','The old network is frozen.','Not one number in it changes.'],['2','A new skill gets its own nodes.','They read what the old ones know.'],['3','No old node reads a new one.','So old skills stay the same, digit for digit.'],['4','An input switches the new nodes on.','Only when this skill is needed.']].forEach(([n,h,s],i)=>{g.save();g.globalAlpha=a(1.4+i*2.6);const y=400+i*215;text(n,1770,y+34,86,{w:640,c:mint});text(h,1850,y,37,{w:620});text(s,1850,y+50,31,{c:'#c3d0d4'});g.restore()})}},
 {id:'m-forget',secs:18,robots:48,sound:[.62],
  cam:(t,T,{mix,hall})=>({x:0,y:.6,z:0,dist:15,az:mix(-.3,-.1,t),el:.34,fov:44}),
  over:(t,T,{g,W,H,text,box,ease,mint,charge})=>{const S=charge.skills;g.fillStyle='rgba(5,10,13,.91)';g.fillRect(0,0,W,H);text('DOES IT FORGET?',200,150,28,{c:mint,w:650,spacing:4});text('Every skill, tested after every lesson',196,240,74,{w:600,spacing:-1.2});if(!S)return;const X=720,D=330;S.names.forEach((n,j)=>text(n,X+D*(j+.5)-8,350,34,{align:'center',w:600,c:'#c3d0d4'}));const p=v=>v.toFixed(v>99.95||v<.05?0:1)+' %'
   ;S.stages.forEach((s,i)=>{g.save();g.globalAlpha=ease((T-.8-i*1.6)/.7);const y=390+i*142;text(s.name,200,y+62,42,{w:620});text(s.note,200,y+104,28,{c:'#93a1a9'});s.values.forEach((v,j)=>{box(X+D*j,y,D-16,122,16,v==null?'rgba(255,255,255,.03)':s.fresh===j?'rgba(101,241,210,.34)':'rgba(101,241,210,.13)');text(v==null?'not yet':p(v),X+D*(j+.5)-8,y+78,v==null?30:50,{align:'center',w:v==null?500:640,c:v==null?'#61727a':'#fff'})});g.restore()})
   ;g.save();g.globalAlpha=ease((T-7)/.8);const y=880;text('The lesson "plug in", learned in three ways',200,y,44,{w:620});[['old skills now',1370],['the weakest of them',1800],['new skill, 60 M steps',2350]].forEach(([n,x])=>text(n,x,y,30,{align:'right',c:'#93a1a9'}));S.ways.forEach((w,i)=>{const q=y+84+i*92;text(w.name,200,q,40,{w:i?500:620,c:i?'#c3d0d4':'#fff'});[[w.old,1370],[w.worst,1800],[w.fresh,2350]].forEach(([v,x])=>text(v==null?'–':p(v),x,q,50,{align:'right',w:640,c:v==null?'#61727a':x<2300&&v<80?'#ff9d92':i?'#fff':mint}))});text('Short practice on purpose, mean of three runs. With more practice the first way reaches 97.9 %.',200,y+84+3*92+4,32,{c:'#93a1a9'});g.restore()}},
]
