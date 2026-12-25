"""Reads the packs of collect.mjs. The packs stay on the disk (memory map), a few threads unpack the next batches while the graphics card learns, so the program needs little memory."""
import glob, json, math, queue, threading, numpy as np, torch
from concurrent.futures import ThreadPoolExecutor
from torchvision.io import decode_jpeg, ImageReadMode
from net import W, H, S, CLASS_OF
torch.set_num_threads(1)      # several threads for one small job wait for each other when the processor is busy: 350 ms instead of 17 ms per batch
FOG = [.00105, .0021, .0016, .0072, .023]; MOST = 24
class Packs:
    def __init__(s, folder, dev, most=None, keep=False):
        s.dev = dev; s.raw, s.meta = [], []
        for f in sorted(glob.glob(folder+'/*.json')): b = np.memmap(f[:-5]+'.bin', 'u1', 'r'); k = len(s.raw); s.raw.append(b); s.meta += [(k, m) for m in json.load(open(f))]
        if most: s.meta = s.meta[:most]
        n = len(s.meta); s.n = n; T = np.zeros((n, MOST, 14), 'f4'); s.num = np.zeros((n, 18), 'f4')
        for i, (k, m) in enumerate(s.meta):
            j = 0; o = m['old']; psi = m['me'][2]; p = lambda y: -.055-.05*min(1, abs(y)); s.num[i] = [m['yaw'], p(m['yaw']), psi, m['v'], m['lens'], *m['out'], o[0][0], p(o[0][0]), o[0][3], o[1][0], p(o[1][0]), o[1][3], m['sky'], m['nav'], m['rule'], 0, 0]
            for q in m['seen']:
                view, kind, x0, y0, x1, y1, n_, d, b, bp, vx, vy, fl, _ = q
                if kind not in CLASS_OF or j == MOST: continue
                # too small, or gone in the fog: neither right nor wrong
                ok = n_ >= 10 and math.exp(-FOG[m['sky']]*d) > .05; T[i, j] = [CLASS_OF[kind], (x0+x1)/2/S, (y0+y1)/2/S, x1-x0, y1-y0, d, math.remainder(b-bp, 2*math.pi), vx, vy, int(fl) & 1, (int(fl) >> 1) & 1, 1 if ok else -1, view, n_]; j += 1
        s.T = torch.tensor(T); s.num_t = torch.tensor(s.num); s.at = np.array([(k, *m['at']) for k, m in s.meta], 'i8'); s.meta = s.meta if keep else None      # the descriptions as Python lists would need more than 1 GB
    def one(s, i):
        k, o, n, q = (int(v) for v in s.at[i]); r = s.raw[k]; f = lambda a, b, mode: decode_jpeg(torch.from_numpy(np.array(r[a:b])), mode); return f(o, o+n, ImageReadMode.RGB), f(o+n, o+n+q, ImageReadMode.GRAY)
    def batch(s, idx, pool=None):
        P = list((pool.map if pool else map)(s.one, idx)); i = torch.as_tensor(np.asarray(idx)); return torch.stack([p[0] for p in P]), torch.stack([p[1] for p in P]).view(len(P), 2, H//2, W//2), s.num_t[i], s.T[i]
    def stream(s, order, B, threads=4, ahead=2):
        """batches in this order on the graphics card"""
        q = queue.Queue(ahead); pool = ThreadPoolExecutor(threads); dev = s.dev
        def work():
            for i in range(0, len(order)-B+1, B): q.put(s.batch(order[i:i+B], pool))
            q.put(None)
        threading.Thread(target=work, daemon=True).start()
        while (b := q.get()) is not None: a, o, n, T = (x.to(dev, non_blocking=True) for x in b); yield a.float()/255, o.float()/255, n, T
        pool.shutdown()
