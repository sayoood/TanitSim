"""Proof on a whole drive, step 2: compares the converted pictures with those that the automotive camera itself took of the same drive (convert-drive.cpp, camera B).
   python tools/convert-drive-proof.py <folder of the drive>      writes <folder>/drive-result.json"""
import importlib.util,json,os,sys
import numpy as np
here=os.path.dirname(os.path.abspath(__file__));os.chdir(sys.argv[1]);q=json.load(open('drive.json'));i=json.load(open('conv/info.json'));W,H=i['W'],i['H'];rng=np.random.default_rng(7);B=np.memmap('b.f32','f4','r').reshape(-1,H,W,3)
def chip(e,caps,prnu,fix):
    """own simulation of the exposures of one picture, electron by electron"""
    m=np.maximum(0,e*(1+prnu*fix));r=np.zeros_like(m);left=np.ones_like(m)
    for n,c in enumerate(caps):
        x=np.minimum(rng.poisson(m*c['share'])+c['read']*rng.standard_normal(m.shape),c['well']);use=np.ones_like(m) if n==len(caps)-1 else 1-np.clip((x/c['well']-.75)/.17,0,1);r+=left*use*x/c['share'];left*=1-use
    return r
y,x=np.mgrid[0:H,0:W];f=i['fall'];r2=((x+.5-W/2)**2+(y+.5-H/2)**2)*f[0];shade=1+r2*(f[1]+r2*(f[2]+r2*f[3]));cell=np.array(i['cells'])[(x&1)+2*(y&1)];to=np.array(i['to']);show=lambda a:np.clip(a,0,1)**(1/2.2)*255
get=lambda n,k,c=3:np.fromfile(f'conv/{n}-{k}.f32','f4').reshape((H,W,c) if c>1 else (H,W))
def grads(a):
    g=np.log(np.maximum(a,.004));return np.abs(np.diff(g,axis=1))[:-1]
rows=[]
for k in i['frames']:
    if k>=len(B):break
    d=np.asarray(B[k]);full,still,res=get('full',k),get('still',k),get('resize',k);inside=(get('inside',k,1)>.5)&(get('clip',k,1)<.002)&(d.max(-1)<.97)&(res.sum(-1)>0);m=inside.copy()
    for s in(1,2,3):m[s:]&=inside[:-s];m[:-s]&=inside[s:];m[:,s:]&=inside[:,:-s];m[:,:-s]&=inside[:,s:]
    e={n:show(a*shade[...,None])-show(d) for n,a in dict(full=full,still=still,resize=res).items()};o=dict(k=k,used=float(m.mean()))
    for n,a in e.items():o[n]=dict(mean=float(np.abs(a[m]).mean()),psnr=float(10*np.log10(255**2/(a[m]**2).mean())),bias=float(a[m].mean()))
    g=[grads((a*(shade[...,None] if n else 1))[...,1])[m[:-1,1:]&m[:-1,:-1]] for n,a in enumerate((d,full,still,res))];edges=np.linspace(0,1.2,61);h=[np.histogram(a,edges)[0]+.5 for a in g];h=[a/a.sum() for a in h];o['detail_kl']=dict(full=float((h[0]*np.log(h[0]/h[1])).sum()),still=float((h[0]*np.log(h[0]/h[2])).sum()),resize=float((h[0]*np.log(h[0]/h[3])).sum()))
    fix=rng.standard_normal((H,W))
    for lux,L in i['lights'].items():
        white=np.array(L['white']);sig=np.take_along_axis(np.maximum(0,d@to.T),cell[...,None],2)[...,0]*white[cell];a,b=[chip(sig,L['captures'],i['prnu'],rng.standard_normal((H,W))) for _ in(0,1)];c=get(f'chip-{lux}',k,1);w=white[cell];s=np.sqrt;z=lambda t:s(np.maximum(t/w,0))*255;clean=np.take_along_axis(np.maximum(0,(res*shade[...,None])@to.T),cell[...,None],2)[...,0]*w
        o['raw'+lux]=dict(pair=float(np.abs(z(a)-z(b))[m].mean()),converted=float(np.abs(z(c)-z(a))[m].mean()),resize=float(np.abs(z(clean)-z(a))[m].mean()),level=float((c[m]/w[m]).mean()/(a[m]/w[m]).mean()))
        # noise in even places: difference of neighbours of the same colour, where the direct light is flat
        flat=m[:,:-2]&(np.abs(sig[:,2:]-sig[:,:-2])<.004*w[:,2:]);n=lambda t:float(np.median(np.abs((t[:,2:]-t[:,:-2])[flat]))/.6745/s(2));o['raw'+lux].update(noise_direct=n(a),noise_converted=n(c))
    rows.append(o);v=o;print(f"picture {k}: used {100*o['used']:.0f} %; light in steps of 255: converted {o['full']['mean']:.2f} ({o['full']['psnr']:.1f} dB), without movement {o['still']['mean']:.2f} ({o['still']['psnr']:.1f}), resize {o['resize']['mean']:.2f} ({o['resize']['psnr']:.1f}); detail KL {o['detail_kl']['full']:.4f} / {o['detail_kl']['still']:.4f} / {o['detail_kl']['resize']:.4f}")
    for lux in i['lights']:r=o['raw'+lux];print(f"   raw at {lux} lux: two direct pictures differ {r['pair']:.2f}, converted against direct {r['converted']:.2f} ({r['converted']/r['pair']:.2f} x), resize {r['resize']:.2f} ({r['resize']/r['pair']:.2f} x); noise {r['noise_converted']:.1f} against {r['noise_direct']:.1f} e-; brightness {100*(r['level']-1):+.1f} %",flush=True)
json.dump(dict(rows=rows,study=i['study'],told=i['told'],certificate=i['certificate']),open('drive-result.json','w'),indent=1)
