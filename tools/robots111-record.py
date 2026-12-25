# Records phase-locked mean gait cycles, a standing pose and push-falls from the Unitree policies (see robots111-sim.py).
# Output: JSON with, per robot, a (vx,wz) grid of 48-frame cycles (60 Hz, period 0.8 s = the policy clock), plus falls.
import sys, json, numpy as np, warnings, importlib.util, mujoco
warnings.filterwarnings('ignore')
here=sys.argv[0].rsplit('/',1)[0].rsplit('\\',1)[0]
spec=importlib.util.spec_from_file_location('sim',here+'/robots111-sim.py'); sim=importlib.util.module_from_spec(spec); spec.loader.exec_module(sim)
root=sys.argv[1]; out=sys.argv[2]
N=48; T=0.8; FR=60
VX=[0,0.2,0.4,0.6,0.8,1.0,1.2]; WZ=[-0.8,-0.4,0,0.4,0.8]
def quat_rpy(q):  # w,x,y,z -> yaw,pitch,roll (ZYX)
  w,x,y,z=q.T
  yaw=np.arctan2(2*(w*z+x*y),1-2*(y*y+z*z)); pit=np.arcsin(np.clip(2*(w*y-z*x),-1,1)); rol=np.arctan2(2*(w*x+y*z),1-2*(x*x+y*y))
  return yaw,pit,rol
def interp(t,tt,a):
  i=np.clip(np.searchsorted(tt,t)-1,0,len(tt)-2); f=((t-tt[i])/(tt[i+1]-tt[i]))[:,None] if a.ndim>1 else (t-tt[i])/(tt[i+1]-tt[i])
  return a[i]*(1-f)+a[i+1]*f
def rz(a,v): c,s=np.cos(a),np.sin(a); return np.stack([c*v[...,0]-s*v[...,1],s*v[...,0]+c*v[...,1]],-1)
def cycle(r,nj,t0=7.2,ncyc=8):
  tt=r[:,0]; pos=r[:,1:4]; q=r[:,4:8]; jq=r[:,8:8+nj]
  yaw,pit,rol=quat_rpy(q); yaw=np.unwrap(yaw)
  J=[];Z=[];P=[];R=[];Dx=[];Dy=[];Dyaw=[]
  for c in range(ncyc):
    ts=t0+c*T+np.arange(N+1)*T/N
    j=interp(ts,tt,jq); p=interp(ts,tt,pos); ya=interp(ts,tt,yaw); pi=interp(ts,tt,pit); ro=interp(ts,tt,rol)
    d=rz(-ya[0],p[:,:2]-p[0,:2]); J.append(j);Z.append(p[:,2]);P.append(pi);R.append(ro);Dx.append(d[:,0]);Dy.append(d[:,1]);Dyaw.append(ya-ya[0])
  A=lambda l:np.mean(l,0); S=lambda l:np.std(l,0)
  J,Z,P,R,Dx,Dy,Dyaw=map(A,(J,Z,P,R,Dx,Dy,Dyaw)) if False else (A(J),A(Z),A(P),A(R),A(Dx),A(Dy),A(Dyaw))
  return dict(J=J,Z=Z,P=P,R=R,Dx=Dx,Dy=Dy,Dyaw=Dyaw)
def finish(cy,nj):
  # remove the nominal arc (constant body-frame velocity u, yaw rate w) -> periodic oscillation in the nominal heading frame
  Dx,Dy,Dyaw=cy['Dx'],cy['Dy'],cy['Dyaw']; tau=np.arange(N+1)*T/N; w=Dyaw[-1]/T
  if abs(w)>1e-3:
    sn=np.sin(w*tau)/w; cs=(1-np.cos(w*tau))/w
  else: sn=tau; cs=0*tau
  M=np.array([[sn[-1],-cs[-1]],[cs[-1],sn[-1]]]); u=np.linalg.solve(M,[Dx[-1],Dy[-1]])
  ax=sn*u[0]-cs*u[1]; ay=cs*u[0]+sn*u[1]
  ox=Dx-ax; oy=Dy-ay; o=rz(-w*tau,np.stack([ox,oy],-1)); yo=Dyaw-w*tau
  # close the loop: the linear leftover (end - start) is spread over the cycle
  def close(a): return a[:N]-(a[N]-a[0])*np.arange(N)/N
  jj=cy['J'][:N]-(cy['J'][N]-cy['J'][0])[None]*(np.arange(N)/N)[:,None]
  return dict(u=u.tolist(),w=float(w),J=jj,Z=close(cy['Z']),P=close(cy['P']),R=close(cy['R']),YO=close(yo),OX=close(o[:,0]),OY=close(o[:,1]),
    jerr=float(np.abs(cy['J'][N]-cy['J'][0]).max()))
res={}
for rb,nj,lim in [('g1',12,0.55),('h1',10,0.8)]:
  R={'nj':nj,'cells':{},'falls':[]}
  for vx in VX:
    for wz in WZ:
      if vx==0 and wz==0: continue
      r=sim.run(root,rb,[(3,0,0,0),(12,vx,0,wz)])
      ok=r[:,3].min()>lim
      if not ok: print(rb,vx,wz,'FELL'); R['cells'][f'{vx}_{wz}']=None; continue
      cy=cycle(r,nj); f=finish(cy,nj)
      # cycle-to-cycle repeatability: std over cycles of joint angles at the same phase
      f['J']=f['J'].tolist(); 
      for k in 'Z P R YO OX OY'.split(): f[k]=f[k].tolist()
      R['cells'][f'{vx}_{wz}']=f
      print(rb,vx,wz,'u=%.3f,%.3f w=%.3f'%(f['u'][0],f['u'][1],f['w']),'loop jerr %.4f'%f['jerr'])
  # standing: policy at cmd 0, mean pose over 8 s
  r=sim.run(root,rb,[(16,0,0,0)]); s=r[:,0]>8
  jm=r[s,8:8+nj].mean(0); 
  # symmetrise left/right (mirror sign for roll and yaw joints)
  n=nj//2; sg=np.array([1,-1,-1,1,1,-1] if nj==12 else [-1,-1,1,1,1]); L=jm[:n]; Rr=jm[n:]
  sym=(L+Rr*sg)/2; stand=np.concatenate([sym,sym*sg])
  R['stand']=dict(J=stand.tolist(),Z=float(r[s,3].mean()),P=float(0),R=0.0)
  print(rb,'stand',np.round(stand,3),'z',R['stand']['Z'])
  # falls: push at a cycle start while walking 0.6, four directions in the body frame
  for name,f in [('front',(-1,0)),('back',(1,0)),('left',(0,-1)),('right',(0,1))]:
    pass
  res[rb]=R
json.dump(res,open(out,'w'))
