"""What a sun needs to know about every point of a filmed street, computed once (cpp/light.cpp): the turn of the surface, how much of the sky it sees, and the light it
got under the closed cloud of the film. The page then puts a sun anywhere (src/real-light.js): it divides the filmed picture by the cloud light and multiplies by the new one.
python light.py <clip> <world> <actors or -> <library> [check=60:21,240:7,...]   needs solid.npz (solid.py)
-> entry _light in <work>/<clip>/<world>/styles.pt; public/real/<clip>/caster.bin (surface that throws the shadows); light.json (light thrown back by the street)
check: full path tracing for these suns (azimuth:height) against the fast formula of the page"""
import sys, os, json, math, time, struct, numpy as np, torch
from common import *
from lightlib import *
c,world,actors,lib,*rest=sys.argv[1:]; o=dict(check='',faces='700000'); [o.__setitem__(*a.split('=',1)) for a in rest]; D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; s=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False)['splats']; f=D+world+'/styles.pt'; out=torch.load(f) if os.path.exists(f) else {}
for k in ('clear','gold'): out.pop(k,None)
for k,v in out.items():
    if 'flat' in v: v['world']=v.pop('flat'); v['users']=v.pop('users_flat')
    v.pop('share',None); v.pop('users_share',None)
p=s['means'].numpy().astype(np.float32); A=torch.load(D+actors+'/actors.pt',map_location='cpu',weights_only=False)['splats'] if actors!='-' else None; t0=time.time(); say=lambda *a: print(*a,round(time.time()-t0),'s',flush=True)
q=dict(np.load(D+'solid.npz')); g_=np.load(groundfile(c)); H_=g_['height']; hold=np.clip((.25-np.abs(q['v'][:,2]-H_[np.clip(((q['v'][:,1]-g_['y0'])/float(g_['step'])).astype(int),0,H_.shape[0]-1),np.clip(((q['v'][:,0]-g_['x0'])/float(g_['step'])).astype(int),0,H_.shape[1]-1)]))/.1,0,1).astype(np.float32)
# flat walls throw straight shadows (cpp/flat.cpp); the measured ground stays as it is
flat_=ctypes.CDLL(lib).flat; ad=lambda a: a.ctypes.data_as(ctypes.c_void_p); q['v']=np.ascontiguousarray(q['v']).copy(); flat_(ad(q['v']),ctypes.c_int64(len(q['v'])),ad(q['f']),ctypes.c_int64(len(q['f'])),150,ctypes.c_float(.3),40,ad(hold),ctypes.c_float(.6)); say('walls made flat')
w=Street(lib,q['v'],lin(q['c']),q['f']); w.own(CLOUD); w.light(CLOUD); q0=w.points(p,CLOUD,rays=96,sunrays=1); e0=q0['soft'].mean(1); say('cloud; points at a surface',round(float((q0['dist']>=0).mean()),2))
r=dict(normal=torch.from_numpy(np.where((q0['dist']<0)[:,None],0,q0['normal']).astype(np.float32)),open=torch.from_numpy(q0['open']),cloud=torch.from_numpy(e0.astype(np.float32)))
# A wall that was only seen from far away is crumpled: its parts point anywhere, some even away from the camera that saw them. What the film saw faces the camera.
# So the mean turn of the neighbourhood (cells of 40 cm, soft over about a metre) replaces turns that face away, and holds together places where the turns disagree
def repair(n,p,near):
    from scipy.ndimage import gaussian_filter
    z=np.load(D+'scene.npz'); K=z['K']; look=np.zeros((len(p),3),np.float32); P_=torch.from_numpy(p); sum_=torch.zeros(len(p),3)
    for i in range(0,len(z['keys']),12):
        R,C=torch.from_numpy(z['R'][i]).float(),torch.from_numpy(z['C'][i]).float(); e=P_-C; q=e@R.T; l=e.norm(dim=1).clamp(min=.3); ok=(q[:,2]>1.)&(l<70)&((q[:,0]*K[0,0]/q[:,2]+K[0,2]-W/2).abs()<W/2)&((q[:,1]*K[1,1]/q[:,2]+K[1,2]-H/2).abs()<H/2); sum_-=torch.where(ok,1/l**3,torch.zeros(()))[:,None]*e
    look=sum_.numpy(); size=np.linalg.norm(look,axis=1); seen=size>1e-6; look/=np.maximum(size,1e-9)[:,None]; f=(n*look).sum(1); flat_ground=np.abs(p[:,2]-H_[np.clip(((p[:,1]-g_['y0'])/float(g_['step'])).astype(int),0,H_.shape[0]-1),np.clip(((p[:,0]-g_['x0'])/float(g_['step'])).astype(int),0,H_.shape[1]-1)])<.25; use=near&seen&~flat_ground
    good=use&(f>.05); lo=p[use].min(0)-2; c_=((p-lo)/.4).astype(np.int64); dim=c_[use].max(0)+4; out=n.copy()
    # in slabs along x, so that the memory stays small
    for x0 in range(0,int(dim[0]),256):
        m=(c_[:,0]>=x0-6)&(c_[:,0]<x0+262)&use; 
        if not m.any(): continue
        k=c_[m]-[x0-6,0,0]; s_=(268,int(dim[1]),int(dim[2])); y0=k[:,1].min(); z0=k[:,2].min(); s_=(268,int(k[:,1].max()-y0)+5,int(k[:,2].max()-z0)+5); j=np.ravel_multi_index((k[:,0],k[:,1]-y0+2,k[:,2]-z0+2),s_); gm=good[m]; w_=np.clip(f[m][gm],0,1)+.1; num=np.prod(s_); G=[gaussian_filter(np.bincount(j[gm],w_*v,num).reshape(s_).astype(np.float32),1.3) for v in (*n[m][gm].T,np.ones(gm.sum()))]; me=np.stack([g.ravel()[j] for g in G[:3]],-1); tot=G[3].ravel()[j]; coh=np.linalg.norm(me,axis=1)/np.maximum(tot,1e-6); me/=np.maximum(np.linalg.norm(me,axis=1,keepdims=True),1e-9); a=np.clip((.85-coh)/.25,0,1); a=np.where(gm,a,1.); has=tot>1e-3; own=(c_[m][:,0]>=x0)&(c_[m][:,0]<x0+256)&has; r_=n[m]*(1-a[:,None])*gm[:,None]+me*a[:,None]; r_/=np.maximum(np.linalg.norm(r_,axis=1,keepdims=True),1e-6); i=np.flatnonzero(m)[own]; out[i]=(r_*(1-.45*np.clip((.8-coh)/.3,0,1))[:,None])[own]   # a short turn says: not sure
    say('turned towards the camera',int((use&~good).sum()),'of',int(use.sum()),'points; mean change',round(float(np.degrees(np.arccos(np.clip((out[use]*n[use]).sum(1)/np.maximum(np.linalg.norm(out[use],axis=1),1e-6),-1,1))).mean()),1),'degrees'); return out
r['normal']=torch.from_numpy(repair(r['normal'].numpy(),p,(q0['dist']>=0)).astype(np.float32))
if A is not None:
    # road users, in their own frame (forward, left, up): flat points know their turn, the others point away from the middle; the road below them takes light away
    from scipy.spatial.transform import Rotation as T
    j=A['oid'].round().long().numpy(); m=A['means'].numpy(); z=np.exp(A['scales'].numpy()); k=j.max()+1; u=A['quats'].numpy(); n=np.take_along_axis(T.from_quat(np.roll(u,-1,1)/np.linalg.norm(u,axis=1,keepdims=True)).as_matrix(),z.argmin(1)[:,None,None].repeat(3,1),2)[...,0]; mid=np.stack([np.bincount(j,m[:,i],k)/np.maximum(np.bincount(j,minlength=k),1) for i in range(3)],-1)[j]; d=(m-mid)*np.array([.5,1.2,1.4]); d/=np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6); n=np.where((n*d).sum(1,keepdims=True)<0,-n,n); flat=np.sort(z,1); sure=np.clip(1-flat[:,0]/np.maximum(flat[:,1],1e-6)*1.6,0,1)[:,None]; n=n*sure+d*(1-sure*.5); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6); low=np.clip(m[:,2]/.5,.25,1); op=(.5+.5*n[:,2])*low
    r.update(users_normal=torch.from_numpy(n.astype(np.float32)),users_open=torch.from_numpy(op.astype(np.float32)),users_cloud=torch.from_numpy(np.maximum(.95*op+.12*(.5-.5*n[:,2])*low,.15).astype(np.float32)))
out['_light']=r; torch.save(out,f)
# ---- the surface that throws shadows, lighter than the measured one
import fast_simplification
v,g=q['v'],q['f']; n=int(o['faces'])
if len(g)>n: v,g=fast_simplification.simplify(v.astype(np.float32),g.astype(np.int32),target_reduction=1-n/len(g),agg=4)
b=np.r_[v.min(0),v.max(0)].astype(np.float32); u=np.round((v-b[:3])/(b[3:]-b[:3])*65535).astype(np.uint16)
with open(OUT+'caster.bin','wb') as h: h.write(struct.pack('<III',0x31485354,len(v),len(g))+b.tobytes()+g.astype(np.uint32).tobytes()+u.tobytes()+np.full((len(v),3),128,np.uint8).tobytes())
say('caster',len(v),'corners',len(g),'faces',round(os.path.getsize(OUT+'caster.bin')/1e6,1),'MB')
# ---- light that the street throws back: under the cloud it is known; under a sun it grows with the light on level places
info={}
for a in [a for a in o['check'].split(',') if a]:
    az,he=map(float,a.split(':')); k=clear(az,he); w.light(k); i=np.random.default_rng(1).choice(len(p),400000,replace=False); q1=w.points(p[i],k,rays=128,sunrays=32); O=k.open(); level=k.light*max(k.sun[2],0)+O; b0=np.maximum(e0[i]-.95*q0['open'][i],0)/.95; b1=q1['soft']-O*q0['open'][i][:,None]; ok=b0>.02; near=k.light*(.5+.2*k.sun[2])+O; g_=float(((b1[ok]/near).mean(1)*b0[ok]).sum()/(b0[ok]**2).sum()); shot=Shot(k); grey=lambda x: enc(camera((x*shot.wb/np.maximum(e0[i],.13)[:,None]*.95*shot.e*.18).astype(np.float32))).mean(1)*255
    full=direct(q1,k)+q1['soft']; fast=direct(q1,k)+O*q0['open'][i][:,None]+b0[:,None]*near; e=np.abs(grey(fast)-grey(full)); info[f'{az:g}:{he:g}']=dict(back=round(g_,3),mean=round(float(e.mean()),1),most=round(float(np.quantile(e,.95)),1)); say('sun',a,'fast formula against path tracing, grey surface, steps of 255:',info[f'{az:g}:{he:g}'])
json.dump(info,open(OUT+'light.json','w')); w.close()
