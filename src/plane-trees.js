// Tapered, asymmetric scaffolds above a pruned street trunk. Local +X
// points into the road. Each cultivar has a private deterministic stream.
import {random} from './sim.js'
const {cos,sin}=Math
export function streetPlane(kind,branch,spray){
 const r=random(97183+227*kind)
 const range=(a,b)=>a+(b-a)*r()
 const add=([x,y,z],a,length,rise)=>[x+cos(a)*length,y+rise,z+sin(a)*length]
 const bend=(p,q,t,a,spread,lift)=>add(p.map((v,i)=>v+(q[i]-v)*t),a,spread,lift)
 const trunk=[[0,-.013,0],[.001,.018,.001],[-.003,.064,.003],[.005,.148,-.004],[.012,.202,-.003],
  [.019,.239,range(-.013,.018)],[.035,.307,range(-.012,.039)],[.041,.36,range(-.03,.024)]]
 branch(trunk,[.033,.024,.021,.02,.0184,.0188,.016,.0115],12)
 // Shallow buttresses terminate below the tree grate.
 for(let i=0;i<5;i++){
  const a=i*1.257+range(-.23,.23)
  branch([trunk[2],add(trunk[1],a,.019,.004),add(trunk[0],a,range(.036,.054),.004)],[.008,.009,.006],5)
 }
 const lobes=[[.06,.54,.506],[-.74,.446,.559],[.85,.424,.561],[1.41,.349,.652],[-1.42,.325,.641],
  [2.28,.181,.71],[-2.34,.182,.75],[.43,.272,.84],[-.34,.243,.839],[1.86,.137,.902]]
 for(let i=0;i<lobes.length;i++){
  const [a,length,top]=lobes[i],A=a+range(-.178,.178)
  const root=trunk[[5,6,6,5,6,6,7,7,7,7][i]]
  const tip=add(root,A,length*range(.87,1.08),top+range(-.037,.024)-root[1])
  const s=i%2?-1:1,side=A+s*1.571
  const p=bend(root,tip,.171,side,.024,.055)
  const q=bend(root,tip,.362,side,range(-.015,.042),.044)
  const fork=bend(root,tip,.569,side,-.026,range(-.017,.038))
  const elbow=bend(root,tip,.802,side,.008,-.024)
  const R=i<3?.0114:i<7?.0076:.006
  branch([root,p,q,fork,elbow,tip],[R,R*.91,R*.82,R*.581,R*.348,.00131],7)
  const style=(kind+i)%4
  // Alternate upright regrowth and broad, spreading side arms.
  for(let j=0;j<5;j++){
   const h=[q,fork,elbow,tip,tip][j]
   const b=A+s*(j%2?-1:1)*range(.65,1.54)
   const L=range(.079,.176)*(i>=5?.74:1)
   const end=add(h,b,L,range(.046,.149)*(j===4?.57:1))
   const joint=bend(h,end,.4,b+1.57,range(-.032,.028),.012)
   const knee=bend(h,end,.73,b-1.57,.013,range(-.018,.016))
   const rad=(j===0?.0048:j===1?.0037:.0025)*(i>6?.79:1)
   branch([h,joint,knee,end],[rad,rad*.66,rad*.47,.00067],4)
   for(let k=0;k<4;k++){
    const base=[joint,knee,end,end][k]
    const axis=b+(k%2?1:-1)*range(.37,1.65)
    const shoot=add(base,axis,range(.034,.1),range(.019,.084))
    const split=bend(base,shoot,.57,axis+1.57,range(-.014,.016),.005)
    const nub=add(split,axis+range(.98,2.1),range(.029,.069),range(.008,.047))
    branch([base,split,shoot],[.00136,.00091,.00017],3)
    branch([split,nub],[.00061,.00013],3)
    if(k===1||k===3){
     const u=range(.072,.139)
     spray(base,axis,range(-.8,.78),u*1.49,u,(style+k)%4)
    }
   }
   if(j===0||j===2) spray(joint,A+.5*s,range(-.93,.75),.249,.186,style)
  }
 }
}


// The regular lighting bay falls halfway between the trees. Move the
// complete assembly in short blocks and at the limits of the sidewalk.
const both={'-104':-3.75,46:-3.75,166:7}
const west={'-194':-6.25,'-44':-7.5,'-14':8,286:-5.75}
const east={'-134':-7.5,106:8.5,136:-4.5,226:-5,256:8.25,286:-4.5}
export function lampStation(s,side){
 return s+((side<0?west:east)[s]??both[s]??7.5)
}
