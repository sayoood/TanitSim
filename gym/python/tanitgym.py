"""TanitRLGym for Python: hundreds or thousands of Unitree G1 robots at a driver place, stepped together on the processor.

    from tanitgym import TanitGym
    env = TanitGym(1024); obs = env.reset(); obs, reward, terminated, truncated, info = env.step(actions)   # numpy, [robots, ...]

`make_vec()` gives the same as a gymnasium.vector.VectorEnv. `Policy(file)` runs a policy trained by tanitgym or in the browser.
Build the library first:  sh gym/build.sh python     (needs only the package ziglang)
"""
import ctypes as C, os, struct, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); PUBLIC = os.path.join(HERE, '..', '..', 'public'); F = np.ctypeslib.ndpointer(np.float32, flags='C'); U = np.ctypeslib.ndpointer(np.uint8, flags='C')
GOALS = ('full drive', 'steering', 'pedals', 'smooth driver', 'strong wheel')
WEIGHTS = ('steer', 'throttle', 'brake', 'grip', 'slip', 'rate', 'torque', 'speed', 'posture', 'foot', 'lost', 'both', 'ampLo', 'ampHi', 'ffbLo', 'ffbHi', 'muLo', 'muHi', 'noise', 'push', 'horizon', 'touch')
class TanitGym:
    dt = .02
    def __init__(s, envs=1024, goal=0, threads=0, test=False, seed=1, model=None, drives=None, library=None, **weights):
        s._m = open(model or os.path.join(PUBLIC, 'gym-g1.bin'), 'rb').read(); s._t = open(drives or os.path.join(PUBLIC, 'gym-drives.bin'), 'rb').read(); L = s._l = C.CDLL(library or os.path.join(HERE, 'tanitgym.dll'))
        L.tgp_make.restype = C.c_void_p; L.tgp_make.argtypes = [C.c_char_p, C.c_char_p, C.c_int, C.c_int, C.c_int, C.c_int, C.c_uint32]; L.tgp_goal.restype = C.POINTER(C.c_float); L.tgp_goal.argtypes = [C.c_void_p]; L.tgp_reset.argtypes = [C.c_void_p, F]; L.tgp_step.argtypes = [C.c_void_p, F, F, F, F, U, U, F]; L.tgp_close.argtypes = [C.c_void_p]
        w = L.tgp_width(); s.num_envs = n = (envs+w-1)//w*w; s.obs_dim, s.act_dim = L.tgp_obs(), L.tgp_act(); s._h = L.tgp_make(s._m, s._t, n, threads, goal, int(test), seed); g = L.tgp_goal(s._h)
        for k, v in weights.items(): g[WEIGHTS.index(k)] = v
        s.obs = np.zeros((n, s.obs_dim), np.float32); s.last = np.zeros_like(s.obs); s.rew = np.zeros(n, np.float32); s.term = np.zeros(n, np.uint8); s.trunc = np.zeros(n, np.uint8); s.info = np.zeros((n, 8), np.float32)
    def reset(s): s._l.tgp_reset(s._h, s.obs); return s.obs.copy()
    def step(s, act):
        a = np.ascontiguousarray(act, np.float32)
        if a.shape != (s.num_envs, s.act_dim): raise ValueError(f'actions must have the shape {(s.num_envs, s.act_dim)}')
        s._l.tgp_step(s._h, a, s.obs, s.last, s.rew, s.term, s.trunc, s.info); return s.obs.copy(), s.rew.copy(), s.term.astype(bool), s.trunc.astype(bool), dict(state=s.info.copy(), final_obs=s.last)
    def close(s):
        if s._h: s._l.tgp_close(s._h); s._h = None
class Policy:
    def __init__(s, path):
        b = open(path, 'rb').read(); m, o, a, h1, h2, n, s.goal, s.iters, s.steps = struct.unpack('<4s7id', b[:40]); assert m == b'TGP1', 'not a TanitGym policy'
        f = np.frombuffer(b, np.float32, offset=40); s.mean, s.scale, p = f[:o], f[o:2*o], f[2*o:]; s.L = []; i = o
        for k in (h1, h2, a): s.L.append((p[:k*i].reshape(k, i), p[k*i:k*i+k])); p = p[k*i+k:]; i = k
    def __call__(s, obs):
        x = np.clip((obs-s.mean)*s.scale, -6, 6)
        for i, (w, b) in enumerate(s.L): x = x@w.T+b; x = act(x) if i < 2 else x
        return x
def act(x): return np.where(x > 0, x, x/(1+np.abs(x)))   # must match gym/engine/nn.h
def make_vec(envs=1024, **k):
    import gymnasium as gym; from gymnasium.vector.utils import batch_space
    class Vec(gym.vector.VectorEnv):
        metadata = dict(autoreset_mode=gym.vector.AutoresetMode.SAME_STEP)
        def __init__(s): s.g = TanitGym(envs, **k); s.num_envs = s.g.num_envs; s.single_observation_space = gym.spaces.Box(-np.inf, np.inf, (s.g.obs_dim,), np.float32); s.single_action_space = gym.spaces.Box(-6, 6, (s.g.act_dim,), np.float32); s.observation_space = batch_space(s.single_observation_space, s.num_envs); s.action_space = batch_space(s.single_action_space, s.num_envs)
        def reset(s, *, seed=None, options=None): return s.g.reset(), {}
        def step(s, a): return s.g.step(a)
        def close(s, **_): s.g.close()
    return Vec()
if __name__ == '__main__':
    import sys, time; e = TanitGym(1024, test=True, ampLo=1, ampHi=1); o = e.reset(); p = Policy(sys.argv[1] if len(sys.argv) > 1 else os.path.join(PUBLIC, 'gym-policy-0.bin')); t = time.time(); q = []
    for i in range(500): o, r, d, x, info = e.step(p(o)); q.append(info['state'].copy())
    t = time.time()-t; q = np.array(q[50:]); d = q[..., :3]-q[..., 3:6]; print(f'{e.num_envs*500/t:.0f} robot steps/s with the policy in numpy, steering error {np.degrees(np.sqrt((d[..., 0]**2).mean())):.2f} deg, throttle {np.sqrt((d[..., 1]**2).mean()):.3f}, brake {np.sqrt((d[..., 2]**2).mean()):.3f}'); e.close()
