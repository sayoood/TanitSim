"""Where two pieces of the ground picture meet across the road, a strip of what lies below can show: meadow, or plain grey. This closes such a strip with the ground from both sides, mirrored and faded into each other.
python seam.py <folder>   reads "seams": [[from s, to s, from d, to d],..] in yard.json (metres along and beside the street) -> full/yard-*.png. The untouched picture stays beside it as yard-*-seam.png, so it can run again.
Run it after yardfill.py and before street3d.py."""
import sys, os, json, shutil, numpy as np, cv2
B=sys.argv[1]+'/'; y=np.load(B+'yard.npz'); J=json.load(open(B+'yard-pieces.json')); dot,s0,wide=float(y['dot']),float(y['s0']),float(y['wide'])
for a,b,d0,d1 in json.load(open(B+'yard.json')).get('seams',[]):
    for n in range(J['pieces']):
        i,j=int(round((a-s0)/dot))-n*J['step'],int(round((b-s0)/dot))-n*J['step']; f=f'{B}full/yard-{n}.png'; k=f'{B}full/yard-{n}-seam.png'
        if not (0<=i and j<J['step']): continue
        if not os.path.exists(k): shutil.copy(f,k)
        im=cv2.imread(k); r0,r1=int(round((wide-d1)/dot)),int(round((wide-d0)/dot)); w=j-i; q=im[r0:r1].astype(np.float32); left,right=q[:,i-w:i][:,::-1],q[:,j:j+w][:,::-1]; t=np.linspace(0,1,w)[None,:,None]; t=t*t*(3-2*t); new=left*(1-t)+right*t
        # the upper and lower edge of the strip go over softly
        e=np.clip(np.minimum(np.arange(r1-r0),np.arange(r1-r0)[::-1])/(.4/dot),0,1)[:,None,None]; q[:,i:j]=q[:,i:j]*(1-e)+new*e; im[r0:r1]=q.clip(0,255).round().astype(np.uint8); cv2.imwrite(f,im); print('piece',n,'columns',i,j,'rows',r0,r1)
