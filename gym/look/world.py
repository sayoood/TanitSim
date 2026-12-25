"""Python side of the small traffic world (look_api.cpp). LOOK_DLL = compiled library."""
import ctypes as ct, numpy as np, os
L = ct.CDLL(os.environ['LOOK_DLL']); L.lw_new.restype = ct.c_void_p; [setattr(getattr(L, f), 'argtypes', a) for f, a in dict(lw_new=[ct.c_int]*3, lw_free=[ct.c_void_p], lw_only=[ct.c_void_p, ct.c_int], lw_out=[ct.c_void_p]*7, lw_step=[ct.c_void_p]*6, lw_state=[ct.c_void_p, ct.c_int, ct.c_void_p]).items()]
COL, ROW, NL, K, F, C, NP, NCR, NA, NI, NV, NM = [L.lw_sizes(i) for i in range(12)]
NAV = ['follow', 'left', 'right', 'merge', 'cross', 'turn']; PLACE = ['left window', 'left mirror', 'road', 'between', 'right mirror', 'right window']; RULE = ['none', 'give way', 'priority', 'red', 'green']
PAL = np.array([[150, 185, 225], [18, 20, 24], [96, 98, 102], [168, 150, 128], [200, 40, 40], [235, 235, 235], [40, 80, 170], [60, 62, 66], [190, 190, 90], [250, 140, 20], [255, 30, 30], [120, 150, 110], [255, 0, 0], [0, 230, 90], [255, 80, 80], [255, 210, 0]], np.uint8)
class Worlds:
    def __init__(s, n, seed=1, threads=8, kind='ob', pin=None):
        s.n = n; s.h = L.lw_new(n, seed, threads); z = pin or (lambda sh, t: np.zeros(sh, t)); s.own = z((n, NP), np.float32); s.crit = z((n, NCR), np.float32); s.ob = z((n, NL, K, F), np.float32) if 'ob' in kind else None; s.ret = z((n, NL, 2, COL, C), np.float32) if 'ret' in kind else None; s.pic = z((n, NL, 2, ROW, COL), np.uint8) if 'pic' in kind else None; s.map = z((n, NM), np.float32) if 'mem' in kind else None; s.rew = np.zeros(n, np.float32); s.end = np.zeros(n, np.int32); s.info = np.zeros((n, NI), np.float32); p = lambda a: None if a is None else a.ctypes.data; L.lw_out(s.h, p(s.own), p(s.crit), p(s.ob), p(s.ret), p(s.pic), p(s.map))
    def only(s, nav): L.lw_only(s.h, nav)
    def step(s, a, force=None): a = np.ascontiguousarray(a, np.float32); f = None if force is None else np.ascontiguousarray(force, np.float32); L.lw_step(s.h, a.ctypes.data, None if f is None else f.ctypes.data, s.rew.ctypes.data, s.end.ctypes.data, s.info.ctypes.data); return s.rew, s.end
    def state(s, i): o = np.zeros(400, np.float32); n = L.lw_state(s.h, i, o.ctypes.data); return o[:14].copy(), o[14:14+NV*9].reshape(NV, 9).copy()
