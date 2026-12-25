# Records pushes: a stumble (recovered) and falls in four directions. After the robot tilts beyond 0.6 rad the joints go limp
# (PD gains x0.03), as after a protective stop. Time 0 = start of the push, at the start of a gait cycle (phase 0) at 0.6 m/s.
import sys, json, numpy as np, warnings, importlib.util, mujoco, yaml
import torch.jit
warnings.filterwarnings('ignore')
import torch
here=sys.argv[0].rsplit('/',1)[0].rsplit('\\',1)[0]
spec=importlib.util.spec_from_file_location('sim',here+'/robots111-sim.py'); sim=importlib.util.module_from_spec(spec); spec.loader.exec_module(sim)
root=sys.argv[1]; out=sys.argv[2]
def run(robot,force,dirv,dur=0.25,vx=0.6,t_push=8.0,t_end=12.0,limp=True):
  cfg=yaml.safe_load(open(f"{root}/deploy/deploy_mujoco/configs/{robot}.yaml"))
  pol=torch.jit._serialization.load(f"{root}/deploy/pre_train/{robot}/motion.pt")
  m=mujoco.MjModel.from_xml_path(cfg["xml_path"].replace("{LEGGED_GYM_ROOT_DIR}",root)); d=mujoco.MjData(m); m.opt.timestep=cfg["simulation_dt"]
  na=cfg["num_actions"]; kp=np.array(cfg["kps"],np.float32); kd=np.array(cfg["kds"],np.float32); da=np.array(cfg["default_angles"],np.float32)
  cs=np.array(cfg["cmd_scale"],np.float32); dec=cfg["control_decimation"]; dt=cfg["simulation_dt"]
  act=np.zeros(na,np.float32); tgt=da.copy(); obs=np.zeros(cfg["num_obs"],np.float32); counter=0; rec=[]; limped=False; fell_t=None
  while counter*dt<t_end:
    t=counter*dt; cmd=np.array([0,0,0] if t<3 else [vx,0,0],np.float32)
    k=0.03 if limped else 1.0
    d.ctrl[:]=(tgt-d.qpos[7:])*kp*k-d.qvel[6:]*kd*(0.5 if limped else 1)
    d.xfrc_applied[:]=0
    if t_push<=t<t_push+dur: d.xfrc_applied[1,0]=force*dirv[0]; d.xfrc_applied[1,1]=force*dirv[1]
    mujoco.mj_step(m,d); counter+=1
    if limp and not limped and t>t_push and -sim.grav(d.qpos[3:7])[2]<np.cos(0.6): limped=True; fell_t=t
    rec.append(np.concatenate([[counter*dt],d.qpos.copy()]))
    if counter%dec==0:
      ph=(counter*dt)%0.8/0.8
      obs[:3]=d.qvel[3:6]*cfg["ang_vel_scale"]; obs[3:6]=sim.grav(d.qpos[3:7]); obs[6:9]=cmd*cs
      obs[9:9+na]=(d.qpos[7:]-da)*cfg["dof_pos_scale"]; obs[9+na:9+2*na]=d.qvel[6:]*cfg["dof_vel_scale"]; obs[9+2*na:9+3*na]=act
      obs[9+3*na:11+3*na]=[np.sin(2*np.pi*ph),np.cos(2*np.pi*ph)]
      act=pol(torch.from_numpy(obs).unsqueeze(0)).detach().numpy().squeeze(); tgt=act*cfg["action_scale"]+da
  return np.array(rec),fell_t
def yawof(q): w,x,y,z=q; return np.arctan2(2*(w*z+x*y),1-2*(y*y+z*z))
def pack(r,nj,t_push=8.0,T=3.2):
  tt=r[:,0]; ts=t_push+np.arange(int(T*60))/60
  i=np.clip(np.searchsorted(tt,ts)-1,0,len(tt)-2); f=((ts-tt[i])/(tt[i+1]-tt[i]))[:,None]; q=r[i,1:]*(1-f)+r[i+1,1:]*f
  q[:,3:7]/=np.linalg.norm(q[:,3:7],axis=1)[:,None]
  y0=yawof(q[0,3:7]); c,s=np.cos(-y0),np.sin(-y0)
  p=q[:,:3].copy(); p[:,:2]=(p[:,:2]-p[0,:2])@np.array([[c,s],[-s,c]]).T
  # orientation in heading frame: qh = Rz(-y0) * q
  hq=np.array([np.cos(-y0/2),0,0,np.sin(-y0/2)]); w1,x1,y1,z1=hq
  qq=q[:,3:7]; w2,x2,y2,z2=qq.T
  o=np.stack([w1*w2-x1*x2-y1*y2-z1*z2,w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2],1)
  o*=np.sign(o[:,:1]+1e-9)
  return dict(J=q[:,7:7+nj].tolist(),P=p.tolist(),Q=o.tolist())
res={}
for rb,nj in [('g1',12),('h1',10)]:
  res[rb]={}
  # stumble: biggest push from behind (-> forward) that is recovered
  best=None
  for F in [60,100,140,180,220,260,300,360]:
    r,ft=run(rb,F,(1,0),limp=False)
    if r[:,3].min()>(0.55 if nj==12 else 0.8) and r[-1,3]>(0.7 if nj==12 else 0.95): best=(F,r)
  print(rb,'stumble force',best[0] if best else None)
  if best: res[rb]['stumble']=dict(force=best[0],**pack(best[1],nj))
  for name,dv in [('front',(1,0)),('back',(-1,0)),('left',(0,1)),('right',(0,-1))]:
    got=None
    for F in [250,350,500,700,1000,1400]:
      r,ft=run(rb,F,dv)
      if ft is not None: got=(F,r,ft); break
    if got is None: print(rb,name,'NO FALL'); continue
    print(rb,name,'fall force',got[0],'limp at',round(got[2]-8,2),'final z',got[1][-1,3])
    res[rb][name]=dict(force=got[0],tlimp=got[2]-8.0,**pack(got[1],nj))
json.dump(res,open(out,'w'))
