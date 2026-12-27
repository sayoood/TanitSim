"""Planes of the houses beside a filmed street from the measured surface (solid.npz): direction and place of the two seen walls, eaves, slope of the roof, ridge. A look at the numbers and at the film
pictures decides what goes into houses.json (blender/houses.py); houses with too little measured wall are picked in the pictures instead (pickhouses.py).
python planes.py <clip> <folder with way.npz>"""
import sys,os; import json,numpy as np; from common import *; from scipy.spatial import cKDTree
clip,B=sys.argv[1:3]; B+='/'; D=WORK+clip+'/'; q=np.load(D+'solid.npz'); V,F=q['v'],q['f']; w=np.load(B+'way.npz'); g=np.load(groundfile(clip)); tri=V[F]; c=tri.mean(1); n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]); a=np.linalg.norm(n,axis=1); n/=np.maximum(a,1e-12)[:,None]; a/=2
dist,i=cKDTree(w['p']).query(c[:,:2]); r=c[:,:2]-w['p'][i]; s=w['s'][i]+(r*w['t'][i]).sum(1); d=w['t'][i,0]*r[:,1]-w['t'][i,1]*r[:,0]
gz=lambda p: float(g['height'][int((p[1]-g['y0'])/g['step']),int((p[0]-g['x0'])/g['step'])])
H=dict(L1=(36,50,6.4,19),L3=(53,61,9,16),L4=(68,81,8.5,17),L5=(136,148,9.8,20),L6=(153,165,12,20),L7=(169,181,10.8,20),L8=(184,197,9,16),L9=(206,226,8.8,17),L10=(250,264,11.5,22),L11=(306,314,13.8,22),L12=(387,402,16.5,28),R1=(22,31,-8.6,-16),R2=(48,60,-7.4,-20),R3=(64,77,-4.5,-17),R4=(113,125,-14,-26),R5=(131,142,-7.4,-20),R6=(143,158,-3.8,-9),R7=(188,198,-9.3,-18),R8=(208,220,-4,-15),R9=(231,250,-3.4,-15),R10=(273,288,-9.4,-22),R11=(309,323,-3.6,-15),R12=(375,390,-10,-22),R13=(397,411,-9,-16))
def plane(p,m,area,tol=.12,rounds=400,seed=0):
    """biggest plane among faces with these centres and turns"""
    R=np.random.default_rng(seed); best=(0,None)
    if len(p)<30: return None
    for k in R.choice(len(p),min(rounds,len(p)),p=area/area.sum(),replace=False):
        e=(np.abs((p-p[k])@m[k])<tol)&(m@m[k]>.94); t=area[e].sum()
        if t>best[0]: best=(t,e)
    e=best[1]
    for _ in range(3): o=np.average(p[e],axis=0,weights=area[e]); u,sv,vt=np.linalg.svd((p[e]-o)*np.sqrt(area[e])[:,None],full_matrices=False); m0=vt[2]*np.sign(vt[2]@np.average(m[e],axis=0,weights=area[e])); e=(np.abs((p-o)@m0)<tol)&(m@m0>.9)
    return dict(n=m0,o=o,area=float(area[e].sum()),pts=p[e])
out={}
for name,(s0,s1,d0,d1) in H.items():
    lo,hi=min(d0,d1)-1.5,max(d0,d1)+1.; box=(s>s0-2)&(s<s1+2)&(d>lo)&(d<hi); j=np.flatnonzero(box); k=int(np.abs(w['s']-(s0+s1)/2).argmin()); T=w['t'][k]; N=np.array([-T[1],T[0]])*np.sign(-d0); G=gz(w['p'][k]); p,m,ar=c[j],n[j],a[j]; up=np.abs(m[:,2]); wallq=(up<.3)&(p[:,2]>G+1.)
    st=wallq&((m[:,:2]@N)>.7); nr=wallq&((m[:,:2]@-T)>.7); rf=(up>.35)&(up<.97)&(p[:,2]>G+2.6)&(m[:,2]>0); W1=plane(p[st],m[st],ar[st]); W2=plane(p[nr],m[nr],ar[nr]); P1=plane(p[rf],m[rf],ar[rf],.15); P2=None
    if P1 is not None: e=rf.copy(); e[rf]=~((np.abs((p[rf]-P1['o'])@P1['n'])<.25)&(m[rf]@P1['n']>.9)); P2=plane(p[e],m[e],ar[e],.15) if e.sum()>50 else None
    line=f'{name:4s}'
    for t,W in (('street',W1),('near',W2),('roof',P1),('roof2',P2)):
        if W is None: line+=f' | {t} -'; continue
        x=W['pts']; al=(x[:,:2]-w['p'][k])@T+w['s'][k]; dd=(x[:,:2]-w['p'][k])@np.array([-T[1],T[0]]); pc=lambda v: tuple(np.percentile(v,[2,98]).round(1)); ang=np.degrees(np.arctan2(W['n']@np.r_[np.array([-T[1],T[0]]),0],W['n']@np.r_[T,0])); line+=f" | {t} {W['area']:.0f} m2 turn {ang:.0f} tilt {np.degrees(np.arccos(abs(W['n'][2]))):.0f} s {pc(al)} d {pc(dd)} h {pc(x[:,2]-G)}"
        out.setdefault(name,{})[t]=dict(n=W['n'].tolist(),o=W['o'].tolist(),area=W['area'],s=pc(al),d=pc(dd),h=pc(x[:,2]-G))
    out.setdefault(name,{})['ground']=G; print(line)
json.dump(out,open(B+'planes.json','w'),indent=1,default=float)
