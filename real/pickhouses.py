"""House bodies from corner points that were picked in the film pictures (for houses whose walls are too little seen for a measured plane).
python pickhouses.py <clip> <folder with yard.npz, picks.json>   -> picked.json (bodies like houses.json)
picks.json: {name: {s:[s0,s1], d: distance of the street wall, ridge: x|y, start: {Lx,Ly,eh (eaves above the ground),tilt}, over?: [eaves, verge] overhang, see: {picture: {point: [u,v], line: [[u,v],..]}}}}
points: A street-near, B street-far, C back-far, D back-near corner of the eaves; R, Q near/front and other end of the ridge (all with the overhang of the roof); small letters: the same corners of the walls at the eaves; a0,b0,d0 on the ground. A line has two points as its name (AB, BR, ..)"""
import sys, json, math, numpy as np
from scipy.optimize import least_squares
from common import *
c,B=sys.argv[1:3]; B+='/'; D=WORK+c+'/'; z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz'); R,C,K=ps['R'],ps['C'],z['K']; y=np.load(B+'yard.npz'); ws,wp,wt=y['ws'],y['wp'],y['wt']; Z,s0,CE,WD=y['Z'],float(y['s0']),float(y['cell']),float(y['wide'])
def place(s,d): p=np.array([np.interp(s,ws,wp[:,k]) for k in (0,1)]); t=np.array([np.interp(s,ws,wt[:,k]) for k in (0,1)]); t/=np.linalg.norm(t); return p+np.array([-t[1],t[0]])*d,t
def ground(s,d): return float(Z[min(max(int((s-s0)/CE),0),Z.shape[0]-1),min(max(int((d+WD)/CE),0),Z.shape[1]-1)])
def body(x,side,ridge,g):
    ox,oy,a,Lx,Ly,e,t=x; X=np.array([math.cos(a),math.sin(a)]); Y=np.array([-X[1],X[0]])*side; return dict(o=np.array([ox,oy]),X=X,Y=Y,Lx=Lx,Ly=Ly,eaves=e,tilt=t,ridge=ridge,ground=g)
def points(h,over):
    oe,ov=over; L,Q,e,t=h['Lx'],h['Ly'],h['eaves'],math.tan(math.radians(h['tilt'])); p=lambda x,y,zz: np.r_[h['o']+h['X']*x+h['Y']*y,zz]; top=e+(L if h['ridge']=='y' else Q)/2*t; low=e-oe*t; ex,ey=(oe,ov) if h['ridge']=='y' else (ov,oe)
    r=dict(A=p(-ex,-ey,low),B=p(L+ex,-ey,low),C=p(L+ex,Q+ey,low),D=p(-ex,Q+ey,low),a=p(0,0,e),b=p(L,0,e),c=p(L,Q,e),d=p(0,Q,e),a0=p(0,0,h['ground']),b0=p(L,0,h['ground']),d0=p(0,Q,h['ground'])); r.update(dict(R=p(L/2,-ov,top),Q=p(L/2,Q+ov,top)) if h['ridge']=='y' else dict(R=p(-ov,Q/2,top),Q=p(L+ov,Q/2,top))); return r
def pix(i,p): q=(p-C[i])@R[i].T; w=max(q[2],.3); return np.array([q[0]/w*K[0,0]+K[0,2],q[1]/w*K[1,1]+K[1,2]])
out=[]
for n,q in json.load(open(B+'picks.json')).items():
    side=1 if q['d']>0 else -1; o,t=place(q['s'][0],q['d']); a=math.atan2(t[1],t[0])+math.radians(q.get('turn',0)); st=q['start']; g=ground(np.mean(q['s']),q['d']-side*.5)+q.get('up',0); x0=np.array([o[0],o[1],a,st.get('Lx',q['s'][1]-q['s'][0]),st['Ly'],g+st['eh'],st['tilt']]); wd=np.array([1/20.,1/20.,1/math.radians(q.get('free',6)),1/2.,1/2.,1/.8,1/5.])*q.get('stay',1.); over=q.get('over',[.7,.7])
    def f(x):
        P=points(body(x,side,q['ridge'],g),over); r=[]
        for i,see in q['see'].items():
            i=int(i)
            for k,v in see.items():
                if len(k)==2 and k[1]!='0':
                    a_,b_=pix(i,P[k[0]]),pix(i,P[k[1]]); d_=(b_-a_)/max(np.linalg.norm(b_-a_),1e-6); r+=[((np.array(w)-a_)@np.array([-d_[1],d_[0]]))/4 for w in v]
                else: r+=list((pix(i,P[k])-np.array(v))/4)
        return np.r_[r,(x-x0)*wd]
    s=least_squares(f,x0,loss='soft_l1',x_scale=1/wd); h=body(s.x,side,q['ridge'],g-.15); e=f(s.x)[:-7]*4; h.update(name=n,o=h['o'].tolist(),X=h['X'].tolist(),Y=h['Y'].tolist(),**({'chimneys':q['chimneys']} if 'chimneys' in q else {})); out.append(h); print(f"{n:4s} error {np.abs(e).mean():5.1f} max {np.abs(e).max():5.1f} px | Lx {h['Lx']:.1f} Ly {h['Ly']:.1f} eaves above ground {h['eaves']-g:.1f} tilt {h['tilt']:.0f} moved {np.hypot(*(s.x[:2]-x0[:2])):.1f} m turned {math.degrees(s.x[2]-x0[2]):.0f} | corner s {ws[np.linalg.norm(wp-s.x[:2],axis=1).argmin()]:.0f} d {side*np.linalg.norm(wp-s.x[:2],axis=1).min():.1f} ground {g:.1f}")
json.dump(out,open(B+'picked.json','w'),indent=1,default=float)
