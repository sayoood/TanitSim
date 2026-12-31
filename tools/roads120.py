"""Eight road surfaces for the second world, build 0.120.
   python tools/roads120.py <folder with the generated pictures> <out.jpg> [sheet.jpg]
Every picture shows real stones at an unknown scale. The scale follows from the size of the largest usual stone, so that all tiles
end at 1 mm per pixel. A tile of 1024 x 1024 mm is put together from turned and mirrored pieces (image quilting with the
cheapest seam, closed at the borders), then freed from everything coarser than 12 cm: spots and wear come from other layers.
Stored value c with 4 c c = brightness relative to the mean, one tile below the other in the order of KINDS."""
import sys,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,label
# name, size of the coarse stones in the picture (pixels), the same in the road (mm)
KINDS=[('sma',72,10),('smaold',78,11),('porous',62,9),('concrete',27,6.5),('chip',50,10),('fresh',17,6),('town',36,8),('farm',46,8)]
N=1024;P=96;O=32
def lin(a):a=a/255.;return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def source(path,stone,mm):
    im=Image.open(path).convert('RGB');k=mm/stone;n=round(im.size[0]*k);a=lin(np.asarray(im.resize((n,n),Image.LANCZOS),float));y=a@[.2126,.7152,.0722]
    y=y/gaussian_filter(y,n/6,mode='reflect');return y,a.reshape(-1,3).mean(0)
def seam(e):
    """Cheapest way from top to bottom through the error e; mask of what stays from the old picture (left of it)."""
    c=e.copy()
    for i in range(1,len(c)):
        l=np.r_[np.inf,c[i-1,:-1]];r=np.r_[c[i-1,1:],np.inf];c[i]+=np.minimum(np.minimum(l,c[i-1]),r)
    m=np.zeros(e.shape,bool);j=int(c[-1].argmin())
    for i in range(len(c)-1,-1,-1):
        m[i,:j]=True
        if i:lo=max(0,j-1);j=lo+int(c[i-1,lo:j+2].argmin())
    return m
def quilt(src,R):
    S=[f(np.rot90(src,k)) for k in range(4) for f in (lambda a:a,np.fliplr)];step=P-O;n=int(np.ceil(N/step));size=n*step;out=np.zeros((size,size));done=np.zeros((size,size),bool)
    for a in range(n):
        for b in range(n):
            ys=(np.arange(P)+a*step)%size;xs=(np.arange(P)+b*step)%size;old=out[np.ix_(ys,xs)];have=done[np.ix_(ys,xs)];best=None
            for _ in range(70):
                s=S[R.integers(8)];h=s.shape[0]-P;i,j=R.integers(h+1),R.integers(h+1);q=s[i:i+P,j:j+P];e=((q-old)**2*have).sum()
                if best is None or e<best[0]:best=(e,q)
            q=best[1];e=(q-old)**2;keep=np.zeros((P,P),bool)
            if have[:,:O].all():keep[:,:O]|=seam(e[:,:O])
            if have[:O].all():keep[:O]|=seam(e[:O].T).T
            if have[:,-O:].all():keep[:,-O:]|=~seam(1e-9+e[:,-O:])
            if have[-O:].all():keep[-O:]|=(~seam(1e-9+e[-O:].T)).T
            keep&=have;soft=gaussian_filter(keep.astype(float),1.1)*have
            out[np.ix_(ys,xs)]=old*soft+q*(1-soft);done[np.ix_(ys,xs)]=True
    # The grid closes at `size`, stretch it to N by a hair.
    return np.asarray(Image.fromarray(out.astype('f')).resize((N,N),Image.BICUBIC),float)
def tile(path,stone,mm,seed):
    y,mean=source(path,stone,mm);t=quilt(y,np.random.default_rng(seed));t=t/gaussian_filter(t,45,mode='wrap');t/=t.mean();return t,mean
if __name__=='__main__':
    from concurrent.futures import ThreadPoolExecutor
    folder,out=sys.argv[1:3]
    with ThreadPoolExecutor(3) as pool:rows=list(pool.map(lambda a:tile(f'{folder}/{a[1][0]}.png',a[1][1],a[1][2],a[0]+1),enumerate(KINDS)))
    strip=np.concatenate([np.clip(np.sqrt(np.clip(t,0,4)/4)*255,0,255) for t,_ in rows]).round().astype('uint8');Image.fromarray(strip).save(out,quality=86)
    for (k,s,mm),(t,m) in zip(KINDS,rows):print(k.ljust(9),'contrast',round(t.std(),3),'colour of the picture',(m/m.mean()).round(3),'seam check',round(np.abs(t[0]-t[-1]).mean()/np.abs(t[1:]-t[:-1]).mean(),2))
    if len(sys.argv)>3:
        s=np.zeros((2*512,4*512),'uint8')
        for i,(t,_) in enumerate(rows):s[(i//4)*512:(i//4)*512+512,(i%4)*512:(i%4)*512+512]=np.clip(np.roll(t,(256,256),(0,1))[:512,:512]*110,0,255)
        Image.fromarray(s).save(sys.argv[3],quality=92)
