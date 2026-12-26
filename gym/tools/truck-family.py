"""TanitRLGym hall 5: the driver places between car and truck, for the training of hands and feet.

  python gym/tools/truck-family.py --robots <unitree_ros/robots> --out <folder> [--n 9] [--jobs 3] [--only k]

Writes <out>/cab-0 (the car of hall 3) to <out>/cab-<n-1> (the truck), each with
  car.bin     model for the engine (format TGC1, as gym/model/car_rig.py)
  plans.bin   the seated driver as a plan that stands still, and the posture of both arms for every wheel angle (format TGL1, as gym/model/car_plan.py)
  car.json    shapes for the page, cab.json: the sizes and forces of this cab
Nothing of the project is changed: the constants of build_model.py are set to other values before its own solvers run.

Everything is at 78 %, like the car in halls 2 to 4, because the G1 is 1.32 m tall. Sizes of the real truck: wheel 450 mm (Volvo FH, Mercedes Actros), flatter than in a car.
Forces: a force of the real truck counts .78**3 times, a torque, a stiffness and an inertia .78**4 times (angles and times stay). In the real truck the wheel gives back 4 N m when it is turned by 30 degrees at 80 km/h and 7 to 8 N m
in a tight turn, 1.2 N m of that is friction; the brake pedal needs 115 N after 4 cm and 440 N at the end. Measured in Volvo trucks, sources and comparison: gym/tools/truck-real.py. The brake gets stiffer on its way (car_env.h)."""
import argparse, json, os, struct, sys, numpy as np
from multiprocessing import get_context
HERE = os.path.dirname(os.path.abspath(__file__)); MODEL = os.path.join(HERE, '..', 'model')
def cab(lam):
    """sizes and forces of the driver place at lam. lam = 0 are the numbers of build_model.py"""
    L = lambda a, b: a+(b-a)*lam
    return dict(lam=lam, R=L(.135, .1605), r=.015, tilt=L(14, 35), centre=[L(.345, .285), 0, L(.700, .680)], inertia=L(.022, .038), spring=L(.22, .80), damping=L(.045, .10), friction=L(.025, .44),
                throttle=L(7.0, 8.0), throttleDamping=L(.06, .08), brake=L(15.55, 45.0), brakeDamping=L(.12, .20), column=L(.263, .18))
def setup(robots, k, n):
    """the modules of the car with the sizes and forces of cab k"""
    q = cab(k/(n-1)); lam = q['lam']; sys.path.insert(0, MODEL); import build_model as H1
    H1.RIM_R, H1.RIM_r, H1.WHEEL_TILT, H1.WHEEL_C = q['R'], q['r'], np.deg2rad(q['tilt']), np.array(q['centre'])
    build = H1.build
    def heavier(*x, **y):
        spec = build(*x, **y)
        for j in spec.joints:
            if j.name == 'wheel': j.stiffness[0], j.damping[0], j.frictionloss = q['spring'], q['damping'], q['friction']; j.armature = q['inertia']-.018
            if j.name in ('throttle', 'brake'): j.stiffness[0], j.damping[0] = q[j.name], q[j.name+'Damping']
        return spec
    H1.build = heavier; import car_rig as C
    # hub, spokes and paddles grow with the wheel, the column follows its axis
    s = q['R']/.135; ax = H1.Ry(H1.WHEEL_TILT)@np.array([1., 0, 0])
    for i, p in enumerate(C.RIG):
        if p['name'].startswith('spoke'): p['c'] = p['c']*[1, s, s]; p['h'] = p['h']*[1, s, 1]
        if p['name'].startswith('paddle'): p['c'] = p['c']*[1, s, 1]
        if p['name'] == 'column' and lam > 0: C.RIG[i] = C.cap('column', C.WHEEL_C+ax*.041, C.WHEEL_C+ax*q['column'], .037, frame=3)
        if p['name'] == 'stalks' and lam > 0: m = C.WHEEL_C+ax*.047; C.RIG[i] = C.cap('stalks', m+[0, -.082, 0], m+[0, .082, 0], .007, frame=3)
    return q, H1, C
def make(a):
    robots, out, k, n = a; q, H1, C = setup(robots, k, n); import car_plan as CP
    d = os.path.join(out, f'cab-{k}'); os.makedirs(d, exist_ok=True); spec = H1.build(robots); pose = H1.fit(spec); m = spec.compile(); q0, u0, seat = H1.settle(spec, pose); H1.export(m, pose, os.path.join(d, 'g1'), q0, u0, seat); h1 = os.path.join(d, 'g1.json')
    cm = C.build(robots).compile(); C.export(cm, h1, os.path.join(d, 'car'))
    # the exports write the forces of the car: put those of this cab in their place
    p = os.path.join(d, 'car.bin'); raw = bytearray(open(p, 'rb').read()); ni, nf = struct.unpack_from('<ii', raw, 4); F = np.frombuffer(raw, '<f4', nf, 12+4*ni).copy()
    def swap(old, new):
        old = np.array(old, '<f4'); at = [i for i in range(nf-len(old)+1) if np.array_equal(F[i:i+len(old)], old)]; assert len(at) == 1, (old, at); F[at[0]:at[0]+len(new)] = new
    swap([H1.RIM_R, H1.RIM_r, .018+.004, .22, .045, .025], [H1.RIM_R, H1.RIM_r, q['inertia'], q['spring'], q['damping'], q['friction']]); swap([7.0, -.025, .06, .025, 15.55, -.02, .12, .04], [q['throttle'], -.025, q['throttleDamping'], .025, q['brake'], -.02, q['brakeDamping'], .04])
    raw[12+4*ni:12+4*(ni+nf)] = F.tobytes(); open(p, 'wb').write(raw)
    table, worst = CP.wheel_table(robots, h1); H, qs = C.seated(h1); jn = [cm.joint(j).name for j in range(1, cm.njnt) if cm.joint(j).name != 'door']; closed = np.zeros(14); sit = qs[6:49].copy()
    # as in the plans of hall 3: arms from the table, fingers nearly closed
    for h, side in enumerate(('left', 'right')):
        for f, v in H1.FINGERS.items(): i = jn.index(f'{side}_hand_{f}_joint'); v = v if f == 'thumb_0' or h == 0 else -v; closed[h*7+i-(22 if h == 0 else 36)] = v; sit[i] = .92*v
        for i, a_ in enumerate(CP.ARM): sit[jn.index(f'{side}_{a_}_joint')] = table[CP.NWH//2][h*7+i]
    row = np.concatenate([[0, 0, H1.PELVIS_Z+C.LIFT+seat[2]], C.quat(H1.Ry(-C.RECL)), sit, [0, 1, 1]]).astype('<f4'); B = np.repeat(row[None], 901, 0)
    open(os.path.join(d, 'plans.bin'), 'wb').write(struct.pack('<4siii', b'TGL1', 1, 901, CP.NWH)+closed.astype('<f4').tobytes()+B.tobytes()+table.astype('<f4').tobytes())
    q.update(palm=worst[0]*1000, turned=float(np.degrees(worst[1])), closer=worst[2]*1000, step=float(np.abs(np.diff(table, axis=0)).max()/CP.STEP), wheel_mm=2000*(q['R']+q['r'])); json.dump(q, open(os.path.join(d, 'cab.json'), 'w'), indent=1); return k, q, row.tolist()
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--out', required=True); ap.add_argument('--n', type=int, default=9); ap.add_argument('--jobs', type=int, default=3); ap.add_argument('--only', type=int); A = ap.parse_args()
    todo = [(A.robots, A.out, k, A.n) for k in range(A.n) if A.only is None or k == A.only]
    with get_context('spawn').Pool(min(A.jobs, len(todo)), maxtasksperchild=1) as p:
        for k, q, _ in p.imap(make, todo, chunksize=1): print(f"cab {k}: lam {q['lam']:.3f}, wheel {q['wheel_mm']:.0f} mm, {q['tilt']:.0f} degrees | hands off the rim by at most {q['palm']:.1f} mm, {q['turned']:.1f} degrees, closer than the margin by {q['closer']:.1f} mm, largest step {q['step']:.3f} rad per degree", flush=True)
