# Stitching error: registers the stitched top view against the direct orthographic render per sector.
# python -I sensors111-register.py prefix   (needs prefix-top.png, prefix-ref.png, prefix-scale.txt)
import sys,numpy as np
from PIL import Image
p=sys.argv[1]
a=np.asarray(Image.open(p+'-top.png').convert('L'),float);b=np.asarray(Image.open(p+'-ref.png').convert('L'),float)
scale=float(open(p+'-scale.txt').read());H,W=a.shape
def grad(x):
    gx=np.zeros_like(x);gy=np.zeros_like(x)
    gx[:,1:-1]=x[:,2:]-x[:,:-2];gy[1:-1]=x[2:]-x[:-2]
    return np.hypot(gx,gy)
def shift(x,y):
    x=grad(x);y=grad(y)
    x=(x-x.mean())/(x.std()+1e-6);y=(y-y.mean())/(y.std()+1e-6)
    w=np.outer(np.hanning(x.shape[0]),np.hanning(x.shape[1]))
    F=np.fft.fft2(x*w)*np.conj(np.fft.fft2(y*w));F/=np.abs(F)+1e-9
    c=np.real(np.fft.ifft2(F));i=np.unravel_index(np.argmax(c),c.shape)
    def sub(v,n,k):
        l=c[(i[0]-1)%n,i[1]] if k==0 else c[i[0],(i[1]-1)%n];r=c[(i[0]+1)%n,i[1]] if k==0 else c[i[0],(i[1]+1)%n];m=c[i]
        d=l-2*m+r;return 0 if abs(d)<1e-9 else .5*(l-r)/d
    dy=i[0]+sub(i[0],x.shape[0],0);dx=i[1]+sub(i[1],x.shape[1],1)
    if dy>x.shape[0]/2:dy-=x.shape[0]
    if dx>x.shape[1]/2:dx-=x.shape[1]
    return dx,dy,c.max()
cx,cy=W/2,H/2
# car footprint about 4.6 x 2.1 m at the centre: sectors are the bands around it
m=int(2.4*scale)
secs={'front':(slice(int(0.03*H),int(cy-2.6*scale)),slice(int(0.1*W),int(0.9*W))),
 'rear':(slice(int(cy+2.6*scale),int(0.97*H)),slice(int(0.1*W),int(0.9*W))),
 'left':(slice(int(0.2*H),int(0.8*H)),slice(int(0.03*W),int(cx-1.5*scale))),
 'right':(slice(int(0.2*H),int(0.8*H)),slice(int(cx+1.5*scale),int(0.97*W)))}
tot=[]
for k,(ys,xs) in secs.items():
    dx,dy,pk=shift(a[ys,xs],b[ys,xs])
    print(f'{k:6s} shift dx={dx:+.2f}px dy={dy:+.2f}px  =  {np.hypot(dx,dy)/scale*100:.1f} cm  (peak {pk:.2f})')
    tot.append(np.hypot(dx,dy)/scale*100)
print('scale',round(scale,1),'px/m;  1 px =',round(100/scale,1),'cm;  mean registration error',round(np.mean(tot),1),'cm')
