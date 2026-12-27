// Camera converter, colour: from the red, green and blue of a finished video to the electrons behind the colour filters of another chip, and back to a picture.
// A chip counts photons behind filters. Which electrons a surface gives depends on its whole spectrum, a video only has three numbers. So the way is the best linear guess over many surfaces and lights,
// and its error is reported (Luther condition: it would be zero only if the filters were a mixture of those of the eye).
const {exp,max,min,sqrt,cos,hypot,PI}=Math
export const L0=380,L1=1000,DL=5,WAVES=Array.from({length:(L1-L0)/DL+1},(_,i)=>L0+i*DL)
const bell=(x,m,a,b)=>exp(-.5*((x-m)/(x<m?a:b))**2)
// colour matching of the eye, CIE 1931: fits of Wyman, Sloan and Shirley (Journal of Computer Graphics Techniques 2013), multi-lobe version
export const eye=[l=>1.056*bell(l,599.8,37.9,31)+.362*bell(l,442,16,26.7)-.065*bell(l,501.1,20.4,26.2),l=>.821*bell(l,568.8,46.9,40.5)+.286*bell(l,530.9,16.3,31.1),l=>1.217*bell(l,437,11.8,36)+.681*bell(l,459,26,13.8)]
export const XYZ2RGB=[[3.2404542,-1.5371385,-.4985314],[-.969266,1.8760108,.041556],[.0556434,-.2040259,1.0572252]]
export const RGB2XYZ=[[.4124564,.3575761,.1804375],[.2126729,.7151522,.072175],[.0193339,.119192,.9503041]]
export const mul=(A,v)=>A.map(r=>r.reduce((s,a,i)=>s+a*v[i],0))
export const matmul=(A,B)=>A.map(r=>B[0].map((_,j)=>r.reduce((s,a,k)=>s+a*B[k][j],0)))
export const transpose=A=>A[0].map((_,j)=>A.map(r=>r[j]))
// solves A X = B for square A (small, with pivot)
export function solve(A,B){const n=A.length,M=A.map((r,i)=>[...r,...B[i]]);for(let i=0;i<n;i++){let p=i;for(let k=i+1;k<n;k++)if(Math.abs(M[k][i])>Math.abs(M[p][i]))p=k;[M[i],M[p]]=[M[p],M[i]];const d=M[i][i]||1e-30;for(let j=i;j<M[i].length;j++)M[i][j]/=d;for(let k=0;k<n;k++)if(k!==i){const f=M[k][i];if(f)for(let j=i;j<M[i].length;j++)M[k][j]-=f*M[i][j]}}return M.map(r=>r.slice(n))}
export const invert=A=>solve(A,A.map((_,i)=>A.map((_,j)=>i===j?1:0)))

// lights: power per wavelength. Daylight as a black body of 6500 K whose ultraviolet and infrared ends are weakened by air and water; street lamp and headlight as white LEDs (blue peak and phosphor); halogen 3200 K
const planck=T=>l=>{const x=l*1e-9;return 3.7418e-16/(x**5*(exp(.014388/(x*T))-1))}
const scaled=f=>{const k=1/f(560);return l=>f(l)*k}
export const LIGHTS={
 day:{name:'Daylight',spd:(p=>l=>p(l)*(1-.12*bell(l,760,4,4)-.25*bell(l,940,22,22))*(l<420?.72+.28*(l-380)/40:1))(scaled(planck(6300)))},
 shade:{name:'Open shade',spd:scaled(planck(8500))},
 low:{name:'Low sun',spd:scaled(planck(4300))},
 led:{name:'LED street light',spd:l=>.62*bell(l,452,10,11)+bell(l,575,48,62)},
 halogen:{name:'Halogen',spd:scaled(planck(3200))}
}
// Filters: share of the photons that become electrons (quantum efficiency with filter). Shapes are bells after published curves of automotive chips; estimates, see docs/notes-convert/imagers.md. cut: does a filter in the lens stop infrared?
const QE=(m,a,b,p,leak=.02)=>l=>(p*bell(l,m,a,b)+leak*p)*Math.min(1,max(0,(1050-l)/250))
const silicon=l=>.86*bell(l,560,150,230)
export const FILTERS={R:QE(608,24,60,.62,.03),G:QE(532,34,38,.7,.05),B:QE(462,34,32,.62,.04),C:l=>.95*silicon(l),Y:l=>.9*silicon(l)/(1+exp(-(l-505)/11)),Cy:l=>.85*silicon(l)*(1/(1+exp((l-585)/13))+.04),I:l=>.3*bell(l,850,60,90)}
const irCut=l=>1/(1+exp((l-660)/9))
// 2 x 2 patterns: names of the filters, row by row
export const PATTERNS={
 RGGB:{name:'RGGB',cells:['R','G','G','B'],note:'Usual colour chip.'},
 RCCB:{name:'RCCB',cells:['R','C','C','B'],note:'Clear instead of green: about twice the light, less exact colours.'},
 RCCG:{name:'RCCG',cells:['R','C','C','G'],note:'Clear pixels, red and green: for signs, lamps and lines. Blue is guessed.'},
 RYYCy:{name:'RYYCy',cells:['R','Y','Y','Cy'],note:'Yellow and cyan: more light than RGGB, colours close to it.'},
 RCCC:{name:'RCCC',cells:['R','C','C','C'],note:'Nearly a grey picture; red tells tail lamps from headlights.'},
 MONO:{name:'Mono',cells:['C','C','C','C'],note:'Grey picture.'}
}
export const channels=pattern=>[...new Set(PATTERNS[pattern].cells)]
// how many electrons a full white gives per lux, second and square micrometre, behind each filter of a pattern
const H=6.62607e-34,CL=2.99792e8
export function perLux(filter,light='day',cut=true){const E=LIGHTS[light].spd;let lum=0,n=0;for(const l of WAVES){const e=E(l);lum+=683*e*eye[1](l);n+=e*l*1e-9/(H*CL)*FILTERS[filter](l)*(cut?irCut(l):1)}return n/lum*1e-12}

// Surfaces for the fit: smooth spectra as nature has them. 24 named ones of the road (shape only, estimates) and many random mixtures of slow waves
const sig=(l,m,w)=>1/(1+exp(-(l-m)/w))
const leaf=(k,ir=.45)=>l=>.04+k*bell(l,552,24,30)+ir*sig(l,712,12)
export const SURFACES={
 asphalt:l=>.08+.03*(l-380)/400,'asphalt, new':()=>.045,concrete:l=>.28+.09*sig(l,520,60),'road paint':l=>.82*sig(l,410,10),'yellow paint':l=>.06+.68*sig(l,515,12),snow:l=>.93-.02*sig(l,640,40),
 grass:leaf(.09),leaf:leaf(.13),'dry grass':l=>.12+.3*sig(l,570,50),soil:l=>.07+.2*sig(l,610,60),brick:l=>.08+.34*sig(l,595,25),plaster:l=>.55+.14*sig(l,500,45),
 'skin, light':l=>.28+.36*sig(l,585,18)-.05*bell(l,545,12,12),'skin, dark':l=>.06+.17*sig(l,615,35),'red sign':l=>.04+.6*sig(l,608,9),'blue sign':l=>.04+.34*bell(l,450,34,30),'green sign':l=>.03+.3*bell(l,512,28,26),'orange cone':l=>.05+.72*sig(l,578,10),
 'red car':l=>.03+.44*sig(l,612,11),'blue car':l=>.03+.22*bell(l,462,34,34)+.1*sig(l,700,15),'grey car':()=>.18,'white car':l=>.8*sig(l,405,9),'black tyre':()=>.035,sky:l=>.75*(480/l)**2.2
}
export function randomSurfaces(n=240,seed=7){
 let s=seed;const r=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};return Array.from({length:n},()=>{const a=Array.from({length:6},()=>(r()-.5)*1.9),p=r()*2*PI,base=.1+.75*r();return l=>{const x=(l-380)/320*PI;let v=0;a.forEach((c,k)=>v+=c*cos(k*.75*x+p*k)/(1+.55*k));return base/(1+exp(-1.5*v))}})
}
export const lightOf=(surface,light)=>eye.map(f=>{let s=0,w=0;const E=LIGHTS[light].spd;for(const l of WAVES){s+=E(l)*surface(l)*f(l);w+=E(l)*eye[1](l)}return s/w})
export const signalOf=(surface,light,names,cut=true)=>names.map(k=>{let s=0,w=0;const E=LIGHTS[light].spd,F=FILTERS[k];for(const l of WAVES){const q=E(l)*l*F(l)*(cut?irCut(l):1);s+=q*surface(l);w+=q}return s/w})
// The colours of a video are balanced: white is 1, 1, 1 under every light (von Kries on the numbers of the eye)
const D65=[.95047,1,1.08883]
export const videoOf=(surface,light)=>{const w=lightOf(()=>1,light),v=lightOf(surface,light);return mul(XYZ2RGB,v.map((x,i)=>x/w[i]*D65[i]))}

const cache=new Map()
// best linear way between the video (linear red, green, blue, white = 1) and the filters (white = 1), over all surfaces, white kept exactly. Returns both directions and what is lost
export function colourWay(pattern='RGGB',light='day'){
 const key=pattern+light;if(cache.has(key))return cache.get(key)
 const names=channels(pattern),list=[...Object.values(SURFACES),...randomSurfaces()],rgb=list.map(s=>videoOf(s,light)),sig_=list.map(s=>signalOf(s,light,names))
 const to=fit(rgb,sig_),back=fit(sig_,rgb),errors=list.map((s,i)=>deltaE(rgb[i],mul(back,sig_[i]))),known=Object.keys(SURFACES).map((name,i)=>({name,rgb:rgb[i],raw:sig_[i],error:errors[i]}))
 // guess: error of the converter itself, on the 24 named surfaces: filters guessed from the video against filters that see the surface
 const guess=known.reduce((a,k)=>a+deltaE(mul(back,k.raw),mul(back,mul(to,k.rgb.map(x=>max(0,x))))),0)/known.length
 const out={names,to,back,known,guess,mean:errors.reduce((a,b)=>a+b)/errors.length,worst:max(...errors.slice(0,known.length)),per:Object.fromEntries(names.map(n=>[n,perLux(n,light)]))};cache.set(key,out);return out
}
// least squares Y = M X with the side condition that all ones become all ones; a small ridge keeps patterns with fewer than three different filters stable
export function fit(X,Y){
 const n=X[0].length,m=Y[0].length,A=Array.from({length:n+1},()=>Array(n+1).fill(0)),B=Array.from({length:n+1},()=>Array(m).fill(0));
 X.forEach((x,k)=>{for(let i=0;i<n;i++){for(let j=0;j<n;j++)A[i][j]+=x[i]*x[j];for(let j=0;j<m;j++)B[i][j]+=x[i]*Y[k][j]}});for(let i=0;i<n;i++){A[i][i]+=1e-4*X.length;A[i][n]=A[n][i]=1}for(let j=0;j<m;j++)B[n][j]=1;return transpose(solve(A,B).slice(0,n))
}

// ---------------------------------------------------------------- colour difference, CIE DE2000. Input: linear red, green, blue
const lab=rgb=>{const [X,Y,Z]=mul(RGB2XYZ,rgb).map((v,i)=>max(0,v)/D65[i]),f=t=>t>216/24389?Math.cbrt(t):(24389/27*t+16)/116;return [116*f(Y)-16,500*(f(X)-f(Y)),200*(f(Y)-f(Z))]}
export const toLab=lab
export function deltaE2000([L1_,a1,b1],[L2_,a2,b2]){
 const R=PI/180,C1=hypot(a1,b1),C2=hypot(a2,b2),Cm=(C1+C2)/2,G=.5*(1-sqrt(Cm**7/(Cm**7+25**7))),A1=a1*(1+G),A2=a2*(1+G),c1=hypot(A1,b1),c2=hypot(A2,b2),h=(b,a)=>{if(!a&&!b)return 0;const t=Math.atan2(b,a)/R;return t<0?t+360:t},h1=h(b1,A1),h2=h(b2,A2)
 let dh=0;if(c1*c2){dh=h2-h1;if(dh>180)dh-=360;else if(dh<-180)dh+=360}const dL=L2_-L1_,dC=c2-c1,dH=2*sqrt(c1*c2)*Math.sin(dh/2*R),Lm=(L1_+L2_)/2,cm=(c1+c2)/2;let hm=h1+h2;if(c1*c2){if(Math.abs(h1-h2)>180)hm+=hm<360?360:-360;hm/=2}
 const T=1-.17*cos((hm-30)*R)+.24*cos(2*hm*R)+.32*cos((3*hm+6)*R)-.2*cos((4*hm-63)*R),SL=1+.015*(Lm-50)**2/sqrt(20+(Lm-50)**2),SC=1+.045*cm,SH=1+.015*cm*T,RT=-2*sqrt(cm**7/(cm**7+25**7))*Math.sin(60*exp(-(((hm-275)/25)**2))*R);return sqrt((dL/SL)**2+(dC/SC)**2+(dH/SH)**2+RT*dC/SC*dH/SH)
}
export const deltaE=(a,b)=>deltaE2000(lab(a.map(v=>min(1.5,max(0,v)))),lab(b.map(v=>min(1.5,max(0,v)))))
