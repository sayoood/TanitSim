"""Draws a finished world at any cameras: python drawat.py <clip> <world> <views.json> <out folder> [move=0,0]   views: name, M (rows right, down, forward), X, f, cy, w, h; move: metres to the right and forward"""
import sys, os, json, math, numpy as np, torch, cv2, torch.nn.functional as F
from gsplat import rasterization
from common import *
c,world,views,out,*rest=sys.argv[1:]; o=dict(move='0,0'); [o.__setitem__(*a.split('=')) for a in rest]; mv=[float(x) for x in o['move'].split(',')]; dev='cuda'; D=WORK+c+'/'; W0=torch.load(D+world+'/world.pt',map_location=dev,weights_only=False); s=W0['splats']; lim=W0.get('limit'); SKY=W0['sky'].float()
from sky import filled
z=np.load(D+'scene.npz'); SKY=torch.tensor(filled(W0['sky'].cpu(),c,z)[0],device=dev).permute(2,0,1)[None]; os.makedirs(out,exist_ok=True)
with torch.no_grad():
    for v in json.load(open(views)):
        w,h,f=v['w'],v['h'],v['f']; M=np.array(v['M']); X=np.array(v['X'])+M[0]*mv[0]+M[2]*mv[1]; V=np.eye(4); V[:3,:3]=M; V[:3,3]=-M@X; V=torch.tensor(V,dtype=torch.float32,device=dev); K=torch.tensor([[f,0,w/2],[0,f,h*v['cy']],[0,0,1.]],device=dev); y,x=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij'); d=F.normalize(torch.stack([(x-K[0,2])/f,(y-K[1,2])/f,torch.ones_like(x)],-1),dim=-1)@V[:3,:3]; bg=F.grid_sample(SKY.float(),torch.stack([torch.atan2(d[...,0],d[...,1])/math.pi,-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0)
        e=s['means']-torch.tensor(X,dtype=torch.float32,device=dev); e=F.normalize(e,dim=1); col=s['sh0']*.28209479+.5+.48860251*(-e[:,1:2]*s['shN'][:,0]+e[:,2:3]*s['shN'][:,1]-e[:,0:1]*s['shN'][:,2]); r,a,_=rasterization(s['means'],s['quats'],torch.exp(s['scales']),torch.sigmoid(s['opacities'])*limit(s['means'],V,lim)*front(s['means'],V,K,w,h),col.clamp(min=0),V[None],K[None],w,h,packed=False,near_plane=.2,far_plane=1e4,rasterize_mode='antialiased'); im=r[0]+(1-a[0])*bg; cv2.imwrite(f"{out}/{v['name']}.png",(im.clamp(0,1)*255+.5).byte().cpu().numpy()[...,::-1])
print(c,world,'drawn')
