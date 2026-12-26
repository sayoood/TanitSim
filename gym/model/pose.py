"""Body poses of the rest posture, for the pictures and the baked shadows:  python pose.py <unitree_ros/robots> <g1.json> <pose.json>"""
import sys, os, json, mujoco
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import build_model as B
robots, info, out = sys.argv[1:4]; spec = B.build(robots); B.fit(spec); m = spec.compile(); d = mujoco.MjData(m); G = json.load(open(info))
for n, v in zip(G['joints'], G['engine_q0'][6:]): d.qpos[m.joint(n+'_joint').qposadr[0]] = v
for n, v in zip(('x', 'y', 'z', 'rx', 'ry', 'rz'), G['engine_q0'][:6]): d.qpos[m.joint('seat_'+n).qposadr[0]] = v
mujoco.mj_kinematics(m, d); b = [m.body(x).id for x in G['bodies']]; json.dump(dict(p=d.xpos[b].tolist(), R=d.xmat[b].tolist()), open(out, 'w'))
