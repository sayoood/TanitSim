"""Can a small network predict our robots, their door, flap and plug? The main idea of SuperMimic (docs/notes-118/training-video.md) tested on our own task.
  tanitcharge record <car.bin> <plans.bin> out=<rec.bin> resume=<policy> plans2= plans3= serve=.5 std=.15 envs=1024 seconds=16
  python world-model.py <rec.bin> <out.json> [minutes=8] [width=512] [seed=1]
The network gets state and joint targets and says how the speeds change in the next 20 ms. It is trained on 8 steps in a row on its own predictions, like in the paper.
Tested on robots that were not in the training: error after 1, 8 and 32 steps, next to two guesses that cost nothing: "nothing changes" and "goes on at the same speed"."""
import sys, json, time, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
opt = dict(a.split('=') for a in sys.argv[3:]); MIN, WIDTH, SEED = float(opt.get('minutes', 8)), int(opt.get('width', 512)), int(opt.get('seed', 1)); torch.manual_seed(SEED); np.random.seed(SEED); dev = 'cuda'; DT = .02
n, N, ROW, _ = np.fromfile(sys.argv[1], '<i4', 4); X = torch.from_numpy(np.fromfile(sys.argv[1], '<f4', offset=16).reshape(N, n, ROW)).to(dev)
P, Q, J, V, DQ, DV, PP, PQ, LA, IN, FX, SH, FO, TA, DIR, PH, TM = slice(0, 3), slice(3, 7), slice(7, 50), slice(50, 99), slice(99, 104), slice(110, 121), slice(121, 124), slice(124, 128), 128, 129, 130, 131, slice(132, 138), slice(138, 181), 181, 182, 183
def rot(q): w, x, y, z = q.unbind(-1); return torch.stack([1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y), 2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x)], -1)      # two rows of the matrix
def turn(q, w):       # quaternion after 20 ms with the turning rate w (world axes)
    h = w*DT/2; W = torch.cat([torch.ones_like(h[..., :1]), h], -1); a, b = W, q; r = torch.stack([a[..., 0]*b[..., 0]-(a[..., 1:]*b[..., 1:]).sum(-1), *(a[..., :1]*b[..., 1:]+b[..., :1]*a[..., 1:]+torch.cross(a[..., 1:], b[..., 1:], dim=-1)).unbind(-1)], -1); return r/r.norm(dim=-1, keepdim=True)
def split(x): return dict(p=x[..., P], Q=x[..., Q], q=x[..., J], v=x[..., V], dq=x[..., DQ], dv=x[..., DV], pp=x[..., PP], pQ=x[..., PQ], fl=torch.stack([x[..., LA], (x[..., IN] == 1).float(), (x[..., IN] == 2).float(), x[..., FX], x[..., SH]], -1), fo=(x[..., FO]*.01).clamp(-1, 12))
def feat(s, a): return torch.cat([s['p'], rot(s['Q']), s['q'], s['v'], s['dq'], s['dv'], s['pp'], s['pp']-s['p'], rot(s['pQ']), s['fl'], s['fo'], a-s['q'], a], -1)
class World(nn.Module):
    def __init__(s, ni):
        super().__init__(); s.net = nn.Sequential(nn.Linear(ni, WIDTH), nn.LayerNorm(WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH), nn.LayerNorm(WIDTH), nn.SiLU(), nn.Linear(WIDTH, WIDTH), nn.LayerNorm(WIDTH), nn.SiLU(), nn.Linear(WIDTH, 49+11+54+5+6)); nn.init.zeros_(s.net[-1].weight); nn.init.zeros_(s.net[-1].bias)
        for k in ('mean', 'scale'): s.register_buffer(k, torch.zeros(ni))
        s.register_buffer('ds', torch.ones(60)); s.register_buffer('cs', torch.ones(54))
    def step(s, x, a):
        y = s.net(((feat(x, a)-s.mean)*s.scale).clamp(-8, 8)); d = y[..., :60]*s.ds; c = y[..., 60:114]*s.cs; v = x['v']+d[..., :49]; dv = x['dv']+d[..., 49:]; m, w = (v+x['v'])/2, (dv+x['dv'])/2
        return dict(p=x['p']+m[..., :3]*DT+c[..., :3], Q=turn(x['Q'], m[..., 3:6]), q=x['q']+m[..., 6:]*DT+c[..., 3:46], v=v, dq=x['dq']+w[..., :5]*DT+c[..., 46:51], dv=dv, pp=x['pp']+w[..., 5:8]*DT+c[..., 51:54], pQ=turn(x['pQ'], w[..., 8:11]), fl=torch.sigmoid(y[..., 114:119]), lg=y[..., 114:119], fo=x['fo']+y[..., 119:125])
# windows without a new start in between, only the parts with body contact (no driving)
def starts(L, robots):
    ok = (X[1:, :, TM] > X[:-1, :, TM]) & (X[1:, :, DIR] == X[:-1, :, DIR]) & (X[1:, :, DIR] != 0); c = torch.cat([torch.zeros(1, n, device=dev), ok.float().cumsum(0)]); g = (c[L:]-c[:-L] == L); g[:, ~robots] = False; return g.nonzero()
test = torch.zeros(n, dtype=torch.bool, device=dev); test[n*7//8:] = True; tr, te = starts(8, ~test), starts(32, test); print('training windows', len(tr), 'test windows', len(te), flush=True)
def window(ix, L): t = ix[:, 0, None]+torch.arange(L+1, device=dev); return X[t, ix[:, 1, None]]
with torch.no_grad():
    w = window(tr[torch.randint(len(tr), (30000,), device=dev)], 8); s0 = split(w[:, 0]); f = feat(s0, w[:, 1, TA]); M = World(f.shape[-1]).to(dev); M.mean[:] = f.mean(0); M.scale[:] = 1/(f.std(0)+1e-2); s1, s8 = split(w[:, 1]), split(w[:, 8]); M.ds[:] = torch.cat([s1['v']-s0['v'], s1['dv']-s0['dv']], -1).std(0)+1e-3
    M.cs[:] = torch.cat([s1['p']-s0['p']-DT*(s0['v']+s1['v'])[:, :3]/2, s1['q']-s0['q']-DT*(s0['v']+s1['v'])[:, 6:]/2, s1['dq']-s0['dq']-DT*(s0['dv']+s1['dv'])[:, :5]/2, s1['pp']-s0['pp']-DT*(s0['dv']+s1['dv'])[:, 5:8]/2], -1).std(0)+1e-6; K = {k: (s8[k]-s0[k]).std(0)+{'v': .05, 'dv': .05, 'p': .002, 'pp': .002}.get(k, .003) for k in ('p', 'Q', 'q', 'v', 'dq', 'dv', 'pp', 'pQ')}
def loss(x, y): return sum(F.smooth_l1_loss(x[k]/K[k], y[k]/K[k], beta=.5) for k in K)+.5*F.binary_cross_entropy_with_logits(x['lg'], y['fl'])+.2*F.smooth_l1_loss(x['fo'], y['fo'], beta=.3)
o = torch.optim.Adam(M.parameters(), lr=1e-3); t0 = time.time(); it = 0; log = []
while time.time()-t0 < MIN*60:
    part = (time.time()-t0)/(MIN*60); H = 1 if part < .08 else 4 if part < .2 else 8; o.param_groups[0]['lr'] = 1e-3*min(1, it/200)*(1 if part < .5 else max(.02, 2*(1-part))); w = window(tr[torch.randint(len(tr), (int(opt.get('batch', 2048)),), device=dev)], H); x = split(w[:, 0]); l = 0
    for h in range(H): x = M.step(x, w[:, h+1, TA]); l = l+loss(x, split(w[:, h+1]))/H
    o.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(M.parameters(), 1.); o.step(); it += 1
    if it % 500 == 0: log.append([round(time.time()-t0), it, round(float(l), 4)]); print(log[-1], H, flush=True)
# test: root mean square error of groups of numbers, per stage and with or without a hand on something
GROUPS = dict(pelvis=('p', slice(0, 3), 1000, 'mm'), joints=('q', slice(0, 43), 57.3, 'degrees'), door=('dq', slice(3, 4), 57.3, 'degrees'), flap=('dq', slice(4, 5), 57.3, 'degrees'), plug=('pp', slice(0, 3), 1000, 'mm')); out = {}
def measure(ix):
    A = {}
    with torch.no_grad():
        E = {}
        for i in range(0, len(ix), 4096):
            w = window(ix[i:i+4096], 32); a = split(w[:, 0]); x = a
            for h in range(1, 33):
                x = M.step(x, w[:, h, TA]); y = split(w[:, h])
                if h not in (1, 8, 32): continue
                still = a; run = dict(p=a['p']+a['v'][:, :3]*DT*h, q=a['q']+a['v'][:, 6:]*DT*h, dq=a['dq']+a['dv'][:, :5]*DT*h, pp=a['pp']+a['dv'][:, 5:8]*DT*h)
                for g, (k, s, u, _u) in GROUPS.items():
                    for who, z in (('network', x), ('still', still), ('same speed', run)): e = ((z[k][:, s]-y[k][:, s])*u)**2; q = E.setdefault((g, h, who), [0., 0]); q[0] += float(e.sum()); q[1] += e.numel()
                e = ((x['fl'] > .5) != (y['fl'] > .5)).any(-1); c = ((a['fl'] > .5) != (y['fl'] > .5)).any(-1); q = E.setdefault(('switches', h), [0, 0, 0, 0]); q[0] += int((e & c).sum()); q[1] += int(c.sum()); q[2] += int((e & ~c).sum()); q[3] += int((~c).sum())
        for k, v in E.items():
            if k[0] == 'switches': A.setdefault('switches', {})[k[1]] = dict(changed=v[1], missed=round(100*v[0]/max(1, v[1]), 1), false_alarm=round(100*v[2]/max(1, v[3]), 2))
            else: A.setdefault(k[0], {}).setdefault(k[1], {})[k[2]] = round((v[0]/v[1])**.5, 2)
    return A
W = X[te[:, 0], te[:, 1]]; mid = X[te[:, 0]+16, te[:, 1]]; hand = (W[:, 134] > 2) | (W[:, 135] > 2) | (mid[:, 134] > 2) | (mid[:, 135] > 2); d = W[:, DIR]; end = X[te[:, 0]+32, te[:, 1]]; sw = (torch.stack([W[:, k] != end[:, k] for k in (LA, IN, FX, SH)], -1)).any(-1)
sets = {'everything': torch.ones_like(hand), 'hands free': ~hand, 'hands on something': hand, 'a lock, plug or flap switches': sw, 'getting in': d == 1, 'getting out': d == -1, 'flap and plug': d == 2}
for k, m in sets.items():
    ix = te[m]; ix = ix[torch.randperm(len(ix), device=dev)[:40000]]
    if len(ix) < 50: continue
    out[k] = dict(windows=len(ix), **measure(ix)); r = out[k]; print(f"{k} ({len(ix)}): "+'; '.join(f"{g} "+' '.join(f"{h}: {r[g][h]['network']}|{r[g][h]['still']}|{r[g][h]['same speed']}" for h in (1, 8, 32)) for g in GROUPS)+f"; switches missed {r['switches'][32]['missed']} % of {r['switches'][32]['changed']}", flush=True)
s = split(X[100, :1]).copy(); B = {k: v.expand(16384, *v.shape[1:]) for k, v in s.items()}; ta = X[101, :1, TA].expand(16384, 43)
with torch.no_grad():
    torch.cuda.synchronize(); t = time.time()
    for _ in range(100): B = M.step(B, ta)
    torch.cuda.synchronize(); speed = 16384*100/(time.time()-t)
json.dump(dict(rows=int(N*n), robots=int(n), minutes=MIN, updates=it, width=WIDTH, seed=SEED, parameters=sum(p.numel() for p in M.parameters()), steps_per_second=round(speed), units={k: v[3] for k, v in GROUPS.items()}, log=log, test=out), open(sys.argv[2], 'w'), indent=1); torch.save(M.state_dict(), sys.argv[1]+'.pt'); print(f'{it} updates, {speed/1e6:.1f} million predicted steps per second')
