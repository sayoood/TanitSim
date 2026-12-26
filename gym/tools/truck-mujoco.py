"""Hall 5 in another simulator: MuJoCo moves the robot, the steering wheel and the pedals of the truck cab. Hands and feet were trained only in the TanitGym engine.

  python gym/tools/truck-mujoco.py --robots <unitree_ros/robots> --exe <truck-car.exe> --cabs <folder of truck-family.py> --look <looking brain> --body <hands and feet>[,<more>] [--veh 0,8,16,18,19] [--drives 8] [--seconds 75] [--jobs 6] [--json out.json] [--film out.png]

Looking brain, traffic and vehicle run in truck-car.exe (mode "remote"). MuJoCo computes the 49 degrees of freedom of the robot, all contacts, the motors, the wheel and both pedals with steps of 1 ms.
The foam of the seat is a force law with the numbers of the engine, because a MuJoCo contact cannot be given a stiffness in N/m. Every drive is done twice with the same traffic: in MuJoCo and in the own engine.
A drive is lost when the hands are off the rim, or the wheel is far from where it should be, for more than 0.6 s."""
import argparse, importlib.util, json, os, subprocess, sys, numpy as np, mujoco
from concurrent.futures import ProcessPoolExecutor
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
def result(p): r = p.decode().split(); return dict(end=r[0], time=float(r[1]), wheel=float(r[2]), pedals=float(r[3]), slip=float(r[4]), largest=float(r[5]), right=int(r[6]), wrong=int(r[7]))
def call(A, body, veh, seed, *more): k = seat(veh); d = os.path.join(A['cabs'], 'cab-0'); return [A['exe'], 'remote', os.path.join(d, 'car.bin'), os.path.join(d, 'plans.bin'), '-', 'cabs='+A['cabs'], 'look='+A['look'], 'resume='+body, 'only=2', f'cab={k}', f'veh={veh}', f'seconds={A["seconds"]}', f'seed={seed}', *more]
def one(job):
    A, body, veh, seed = job; k = seat(veh); own = result(subprocess.run(call(A, body, veh, seed, 'own=1'), capture_output=True, stdin=subprocess.DEVNULL).stderr); sys.path.insert(0, os.path.join(HERE, '..', 'model'))
    s, q, C = build(A['robots'], A['cabs'], k); m = s.compile(); d = mujoco.MjData(m); foam = Seat(m, C); S = C.spheres(); p = subprocess.Popen(call(A, body, veh, seed), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE); rd = lambda n: np.frombuffer(p.stdout.read(4*n), np.float32)
    qa = [int(m.joint(n).qposadr[0]) for n in ('wheel', 'throttle', 'brake')]; va = [int(m.joint(n).dofadr[0]) for n in ('wheel', 'throttle', 'brake')]; jw = m.joint('wheel').id; d.qpos[:50] = rd(50); mujoco.mj_forward(m, d)
    grp = {m.geom(f'c{i}').id: g for i, (_, _, _, g) in enumerate(S)}; rim = {m.geom(f'rim{i}').id for i in range(32)}; inner = {m.geom(x['name']).id for x in C.RIG if x['frame'] == 1}; low = {m.geom(n).id for n in ('ground', 'floor', 'sill')}; ground = m.geom('ground').id; act = [int(m.jnt_qposadr[m.actuator_trnid[a, 0]])-7 for a in range(m.nu)]; f6 = np.zeros(6); frames = []; deep = 0.
    while True:
        o = rd(45)
        if len(o) < 45 or o[44] > 0: break
        d.ctrl[:] = o[act]; m.jnt_stiffness[jw] = (q['spring']+o[43]) if np.ndim(m.jnt_stiffness) == 1 else [q['spring']+o[43], 0, 0]; dm = q['damping']+.05*o[43]; m.dof_damping[va[0]] = dm if np.ndim(m.dof_damping) == 1 else [dm, 0, 0]; tc = np.zeros(10)      # foot 2, hand 2, seat, ground, hard, self, rim 2
        for j in range(20):
            d.qfrc_applied[:] = 0; tc[4] += foam.apply(m, d)/20; mujoco.mj_step(m, d)
            if j % 5 < 4: continue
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
    m = s.compile(); d = mujoco.MjData(m); m.light_diffuse[:] *= .62; m.vis.headlight.diffuse[:] = .3; rr = mujoco.Renderer(m, 480, 560); c = mujoco.MjvCamera(); c.lookat[:] = (.18, 0, .66); c.distance = 1.75; c.azimuth = -52; c.elevation = -16; wheel = int(m.joint('wheel').qposadr[0]); a = np.array([f[wheel] for f in frames]); ims = []
    for t in sorted({int(x) for x in (np.argmax(a), np.argmin(a), len(a)//2, len(a)-1)}): d.qpos[:] = frames[t]; mujoco.mj_forward(m, d); rr.update_scene(d, c); ims.append(rr.render().copy())
    Image.fromarray(np.hstack(ims)).save(path)
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); [ap.add_argument('--'+k, required=True) for k in ('robots', 'exe', 'cabs', 'look', 'body')]; ap.add_argument('--veh', default='0,8,16,18,19'); ap.add_argument('--drives', type=int, default=8); ap.add_argument('--seconds', type=float, default=75); ap.add_argument('--jobs', type=int, default=6); ap.add_argument('--json', default=''); ap.add_argument('--film', default=''); A = vars(ap.parse_args())
    for k in ('exe', 'cabs', 'look', 'robots'): A[k] = os.path.abspath(A[k])
    bodies = [os.path.abspath(b) for b in A['body'].split(',')]; vs = [int(v) for v in A['veh'].split(',')]; jobs = [(A, b, v, s) for b in bodies for v in vs for s in range(1, A['drives']+1)]
    with ProcessPoolExecutor(A['jobs'], max_tasks_per_child=1) as ex:      # a new process for every drive: setup() changes constants of the modules
        R = list(ex.map(one, jobs))
    print(f'MuJoCo {mujoco.__version__}, steps of 1 ms, {A["drives"]} drives of {A["seconds"]:.0f} s for every line'); print('body             veh | MuJoCo: finished  wheel  pedals  slip  right | own engine: finished  wheel  pedals  slip  right | deepest contact of hands and feet')
    for b in bodies:
        for v in vs:
            q = [r for r, _ in R if r['body'] == os.path.basename(b) and r['vehicle'] == v]
            def line(L): n = sum(r['right']+r['wrong'] for r in L); t = np.array([r['time'] for r in L]); return f"{sum(r['end'] == 'done' for r in L):3d} of {len(L):<3d}  {np.sqrt((np.array([r['wheel'] for r in L])**2*t).sum()/t.sum()):5.2f}  {np.mean([r['pedals'] for r in L]):5.2f}  {np.mean([r['slip'] for r in L]):5.2f}  {100*sum(r['right'] for r in L)/max(n, 1):5.1f}"
            print(f"{os.path.basename(b)[:16]:16s} {v:3d} |        {line(q)} |            {line([r['own'] for r in q])} | {max(r['deep'] for r in q):.1f} mm")
    if A['json']: json.dump([r for r, _ in R], open(A['json'], 'w'), indent=1)
    if A['film']:
        r, f = max(R, key=lambda x: (x[0]['end'] == 'done', x[0]['vehicle'] == 16, x[0]['largest'])); film(A, r['vehicle'], f, A['film'])
