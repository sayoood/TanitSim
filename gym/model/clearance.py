"""Do parts of the robot pass through each other? Smallest distance between the official meshes (convex hulls) while a policy drives in MuJoCo.
  python clearance.py --robots <unitree_ros/robots> --policy p.bin --traces drives.bin --info g1.json [--worst] [--only drive]
Negative numbers: the hulls overlap by so many millimetres."""
import os, sys, struct, runpy, collections, numpy as np, mujoco
worst = '--worst' in sys.argv; sys.argv = [a for a in sys.argv if a != '--worst']; traces = sys.argv[sys.argv.index('--traces')+1]
G = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'transfer.py'), run_name='clearance'); m, d = G['m'], G['d']
b = open(traces, 'rb').read(); n, L, hz, train = struct.unpack('<4i', b[4:20]); T = np.frombuffer(b[32:], '<i2').reshape(n, L, 4)/np.array([8192, 32767, 32767, 256.])
names = [m.body(i).name for i in range(m.nbody)]; body = lambda g: names[m.geom_bodyid[g]]
geoms = lambda bodies: [g for g in range(m.ngeom) if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_MESH and body(g) in bodies]
arm = lambda s: [f'{s}_{k}_link' for k in ('elbow', 'wrist_roll', 'wrist_pitch', 'wrist_yaw')]+[x for x in names if x.startswith(s+'_hand')]
arms = arm('left')+arm('right'); legs = [f'{s}_{k}_link' for s in ('left', 'right') for k in ('hip_yaw', 'knee')]; shin = lambda s: [f'{s}_ankle_roll_link', f'{s}_knee_link']
pairs = {'left arm to right arm': (geoms(arm('left')), geoms(arm('right'))), 'arms to thighs': (geoms(arms), geoms(legs)), 'arms to chest': (geoms(arms), geoms(['torso_link'])), 'left foot to right foot': (geoms(shin('left')), geoms(shin('right')))}
seen = []; total = {k: 9. for k in pairs}; detail = collections.defaultdict(lambda: (9.,))
for k in range(train, n):
    if any(np.abs(T[k]-T[j]).max() < 1e-3 for j in seen): continue
    seen.append(k); low = {q: 9. for q in pairs}
    if G['A'].only >= 0 and k-train != G['A'].only: continue
    def frame(i, r):
        if i % 4: return
        for name, (A, C) in pairs.items():
            for a in A:
                for c in C:
                    q = (body(a), body(c)); lim = detail[q][0] if worst else low[name]
                    if np.linalg.norm(d.geom_xpos[a]-d.geom_xpos[c])-m.geom_rbound[a]-m.geom_rbound[c] > min(lim, .03 if worst else .3): continue
                    x = mujoco.mj_geomDistance(m, d, a, c, .5, None); low[name] = min(low[name], x)
                    if x < detail[q][0]: detail[q] = (x, i*.02, float(np.rad2deg(d.qpos[G['wq']])))
    G['run'](T[k], hz, 60, frame); print('drive', k-train, {a: '%.0f mm' % (v*1000) for a, v in low.items()}, flush=True); total = {a: min(v, low[a]) for a, v in total.items()}
print('smallest', {a: '%.0f mm' % (v*1000) for a, v in total.items()})
if worst:
    for q, v in sorted(detail.items(), key=lambda q: q[1][0])[:12]: print('%5.0f mm  %s - %s at %.1f s, wheel %.0f deg' % (v[0]*1000, *q, *v[1:]))
