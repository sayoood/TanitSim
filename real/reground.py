"""Measures the road again in the parts that were added by imagination: the flat points of the extended world near the lanes give the height there.
The filmed road stays as it is.   python reground.py <clip> <world>   (changes ground.npz: height, mask2 = road outside the film)"""
import sys, json, numpy as np, torch
from scipy.ndimage import gaussian_filter, distance_transform_edt, median_filter, binary_opening
from common import *
c,world=sys.argv[1:3]; D=WORK+c+'/'; g=dict(np.load(D+'ground.npz')); s={k:v.numpy() for k,v in torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False)['splats'].items()}; S=float(g['step']); H_=g.get('height1',g['height']).copy(); g['height1']=H_.copy(); ny,nx=H_.shape; L=np.concatenate([np.array(l['p'])[:,:2] for l in json.load(open(D+'lanes.json'))])
lane=np.ones((ny,nx),bool); lane[np.clip(((L[:,1]-g['y0'])/S).astype(int),0,ny-1),np.clip(((L[:,0]-g['x0'])/S).astype(int),0,nx-1)]=False; near=distance_transform_edt(lane)*S<6
op=1/(1+np.exp(-s['opacities'])); sc=np.exp(s['scales']); q=s['quats']/np.linalg.norm(s['quats'],axis=1,keepdims=True); w,x,y,z=q.T; r3=np.stack([2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)],1); vert=np.sqrt(((sc*r3)**2).sum(1)); P=s['means']; i=((P[:,0]-g['x0'])/S).astype(int); j=((P[:,1]-g['y0'])/S).astype(int); ok=(op>.35)&(vert<.05)&(i>=0)&(j>=0)&(i<nx)&(j<ny); ok[ok]&=near[j[ok],i[ok]]&(np.abs(P[ok,2]-H_[j[ok],i[ok]])<1.6)
P,i,j,wt=P[ok],i[ok],j[ok],(op*np.sort(sc,1)[:,1:].prod(1))[ok]
# lowest broad layer first (car roofs and hedges are flat as well): a low share of the heights in a cell of one metre
cell=(j//5)*10000+(i//5); o=np.lexsort((P[:,2],cell)); cs,zs,ws=cell[o],P[o,2],wt[o]; st=np.flatnonzero(np.r_[True,cs[1:]!=cs[:-1]]); en=np.r_[st[1:],len(cs)]; Z=np.full((ny//5+1,nx//5+1),np.nan)
for a,b in zip(st,en):
    if b-a<4: continue
    k=np.cumsum(ws[a:b]); Z[cs[a]//10000,cs[a]%10000]=np.interp(.35*k[-1],k,zs[a:b])
have=~np.isnan(Z); f=np.where(have,Z,0); num,den=gaussian_filter(f,1.),gaussian_filter(have.astype(float),1.); sm=np.where(den>.05,num/np.maximum(den,1e-6),0); good=have&(np.abs(f-sm)<.25); num,den=gaussian_filter(np.where(good,f,0),1.6),gaussian_filter(good.astype(float),1.6); sm=np.where(den>.04,num/np.maximum(den,1e-6),np.nan)
from scipy.ndimage import zoom
up=lambda a: np.kron(a,np.ones((5,5)))[:ny,:nx]; new=up(np.nan_to_num(sm)); k=up((den>.04).astype(float)); wn=gaussian_filter(k,3); new=gaussian_filter(new*k,3)/np.maximum(wn,1e-6); out=distance_transform_edt(~g['mask'])*S; soft=np.clip(out/3,0,1)*np.clip((wn-.3)/.4,0,1)*near; d=(new-H_)*soft; H_=(H_+d).astype(np.float32); m2=near&(wn>.5)&~g['mask']; g['height']=H_; g['mask2']=m2; np.savez(D+'ground.npz',**g); print(c,'new road measured on',round(m2.sum()*S*S),'m2; change there: middle',round(float(np.median(np.abs(d[m2])))*100,1),'cm, 95 % below',round(float(np.percentile(np.abs(d[m2]),95))*100,1),'cm' if m2.any() else '')
