"""Proofs for the camera converter, step 2: measures the pictures of convert-proof.mjs with own code (numpy) and compares with the limits that were fixed before the first measurement.
   python tools/convert-proof.py <folder> [part,part,...]      writes <folder>/result.json"""
import glob,importlib.util,json,os,sys
import numpy as np
here=os.path.dirname(os.path.abspath(__file__));spec=importlib.util.spec_from_file_location('m',here+'/convert-measure.py');M=importlib.util.module_from_spec(spec);spec.loader.exec_module(M)
os.chdir(sys.argv[1]);info={}
for f in sorted(glob.glob('info-*.json'),key=os.path.getmtime):info.update(json.load(open(f)))
parts=sys.argv[2].split(',') if len(sys.argv)>2 else list(info)
out=json.load(open('result.json')) if os.path.exists('result.json') else {}
rng=np.random.default_rng(20261226);pic=lambda n,W,H:np.fromfile(n+'.f32','f4').reshape(H,W)
def say(*a):print(*a,flush=True)

def chip(e,caps,prnu,n):
    """own electron by electron simulation: exposures, full pixels, noise of reading, change from one exposure to the next"""
    m=np.maximum(0,e*(1+prnu*rng.standard_normal(n)));r=np.zeros(n);left=np.ones(n)
    for i,c in enumerate(caps):
        x=np.minimum(rng.poisson(m*c['share'])+c['read']*rng.standard_normal(n),c['well']);use=np.ones(n) if i==len(caps)-1 else 1-np.clip((x/c['well']-.75)/.17,0,1);r+=left*use*x/c['share'];left*=1-use
    return r

def emva():
    """EMVA 1288 R4: photon transfer (gain, noise in the dark), full pixel, largest signal to noise ratio, range"""
    res={}
    for k,q in info['emva'].items():
        W,H=q['W'],q['H'];n=50;d={}
        for r in ('low','dim','all'):
            a,b=[pic(f'emva-{k}-{r}-{f}',W,H).astype('f8') for f in(1,2)];e=np.array(q[r]);mean=[];var=[]
            for i in range(n):
                x0,x1=int((i+.25)*W/n),int((i+.75)*W/n);A,B=a[20:-20,x0:x1],b[20:-20,x0:x1];mean.append((A.mean()+B.mean())/2);var.append(((A-B)**2).mean()/2-((A.mean()-B.mean())**2)/2)
            d[r]=(e,np.array(mean),np.array(var))
        e,m,v=d['low'];ok=(m<=.7*q['well']*.75/.7*.95)&(e<=.7*q['well']);K,c=np.polyfit(m[ok],v[ok],1);dark=np.sqrt(max(0,v[0]));lin=np.mean(np.abs(m[ok][3:]/e[ok][3:]-1))
        e,m,v=d['dim'];snr=m/np.sqrt(v);i=int(np.argmax(snr>1));t=np.interp(1,snr[i-1:i+1],e[i-1:i+1])
        e,m,v=d['all'];top=m.max();ok=m<.9*top;snr=m[ok]/np.sqrt(v[ok])
        # the noise at the threshold is measured with noise itself: the formula of EMVA with the measured dark noise is steadier
        thr=np.sqrt(dark**2+.25)+.5;res[k]=dict(gain=K,dark=dark,want_dark=q['read'],well=q['well'],peak_snr=20*np.log10(snr.max()),range=20*np.log10(top/thr),want_range=q['db'],linearity=lin,threshold=thr,threshold_direct=float(t))
        say(f"  {k}: gain {K:.4f} (1), dark noise {dark:.3f} e- ({q['read']}), range {res[k]['range']:.1f} dB ({q['db']}), largest SNR {res[k]['peak_snr']:.1f} dB, linearity error {100*lin:.2f} %, SNR=1 at {t:.2f} e- (formula {thr:.2f})")
    return res

def radial(p,n):
    """mean power on rings, up to the limit of Nyquist"""
    f=np.fft.fftfreq(p.shape[0]);r=np.hypot(*np.meshgrid(f,f));b=np.minimum((r*2*n).astype(int),n);return (np.bincount(b.ravel(),p.ravel(),n+1)/np.bincount(b.ravel(),minlength=n+1))[:n]
def nps(im,B=64):
    H,W=im.shape;acc=0;k=0;w=np.outer(np.hanning(B),np.hanning(B));w/=np.sqrt((w**2).mean());y,x=np.mgrid[0:B,0:B];y=y/B-.5;x=x/B-.5
    for j in range(0,H-B+1,B//2):
        for i in range(0,W-B+1,B//2):
            q=im[j:j+B,i:i+B];q=q-q.mean();q=q-12*(q*x).mean()*x-12*(q*y).mean()*y;acc=acc+np.abs(np.fft.fft2(q*w))**2/B/B;k+=1
    return acc/k
def noise():
    res={}
    for n,q in info['noise'].items():
        W,H=q['W'],q['H'];im=pic('noise-'+n,W,H);have=pic(f'noise-{n}-have',W,H);none=pic(f'noise-{n}-none',W,H);top=pic(f'noise-{n}-top',W,H);lv=q['levels'];src=np.array(q['from']);rows=[];cells=q['cells'];white=q['white']
        for i,L in enumerate(lv):
            xs=np.where((src>(i/8+.012)*q['srcW'])&(src<((i+1)/8-.012)*q['srcW']))[0]
            if len(xs)<80:continue
            x0,x1=xs[0]//2*2,xs[-1]//2*2;roi=im[200//2*2:(H-200)//2*2,x0:x1];c=cells.index(1);y0,o0=c//2,c%2;g=roi[y0::2,o0::2];t=chip(L*white[1],q['captures'],q['prnu'],500000);own=q['own'][i]*white[1]
            # spectrum on the whole mosaic, every filter first brought to the same level
            bal=np.zeros_like(roi,'f8');ref=np.zeros_like(bal)
            for k in range(4):
                a,b=k//2,k%2;s=white[cells[k]];part=roi[a::2,b::2];bal[a::2,b::2]=part/s;ref[a::2,b::2]=chip(L*s,q['captures'],q['prnu'],part.size).reshape(part.shape)/s
            P,Q=nps(bal),nps(ref);R=radial(P,12)/radial(Q,12);G=lambda a:a[200//2*2:(H-200)//2*2,x0:x1][y0::2,o0::2];z=float(G(have).mean())
            rows.append(dict(level=L,sigma=float(t.std()),error=float(g.std()/t.std()-1),mean=float(g.mean()/t.mean()-1),video=z,none=float(G(none).std()/t.std()-1),top=float(G(top).std()/t.std()-1),kl_none=kl(G(none).ravel(),t),kl_top=kl(G(top).ravel(),t),spectrum=[float(x) for x in R],kl=kl(g.ravel(),t)))
        res[n]=dict(rows=rows,t=q['t'],gain=q['gain']);say(f"  {n}: open {q['t']*1e3:.2f} ms, gain {q['gain']:.1f}, electrons at white {white[1]:.0f}")
        for r in rows:say(f"    light {r['level']:.2f}: {r['sigma']:8.1f} e-, strength {100*r['error']:+5.1f} %, spectrum {100*(min(r['spectrum'])-1):+5.1f} to {100*(max(r['spectrum'])-1):+5.1f} %, noise already in the video {100*r['video']:.0f} % of it, KL {r['kl']:.4f}; controls: nothing added {100*r['none']:+.0f} % (KL {r['kl_none']:.3f}), everything on top {100*r['top']:+.0f} % (KL {r['kl_top']:.3f})")
    return res
def kl(a,b,n=60):
    lo,hi=np.quantile(b,[.0005,.9995]);e=np.linspace(lo,hi,n+1);p=np.histogram(b,e)[0]+.5;q=np.histogram(a,e)[0]+.5;p=p/p.sum();q=q/q.sum();return float((p*np.log(p/q)).sum())

def colour():
    res={}
    for k,r in info['colour'].items():
        d=np.array([x['dE'] for x in r]);u=np.array([x['dEu'] for x in r]);c=np.array([x['camera'] for x in r]);res[k]=dict(mean=d.mean(),worst=d.max(),unseen=u.mean(),camera=c.mean(),name=r[int(d.argmax())]['n']);say(f"  {k:10s} converter against direct: mean {d.mean():.2f}, worst {d.max():.1f} ({res[k]['name']}); fit without these fields {u.mean():.2f}; the chip itself against the eye {c.mean():.2f}")
    return res

def raw():
    res={}
    for k,q in info['raw'].items():
        x=pic(f'raw-{k}-chip',q['W'],q['H']).astype('f8');r=np.fromfile(f'raw-{k}.u16','u2').reshape(q['H'],q['W']).astype(int);kn=np.array(q['knees']);n=np.floor(x/q['unit']+.5).astype('i8');kn=kn.astype('i8');n=np.minimum(n,kn[-1,0]);i=np.clip(np.searchsorted(kn[:,0],n,'left'),1,len(kn)-1);a,b,A,B=kn[i-1,0],kn[i,0],kn[i-1,1],kn[i,1];w=A+(2*(n-a)*(B-A)+(b-a))//(2*(b-a));d=np.abs(w-r);res[k]=dict(wrong=int((d>0).sum()),largest=int(d.max()),pixels=int(d.size),codes=int(len(np.unique(r))));say(f"  {k}: {res[k]['wrong']} of {d.size} numbers differ, largest difference {d.max()}, {res[k]['codes']} different numbers used")
    return res

def lens():
    res={}
    for n,q in info['lens'].items():
        W,H,F=q['w'],q['h'],q['f'];k=q['lens'].get('k',[]);pin=q['lens']['kind']=='pinhole'
        def px(x,y):
            u=np.hypot(x,y);t=np.arctan(u);r=u if pin else t*(1+sum(c*t**(2*i+2) for i,c in enumerate(k)));s=r/u if u>1e-9 else 1;return W/2+F*x*s,H/2+F*y*s
        d=M.load(f'{n}-chart-direct.f32',W,H)[...,1];c=pic(f'{n}-chart-converted',W,H);z=pic(f'{n}-chart-resize',W,H);E=[]
        for i,(cx,cy) in enumerate([(0,0),(-.42,-.2),(.42,-.2),(-.42,.2),(.42,.2)]):
            X,Y=px(cx-.05,cy);a=int(max(18,.026*F));b=int(max(13,.017*F));X,Y=int(round(X)),int(round(Y))
            if X-b<2 or Y-a<2 or X+b>W-2 or Y+a>H-2:continue
            m=[M.mtf50(*M.edge_mtf(im[Y-a:Y+a,X-b:X+b].astype(float))) for im in(d,c)];E.append(dict(direct=m[0],converted=m[1],error=m[1]/m[0]-1,promised=q['edges'][i]))
        P=[px(i*.07,j*.07) for j in range(-6,7) for i in range(-13,14)];r=int(max(9,min(24,.0125*F)));seen=pic(f'{n}-dots-converted',W,H);P=[p for p in P if 40<p[0]<W-40 and 40<p[1]<H-40 and seen[int(p[1])-r-2:int(p[1])+r+3,int(p[0])-r-2:int(p[0])+r+3].min()>0];A=M.spots(M.load(f'{n}-dots-direct.f32',W,H)[...,1],P,r);B=M.spots(pic(f'{n}-dots-converted',W,H),P,r);e=np.hypot(*(A-B).T);e=e[~np.isnan(e)];Z=pic(f'{n}-dots-resize',W,H);m_=r+31;G=[p for p in P if m_<p[0]<W-m_ and m_<p[1]<H-m_ and Z[int(p[1])-r-30:int(p[1])+r+31,int(p[0])-r-30:int(p[0])+r+31].min()>0];C_=M.spots(M.load(f'{n}-dots-direct.f32',W,H)[...,1],G,r);ce=control(Z,C_,r)
        far=np.array([np.hypot(p[0]-W/2,p[1]-H/2) for p in P])/np.hypot(W/2,H/2);res[n]=dict(control=ce,edges=E,rms=float(np.sqrt((e**2).mean())),largest=float(e.max()),spots=len(e),farthest=float(far.max()),light=float(np.abs(d-c)[c>0].mean()),resize=float(np.abs(d-z)[(c>0)&(z>0)].mean()),covered=float((c>0).mean()))
        say(f"  {n}: {len(e)} spots, RMS {res[n]['rms']:.3f} px, largest {e.max():.3f} px (out to {100*far.max():.0f} % of the corner); light differs {res[n]['light']:.5f}, plain resize {res[n]['resize']:.5f}, its spots {ce:.1f} px away")
        for x in E:say(f"    MTF50 direct {x['direct']:.3f}, converted {x['converted']:.3f}: {100*(x['converted']/x['direct']):.1f} %, certificate promised {100*x['promised']:.1f} %")
    return res

def control(Z,want,r):
    """plain resize: nearest spot to the right place, mean distance (30 px search)"""
    d=[]
    for x,y in want:
        if np.isnan(x):continue
        a,b=int(y)-r-30,int(x)-r-30;q=Z[a:a+2*r+61,b:b+2*r+61];q=q-np.median(q);q=np.abs(q)
        if q.size==0:continue
        k=np.unravel_index(np.argmax(sum(np.roll(np.roll(q,i,0),j,1) for i in(-2,0,2) for j in(-2,0,2))),q.shape);d.append(np.hypot(b+k[1]+.5-x,a+k[0]+.5-y))
    return float(np.mean(d)) if d else float('nan')

def develop():
    """second program for the development: numbers of the chip -> finished 8 bit picture, written from the description, not from the shader"""
    res={}
    for k,q in info['develop'].items():
        W,H=q['W'],q['H'];c=pic(f'develop-{k}-chip',W,H).astype('f8');out=np.fromfile(f'develop-{k}.u8','u1').reshape(H,W,4)[...,:3].astype(int);cell=np.array(q['cells']).reshape(2,2);n=4;y,x=np.mgrid[-n:H+n,-n:W+n];C=cell[y&1,x&1];v=np.pad(c,n,'reflect')/np.array(q['white']+[1,1])[C];s=lambda a,b:np.roll(np.roll(v,-b,0),-a,1)
        N,U,E,L=s(0,-1),s(0,1),s(1,0),s(-1,0);far=s(0,-2)+s(0,2)+s(2,0)+s(-2,0);dia=s(1,1)+s(-1,1)+s(1,-1)+s(-1,-1);f=np.zeros(v.shape+(3,))
        if q['kind']==0:
            green=(4*v+2*(N+U+E+L)-far)/8;other=(6*v+2*dia-1.5*far)/8;h=(5*v+4*(E+L)-dia-(s(2,0)+s(-2,0))+.5*(s(0,-2)+s(0,2)))/8;w=(5*v+4*(N+U)-dia-(s(0,-2)+s(0,2))+.5*(s(2,0)+s(-2,0)))/8;side=cell[y&1,(x+1)&1]==0
            f[...,0]=np.select([C==0,C==2],[v,other],np.where(side,h,w));f[...,1]=np.where(C==1,v,green);f[...,2]=np.select([C==2,C==0],[v,other],np.where(side,w,h))
        else:
            around=(N+U+E+L)/4;clear=np.where(C==0,around,v);d=np.where(C==0,v-around,0);D=lambda a,b:np.roll(np.roll(d,-b,0),-a,1);dx,dy=x&1,y&1;red=np.where(dx+dy==0,d,np.where(dy==0,(D(-1,0)+D(1,0))/2,np.where(dx==0,(D(0,-1)+D(0,1))/2,(D(-1,-1)+D(1,-1)+D(-1,1)+D(1,1))/4)));f[...,0]=clear+red;f[...,1]=clear
        f=f[n:-n,n:-n];yy,xx=np.mgrid[0:H,0:W];r2=((xx+.5-W/2)**2+(yy+.5-H/2)**2)*q['fall'][0];f=f/(1+(1+r2*q['fall'][1]-1)*.5)[...,None];B=np.zeros((3,3));b=np.array(q['back']);B[:,:b.shape[1]]=b;a=f@B.T;t=q['tone'];lum=np.array([.2126,.7152,.0722]);Y=a@lum;p=np.pad(Y,1,'edge');soft=sum((2-abs(i))*(2-abs(j))/16*p[1+j:H+1+j,1+i:W+1+i] for i in(-1,0,1) for j in(-1,0,1))
        a=a*np.clip((Y+t['sharp']*(Y-soft))/np.maximum(Y,1e-4),.5,1.6)[...,None];a=np.maximum(a,0)*t['brightness'];Y=a@lum;g=(1+Y/t['shoulder']**2)/(1+Y);a=a*g[...,None];Y=(a@lum)[...,None];a=Y+(a-Y)*t['colour'];a=np.clip(a,0,1);g=np.where(a<=.0031308,12.92*a,1.055*np.maximum(a,1e-9)**(1/2.4)-.055);g=np.clip(g+t['contrast']*g*(1-g)*(2*g-1)*2,0,1);inside=c>0;w=np.floor(g*255+.5).astype(int);d=np.abs(w-out)[4:-4,4:-4][inside[4:-4,4:-4]];res[k]=dict(largest=int(d.max()),same=float((d==0).mean()));say(f"  {k}: {100*(d==0).mean():.2f} % of the numbers are equal, largest difference {d.max()} of 255")
    return res

def rows(name='rows'):
    q=info[name];W,H,f=q['W'],q['H'],q['f'];res={}
    def edges(im,c0,half):
        o=[]
        for y in range(80,H-79,60):
            r=im[y-2:y+3].mean(0)[max(0,c0-half):c0+half];k=int(np.argmin(np.convolve(r,np.ones(15)/15,'same')));h=.225;a=k
            while a>0 and r[a]<h:a-=1
            b=k
            while b<len(r)-1 and r[b]<h:b+=1
            o.append((y,c0-half+a+(r[a]-h)/(r[a]-r[a+1]),c0-half+b-1+(h-r[b-1])/(r[b]-r[b-1])))
        return np.array(o)
    def soft(im,c0,y0,half=260):
        """way of an edge from 10 to 90 %, mean of both edges and many rows"""
        o=[]
        for y in range(y0-300,y0+301,60):
            p=im[y-2:y+3].mean(0)[c0-half:c0+half];q=(p-p.min())/(np.quantile(p,.9)-p.min());i=int(np.argmin(np.convolve(q,np.ones(15)/15,'same')))
            for s in(q[i::-1],q[i:]):
                a,b=[int(np.argmax(s>t)) for t in(.1,.9)]
                if a and b:o.append(b-a+(.9-s[b-1])/(s[b]-s[b-1])-(.1-s[a-1])/(s[a]-s[a-1]))
        return float(np.median(o))
    for v in sorted({x.split('-')[1] for x in glob.glob(name+'-*-converted.f32')},key=float):
        s=float(v)*f/1000;d=M.load(f'{name}-{v}-direct.f32',W,H)[...,1];c=pic(f'{name}-{v}-converted',W,H);n=pic(f'{name}-{v}-still',W,H);A,B,N=[edges(x,W//2,260) for x in(d,c,n)];lean=lambda E:np.polyfit(E[:,0]/H,E[:,1:].mean(1),1)[0]/s;wid=lambda E:(E[:,2]-E[:,1]).mean();res[v]=dict(px_ms=s,edge=float(np.sqrt(((A-B)[:,1:]**2).mean())),still=float(np.sqrt(((A-N)[:,1:]**2).mean())),rows_direct=lean(A),rows_converted=lean(B),rows_still=lean(N),blur=[soft(x,W//2,H//2) for x in(d,c,n)])
        r=res[v];say(f"  speed {v} ({s:.2f} px per ms): edges {r['edge']:.2f} px (without movement {r['still']:.1f}); time over the rows direct {r['rows_direct']:.2f} ms, converted {r['rows_converted']:.2f} ms, without {r['rows_still']:.2f} ms; width of an edge direct {r['blur'][0]:.1f} px, converted {r['blur'][1]:.1f} px, without {r['blur'][2]:.1f} px")
    return res
def sideways():
    q=info['sideways'];W,H,f=q['W'],q['H'],q['f'];v=1.2;c=pic(f'side-{v}-converted',W,H);R=c[H//2-3:H//2+4].mean(0);h=.225;x=np.arange(W);cr=[i+(R[i]-h)/(R[i]-R[i+1]) for i in range(W-1) if (R[i]-h)*(R[i+1]-h)<0];res=[]
    # the column at which a pole edge is seen solves an equation: place at the time of this very column
    k1=-.071;g=lambda X:(lambda t:t*(1+k1*t*t))(np.arctan(X))*f
    for m in(-1,0,1):
        for e in(-.02,.02):
            u=W/2
            for _ in range(60):
                t=.006+(u/W-.5)*q['scan'];X=.32*m+v*t+e;u=W/2+np.sign(X)*g(abs(X))
            res.append((u,min(cr,key=lambda z:abs(z-u))))
    a=np.array(res);d=a[:,1]-a[:,0];say(f"  columns one after another: {len(a)} edges, difference to the formula RMS {np.sqrt((d**2).mean()):.2f} px, largest {np.abs(d).max():.2f} px");return dict(rms=float(np.sqrt((d**2).mean())),largest=float(np.abs(d).max()),edges=a.tolist())
F=dict(emva=emva,noise=noise,colour=colour,raw=raw,lens=lens,develop=develop,rows=rows,sideways=sideways)
for p in parts:
    if p in F and p in info:say(p);out[p]=F[p]()
json.dump(out,open('result.json','w'),indent=1,default=float)
