"""Do the drawn hands go through the drawn car? The physics works with balls and bars; this test takes the shapes that a person sees.

  node gym/tools/rig-contact.mjs --dump=poses.bin ...      postures of some robots, five per second
  python look_through.py --robots <unitree_ros/robots> --poses poses.bin [--limit 5]

Points every 4 mm on the surfaces of the car model are tested against the convex hulls of the robot's official meshes. Depth: how far a point of the car
lies inside a link. The seat is soft and is left out."""
import argparse, json, os, struct, collections, numpy as np, mujoco
from scipy.spatial import ConvexHull, cKDTree
import car_rig as C
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public')
def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); B = b[28+n:]; out = {}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]; k = {'SCALAR': 1, 'VEC3': 3}[a['type']]; st = v.get('byteStride', np.dtype(t).itemsize*k); o = v.get('byteOffset', 0)+a.get('byteOffset', 0)
        return np.lib.stride_tricks.as_strided(np.frombuffer(B[o:o+st*(a['count']-1)+np.dtype(t).itemsize*k], 'u1'), (a['count'], np.dtype(t).itemsize*k), (st, 1)).copy().view(t).reshape(a['count'], k)
    for q in j['nodes']:
        if 'mesh' in q:
            for p in j['meshes'][q['mesh']]['primitives']: out.setdefault(q['name'], []).append((j['materials'][p['material']]['name'], acc(p['attributes']['POSITION']).astype(float)[acc(p['indices']).ravel().astype(int).reshape(-1, 3)]))
    return out
def points(tri, step=.0045, seed=1):
    """even points on a surface"""
    r = np.random.default_rng(seed); a = np.linalg.norm(np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]), axis=1)/2; n = max(1, int(a.sum()/step**2*1.5)); k = r.choice(len(tri), n, p=a/a.sum()); u, v = r.random(n), r.random(n); f = u+v > 1; u[f], v[f] = 1-u[f], 1-v[f]
    p = tri[k, 0]+u[:, None]*(tri[k, 1]-tri[k, 0])+v[:, None]*(tri[k, 2]-tri[k, 0]); return p[np.unique(np.floor(p/step).astype(int), axis=0, return_index=True)[1]]
def car():
    """parts of the car: name -> (frame, points). Frames as in car_rig.py: 0 car, 1 door, 2 wheel, 3 column"""
    R, W = glb(ROOT+'/gym-rig.glb'), glb(ROOT+'/gym-place.glb'); P = {}; box = lambda T, lo, hi: T[((T.mean(1) > lo) & (T.mean(1) < hi)).all(1)]
    def put(n, f, T):
        if len(T): P[n] = (f, points(T))
    door = np.concatenate([t for k, v in R.items() if k.startswith('door') for m, t in v]); paint = np.concatenate([t for m, t in R['door-paint']]); o = np.array(next(q for q in C.RIG if q['name'] == 'outer handle')['c']); far = lambda T, d: T[np.abs(T.mean(1)-o)[:, 0] < d]
    grip = box(paint, [o[0]-.12, .4555, .70], [o[0]+.12, .53, .80]); put('outer handle', 1, grip); pull = np.concatenate([t for k in ('door-steel', 'door-fabric') for m, t in R[k]]); put('inner pull', 1, box(pull, [.12, .27, .56], [.25, .335, .78]))
    rest = door[~((door.mean(1) > [o[0]-.12, .4555, .70]) & (door.mean(1) < [o[0]+.12, .53, .80])).all(1) & ~((door.mean(1) > [.12, .27, .56]) & (door.mean(1) < [.25, .345, .78])).all(1)]; put('door', 1, rest)
    put('body, sill, dashboard', 0, np.concatenate([t for k, v in R.items() if k.startswith('car-') and k.split('-')[1] not in ('fabric', 'leather', 'stitch', 'belt') for m, t in v])); put('steering column', 3, np.concatenate([t for k, v in R.items() if k.startswith('column') for m, t in v]))
    w = W['wheel']; put('rim', 2, np.concatenate([t for m, t in w if m in ('leather', 'stitch', 'accent')])); put('spokes and hub', 2, np.concatenate([t for m, t in w if m not in ('leather', 'stitch', 'accent')])); return P
def hulls(m):
    out = []
    for g in range(m.ngeom):
        if m.geom_type[g] != mujoco.mjtGeom.mjGEOM_MESH: continue
        k = m.geom_dataid[g]; v = m.mesh_vert[m.mesh_vertadr[k]:m.mesh_vertadr[k]+m.mesh_vertnum[k]].astype(float); R = np.zeros(9); mujoco.mju_quat2Mat(R, m.geom_quat[g]); v = m.geom_pos[g]+v@R.reshape(3, 3).T; name = (m.body(m.geom_bodyid[g]).name, m.mesh(k).name)
        if any(o[0] == name for o in out): continue
        h = ConvexHull(v); c = v.mean(0); out.append((name, h.equations, c, np.linalg.norm(v-c, axis=1).max()))
    return out
def kind(n):
    s = n[1] if 'palm' in n[1] else n[0]; return 'palm' if 'palm' in s else 'fingers' if '_hand_' in s else 'lower arm' if any(k in s for k in ('elbow', 'wrist')) else 'foot' if 'ankle' in s else 'leg' if any(k in s for k in ('hip', 'knee')) else 'trunk and upper arm'
def run(robots, poses, limit=5., say=True):
    m = C.build(robots).compile(); P = {n: (f, p, cKDTree(p)) for n, (f, p) in car().items()}; H = hulls(m); names = [m.body(b).name for b in range(1, m.nbody) if m.body(b).name not in ('door', 'column')]; nb = len(names); D = np.fromfile(poses, '<f4').reshape(-1, 26+8*nb); RW = C.Ry(C.H1.WHEEL_TILT); h3 = np.array([*C.HINGE, 0]); res = collections.defaultdict(list); worst = {}
    q2 = lambda q: np.array([[1-2*(q[1]**2+q[2]**2), 2*(q[0]*q[1]-q[2]*q[3]), 2*(q[0]*q[2]+q[1]*q[3])], [2*(q[0]*q[1]+q[2]*q[3]), 1-2*(q[0]**2+q[2]**2), 2*(q[1]*q[2]-q[0]*q[3])], [2*(q[0]*q[2]-q[1]*q[3]), 2*(q[1]*q[2]+q[0]*q[3]), 1-2*(q[0]**2+q[1]**2)]])
    for r in D:
        F, B = r[2:26], r[26:].reshape(nb, 8)
        if F[13] > .5: continue                                            # fallen robots are left out
        cs, sn = np.cos(F[0]), np.sin(F[0]); Rx = np.array([[1, 0, 0], [0, cs, -sn], [0, sn, cs]]); cd, sd = np.cos(F[3]), np.sin(F[3]); Rd = np.array([[cd, sd, 0], [-sd, cd, 0], [0, 0, 1]]); ea = C.EASY*F[4]; tr = {0: (np.eye(3), np.zeros(3)), 1: (Rd, h3-Rd@h3), 2: (RW@Rx, C.WHEEL_C+ea), 3: (np.eye(3), ea)}; deep = collections.defaultdict(float)
        for (bn, mn), eq, c, rad in H:
            b = names.index(bn); R = q2(B[b, 4:].astype(float)); t = B[b, :3].astype(float); w = t+R@c; k = kind((bn, mn))
            for n, (f, x, tree) in P.items():
                if k == 'foot' and n == 'body, sill, dashboard': continue      # the soles stand on the drawn floor
                A, a = tr[f]; e = tree.query_ball_point((w-a)@A, rad)
                if not e: continue
                s = (eq[:, :3]@((x[e]@A.T+a-t)@R).T+eq[:, 3:]).max(0).min()
                if s < 0: deep[n, k] = max(deep[n, k], -1000*s)
        st = 'driving' if abs(F[6]) < .5 else 'in' if F[6] > 0 else 'out'
        for n in P:
            for k in ('palm', 'fingers', 'lower arm', 'foot', 'leg', 'trunk and upper arm'):
                v = deep.get((n, k), 0.); res[n, k].append(v)
                if v > worst.get((n, k), (0,))[0]: worst[n, k] = (v, st, F[5]*18, int(r[1]), r[0])
    out = {}
    for q, v in res.items():
        v = np.array(v)
        if v.max() > limit*.6: out[f'{q[1]} / {q[0]}'] = dict(share=round(100*float((v > limit).mean()), 2), p99=round(float(np.quantile(v, .99)), 1), worst=round(float(v.max()), 1), when='%s, %.1f s of the plan' % worst[q][1:3], robot=worst[q][3], time=round(float(worst[q][4]), 2))
    if say:
        print(len(D), 'postures')
        for n, v in sorted(out.items(), key=lambda q: -q[1]['share']): print('%-45s deeper than %.0f mm in %5.2f %% of the postures, 99 %%: %4.1f mm, worst %4.1f mm (%s; robot %d at %.1f s)' % (n, limit, v['share'], v['p99'], v['worst'], v['when'], v['robot'], v['time']))
    return out
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--poses', required=True); ap.add_argument('--limit', type=float, default=5.); A = ap.parse_args(); run(A.robots, A.poses, A.limit)
