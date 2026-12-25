"""Numbers that separate a rendering from a photograph. python tools/photostat112.py a.jpg b.jpg ...
light = brightness percentiles 1/5/25/50/75/95/99, sat = mean saturation, contrast = mean brightness step
between pixels 1, 4 and 16 apart at 960x540 (fine, middle, coarse), road = the same in the lower centre."""
import sys,numpy as np
from PIL import Image
def stat(f):
    a=np.asarray(Image.open(f).convert('RGB').resize((960,540),Image.BILINEAR)).astype(float);H,W=540,960
    L=a@np.array([.2126,.7152,.0722]);mx=a.max(2);mn=a.min(2)
    def steps(y0,y1,x0,x1):
        y=np.arange(y0,y1,2)[:,None];x=np.arange(x0,x1,2)[None]
        return [float(np.abs(L[y,x+1]-L[y,x]).mean()),float(np.abs(L[y,x+2]-L[y,x-2]).mean()),float(np.abs(L[y,x+8]-L[y,x-8]).mean())]
    return {'light':[int(round(v)) for v in np.quantile(L,[.01,.05,.25,.5,.75,.95,.99])],'sat':float(np.where(mx>0,(mx-mn)/np.maximum(mx,1),0).mean()),'contrast':steps(8,H-8,8,W-8),'road':steps(int(.70*H),H-8,int(.30*W),int(.70*W)),'roadlight':float(L[int(.75*H):int(.95*H),int(.4*W):int(.6*W)].mean())}
if __name__=='__main__':
    for f in sys.argv[1:]:
        s=stat(f);print(f.replace('\\','/').split('/')[-1].ljust(20),s['light'],round(s['sat'],2),'contrast',[round(v,1) for v in s['contrast']],'road',[round(v,1) for v in s['road']],round(s['roadlight']))
