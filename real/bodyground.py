"""The driving ground of the page where the film measured none: the same heights as the modelled ground (yard.py, branches.py, street3d.py), so that a car stands on what one sees.
python bodyground.py <clip> <folder>   -> ground-bodies.npz beside the ground of the clip (used by scene.py)"""
import sys, os, numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt
import cv2
from common import *
from branches import load
c,B=sys.argv[1:3]; B+='/'; g=dict(np.load(groundfile(c))); S=float(g['step']); ny,nx=g['height'].shape; m,BR=load(c,B); y=np.load(B+'yard.npz'); L=np.load(B+'land.npz'); out=np.empty((ny,nx),np.float32); m2=np.zeros((ny,nx),bool)
for j in range(0,ny,60):
    yy,xx=np.mgrid[j:min(ny,j+60),0:nx]; p=np.stack([g['x0']+xx*S,g['y0']+yy*S],-1).astype(np.float64); q=((p-L['lo'])/float(L['step'])).astype(np.float32); h=cv2.remap(L['Z'].astype(np.float32),q[...,1],q[...,0],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    for b in BR:
        on,s,d,lat,u=b.source(p); on&=np.abs(lat)<m.WD-1; half=float(b.q.get('half',3.4)); h=np.where(on,np.interp(u,b.u,b.z)+b.rise(s,d,lat,u),h); m2[j:j+60]|=on&(np.abs(lat)<half)
    s,d,inn=m.at(p); h=np.where(inn,m.height(s,d),h); out[j:j+60]=h
known=g['mask']; dist=distance_transform_edt(~known)*S; k=np.clip(dist/1.5,0,1); new=g['height']*(1-k)+out*k   # the measured road stays as it is
print('height against the old map beside the road: median',round(float(np.median(np.abs(new-g['height'])[(dist>1.5)&(dist<15)])),3),'m; streets without film',round(float((m2&~known).sum())*S*S),'m2'); g['height']=new.astype(np.float32); g['mask2']=m2&~known; np.savez_compressed(WORK+c+'/ground-bodies.npz',**g)
