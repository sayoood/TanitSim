# Stitching error from ground features of the Tanit Garage pose: bay lines, floor arrow and the teal bay.
# python -I sensors111-features.py prefix   (prefix-top.png, prefix-ref.png, prefix-scale.txt)
import sys,numpy as np
from PIL import Image
p=sys.argv[1]
a=np.asarray(Image.open(p+'-top.png').convert('RGB'),float);b=np.asarray(Image.open(p+'-ref.png').convert('RGB'),float)
scale=float(open(p+'-scale.txt').read());cm=100/scale
def teal(im):
    r,g,bl=im[...,0],im[...,1],im[...,2]
    m=(g>90)&(bl>100)&(g>r*1.8)&(bl>r*1.8)
    ys,xs=np.nonzero(m);return xs.min(),xs.max(),ys.min(),ys.max(),m.sum()
def rowpeaks(im,x0,x1,y0,y1):
    g=im[y0:y1,x0:x1].mean(axis=(1,2)) if False else im[y0:y1,x0:x1,:].mean(axis=2).mean(axis=1)
    g=g-np.convolve(g,np.ones(31)/31,mode='same')
    idx=[i for i in range(2,len(g)-2) if g[i]>12 and g[i]>=g[i-1] and g[i]>=g[i+1] and g[i]>g[i-2] and g[i]>g[i+2]]
    out=[];
    for i in idx:
        w=g[i-2:i+3].clip(0);out.append(y0+i-2+(w*np.arange(5)).sum()/w.sum())
    return out
res=[]
ta,tb=teal(a),teal(b)
print('teal bay box  stitched',ta[:4],'reference',tb[:4])
for k,n in enumerate(['left','right','top','bottom']):
    pass
# only the edges that are not hidden by cars: left edge x and top/bottom y
dxL=(ta[0]-tb[0])*cm;dyT=(ta[2]-tb[2])*cm;dyB=(ta[3]-tb[3])*cm
print(f'teal bay edges: left {dxL:+.1f} cm, top {dyT:+.1f} cm, bottom {dyB:+.1f} cm');res+= [abs(dxL),abs(dyT),abs(dyB)]
# bay lines on the right side, between the cars, at x 520..700
for name,(x0,x1) in {'right bay lines':(525,700),'left bay lines':(20,190)}.items():
    pa=rowpeaks(a,x0,x1,150,900);pb=rowpeaks(b,x0,x1,150,900)
    d=[]
    for y in pa:
        j=np.argmin([abs(y-v) for v in pb]) if pb else None
        if j is not None and abs(y-pb[j])<8:d.append(y-pb[j])
    if d:print(f'{name}: {len(d)} lines matched, mean offset {np.mean(d)*cm:+.1f} cm, rms {np.sqrt(np.mean(np.square(d)))*cm:.1f} cm, max {np.max(np.abs(d))*cm:.1f} cm');res+=[abs(v)*cm for v in d]
# arrow centroid
def centroid(im,x0,x1,y0,y1):
    s=im[y0:y1,x0:x1].mean(axis=2);m=s>175
    ys,xs=np.nonzero(m);return x0+xs.mean(),y0+ys.mean(),m.sum()
ca,cb=centroid(a,320,400,395,490),centroid(b,320,400,395,490)
print(f'floor arrow centroid: stitched {ca[0]:.1f},{ca[1]:.1f}  reference {cb[0]:.1f},{cb[1]:.1f}  ->  dx {(ca[0]-cb[0])*cm:+.1f} cm dy {(ca[1]-cb[1])*cm:+.1f} cm');res+=[abs(ca[0]-cb[0])*cm,abs(ca[1]-cb[1])*cm]
print('scale',round(scale,1),'px/m (1 px =',round(cm,1),'cm);  mean |error| over all features',round(np.mean(res),1),'cm, max',round(np.max(res),1),'cm')
