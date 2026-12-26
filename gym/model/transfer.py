"""Runs a trained TanitGym policy in MuJoCo (1 ms steps, official Unitree model): physics the policy has never seen.
  python transfer.py --robots <unitree_ros/robots> --policy p.bin --traces drives.bin [--full] [--real <TanitDriverBot real_drives>] [--video out.mp4]"""
import argparse, struct, os, sys, json, glob, csv, numpy as np, mujoco
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import build_model as B
ap = argparse.ArgumentParser(); [ap.add_argument('--'+n) for n in ('robots', 'policy', 'traces', 'real', 'video', 'info', 'log')]; ap.add_argument('--full', action='store_true'); ap.add_argument('--secs', type=float, default=55); ap.add_argument('--ffb', type=float, default=2.); ap.add_argument('--sub', type=float, default=.001); ap.add_argument('--only', type=int, default=-1); A = ap.parse_args()
raw = open(A.policy, 'rb').read(); mg, no, na, h1, h2, npar, goal, it, steps = struct.unpack('<4s7id', raw[:40]); f = np.frombuffer(raw[40:], '<f4'); om, os_, P = f[:no], f[no:2*no], f[2*no:]
def layers(q):
    out = []
    for o, i in ((h1, no), (h2, h1), (na, h2)): out.append((q[:o*i].reshape(o, i), q[o*i:o*i+o])); q = q[o*(i+1):]
    return out
Ls = layers(P); act = lambda x: np.where(x > 0, x, x/(1-np.minimum(x, 0)))
def policy(o):
    x = np.clip((o-om)*os_, -6, 6)
    for k, (w, b) in enumerate(Ls): x = w@x+b; x = act(x) if k < 2 else x
    return x
info = json.load(open(A.info)) if A.info else None
spec = B.build(A.robots, A.full); pose = B.fit(spec); q0d, u0d, seat = B.settle(B.build(A.robots) if False else spec, pose) if not A.full else (None, None, None)
if A.full: s2 = B.build(A.robots); p2 = B.fit(s2); q0d, u0d, seat = B.settle(s2, p2)
m = spec.compile(); d = mujoco.MjData(m); m.opt.timestep = A.sub; jid = [m.joint(m.actuator_trnid[a, 0]) for a in range(m.nu)]; qa = np.array([int(j.qposadr[0]) for j in jid]); va = np.array([int(j.dofadr[0]) for j in jid]); names = [m.actuator(a).name for a in range(m.nu)]
if info: q0 = np.array(info['engine_q0'][6:]); u0 = np.array(info['engine_u0'][6:]); scale = np.array(info['scale']); assert info['joints'] == names
wq, tq_, bq = [int(m.joint(n).qposadr[0]) for n in ('wheel', 'throttle', 'brake')]; wv, tv, bv = [int(m.joint(n).dofadr[0]) for n in ('wheel', 'throttle', 'brake')]
lo, hi = m.jnt_range[[j.id for j in jid]].T; jw = m.joint('wheel').id; wl, wr = m.body('left_wrist_yaw_link').id, m.body('right_wrist_yaw_link').id; RW = B.Ry(B.WHEEL_TILT); up = RW[:, 2]
def angle(b, s): c = d.xpos[b]+d.xmat[b].reshape(3, 3)@np.array([.106, -.038*s, 0])-B.WHEEL_C; return np.arctan2(c@up, c[1])
def setk(a): m.jnt_stiffness[jw] = (.22+a) if np.ndim(m.jnt_stiffness) == 1 else [.22+a, 0, 0]; m.dof_damping[wv] = .045+.05*a
foam = B.Foam(m, pose['cushion_z']); gid = {g: m.geom(g).name for g in range(m.ngeom)}; bname = [m.body(m.geom_bodyid[g]).name for g in range(m.ngeom)]
def forces():
    h = np.zeros(2); ft = np.zeros(2); heel = 0.; f6 = np.zeros(6)
    for k in range(d.ncon):
        c = d.contact[k]; a, b = c.geom1, c.geom2; n = gid[a]+' '+gid[b]; o = bname[a] if bname[a] not in ('wheel', 'throttle', 'brake', 'world') else bname[b]; mujoco.mj_contactForce(m, d, k, f6)
        if 'rim' in n or 'spoke' in n: h[0 if o.startswith('left') else 1] += f6[0]
        elif 'throttle' in n: ft[0] += f6[0]
        elif 'brake' in n: ft[1] += f6[0]
        elif 'heel' in n: heel += f6[0]
    return h, ft, heel
ahead = (0., .1, .25, .5, .9)
def run(tr, hz, secs, frames=None, push=0):
    mujoco.mj_resetData(m, d); d.qpos[qa] = q0
    for n, v in zip(('x','y','z','rx','ry','rz'), seat): d.qpos[m.joint('seat_'+n).qposadr[0]] = v
    d.ctrl[:] = u0; mujoco.mj_forward(m, d); ph0 = [np.deg2rad(8), np.pi-np.deg2rad(8)]; ph0 = [angle(wl, 1), angle(wr, -1)]; a = np.zeros(na); log = []; h, ft, heel = forces(); slip = np.zeros(2); lost = 0
    def ref(t): q = min(max(t, 0)*hz, len(tr)-2); i = int(q); r = tr[i]+(tr[i+1]-tr[i])*(q-i); g = t*t*(3-2*t) if t < 1 else 1; return np.r_[r[:3]*g, r[3]]
    for i in range(int(secs/.02)):
        t = i*.02; R = [ref(t+x) for x in ahead]; q = d.qpos[qa]; v = d.qvel[va]; w = d.qpos[wq]; p = np.array([d.qpos[tq_], d.qpos[bq]])/.436
        o = np.concatenate([q-q0, v*.1, a*.3, [w, d.qvel[wv]*.2, p[0], d.qvel[tv]*.2, p[1], d.qvel[bv]*.2], R[0][:3], [(R[0][0]-w)*3, (R[0][1]-p[0])*2, (R[0][2]-p[1])*2], [(R[1][0]-R[0][0])*2], *[[(R[k][0]-R[0][0])*2, R[k][1], R[k][2]] for k in (2, 3, 4)], np.minimum(h*.02, 3), np.minimum(ft*.05, 4), slip*2, [A.ffb*.3, heel*.01]]); o = np.r_[o, np.zeros(no-len(o))]
        a = np.clip(policy(o), -6, 6); d.ctrl[:] = np.clip(u0+a*scale, lo-.3, hi+.3); setk(A.ffb*min(.4+R[0][3]*.06, 1.4)); n = int(round(.02/A.sub))
        for k in range(n): foam.apply(m, d); mujoco.mj_step(m, d)
        h, ft, heel = forces(); w = d.qpos[wq]; slip = np.array([(angle(b, s)-z-w+np.pi) % (2*np.pi)-np.pi for b, s, z in ((wl, 1, ph0[0]), (wr, -1, ph0[1]))]); r = ref(t+.02); log.append([r[0], w, r[1], d.qpos[tq_]/.436, r[2], d.qpos[bq]/.436, *slip, *h, *ft]); lost = lost+1 if min(h) < 1 else 0
        if frames is not None: frames(i, r)
        if lost > 50: break
    return np.array(log)
def show(name, L, secs): e = L[50:]; rm = lambda a, b: np.sqrt(((e[:, a]-e[:, b])**2).mean()); print('%-44s %4.0f s  steering error %.2f deg (range %.0f), throttle %.3f, brake %.3f, hand slip %.1f deg, grip %.0f N%s' % (name, len(L)*.02, np.rad2deg(rm(0, 1)), np.rad2deg(np.ptp(e[:, 0])), rm(2, 3), rm(4, 5), np.rad2deg(np.abs(e[:, 6:8]).mean()), e[:, 8:10].mean(), '' if len(L)*.02 > secs-.1 else '   LOST THE WHEEL'), flush=True); return [np.rad2deg(rm(0, 1)), rm(2, 3), rm(4, 5)]
if __name__ == '__main__':
    res = {}; b = open(A.traces, 'rb').read(); n, L, hz, train = struct.unpack('<4i', b[4:20]); T = np.frombuffer(b[32:], '<i2').reshape(n, L, 4)/np.array([8192, 32767, 32767, 256.]); lst = json.load(open(A.traces.replace('.bin', '-list.json')))['list']
    print('MuJoCo %s, step %g ms, %s' % (mujoco.__version__, A.sub*1000, 'official collision meshes on the hands, wheel with spokes' if A.full else 'contact spheres'))
    logs = []; seen = []
    for k in range(train, n):
        if A.only >= 0 and k-train != A.only: continue
        if any(np.abs(T[k]-T[j]).max() < 1e-3 for j in seen): continue        # the same drive twice counts once
        seen.append(k)
        r = run(T[k], hz, A.secs); logs.append(dict(name=lst[k]['name'], real=False, log=np.round(r, 5).tolist())); res[lst[k]['name']+' %d' % lst[k]['seed']] = show('unseen place: '+lst[k]['name']+' %d' % lst[k]['seed'], r, A.secs)
    if A.real:
        for p in sorted(glob.glob(A.real+'/2026*/injected_drive.csv')+glob.glob(A.real+'/Am_*/injected_drive.csv')):
            c = list(csv.DictReader(open(p))); g = lambda k: np.array([float(x[k]) for x in c]); tr = np.stack([-np.deg2rad(g('steer_flu_deg')), g('throttle_pct')/100, g('brake_pct')/100, g('speed_kmh')/3.6], 1); r = run(tr, 30, min(A.secs, len(tr)/30-1)); logs.append(dict(name=os.path.basename(os.path.dirname(p)), real=True, log=np.round(r, 5).tolist())); nm = os.path.basename(os.path.dirname(p)); res['real '+nm] = show('REAL drive: '+nm[:32], r, min(A.secs, len(tr)/30-1))
    v = np.array(list(res.values())); print('mean: steering %.2f deg, throttle %.3f, brake %.3f' % tuple(v.mean(0)))
    if A.log: json.dump(dict(columns=['steer target', 'steer', 'throttle target', 'throttle', 'brake target', 'brake', 'slip l', 'slip r', 'grip l', 'grip r', 'foot throttle', 'foot brake'], hz=50, drives=logs), open(A.log, 'w'))
