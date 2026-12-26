"""The policy of halls 2 and 3 in another simulator: MuJoCo moves robot and door, the policy was trained only in the TanitGym engine.
  python car_transfer.py --robots <robots> --exe <cartransfer> --bin <car.bin> --plans <plans.bin> --policy <policy.bin> [--jobs 6] [--film out.png]
MuJoCo computes the 49 degrees of freedom, all contacts and the motors with steps of 1 ms. Foam of the seat, door seal and latch are force laws with the
same numbers as in the engine, because MuJoCo has no parts for them."""
import argparse, subprocess, sys, numpy as np, mujoco
from concurrent.futures import ProcessPoolExecutor
import car_rig as C
D = C.DOOR
class Foam:
    """soft seat: spring and damper on every sphere, all at once"""
    def __init__(s, m):
        S = C.spheres(); s.b = np.array([m.body(q[0]).id for q in S]); s.p = np.array([q[1] for q in S], float); s.r = np.array([q[2] for q in S]); s.P = [q for q in C.RIG if q['kind'] and q['kn'] < 2e4]; s.J = np.zeros((3, m.nv))
    def apply(s, m, d):
        load = 0; c = d.xpos[s.b]+np.einsum('nij,nj->ni', d.xmat[s.b].reshape(-1, 3, 3), s.p)
        for q in s.P:
            e = (c-q['c'])@q['R']; a = np.abs(e)-q['h']; o = np.maximum(a, 0); L = np.linalg.norm(o, axis=1)
            for k in np.nonzero(L < s.r+q['r'])[0]:
                if L[k] > 1e-6: n, dist = o[k]/L[k], L[k]
                else: i = int(np.argmax(a[k])); n = np.eye(3)[i]; dist = a[k][i]
                n = q['R']@(n*np.where(e[k] < 0, -1, 1)); pen = s.r[k]+q['r']-dist
                if pen <= 0: continue
                pt = c[k]-n*(s.r[k]-.5*pen); mujoco.mj_jac(m, d, s.J, None, pt, s.b[k]); v = s.J@d.qvel; vn = v@n; fn = max(0., q['kn']*pen-q['dn']*vn); vt = v-vn*n; d.qfrc_applied += s.J.T@(n*fn-vt*q['mu']*fn/np.sqrt(vt@vt+9e-6)); load += fn
        return load
def one(job):
    A, way, plan = job; m = C.build(A['robots']).compile(); d = mujoco.MjData(m); foam = Foam(m); door = m.joint('door'); qd, vd = door.qposadr[0], door.dofadr[0]; S = C.spheres(); T = 30.
    p = subprocess.Popen([A['exe'], A['bin'], A['plans'], A['policy'], str(way), str(plan), str(T)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE); rd = lambda n: np.frombuffer(p.stdout.read(4*n), np.float32)
    s = rd(51); d.qpos[:50] = s[:50]; d.qpos[qd] = s[50]; latched = s[50] < .004; armed = not latched; mujoco.mj_forward(m, d)
    grp = {}; hand = {}
    for i, (b, q, r, g) in enumerate(S): grp[m.geom(f'c{i}').id] = g
    names = {i: m.geom(i).name for i in range(m.ngeom)}; indoor = {m.geom(q['name']).id for q in C.RIG if q['frame'] == 1}; wheel = {i for i in names if m.body(m.geom_bodyid[i]).name == 'column'}; rim = {i for i in wheel if names[i].startswith('rim')}; grip = {m.geom(q['name']).id: q['grip']-1 for q in C.RIG if q.get('grip')}; act = [m.jnt_qposadr[m.actuator_trnid[a, 0]]-7 for a in range(m.nu)]; f6 = np.zeros(6); frames = []; pull = np.zeros(2)
    while True:
        o = rd(45)
        if len(o) < 45 or o[44] > 0: break
        for a in range(m.nu): d.ctrl[a] = o[act[a]]
        d.mocap_pos[0] = C.EASY*(o[43]-1); tc = np.zeros(12)
        for k in range(20):
            d.qfrc_applied[:] = 0; tc[6] += foam.apply(m, d)/20; q, v = d.qpos[qd], d.qvel[vd]
            if not latched and q < D['sealAt']: d.qfrc_applied[vd] += D['seal']*(D['sealAt']-q)-v
            ck = (q-D['checkAt'])/D['checkW']; d.qfrc_applied[vd] -= np.exp(-ck*ck)*(ck*2*D['checkE']/D['checkW']+4*v)
            if latched: d.qfrc_applied[vd] += -D['latchK']*q-D['latchD']*v
            mujoco.mj_step(m, d); pl = np.zeros(2)
            for i in range(d.ncon):
                c = d.contact[i]; g1, g2 = c.geom1, c.geom2; mujoco.mj_contactForce(m, d, i, f6); fw = c.frame.reshape(3, 3).T@f6[:3]          # force on geom2
                rob, oth, fr = (g2, g1, fw) if g2 in grp else (g1, g2, -fw); g = grp.get(rob); n = np.linalg.norm(fr)
                if g is None: continue
                if oth in indoor:
                    if g < 2: tc[2+g] += n/20
                    else: tc[8] += n/20
                    if oth in grip and g < 2: a = d.qpos[qd]; pl[grip[oth]] -= fr[1]*np.cos(a)+fr[0]*np.sin(a)
                elif oth in wheel:
                    if oth in rim and g < 2: tc[2+g] += n/20; tc[10+g] += n/20
                elif names[oth] in ('ground', 'floor', 'sill') and g in (2, 3): tc[g-2] += n/20
                elif names[oth] == 'ground': tc[7] += n/20
                elif g >= 2: tc[8] += n/20
            pull = pull*.8+pl*.2; q = d.qpos[qd]
            if latched and pull.max() > D['latchForce']: latched = False
            if q > D['armAt'] or (not latched and q < D['lockAt'] and pull.max() < 3): armed = True
            if armed and q < D['lockAt']: latched, armed = True, False
        tc[4:6] = pull; R = d.xmat[1].reshape(3, 3); v = d.qvel; w = R@v[3:6]      # MuJoCo turns the pelvis in its own axes
        out = np.concatenate([d.qpos[:50], v[:3], w, v[6:49], [d.qpos[qd], v[vd], float(latched)], tc]).astype(np.float32)
        try: p.stdin.write(out.tobytes()); p.stdin.flush()
        except OSError: break
        if A['film'] or A['frames']: frames.append(d.qpos.copy())
    r = p.stderr.read().decode().split(); p.wait(); return way, plan, r[0], float(r[1]), float(r[2]), frames
def stage(robots, h, w):
    """model, data, renderer and camera for pictures: seen from the rear left, so that the open door does not hide the robot"""
    s = C.build(robots)
    for t in s.textures:
        if t.type == mujoco.mjtTexture.mjTEXTURE_SKYBOX: t.builtin = mujoco.mjtBuiltin.mjBUILTIN_GRADIENT; t.rgb1 = [.34, .44, .48]; t.rgb2 = [.10, .14, .16]
    m = s.compile(); m.light_diffuse[:] *= .62; m.vis.headlight.diffuse[:] = .25; c = mujoco.MjvCamera(); c.lookat[:] = (-.10, .45, .62); c.distance = 2.7; c.azimuth = -62; c.elevation = -14
    return m, mujoco.MjData(m), mujoco.Renderer(m, h, w), c
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); [ap.add_argument('--'+k, required=True) for k in ('robots', 'exe', 'bin', 'plans', 'policy')]; ap.add_argument('--jobs', type=int, default=6); ap.add_argument('--film', default=''); ap.add_argument('--frames', default='', help='folder for pictures of one way in, 25 per second'); ap.add_argument('--plans-used', type=int, default=12); A = vars(ap.parse_args())
    jobs = [(A, w, k) for w in (1, -1) for k in range(A['plans_used'])]
    with ProcessPoolExecutor(A['jobs']) as ex: R = list(ex.map(one, jobs))
    for w, n in ((1, 'enter'), (-1, 'leave')):
        q = [r for r in R if r[0] == w]; ok = [r for r in q if r[2] == 'done']; print(f'{n}: {len(ok)} of {len(q)} plans done in MuJoCo, mean time {np.mean([r[3] for r in ok]) if ok else 0:.1f} s;', ' '.join(f'{r[1]}:{r[2]}@{r[4]*18:.1f}s/{r[3]:.1f}s' for r in q))
    if A['frames']:
        import os; from PIL import Image
        os.makedirs(A['frames'], exist_ok=True); m, d, rr, c = stage(A['robots'], 900, 1200); f = next(r for r in R if r[0] == 1 and r[2] == 'done')[5]
        for k, q in enumerate(f[::2]): d.qpos[:] = q; mujoco.mj_forward(m, d); rr.update_scene(d, c); Image.fromarray(rr.render()).save(os.path.join(A['frames'], f'{k:04d}.jpg'), quality=90)
    if A['film']:
        from PIL import Image
        m, d, rr, c = stage(A['robots'], 360, 420); rows = []
        for w in (1, -1):
            f = max((r for r in R if r[0] == w), key=lambda r: (r[2] == 'done', -r[1]))[5]; ims = []
            for t in np.linspace(0, len(f)-1, 8).astype(int): d.qpos[:] = f[t]; mujoco.mj_forward(m, d); rr.update_scene(d, c); ims.append(rr.render().copy())
            rows.append(np.hstack(ims))
        Image.fromarray(np.vstack(rows)).save(A['film'])
