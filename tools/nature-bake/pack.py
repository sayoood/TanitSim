import sys,numpy as np,os
from PIL import Image
# pack.py <prefix> <dest basename>   colour -> jpg full res, data -> png half res (alpha-weighted)
pre,dest=sys.argv[1],sys.argv[2]
def load(n):
    w,h=map(int,open(pre+n+'.size').read().split());return np.frombuffer(open(pre+n+'.rgba','rb').read(),np.uint8).reshape(h,w,4)
c=load('.colour');d=load('.data').astype(np.float32)
Image.fromarray(c[...,:3]).save(dest+'-c.jpg',quality=86,optimize=True,subsampling=0)
h,w=d.shape[:2];h2,w2=h//2,w//2
d=d[:h2*2,:w2*2];a=d[...,3:4]/255.0+1e-4
def box(x):return x.reshape(h2,2,w2,2,-1).mean((1,3))
num=box(d[...,:3]*a);den=box(a)
rgb=num/den;al=box(d[...,3:4])
out=np.concatenate([rgb,al],-1)
out[...,:3]=np.where(al>0.5,out[...,:3],0)
im=Image.fromarray(np.clip(out+.5,0,255).astype(np.uint8))
# 6-bit quantisation of normal and ao keeps the png small
q=np.asarray(im).copy()
for ch in range(3):q[...,ch]=(q[...,ch]&0xFC)|2
Image.fromarray(q).save(dest+'-d.png',optimize=True)
print(dest,os.path.getsize(dest+'-c.jpg')//1024,'KB jpg',os.path.getsize(dest+'-d.png')//1024,'KB png',w,h)
