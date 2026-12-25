// Engine of halls 2 and 3 (C++ compiled to WebAssembly) for one web worker, and the file format of its policies.
// Hall 2 and the integration hall (hall 3) use the same source; the engine of hall 3 also knows the charging station, so its policies have 32 more inputs.
const HIDDEN=10,SMALL=238;export const ACT=31,DT=.02,SERVICE=SMALL,FINISH=269      // SERVICE, FINISH: inputs that are 1 in the parts "plug in" and "finish", and in "finish" alone. They switch the new units of a network on
export let OBS=238,ALL=248,NS=20,INFO=24
// how a policy was learned (last number in the head of its file)
export const algorithms=['PPO','SPO','AWR','A2C','Distillation','Distillation + PPO']
export const weightNames=['pose','base','ori','feet','hands','chest','door','latch','grip','prog','rate','tau','limit','self','hard','slip','speed','fail','noise','push','muLo','muHi','dfLo','dfHi','horizon','leave','drive','chain','calm','fine','serve','finish','flapw','plugw']
export async function engine(module,parts){
 const memory=new WebAssembly.Memory({initial:64,maximum:32768}),x=(await WebAssembly.instantiate(module,{env:{memory}})).exports
 const put=b=>{const p=x.tg_alloc(b.byteLength);new Uint8Array(memory.buffer,p,b.byteLength).set(new Uint8Array(b));return p}
 const [obs,all,act,ns,,info]=[0,1,2,3,4,5].map(i=>x.tg_size(i));if(![238,270].includes(obs)||all!==obs+HIDDEN||act!==ACT)throw Error('The engine and the page have different versions.')
 OBS=obs;ALL=all;NS=ns;INFO=info
 // The memory can grow, so a view is made at each use.
 return {x,memory,f32:(p,n)=>new Float32Array(memory.buffer,p,n),f64:(p,n)=>new Float64Array(memory.buffer,p,n),model:put(parts.model),plans:put(parts.plans),drives:parts.drives?put(parts.drives):0,service:parts.service?.map(put),bytes:()=>x.tg_bytes(),
  // a network that grew with its tasks: borders of its columns and the inputs that switch them on
  columns(c){const m=x.tg_columns_most(),a=new Int32Array(memory.buffer,x.tg_columns(),1+2*(m+1)+m);a.fill(0);if(c){a[0]=c.gate.length;a.set(c.at1,1);a.set(c.at2,m+2);a.set(c.gate,2*m+3)}}}
}
const net=(i,a,b,o)=>a*(i+1)+b*(a+1)+o*(b+1)
export const paramCount=(h1,h2,c1,c2)=>net(OBS,h1,h2,ACT)+(c1?net(ALL,c1,c2,1):0)+ACT
// Policy file 'TGP2': observations, actions, h1, h2, parameters, task, iterations (int32), steps (float64), inputs of the critic, c1, c2, algorithm, then mean, scale, parameters.
// c1 = 0: only the policy, without the critic (small files of the library).
export function readPolicy(buf){
 const v=new DataView(buf);if(buf.byteLength<56||String.fromCharCode(...new Uint8Array(buf,0,4))!=='TGP2')throw Error('This is not a policy file of the car halls.')
 const [obs,act,h1,h2,n,task,iters]=[...Array(7)].map((_,i)=>v.getInt32(4+4*i,true)),steps=v.getFloat64(32,true),[nc,c1,c2,algorithm]=[0,1,2,3].map(i=>v.getInt32(40+4*i,true))
 if(obs!==OBS&&obs!==SMALL||act!==ACT||nc!==obs+HIDDEN)throw Error(obs>OBS&&act===ACT?'This policy also knows charging. It works in hall 3.':'This policy was made for another robot or another car.')
 const size=net(obs,h1,h2,ACT)+(c1?net(nc,c1,c2,1):0)+ACT
 if(!(h1>0&&h1<=512&&h2>0&&h2<=512&&c1>=0&&c1<=512&&c2>=0&&c2<=512)||n!==size||buf.byteLength<56+4*(2*nc+n))throw Error('This policy file is damaged.')
 const end=56+4*(2*nc+n),all=new Float32Array(buf.slice(56,end));for(const q of all)if(!Number.isFinite(q))throw Error('This policy file is damaged.')
 let cols=null;if(buf.byteLength>end){const c=new Int32Array(buf.slice(end)),k=c[1];if(String.fromCharCode(...new Uint8Array(buf,end,4))!=='COLS'||!(k>0&&k<=6)||c.length!==4+3*k)throw Error('This policy file is damaged.');cols={at1:[...c.slice(2,3+k)],at2:[...c.slice(3+k,4+2*k)],gate:[...c.slice(4+2*k)]};if(cols.at1[k]!==h1||cols.at2[k]!==h2||cols.gate.some(g=>g<0||g>=obs))throw Error('This policy file is damaged.')}
 return widen({h1,h2,c1,c2,task,iters,steps,algorithm,cols,mean:all.slice(0,nc),scale:all.slice(nc,2*nc),params:all.slice(2*nc)},obs)
}
// a policy of hall 2 in the integration hall: the new inputs get weight 0, so it does exactly what it did before
function widen(p,obs){
 if(obs===OBS)return p;const d=OBS-obs,nc=obs+HIDDEN,mean=new Float32Array(ALL),scale=new Float32Array(ALL).fill(1),out=new Float32Array(paramCount(p.h1,p.h2,p.c1,p.c2));let r=0,w=0
 for(let i=0;i<nc;i++){const j=i<obs?i:i+d;mean[j]=p.mean[i];scale[j]=p.scale[i]}
 for(let j=0;j<p.h1;j++,r+=obs,w+=OBS)out.set(p.params.subarray(r,r+obs),w);let n=net(obs,p.h1,p.h2,ACT)-p.h1*obs;out.set(p.params.subarray(r,r+n),w);r+=n;w+=n
 if(p.c1){for(let j=0;j<p.c1;j++,r+=nc,w+=ALL){out.set(p.params.subarray(r,r+obs),w);out.set(p.params.subarray(r+obs,r+nc),w+OBS)}n=net(nc,p.c1,p.c2,1)-p.c1*nc;out.set(p.params.subarray(r,r+n),w);r+=n;w+=n}
 out.set(p.params.subarray(r),w);return {...p,mean,scale,params:out}
}
// A new skill gets its own units ("column"): g1 and g2 more of them, switched on by one input. They may read the old units, no old unit reads them, and at the start their outputs are nearly 0.
export function growPolicy(p,g1,g2,gate){
 const {h1,h2}=p,H1=h1+g1,H2=h2+g2,o=new Float32Array(paramCount(H1,H2,p.c1,p.c2)),q=p.params,rnd=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(6.283185*Math.random());let r=0,w=0
 for(let j=0;j<H1;j++,w+=OBS)if(j<h1){o.set(q.subarray(r,r+OBS),w);r+=OBS}else for(let i=0;i<OBS;i++)o[w+i]=rnd()*1.2/Math.sqrt(OBS)
 o.set(q.subarray(r,r+h1),w);r+=h1;w+=H1
 for(let j=0;j<H2;j++,w+=H1)if(j<h2){o.set(q.subarray(r,r+h1),w);r+=h1}else for(let i=0;i<H1;i++)o[w+i]=rnd()*1.2/Math.sqrt(H1)
 o.set(q.subarray(r,r+h2),w);r+=h2;w+=H2
 for(let j=0;j<ACT;j++,w+=H2){o.set(q.subarray(r,r+h2),w);r+=h2;for(let i=h2;i<H2;i++)o[w+i]=rnd()*.01/Math.sqrt(H2)}
 o.set(q.subarray(r),w);const c=p.cols??{at1:[h1],at2:[h2],gate:[]};return {...p,h1:H1,h2:H2,params:o,cols:{at1:[...c.at1,H1],at2:[...c.at2,H2],gate:[...c.gate,gate]}}
}
export function writePolicy(p){
 const c=p.cols,k=c?.gate.length,end=56+4*(2*ALL+p.params.length),buf=new ArrayBuffer(end+(c?4*(4+3*k):0)),v=new DataView(buf);new Uint8Array(buf).set([84,71,80,50])
 ;[OBS,ACT,p.h1,p.h2,p.params.length,p.task??10,p.iters].forEach((q,i)=>v.setInt32(4+4*i,q,true));v.setFloat64(32,p.steps,true);[ALL,p.c1,p.c2,p.algorithm??0].forEach((q,i)=>v.setInt32(40+4*i,q,true))
 if(c){new Uint8Array(buf).set([67,79,76,83],end);new Int32Array(buf,end).set([k,...c.at1,...c.at2,...c.gate],1)}
 const a=new Float32Array(buf,56);a.set(p.mean);a.set(p.scale,ALL);a.set(p.params,2*ALL);return buf
}
// what the robots in the hall need: the policy and the size of its exploration, no critic
export const actor=p=>{const n=net(OBS,p.h1,p.h2,ACT),a=new Float32Array(n+ACT);a.set(p.params.subarray(0,n));a.set(p.params.subarray(p.params.length-ACT),n);return a}
export async function loadEngine(base='public/',hall=2){
 const get=async p=>{const r=await fetch(base+p);if(!r.ok)throw Error('Cannot load '+p);return r.arrayBuffer()}
 const relaxed=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]))
 const [w,model,plans,drives]=await Promise.all([get((hall===3?'charge':'rig')+'-engine'+(relaxed?'':'-base')+'.wasm'),get(hall===3?'charge-model.bin':'rig-model.bin'),get('rig-plans.bin'),get('gym-drives.bin')]),service=hall===3?await Promise.all([get('charge-plans-2.bin'),get('charge-plans-3.bin')]):null,module=await WebAssembly.compile(w),parts={model,plans,drives,service},e=await engine(module,parts)
 return {module,parts,relaxed,weights:e.f32(e.x.tg_standard(),weightNames.length).slice()}
}
// The parts of the task for the texts of the page: seconds of the plan, how each part is called on the way in and on the way out
export const LENGTH=18,stages=[[0,1.6,'Walk to the door','Turn away'],[1.6,3.3,'Grip the handle','Let go of the handle'],[3.3,5,'Pull the door open','Push the door shut'],[5,7.7,'Push it wide open','Take the door along'],[7.7,10,'Step into the gap','Step out of the gap'],[10,11.3,'Sit down','Stand up'],[11.3,13.6,'Lift the legs in','Lift the legs out'],[13.6,16.4,'Pull the door shut','Push the door open'],[16.4,18,'Hands on the wheel','Hands off the wheel']]
// The two parts of the service in the integration hall: end of each step as a share of its plan, and its name (times: gym/model/charge_plan.py)
const share=(length,l)=>l.map(([t,n])=>[Math.min(1,t/length),n])
export const SERVICE_LENGTH=[23.74,25.58],service=[share(23.74,[[5.54,'Walk to the flap'],[9.44,'Open the flap'],[14.37,'Take the plug'],[17.80,'Carry it to the car'],[19.65,'Push it in'],[24,'Watch the display']]),share(25.58,[[.80,'Wait until full'],[2.75,'Tap stop'],[8.13,'Pull the plug out'],[13.31,'Put the plug back'],[19.23,'Shut the flap'],[26,'Walk back']])]
// step of the service: part 2 or 3 of the mission
export const serviceOf=(dir,ph)=>{const l=service[dir-2];let k=0;while(k<l.length-1&&ph>l[k][0])k++;return k}
// what robot q (its numbers) does now, in words
export const doing=q=>q[13]>.5?'Fell down, tries again':Math.abs(q[6])<.5?'Drives':q[6]>1.5?service[q[6]-2][serviceOf(q[6],q[5])][1]:stages[stageOf(q[5])][q[6]>0?2:3]
// place in the whole mission of hall 3: 0 to 6 with parts of a step. In, drive, out, plug in, charge, finish
export const mission=['Get in','Drive','Get out','Plug in','Charge','Finish'],missionOf=q=>{const d=q[6],p=q[5],f=service[1][0][0];return d>2.5?p<f?4+Math.min(.99,q[35]):5+(p-f)/(1-f)*.99:d>1.5?3+p*.99:d>.5?p*.99:d<-.5?2+(1-p)*.99:1.5}
export const stageOf=ph=>{const t=ph*LENGTH;let k=0;while(k<stages.length-1&&t>stages[k][1])k++;return k}
