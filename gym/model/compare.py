"""Checks the TanitGym engine against MuJoCo on the same model: mass matrix, bias forces, and driven motion with contacts."""
import ctypes, sys, os, json, time, numpy as np, mujoco
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import build_model as B
robots, blob, dll = sys.argv[1:4]
spec = B.build(robots); pose = B.fit(spec); q0d, u0d, seat = B.settle(spec, pose); m = spec.compile(); d = mujoco.MjData(m)
L = ctypes.CDLL(os.path.abspath(dll)); raw = open(blob, 'rb').read(); nd = 49; F = ctypes.c_float; arr = lambda a: (F*len(a))(*a)
L.tg_load.argtypes = [ctypes.c_char_p, F]; L.tg_step.argtypes = [ctypes.c_void_p, F, F, ctypes.c_int, ctypes.c_void_p]
dev = [m.joint(n) for n in ('wheel', 'throttle', 'brake')]; rob = [i for i in range(m.nv) if i not in [int(j.dofadr[0]) for j in dev]]; da = [int(j.dofadr[0]) for j in dev]
q0 = np.zeros(nd); u0 = np.zeros(nd); q0[:6] = seat
for k, v in q0d.items(): i = rob.index(int(m.joint(k).dofadr[0])); q0[i] = v; u0[i] = u0d[k]
rng = np.random.default_rng(1); assert L.tg_load(raw, .005)
eM = eb = 0
for t in range(50):
    q = q0+np.r_[rng.normal(0, .02, 6), rng.normal(0, .5, nd-6)]; v = rng.normal(0, 1.5, nd)
    d.qpos[:] = 0; d.qvel[:] = 0; d.qpos[rob] = q; d.qvel[rob] = v; d.ctrl[:] = 0; mujoco.mj_forward(m, d)
    M = np.zeros((m.nv, m.nv)); mujoco.mj_fullM(m, M, d.qM) if hasattr(d, 'qM') else mujoco.mj_fullM(m, d, M)
    M = M[np.ix_(rob, rob)]; b = d.qfrc_bias[rob]
    L.tg_set(arr(q), arr(v), arr([0]*3), arr([0]*3)); A = (F*(nd*nd))(); c = (F*nd)(); L.tg_dyn(A, c); A = np.array(A).reshape(nd, nd); c = np.array(c)
    eM = max(eM, np.abs(A-M).max()/np.abs(M).max()); eb = max(eb, np.abs(c-b).max()/np.abs(b).max())
print('mass matrix: largest relative error %.1e   bias forces: %.1e   (50 random states)' % (eM, eb))

def run(hs, dt_mj, script, T, ffb=2.0):
    """drives both engines with the same joint targets; returns wheel, throttle, brake over time"""
    n = int(T/.02); out = np.zeros((2, n, 3)); hands = np.zeros((2, n, 2))
    assert L.tg_load(raw, hs); L.tg_set(arr(q0), arr([0]*nd), arr([0]*3), arr([0]*3)); tc = (F*8)()
    m.opt.timestep = dt_mj; mujoco.mj_resetData(m, d); d.qpos[rob] = q0; m.dof_damping[da[0]] = .045+.05*ffb; jw = m.joint('wheel').id; m.jnt_stiffness[jw] = .22+ffb if np.ndim(m.jnt_stiffness) == 1 else [.22+ffb, 0, 0]
    dq, v = (F*3)(), (F*3)(); qq, qv = (F*nd)(), (F*nd)()
    for i in range(n):
        tgt = script(i*.02)
        L.tg_step(arr(tgt), ffb, 1.0, int(round(.02/hs)), tc); L.tg_get(qq, qv, dq, v); out[0, i] = dq[:]; hands[0, i] = tc[0:2]
        d.ctrl[:] = tgt[6:]
        for _ in range(int(round(.02/dt_mj))): foam.apply(m, d); mujoco.mj_step(m, d)
        out[1, i] = d.qpos[da]; f = np.zeros(6)
        for k in range(d.ncon):
            c = d.contact[k]; g = m.geom(c.geom1).name if m.geom(c.geom1).name.startswith('rim') else m.geom(c.geom2).name
            if g.startswith('rim'):
                mujoco.mj_contactForce(m, d, k, f); o = c.geom2 if g == m.geom(c.geom1).name else c.geom1; hands[1, i, 0 if m.body(m.geom_bodyid[o]).name.startswith('left') else 1] += f[0]
    return out, hands
fit = B.Fit(m); arms = {}; foam = B.Foam(m, pose['cushion_z'])
def arm_table():
    for side in ('left', 'right'):
        ids = [rob.index(int(m.joint(f'{side}_{n}_joint').dofadr[0])) for n in B.ARM]; tab = {}; q = q0[ids]
        for sg in (1, -1):
            q = q0[ids]
            for a in range(0, 101, 10): q, ep, eo = fit.arm(side, sg*np.deg2rad(a), q, .05); tab[sg*a] = q.copy()
        
        arms[side] = (ids, np.array(sorted(tab)), np.array([tab[k] for k in sorted(tab)]))
arm_table()
def closed(q):
    return u0.copy()
def closed_old(q):       # close the hand: finger targets go past the rim
    q = q.copy()
    for side, s in (('left', 1), ('right', -1)):
        for n, x in dict(middle_0=-.45, index_0=-.45, middle_1=-.5, index_1=-.5, thumb_1=.45, thumb_2=.5).items(): q[rob.index(int(m.joint(f'{side}_hand_{n}_joint').dofadr[0]))] += x*s
    return q
def steer(amp, f):
    def s(t):
        q = closed(q0); a = amp*np.sin(2*np.pi*f*max(0, t-.5))
        for side, (ids, k, tab) in arms.items(): q[ids] += [np.interp(a, k, tab[:, i]-tab[len(k)//2, i]) for i in range(7)]
        return q
    return s
ra = [rob.index(int(m.joint(f'right_{n}_joint').dofadr[0])) for n in B.LEG]
def pedal(t):
    q = closed(q0); q[ra[4]] += .9*max(0, np.sin(2*np.pi*.4*t)); q[ra[3]] -= .15*max(0, np.sin(2*np.pi*.4*t)); return q
import math
res = {}
for name, sc, T, ch in (('steering +-60 deg, 0.25 Hz', steer(60, .25), 8.5, 0), ('steering +-90 deg, 0.2 Hz', steer(90, .2), 10.5, 0), ('throttle strokes', pedal, 7.5, 1)):
    for hs in (.005, .001):
        o, h = run(hs, .001, sc, T); e = o[0, 25:, ch]-o[1, 25:, ch]; r = np.ptp(o[1, 25:, ch])
        print('%-28s own step %.0f ms: rms difference to MuJoCo (1 ms) %.2f deg of a %.1f deg range (%.1f %%), hand force %.0f / %.0f N' % (name, hs*1000, np.rad2deg(np.sqrt((e**2).mean())), np.rad2deg(r), 100*np.sqrt((e**2).mean())/r, h[0].mean(), h[1].mean()))
        res[name+' %g' % hs] = o.tolist()
if len(sys.argv) > 4: json.dump(res, open(sys.argv[4], 'w'))
# speed of MuJoCo on one core, same model, same state
for dt in (.001, .005):
    m.opt.timestep = dt; mujoco.mj_resetData(m, d); d.qpos[rob] = q0; d.ctrl[:] = closed(q0)[6:]
    for _ in range(400): mujoco.mj_step(m, d)
    a = time.perf_counter(); n = 4000
    for _ in range(n): mujoco.mj_step(m, d)
    print('MuJoCo step %g ms: %.0f robot-steps/s on one core, %d contacts, warnings %s' % (dt*1000, n/(time.perf_counter()-a), d.ncon, [int(w.number) for w in d.warning if w.number]))
