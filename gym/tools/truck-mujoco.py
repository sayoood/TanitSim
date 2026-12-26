"""Hall 5 in another simulator: MuJoCo moves the robot, the steering wheel and the pedals of the truck cab. Hands and feet were trained only in the TanitGym engine.

  python gym/tools/truck-mujoco.py --robots <unitree_ros/robots> --exe <truck-car.exe> --cabs <folder of truck-family.py> --look <looking brain> --body <hands and feet>[,<more>] [--veh 0,8,16,18,19] [--drives 8] [--seconds 75] [--jobs 6] [--json out.json] [--film out.png or <folder>]

Looking brain, traffic and vehicle run in truck-car.exe (mode "remote"). MuJoCo computes the 49 degrees of freedom of the robot, all contacts, the motors, the wheel and both pedals with steps of 1 ms.
The foam of the seat is a force law with the numbers of the engine, because a MuJoCo contact cannot be given a stiffness in N/m. Every drive is done twice with the same traffic: in MuJoCo and in the own engine.
A drive is lost when the hands are off the rim, or the wheel is far from where it should be, for more than 0.6 s."""
import argparse, importlib.util, json, os, subprocess, sys, numpy as np, mujoco
from concurrent.futures import ProcessPoolExecutor, as_completed
HERE = os.path.dirname(os.path.abspath(__file__)); SEAT = {17: 2, 18: 6, 19: 8, 20: 8}; NAMES = {17: 'van', 18: 'city bus', 19: 'tractor alone', 20: 'longer trailer'}
seat = lambda v: SEAT.get(v, int(v/2+.5))
def family():
    s = importlib.util.spec_from_file_location('truck_family', os.path.join(HERE, 'truck-family.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
def build(robots, cabs, k):
    """the driver place of cab k with a wheel that turns and two pedals"""
    q, H1, C = family().setup(robots, k, 9); H = json.load(open(os.path.join(cabs, f'cab-{k}', 'g1.json'))); s = C.build(robots); w = s.worldbody; s.delete(s.body('column'))
    d = s.joint('door'); d.stiffness[0], d.damping[0] = C.DOOR['latchK'], C.DOOR['latchD']      # the door stays shut
    con = dict(contype=1, conaffinity=2, condim=4, solref=[.006, 1.], solimp=[.95, .99, .001, .5, 2]); RW = C.Ry(H1.WHEEL_TILT); G = mujoco.mjtGeom; J = mujoco.mjtJoint
    b = w.add_body(name='wheel', pos=C.WHEEL_C, quat=C.quat(RW)); b.explicitinertial = True; b.mass = 1.35; b.inertia = [.018, .010, .010]; b.ipos = [0, 0, 0]
    b.add_joint(name='wheel', type=J.mjJNT_HINGE, axis=[1, 0, 0], stiffness=[q['spring'], 0, 0], damping=[q['damping'], 0, 0], frictionloss=q['friction'], armature=q['inertia']-.018, limited=0)
    for i in range(32):
        f = [[0, H1.RIM_R*np.cos(t), H1.RIM_R*np.sin(t)] for t in (2*np.pi*i/32, 2*np.pi*(i+1)/32)]; b.add_geom(name=f'rim{i}', type=G.mjGEOM_CAPSULE, fromto=[*f[0], *f[1]], size=[H1.RIM_r, 0, 0], friction=[1., .005, .0001], rgba=[.09, .09, .10, 1], **con)
    for p in C.RIG:
        if p['frame'] < 2: continue
        o = b if p['frame'] == 2 else w; kw = dict(name=p['name'], pos=p['c'], quat=C.quat(p['R']), friction=[p['mu'], .005, .0001], rgba=[.2, .2, .22, 1], **con)
        if p['kind'] == 1: o.add_geom(type=G.mjGEOM_BOX, size=p['h']+p['r'], **kw)
        else: o.add_geom(type=G.mjGEOM_CAPSULE, size=[p['r'], p['h'][2], 0], **kw)
    for n, y, k_, ref, dm, fl in (('throttle', H1.THROTTLE_Y, q['throttle'], -.025, q['throttleDamping'], .025), ('brake', H1.BRAKE_Y, q['brake'], -.02, q['brakeDamping'], .04)):
        b = w.add_body(name=n, pos=[H['pivot'][0], y, H['pivot'][2]+C.LIFT]); b.explicitinertial = True; b.mass = .55; b.inertia = [.0045, .0052, .0012]; b.ipos = [-.0549, 0, .1178]
        b.add_joint(name=n, type=J.mjJNT_HINGE, axis=[0, 1, 0], range=[0, .436332], limited=1, stiffness=[k_, 0, 0], springref=ref, damping=[dm, 0, 0], frictionloss=fl, armature=.003, solref_limit=[.01, 1.])
        b.add_geom(name=n+'_face', type=G.mjGEOM_BOX, pos=H1.FACE, quat=C.quat(C.Ry(H1.FACE_TILT)), size=H1.FACE_H, friction=[.8, .005, .0001], rgba=[.75, .77, .8, 1] if n == 'throttle' else [.15, .15, .16, 1], **con)
    R = np.array(H['restR']).reshape(3, 3); w.add_geom(name='footrest', type=G.mjGEOM_BOX, pos=np.array(H['restP'])+[0, 0, C.LIFT]-R[:, 2]*.004, quat=C.quat(R), size=[.12, .055, .004], friction=[.8, .005, .0001], rgba=[.4, .42, .45, 1], **con)
    # The same touch as in the engine. MuJoCo takes the larger friction of both partners and the mean of their hardness, so the robot's own spheres (friction 1, 20 ms) had made every part
    # slower to slide and several times softer: fingers went 10 mm into the rim and 35 % of the drives failed. Now the friction is that of the part (hall 5 drives with .9 of it, pedals and foot rest fixed .8),
    # and 2 ms on both sides is about 3e4 N/m for the 0.1 to 0.15 kg behind a finger or the ball of the foot
    for g in s.geoms:
        if not g.contype: continue
        n = g.name; g.solref = [.002, 1.]; g.solimp = [.95, .99, .001, .5, 2]; g.friction[0] = 1e-3 if n[0] == 'c' and n[1:].isdigit() else .8 if n.endswith('_face') or n == 'footrest' else .9 if n.startswith('rim') else .9*g.friction[0]
    return s, q, C
class Seat:
    """soft seat: spring and damper on every sphere, the same law as Foam in gym/model/car_transfer.py, all contacts in one calculation"""
    def __init__(s, m, C):
        S = C.spheres(); P = [q for q in C.RIG if q['kind'] and q['kn'] < 2e4]; s.b = np.array([m.body(q[0]).id for q in S]); s.p = np.array([q[1] for q in S], float); s.r = np.array([q[2] for q in S]); s.root = m.body_rootid[s.b]; s.none = np.zeros(3)
        s.c, s.h, s.R = (np.array([q[k] for q in P], float) for k in 'chR'); s.pr, s.kn, s.dn, s.mu = (np.array([q[k] for q in P], float) for k in ('r', 'kn', 'dn', 'mu'))
    def apply(s, m, d):
        mujoco.mj_comVel(m, d); c = d.xpos[s.b]+np.einsum('nij,nj->ni', d.xmat[s.b].reshape(-1, 3, 3), s.p); e = np.einsum('kni,kij->knj', c[None]-s.c[:, None], s.R); a = np.abs(e)-s.h[:, None]; o = np.maximum(a, 0); L = np.sqrt((o*o).sum(2)); k, i = np.nonzero(L < s.r+s.pr[:, None])
        if not len(k): return 0.
        l, a, e = L[k, i], a[k, i], e[k, i]; n = o[k, i]/np.maximum(l, 1e-9)[:, None]; dist = l.copy()
        for q in np.nonzero(l <= 1e-6)[0]: j = int(np.argmax(a[q])); n[q] = np.eye(3)[j]; dist[q] = a[q, j]
        n = np.einsum('qij,qj->qi', s.R[k], n*np.where(e < 0, -1, 1)); pen = s.r[i]+s.pr[k]-dist; pt = c[i]-n*(s.r[i]-.5*pen)[:, None]; w = d.cvel[s.b[i]]; v = w[:, 3:]+np.cross(w[:, :3], pt-d.subtree_com[s.root[i]]); vn = (v*n).sum(1); fn = np.maximum(0., s.kn[k]*pen-s.dn[k]*vn); vt = v-vn[:, None]*n; F = n*fn[:, None]-vt*(s.mu[k]*fn/np.sqrt((vt*vt).sum(1)+9e-6))[:, None]
        for q in range(len(k)): mujoco.mj_applyFT(m, d, F[q], s.none, pt[q], int(s.b[i[q]]), d.qfrc_applied)
        return fn.sum()
class Quick:
    """seat and steps of MuJoCo in C, three times as fast. Same forces as Seat; the difference after a second of driving is in the last digits (checked with --slow)"""
    def __init__(s, m, d, seat):
        import ctypes as ct
        V, I = ct.c_void_p, ct.c_int; names = 'm d vel step push xpos xmat cvel com applied'.split()+['nv', 'spheres', 'pads']+'body root p r c h R pr kn dn mu'.split(); S = type('S', (ct.Structure,), {'_fields_': [(n, I if n in ('nv', 'spheres', 'pads') else V) for n in names]})
        lib = ct.CDLL(next(os.path.join(os.path.dirname(mujoco.__file__), f) for f in os.listdir(os.path.dirname(mujoco.__file__)) if f == 'mujoco.dll' or f.startswith('libmujoco.'))); fn = lambda n: ct.cast(getattr(lib, n), V).value; f = lambda a, k=np.float64: np.ascontiguousarray(a, k)
        s.keep = [f(seat.b, np.int32), f(m.body_rootid[seat.b], np.int32)]+[f(getattr(seat, n)) for n in 'p r c h R pr kn dn mu'.split()]; a = lambda q: q.ctypes.data
        s.s = S(m._address, d._address, fn('mj_comVel'), fn('mj_step'), fn('mj_applyFT'), a(d.xpos), a(d.xmat), a(d.cvel), a(d.subtree_com), a(d.qfrc_applied), m.nv, len(seat.b), len(seat.c), *(a(q) for q in s.keep)); s.dll = ct.CDLL(os.path.abspath(DLL)); s.dll.run.restype = ct.c_double; s.dll.run.argtypes = [V, I]; s.at = ct.addressof(s.s)
    def run(s, n): return s.dll.run(s.at, n)
class Slow:
    def __init__(s, m, d, seat): s.q = m, d, seat
    def run(s, n):
        m, d, seat = s.q; f = 0.
        for _ in range(n): d.qfrc_applied[:] = 0; f += seat.apply(m, d); mujoco.mj_step(m, d)
        return f
DLL = os.path.join(HERE, '..', 'bin', 'truck-seat.dll')
def compile_():
    c = os.path.join(HERE, 'truck-seat.c')
    if os.path.exists(DLL) and os.path.getmtime(DLL) > os.path.getmtime(c): return
    os.makedirs(os.path.dirname(DLL), exist_ok=True); subprocess.run([sys.executable, '-m', 'ziglang', 'cc', '-O2', '-shared', '-o', DLL, c], check=True)
def result(p):
    r = p.decode(errors='replace').split()
    if len(r) != 8: raise RuntimeError('the engine gave no result: '+(' '.join(r)[:200] or 'nothing at all'))
    return dict(end=r[0], time=float(r[1]), wheel=float(r[2]), pedals=float(r[3]), slip=float(r[4]), largest=float(r[5]), right=int(r[6]), wrong=int(r[7]))
def call(A, body, veh, seed, *more): k = seat(veh); d = os.path.join(A['cabs'], 'cab-0'); return [A['exe'], 'remote', os.path.join(d, 'car.bin'), os.path.join(d, 'plans.bin'), '-', 'cabs='+A['cabs'], 'look='+A['look'], 'resume='+body, 'only=2', f'cab={k}', f'veh={veh}', f'seconds={A["seconds"]}', f'seed={seed}', *more]
def one(job):
    A, body, veh, seed = job; k = seat(veh); own = result(subprocess.run(call(A, body, veh, seed, 'own=1'), capture_output=True, stdin=subprocess.DEVNULL).stderr); sys.path.insert(0, os.path.join(HERE, '..', 'model'))
    s, q, C = build(A['robots'], A['cabs'], k); m = s.compile(); d = mujoco.MjData(m); drive = (Slow if A.get('slow') else Quick)(m, d, Seat(m, C)); S = C.spheres(); p = subprocess.Popen(call(A, body, veh, seed), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE); rd = lambda n: np.frombuffer(p.stdout.read(4*n), np.float32)
    qa = [int(m.joint(n).qposadr[0]) for n in ('wheel', 'throttle', 'brake')]; va = [int(m.joint(n).dofadr[0]) for n in ('wheel', 'throttle', 'brake')]; jw, jb = m.joint('wheel').id, m.joint('brake').id; d.qpos[:50] = rd(50); mujoco.mj_forward(m, d)
    grp = {m.geom(f'c{i}').id: g for i, (_, _, _, g) in enumerate(S)}; rim = {m.geom(f'rim{i}').id for i in range(32)}; inner = {m.geom(x['name']).id for x in C.RIG if x['frame'] == 1}; low = {m.geom(n).id for n in ('ground', 'floor', 'sill')}; ground = m.geom('ground').id; act = [int(m.jnt_qposadr[m.actuator_trnid[a, 0]])-7 for a in range(m.nu)]; f6 = np.zeros(6); frames = []; deep = 0.
    while True:
        o = rd(46)
        if len(o) < 46 or o[45] > 0: break
        d.ctrl[:] = o[act]; m.jnt_stiffness[jw] = (q['spring']+o[43]) if np.ndim(m.jnt_stiffness) == 1 else [q['spring']+o[43], 0, 0]; dm = q['damping']+.05*o[43]; m.dof_damping[va[0]] = dm if np.ndim(m.dof_damping) == 1 else [dm, 0, 0]; m.jnt_stiffness[jb] = q['brake']*o[44] if np.ndim(m.jnt_stiffness) == 1 else [q['brake']*o[44], 0, 0]; tc = np.zeros(10)      # foot 2, hand 2, seat, ground, hard, self, rim 2
        for j in range(4):
            tc[4] += drive.run(5)/20
            for i in range(d.ncon):                                                             # what the robot feels: four samples in 20 ms, as in the engine
                c = d.contact[i]; a, b = int(c.geom1), int(c.geom2); rob, oth = (b, a) if b in grp else (a, b); g = grp.get(rob)
                if g is None: continue
                mujoco.mj_contactForce(m, d, i, f6); n = f6[0]/4; deep = max(deep, -c.dist) if g < 4 else deep
                if oth in rim:
                    if g < 2: tc[2+g] += n; tc[8+g] += n
                elif oth in inner: tc[2+g if g < 2 else 6] += n
                elif oth in low and g in (2, 3): tc[g-2] += n
                elif oth == ground: tc[5] += n
        R = d.xmat[1].reshape(3, 3); v = d.qvel; out = np.concatenate([d.qpos[:50], v[:3], R@v[3:6], v[6:49], d.qpos[qa], v[va], tc]).astype(np.float32)      # MuJoCo turns the pelvis in its own axes
        try: p.stdin.write(out.tobytes()); p.stdin.flush()
        except OSError: break
        if A['film']: frames.append(d.qpos.copy())
    r = result(p.stderr.read()); p.wait(); r.update(body=os.path.basename(body), vehicle=veh, cab=k, seed=seed, deep=1000*deep, own=own); return r, (frames if A['film'] else None)
def film(A, veh, frames, path):
    from PIL import Image
    s, q, C = build(A['robots'], A['cabs'], seat(veh))
    for t in s.textures:
        if t.type == mujoco.mjtTexture.mjTEXTURE_SKYBOX: t.builtin = mujoco.mjtBuiltin.mjBUILTIN_GRADIENT; t.rgb1 = [.34, .44, .48]; t.rgb2 = [.10, .14, .16]
    for n in ('door low', 'door waist', 'door dish', 'door waist front', 'door high', 'door glass', 'door post', 'post cover', 'door frame top', 'door frame front', 'door frame low', 'outer handle', 'handle end rear', 'handle end front', 'inner handle', 'B pillar', 'B pillar low', 'roof rail', 'roof rail front', 'A pillar', 'hinge pillar', 'dashboard'): s.geom(n).rgba = [0, 0, 0, 0]
    if not os.path.splitext(path)[1]: return sequence(s, frames, path)
    m = s.compile(); d = mujoco.MjData(m); m.light_diffuse[:] *= .62; m.vis.headlight.diffuse[:] = .3; rr = mujoco.Renderer(m, 480, 560); c = mujoco.MjvCamera(); c.lookat[:] = (.18, 0, .66); c.distance = 1.75; c.azimuth = -52; c.elevation = -16; wheel = int(m.joint('wheel').qposadr[0]); a = np.array([f[wheel] for f in frames]); ims = []
    for t in sorted({int(x) for x in (np.argmax(a), np.argmin(a), len(a)//2, len(a)-1)}): d.qpos[:] = frames[t]; mujoco.mj_forward(m, d); rr.update_scene(d, c); ims.append(rr.render().copy())
    Image.fromarray(np.hstack(ims)).save(path)
def sequence(s, frames, path, secs=12, W=2480, H=1100):
    """the seconds with the most steering, 30 pictures per second (states every 20 ms, between them a straight line)"""
    from PIL import Image
    s.visual.global_.offwidth, s.visual.global_.offheight, s.visual.quality.offsamples, s.visual.quality.shadowsize = W, H, 8, 8192; m = s.compile(); d = mujoco.MjData(m); m.light_diffuse[:] *= .62; m.vis.headlight.diffuse[:] = .3; rr = mujoco.Renderer(m, H, W); F = np.array(frames); w = F[:, int(m.joint('wheel').qposadr[0])]; n = min(int(secs*50), len(F)-2)
    way = np.concatenate([[0], np.cumsum(np.abs(np.diff(w)))]); a = int(np.argmax(way[n:]-way[:len(way)-n])); os.makedirs(path, exist_ok=True); c = mujoco.MjvCamera()
    for i in range(secs*30):
        x = min(a+i*50/30, len(F)-1.001); k = int(x); q = F[k]+(F[k+1]-F[k])*(x-k); q[3:7] /= np.linalg.norm(q[3:7]); d.qpos[:] = q; mujoco.mj_forward(m, d); u = i/(secs*30-1); u = u*u*(3-2*u)
        c.lookat[:] = (.20, -.42+.06*u, .60); c.distance = 1.62-.12*u; c.azimuth = 238-46*u; c.elevation = -14-4*u; rr.update_scene(d, c); Image.fromarray(rr.render()).save(os.path.join(path, f'{i:04d}.jpg'), quality=93)
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); [ap.add_argument('--'+k, required=True) for k in ('robots', 'exe', 'cabs', 'look', 'body')]; ap.add_argument('--veh', default='0,8,16,18,19'); ap.add_argument('--drives', type=int, default=8); ap.add_argument('--seconds', type=float, default=75); ap.add_argument('--jobs', type=int, default=6); ap.add_argument('--json', default=''); ap.add_argument('--film', default=''); ap.add_argument('--slow', action='store_true', help='seat in Python, the reference'); A = vars(ap.parse_args())
    for k in ('exe', 'cabs', 'look', 'robots'): A[k] = os.path.abspath(A[k])
    if not A['slow']: compile_()
    bodies = [os.path.abspath(b) for b in A['body'].split(',')]; vs = [int(v) for v in A['veh'].split(',')]; jobs = [(A, b, v, s) for b in bodies for v in vs for s in range(1, A['drives']+1)]
    key = lambda b, v, s: f'{os.path.basename(b)} {v} {s} {A["seconds"]:g} {os.path.basename(A["look"])}'; part = A['json']+'.part' if A['json'] and not A['film'] else ''; have = {}; again = 0
    if part and os.path.exists(part): have = {k: r for k, r in map(json.loads, open(part))}; print(len(have), 'drives are there already')
    todo = [j for j in jobs if key(*j[1:]) not in have]; new = {}
    for turn in range(3):      # a drive without a result (no memory, program did not start) is driven again with the same seed; a bad result is a result and stays
        lost = []
        with ProcessPoolExecutor(A['jobs'], max_tasks_per_child=1) as ex:      # a new process for every drive: setup() changes constants of the modules
            run = {ex.submit(one, j): j for j in todo}
            for f in as_completed(run):
                j = run[f]; k = key(*j[1:])
                if f.exception(): lost.append(j); print('no result:', k, repr(f.exception())[:200], flush=True); continue
                new[k] = f.result()
                if part: open(part, 'a').write(json.dumps([k, new[k][0]])+'\n')
        todo = lost; again += len(lost)
        if not lost: break
    if todo: sys.exit(f'{len(todo)} drives gave no result')
    R = [new[k] if k in new else (have[k], None) for k in (key(*j[1:]) for j in jobs)]
    if again: print(again, 'starts without a result were repeated')
    print(f'MuJoCo {mujoco.__version__}, steps of 1 ms, {A["drives"]} drives of {A["seconds"]:.0f} s for every line'); print('body             veh | MuJoCo: finished  wheel  pedals  slip  right | own engine: finished  wheel  pedals  slip  right | deepest contact of hands and feet')
    for b in bodies:
        for v in vs:
            q = [r for r, _ in R if r['body'] == os.path.basename(b) and r['vehicle'] == v]
            def line(L): n = sum(r['right']+r['wrong'] for r in L); t = np.array([r['time'] for r in L]); return f"{sum(r['end'] == 'done' for r in L):3d} of {len(L):<3d}  {np.sqrt((np.array([r['wheel'] for r in L])**2*t).sum()/t.sum()):5.2f}  {np.mean([r['pedals'] for r in L]):5.2f}  {np.mean([r['slip'] for r in L]):5.2f}  {100*sum(r['right'] for r in L)/max(n, 1):5.1f}"
            print(f"{os.path.basename(b)[:16]:16s} {v:3d} |        {line(q)} |            {line([r['own'] for r in q])} | {max(r['deep'] for r in q):.1f} mm")
    if A['json']: json.dump([r for r, _ in R], open(A['json'], 'w'), indent=1)
    if A['film']:
        r, f = max(R, key=lambda x: (x[0]['end'] == 'done', x[0]['vehicle'] == 16, x[0]['largest'])); film(A, r['vehicle'], f, A['film'])
