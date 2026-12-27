"""First step for modelling the surroundings of a filmed street: the way of the camera every half metre, and the tone of every picture (brightness, colour, reflections of the windscreen) from the trained world.
python way.py <clip> <world> <folder>   -> <folder>/way.npz (s, places, direction), tone.npz; <work>/<clip>/pose.npz if there is none yet"""
import sys, os, numpy as np, cv2, torch
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation
from common import *
c,world,B=sys.argv[1:4]; B+='/'; D=WORK+c+'/'; z=np.load(D+'scene.npz'); Q=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False)
if not os.path.exists(D+'pose.npz'): p=Q['pose'].numpy().astype(np.float64); M=Rotation.from_rotvec(p[:,:3]).as_matrix(); R=M@z['R']; t=np.einsum('nij,nj->ni',M,z['t'])+p[:,3:]*20; np.savez(D+'pose.npz',R=R,C=-np.einsum('nji,nj->ni',R,t))
C=np.load(D+'pose.npz')['C']; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C[:,:2],axis=0),axis=1))]; s=np.arange(0,d[-1],.5); P=gaussian_filter1d(np.c_[np.interp(s,d,C[:,0]),np.interp(s,d,C[:,1])],4,axis=0,mode='nearest'); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); np.savez(B+'way.npz',s=s,p=P,t=T)
up=lambda a: cv2.resize(a.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR).reshape(H,W,-1); np.savez(B+'tone.npz',look=Q['look'].numpy(),glass=up(torch.sigmoid(Q['glassV'])[0].permute(1,2,0).numpy()).astype(np.float16),dark=(1-up(torch.sigmoid(Q['glassT']-4)[0,0].numpy())).astype(np.float16)); print('way',round(float(d[-1])),'m; pictures',len(C))
