# Bakes six aerial ground pictures (6 x 6 m each) into public/land-c.jpg.
# Cells: track dry, track muddy, track stony / clearing, meadow, dry verge.
# The ruts are moved to the wheel track of 1.64 m and strong large-scale
# brightness differences are taken out so that mirrored tiles do not show.
import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
S=1280;src=sys.argv[1].rstrip('/')+'/'
cells=[('t0',(.318,.667),.115),('t1',(.349,.636),.100),('t2',(.333,.660),.130),('clear',None,.070),('meadow',None,.082),('dry',None,.110)]
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4);srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,None)**(1/2.4)-.055)
out=np.zeros((S*2,S*3,3),np.uint8)
for i,(n,rut,level) in enumerate(cells):
    a=np.asarray(Image.open(src+n+'.png').convert('RGB').resize((S,S),Image.LANCZOS)).astype(np.float32)/255
    if rut:
        x=np.arange(S)/S;u=np.interp(x,[0,.5-.82/6,.5+.82/6,1],[0,*rut,1])*S;yy,xx=np.mgrid[0:S,0:S]
        a=np.stack([nd.map_coordinates(a[...,k],[yy,np.broadcast_to(u,(S,S))],order=1,mode='nearest') for k in range(3)],-1)
    l=lin(a);lum=l@np.array([.2126,.7152,.0722]);wide=nd.gaussian_filter(lum,(S/7,S/7) if not rut else (S/7,2),mode='mirror')
    ref=wide.mean() if not rut else wide.mean(0,keepdims=True);l*=(ref/wide)[...,None]**.7
    m=(l@np.array([.2126,.7152,.0722])).mean();print(n,'mean',m.round(4),l.reshape(-1,3).mean(0).round(3));l*=level/m
    y,x=divmod(i,3);out[y*S:y*S+S,x*S:x*S+S]=(np.clip(srgb(np.clip(l,0,1)),0,1)*255+.5).astype(np.uint8)
Image.fromarray(out).save('public/land-c.jpg',quality=84,optimize=True)
