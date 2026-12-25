"""Bakes the road history of build 0.112 from generated aerial pictures (Nano Banana 3, prompts below).
   python tools/roads112.py <folder with w0..w7.png, paint.png, decal/*.png>
public/site-wear.jpg   eight tiles of 8 x 8 m, brightness relative to plain asphalt (128 = 1), one below the other
public/site-paint.jpg  how long road paint survives at a point (white = last to go), 2 x 2 m
public/site-decals.png covers, gullies and leaves, 4 x 2 cells"""
import sys,numpy as np,cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
src=sys.argv[1].rstrip('/')+'/';N=2048
def gray(f,n):
    a=np.asarray(Image.open(f).convert('RGB').resize((n,n),Image.LANCZOS)).astype(np.float32)/255
    a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4);return a@np.array([.2126,.7152,.0722],np.float32)
rows=[]
for i in range(8):
    L=gray(src+f'w{i}.png',N);k=N/8
    # Plain asphalt is the reference. Slow changes of the light of the picture go.
    base=np.median(L);low=cv2.GaussianBlur(np.clip(L,base*.6,base*1.5),(0,0),k*(1.6 if i!=6 else 2.6),borderType=cv2.BORDER_REFLECT)
    r=L/(low**.8*base**.2)
    # Single stones come from the close-up texture. Keep about half of them here.
    r=.5*r+.5*cv2.bilateralFilter(r.astype(np.float32),7,.16,3)
    r/=np.median(r);rows.append(np.clip(r*128,0,255).astype(np.uint8));print(i,'median',round(float(base),3),'range',np.percentile(r,[1,10,50,90,99]).round(2))
Image.fromarray(np.vstack(rows)).save('public/site-wear.jpg',quality=80,optimize=True)
p=gray(src+'paint.png',1024);p=cv2.GaussianBlur(p,(0,0),.7);lo=cv2.GaussianBlur(p,(0,0),160,borderType=cv2.BORDER_REFLECT);p=p/lo
# Rank order: a threshold t then removes exactly the share t of the paint.
q=np.empty(p.size,np.float32);q[np.argsort(p.ravel(),kind='stable')]=np.linspace(0,1,p.size);q=q.reshape(p.shape)
# Wrap the borders.
b=64;w=np.linspace(0,1,b)[None];q[:,:b]=q[:,:b]*w+q[:,-1:]*(1-w);w=w.T;q[:b]=q[:b]*w+q[-1:]*(1-w)
Image.fromarray((q*255).astype(np.uint8)).save('public/site-paint.jpg',quality=88)
cells=[('de1',.502,.502,.413,1),('de2',.500,.502,.339,1),('gully',.500,.500,.358,0),('us1',.503,.498,.385,1),('usgrate',.500,.500,.345,0),('cn1',.502,.500,.395,1),('leaves',.5,.5,.5,2)]
atlas=Image.new('RGBA',(2048,1024),(90,88,85,0));C=512
for n,(name,cx,cy,r,shape) in enumerate(cells):
    im=Image.open(src+'../decal/'+name+'.png').convert('RGBA');S=im.size[0];h=r*(1.0 if shape==2 else 1.09)*S
    im=im.crop((round(cx*S-h),round(cy*S-h),round(cx*S+h),round(cy*S+h))).resize((C,C),Image.LANCZOS);a=np.asarray(im).astype(np.float32)
    if shape<2:
        y,x=np.mgrid[0:C,0:C];u,v=(x+.5)/C*2-1,(y+.5)/C*2-1;d=np.hypot(u,v) if shape else np.maximum(abs(u),abs(v))
        a[...,3]=255*np.clip((.985-d)/.05,0,1)
    atlas.paste(Image.fromarray(a.astype(np.uint8)),((n%4)*C,(n//4)*C))
atlas.save('public/site-decals.png',optimize=True)
