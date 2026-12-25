"""Limits of TanitRLGym on this PC, and the same scene in MuJoCo. Run it when nothing else uses the processor.
  python limits.py <trainer.exe> <g1.bin> <drives.bin> <unitree_ros/robots> <out.json> [--parts=size,threads,seeds,mujoco,warp]
One control step = 20 ms of one robot = 4 physics steps of 5 ms. Runs of 30 s without a pause: a processor is faster in the first seconds after a rest."""
import sys, os, re, json, subprocess, time, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'model'))
exe, model, drives, robots, out = sys.argv[1:6]; parts = next((a[8:] for a in sys.argv if a.startswith('--parts=')), 'size,threads,seeds,mujoco,warp').split(',')
res = json.load(open(out)) if os.path.exists(out) else {}; save = lambda: json.dump(res, open(out, 'w'), indent=1)
def train(secs, **k):
    log = out+'.log'; open(log, 'w').close(); a = [exe, 'train', model, drives, out+'.policy', 'goal=0', 'std=.7', 'kl=.02', 'epochs=1', 'mb=8', 'print=5', 'seconds=%g' % secs, 'iters=1000000', 'log='+log]+['%s=%s' % q for q in k.items()]
    t = subprocess.run(a, capture_output=True, text=True).stdout; m = re.search(r'done: ([\d.]+) s, ([\d.]+) M control steps.*?, (\d+) control steps/s.*peak memory (\d+) MB', t); rows = [json.loads(l) for l in open(log)]
    return dict(seconds=float(m[1]), steps=float(m[2])*1e6, rate=int(m[3]), memory=int(m[4])), rows
if 'size' in parts:
    res['size'] = []
    for n in (256, 1024, 4096, 16384, 65536, 131072): r, _ = train(30, envs=n, threads=8); r['robots'] = n; res['size'].append(r); print(r, flush=True); save()
if 'threads' in parts:
    res['threads'] = []
    for n in (1, 2, 4, 8, 16, 24): r, _ = train(30, envs=4096, threads=n); r['threads'] = n; res['threads'].append(r); print(r, flush=True); save()
if 'seeds' in parts:                                                      # time from zero to: wheel below 2 degrees, throttle and brake below 6 %
    res['seeds'] = []
    for n in (2048, 4096):
        for s in (1, 2, 3):
            r, rows = train(130, envs=n, threads=8, seed=s); ok = next((q for i, q in enumerate(rows) if i > 4 and np.mean([p['steer'] for p in rows[i-4:i+1]]) < 2 and np.mean([p['thr'] for p in rows[i-4:i+1]]) < .06 and np.mean([p['brk'] for p in rows[i-4:i+1]]) < .06), None)
            res['seeds'].append(dict(robots=n, seed=s, solved=ok and ok['s'], steps=ok and ok['steps'], end={k: rows[-1][k] for k in ('steer', 'thr', 'brk')}, rate=r['rate'])); print(res['seeds'][-1], flush=True); save()
if 'mujoco' in parts or 'warp' in parts:
    import mujoco, build_model as B
    spec = B.build(robots); B.fit(spec); m = spec.compile(); d = mujoco.MjData(m); mujoco.mj_forward(m, d)
if 'mujoco' in parts:
    from mujoco import rollout
    res['mujoco'] = []; G = json.load(open(model.replace('.bin', '.json'))); q = d.qpos.copy(); u = np.zeros(m.nu)
    for n, v in zip(G['joints'], G['engine_q0'][6:]): q[m.joint(n+'_joint').qposadr[0]] = v
    for i, v in enumerate(G['engine_u0'][6:]): u[i] = v
    for dt in (.001, .005):
        m.opt.timestep = dt
        for th in (1, 24):
            nb = 64*th; ns = int(round(.4/dt)); d.qpos[:] = q; d.qvel[:] = 0; mujoco.mj_forward(m, d); st = np.zeros(mujoco.mj_stateSize(m, mujoco.mjtState.mjSTATE_FULLPHYSICS)); mujoco.mj_getState(m, d, st, mujoco.mjtState.mjSTATE_FULLPHYSICS)
            data = [mujoco.MjData(m) for _ in range(th)]; c = np.broadcast_to(u, (nb, ns, m.nu)).copy(); rollout.rollout(m, data, np.tile(st, (nb, 1)), c[:, :20]); t = time.perf_counter(); s, _ = rollout.rollout(m, data, np.tile(st, (nb, 1)), c); t = time.perf_counter()-t
            r = dict(step_ms=dt*1000, threads=th, physics_steps=nb*ns/t, control_steps=nb*ns*dt/.02/t, finite=bool(np.isfinite(s).all()), contacts=int(d.ncon)); res['mujoco'].append(r); print(r, flush=True); save()
if 'warp' in parts:
    import warp as wp, mujoco_warp as mw
    res['warp'] = []; m.opt.timestep = .005; mm = mw.put_model(m)
    for n in (1024, 4096, 8192):
        try:
            dd = mw.make_data(m, nworld=n, nconmax=48, njmax=260); wp.copy(dd.qpos, wp.array(np.tile(q if 'mujoco' in parts else d.qpos, (n, 1)), dtype=float))
            for _ in range(8): mw.step(mm, dd)
            wp.synchronize()
            with wp.ScopedCapture() as cap: mw.step(mm, dd)
            t = time.perf_counter(); k = 0
            while time.perf_counter()-t < 6:
                for _ in range(20): wp.capture_launch(cap.graph); k += 1
                wp.synchronize()
            t = time.perf_counter()-t; r = dict(robots=n, physics_steps=n*k/t, control_steps=n*k/t/4, device=str(wp.get_device()), finite=bool(np.isfinite(dd.qpos.numpy()).all()))
        except Exception as e: r = dict(robots=n, error=str(e)[:200])
        res['warp'].append(r); print(r, flush=True); save()
for f in (out+'.log', out+'.policy'):
    if os.path.exists(f): os.remove(f)
