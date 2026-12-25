# Runs Unitree's pre-trained walking policies (unitree_rl_gym, BSD-3) in MuJoCo, exactly as deploy_mujoco.py does,
# and records the state at every physics step. Usage: python robots111-sim.py <rl_gym_dir> <g1|h1> <out.npz> <schedule>
# schedule: "dur:vx:vy:wz,dur:vx:vy:wz,..." (seconds, m/s, m/s, rad/s)
import sys, numpy as np, mujoco, torch, yaml
import torch.jit
def grav(q):
  w,x,y,z=q
  return np.array([2*(-z*x+w*y),-2*(z*y+w*x),1-2*(w*w+z*z)])
def run(root, robot, sched, push=None, seed=0):
  cfg=yaml.safe_load(open(f"{root}/deploy/deploy_mujoco/configs/{robot}.yaml"))
  pol=torch.jit._serialization.load(f"{root}/deploy/pre_train/{robot}/motion.pt")
  xml=cfg["xml_path"].replace("{LEGGED_GYM_ROOT_DIR}",root)
  m=mujoco.MjModel.from_xml_path(xml); d=mujoco.MjData(m); m.opt.timestep=cfg["simulation_dt"]
  na=cfg["num_actions"]; kp=np.array(cfg["kps"],np.float32); kd=np.array(cfg["kds"],np.float32); da=np.array(cfg["default_angles"],np.float32)
  cs=np.array(cfg["cmd_scale"],np.float32); dec=cfg["control_decimation"]; dt=cfg["simulation_dt"]
  act=np.zeros(na,np.float32); tgt=da.copy(); obs=np.zeros(cfg["num_obs"],np.float32)
  rec=[]; counter=0; t_end=sum(s[0] for s in sched); cmd=np.zeros(3,np.float32)
  cum=np.cumsum([s[0] for s in sched])
  while counter*dt<t_end:
    t=counter*dt; i=int(np.searchsorted(cum,t,side='right')); i=min(i,len(sched)-1); cmd=np.array(sched[i][1:4],np.float32)
    d.ctrl[:]=(tgt-d.qpos[7:])*kp-d.qvel[6:]*kd
    if push and push[0]<=t<push[0]+push[1]: d.xfrc_applied[1,:3]=push[2]
    else: d.xfrc_applied[:]=0
    mujoco.mj_step(m,d); counter+=1
    rec.append(np.concatenate([[counter*dt],d.qpos.copy(),cmd]))
    if counter%dec==0:
      qj=(d.qpos[7:]-da)*cfg["dof_pos_scale"]; dqj=d.qvel[6:]*cfg["dof_vel_scale"]
      ph=(counter*dt)%0.8/0.8
      obs[:3]=d.qvel[3:6]*cfg["ang_vel_scale"]; obs[3:6]=grav(d.qpos[3:7]); obs[6:9]=cmd*cs
      obs[9:9+na]=qj; obs[9+na:9+2*na]=dqj; obs[9+2*na:9+3*na]=act; obs[9+3*na:11+3*na]=[np.sin(2*np.pi*ph),np.cos(2*np.pi*ph)]
      act=pol(torch.from_numpy(obs).unsqueeze(0)).detach().numpy().squeeze()
      tgt=act*cfg["action_scale"]+da
  return np.array(rec)
if __name__=="__main__":
  root,robot,out,sc=sys.argv[1:5]
  sched=[tuple(float(x) for x in p.split(':')) for p in sc.split(',')]
  r=run(root,robot,sched); np.save(out,r); print(r.shape, 'final z',r[-1,3],'x',r[-1,1],'y',r[-1,2])
