"""Learns a new skill of the integration hall inside a learned prediction of the simulator: the idea of SuperMimic (Liao et al. 2026, docs/notes-118/training-video.md), rebuilt for our robots.
  python dream.py <tanitcharge> <out.bin> [key=value]      keys of this program: minutes, million (real steps), width, lr, wlr, imagine, starts, std; all others go to the simulator (resume=, grow1=, serve= ...)
1. The simulator (C++, processor) moves 4,096 robots with the present policy.  2. A network learns from it what comes next: all inputs, reward, fall.
3. The policy practises only in this prediction: "imagine" steps, and the reward pulls it directly, backwards through all steps. A critic estimates what comes after them.
The simulator works while the graphics card learns. The old part of the policy stays frozen, only the new column learns, as in the ordinary training."""
import sys, os, json, time, struct, subprocess, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
exe, out = sys.argv[1:3]; A = dict(a.split('=', 1) for a in sys.argv[3:]); own = dict(minutes=20, million=0, width=768, lr=3e-4, wlr=1e-3, imagine=16, starts=2048, std=.3, wups=8, pups=2, batch=6144, pre=1500, warm=12, gamma=.985, seed=1, kl=.02, probe=0)
K = {k: type(v)(float(A.pop(k))) if k in A else v for k, v in own.items()}; torch.manual_seed(K['seed']); dev = 'cuda'; G = K['gamma']; T = int(A.setdefault('steps', '16')); A.setdefault('envs', '4096'); A.setdefault('parts', '16'); A['std'] = str(K['std']); A['seed'] = str(K['seed'])
p = subprocess.Popen([exe, 'roll', *A.pop('files').split(','), out, *[f'{a}={b}' for a, b in A.items()]], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
def line():
    while True:
        q = p.stdout.readline()
        if not q: sys.exit('the simulator stopped')
        if q.startswith(('ready', 'ok')): return q.split()[1:]
parts, nb, T, W, NC, NA, NP, NO = map(int, line()); n = parts*nb*W; raw = open(out, 'rb').read(); hd = list(struct.unpack('4s7id4i', raw[:56])); h1, h2, c1, c2 = hd[3], hd[4], hd[10], hd[11]; tail = raw[56+8*NC+4*NP:]
P = torch.tensor(np.frombuffer(raw, '<f4', NP, 56+8*NC).copy(), device=dev); C = struct.unpack('<%di' % ((len(tail)-4)//4), tail[4:]) if tail[:4] == b'COLS' else (0,); cn = C[0]; at1, at2, gate = (C[1:2+cn], C[2+cn:3+2*cn], C[3+2*cn:]) if cn else ((h1,), (h2,), ())
# the policy: same arithmetic as gym/engine/nn.h
act = lambda x: torch.where(x > 0, x, x/(1-x.clamp(max=0)))
def cut(v, *S):
    o, i = [], 0
    for s in S: k = int(np.prod(s)); o.append(v[i:i+k].view(*s)); i += k
    return o
SP, SV = ((h1, NO), (h1,), (h2, h1), (h2,), (NA, h2), (NA,)), ((c1, NC), (c1,), (c2, c1), (c2,), (1, c2), (1,)); npi = sum(int(np.prod(s)) for s in SP); nv = NP-npi-NA
def policy(v, x):
    W1, b1, W2, b2, W3, b3 = cut(v, *SP); a = act(F.linear(act(F.linear(x[..., :NO], W1, b1)), W2, b2))
    if cn: a = torch.cat([a[..., :at2[0]]]+[a[..., at2[k]:at2[k+1]]*x[..., gate[k], None] for k in range(cn)], -1)
    return F.linear(a, W3, b3)
def critic(v, x): W1, b1, W2, b2, W3, b3 = cut(v, *SV); return F.linear(act(F.linear(act(F.linear(x, W1, b1)), W2, b2)), W3, b3)[..., 0]
free = torch.ones(npi, device=dev)
if cn: M = [torch.zeros(s, device=dev) for s in SP]; M[0][at1[cn-1]:] = 1; M[1][at1[cn-1]:] = 1; M[2][at2[cn-1]:] = 1; M[3][at2[cn-1]:] = 1; M[4][:, at2[cn-1]:] = 1; free = torch.cat([m.reshape(-1) for m in M])
pi = nn.Parameter(P[:npi].clone()); vf = nn.Parameter(P[npi:npi+nv].clone()); avg = pi.detach().clone()
class World(nn.Module):
    def __init__(s, w):
        super().__init__(); s.net = nn.Sequential(nn.Linear(NC+NA, w), nn.LayerNorm(w), nn.SiLU(), nn.Linear(w, w), nn.LayerNorm(w), nn.SiLU(), nn.Linear(w, w), nn.LayerNorm(w), nn.SiLU(), nn.Linear(w, NC+2)); nn.init.zeros_(s.net[-1].weight); nn.init.zeros_(s.net[-1].bias); s.register_buffer('ds', torch.ones(NC)); s.register_buffer('rm', torch.zeros(1)); s.register_buffer('rs', torch.ones(1))
    def forward(s, o, a): y = s.net(torch.cat([o, a.clamp(-5, 5)*2], -1)); return (o+y[..., :NC]*s.ds).clamp(-6, 6), s.rm+s.rs*y[..., NC], y[..., NC+1]
wm = World(K['width']).to(dev); ow = torch.optim.Adam(wm.parameters(), lr=K['wlr']); op = torch.optim.Adam([pi], lr=K['lr']); ov = torch.optim.Adam([vf], lr=1e-3)
LEN = 192; O = torch.zeros(LEN, n, NC, dtype=torch.half, device=dev); ACT = torch.zeros(LEN, n, NA, dtype=torch.half, device=dev); R, DN, CUT = (torch.zeros(LEN, n, device=dev) for _ in range(3)); have = 0
def go(): (torch.cat([avg if K.get('calm') else pi.detach(), vf.detach(), P[npi+nv:]]).cpu().numpy()).tofile(out+'.p'); p.stdin.write('go\n'); p.stdin.flush()
def take():
    global have
    s = np.array(list(map(float, line()))); f = np.fromfile(out+'.d', '<f4'); f = torch.from_numpy(f).view(parts, -1, W); k = nb*T; at = 0; B = []
    for m in (NC, NA, 1, 1, 1): B.append(f[:, at:at+k*m].reshape(parts, nb, T, m, W).permute(2, 0, 1, 4, 3).reshape(T, n, m).to(dev)); at += k*m
    i = (have+torch.arange(T, device=dev)) % LEN; O[i] = B[0].half(); ACT[i] = B[1].half(); R[i] = B[2][..., 0]; DN[i] = B[3][..., 0]; CUT[i] = (B[4][..., 0] != 0).float(); have += T; return s
def pick(m, L):      # m places in the memory with L further steps behind them
    old = max(0, have-LEN); t = old+torch.randint(have-L-old, (m,), device=dev); e = torch.randint(n, (m,), device=dev); return t, e
steps = 0; t0 = time.time(); log = open(out+'.jsonl', 'w'); it = 0; acc = np.zeros(64); lastp = 0; told = 0; go()
for _ in range(K['warm']): take(); steps += n*T; go()
with torch.no_grad(): t, e = pick(20000, 1); a, b = O[t % LEN, e].float(), O[(t+1) % LEN, e].float(); g = CUT[t % LEN, e] == 0; wm.ds[:] = (b-a)[g].std(0)+1e-3; r = R[t % LEN, e]; wm.rm[:] = r.mean(); wm.rs[:] = r.std()+1e-3
def world(ups, H=8, m=0):
    L = 0; m = m or K['batch']
    for _ in range(ups):
        t, e = pick(m, H); x = O[t % LEN, e].float(); ok = torch.ones(m, device=dev); l = 0
        for h in range(H):
            i = (t+h) % LEN; y, rh, d = wm(x, ACT[i, e].float()); c, dn = CUT[i, e], DN[i, e]; l = l+(ok*((rh-R[i, e])/wm.rs).abs().clamp(max=5)*(1-c)).mean()+2*(ok*F.binary_cross_entropy_with_logits(d, dn, reduction='none')).mean(); ok = ok*(1-c); l = l+(ok[:, None]*F.smooth_l1_loss(y/wm.ds, O[(t+h+1) % LEN, e].float()/wm.ds, reduction='none', beta=.5)).mean(); x = y
        ow.zero_grad(set_to_none=True); (l/H).backward(); nn.utils.clip_grad_norm_(wm.parameters(), 1.); ow.step(); L += float(l.detach())/H
    return L/ups
def ground(ups, L=16, m=2048):      # the critic learns only from what really happened. When it also learned from imagined states, the policy got better in the prediction and worse in the simulator
    for _ in range(ups):
        t, e = pick(m, L); i = (t[None]+torch.arange(L+1, device=dev)[:, None]) % LEN; x = O[i, e[None]].float(); r, c, d = R[i[:L], e]*(1-G), CUT[i[:L], e], DN[i[:L], e]
        with torch.no_grad():
            v = critic(vf, x); g = v[L]; tg = torch.zeros(L, m, device=dev)
            for h in reversed(range(L)): nxt = torch.where(c[h] > 0, torch.where(d[h] > 0, torch.zeros_like(g), v[h]), .05*v[h+1]+.95*g); g = r[h]+G*nxt; tg[h] = g
        l = F.smooth_l1_loss(critic(vf, x[:L]), tg, beta=1.); ov.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_([vf], 1.); ov.step()
    return float(1-((critic(vf, x[:L]).detach()-tg)**2).mean()/tg.var())
sd = P[npi+nv:].exp(); plr = K['lr']
def improve(ups, H):
    global plr
    J = 0; t, e = pick(4096, 1); x0 = O[t % LEN, e].float()
    with torch.no_grad(): a0 = policy(pi, x0)
    for _ in range(ups):
        t, e = pick(K['starts'], 1); x = O[t % LEN, e].float(); alive = torch.ones(len(x), device=dev); xs, rs, al = [x.detach()], [], [alive]; J_ = 0
        for w in wm.parameters(): w.requires_grad_(False)
        for h in range(H): a = policy(pi, x)+torch.randn(len(x), NA, device=dev)*sd; x, r, d = wm(x, a); q = torch.sigmoid(d); rs.append((1-q)*r*(1-G)); alive = alive*(1-q); xs.append(x.detach()); al.append(alive); J_ = J_+G**h*al[h]*rs[h]
        J_ = J_+G**H*alive*critic(vf.detach(), x); loss = -J_.mean(); op.zero_grad(set_to_none=True); loss.backward(); pi.grad *= free; nn.utils.clip_grad_norm_([pi], .5); op.step(); J += -float(loss.detach())
        for w in wm.parameters(): w.requires_grad_(True)
        avg.lerp_(pi.detach(), .02)
    # the same brake as in the ordinary training: how far the policy moved in this round (KL divergence) sets the learning rate. Without it the policy ran to places that the prediction does not know
    with torch.no_grad(): d = float((((policy(pi, x0)-a0)/sd)**2).sum(-1).mean()/2)
    plr = max(1e-6, plr/1.5) if d > K['kl']*2 else min(1e-3, plr*1.5) if d < K['kl']/2 else plr; op.param_groups[0]['lr'] = plr; return J/ups
def save(): h = list(hd); h[7] = it; h[8] = float(steps); open(out, 'wb').write(struct.pack('4s7id4i', *h)+raw[56:56+8*NC]+torch.cat([avg, vf.detach(), P[npi+nv:]]).cpu().numpy().astype('<f4').tobytes()+tail)
def check(H=16, m=4096):      # how good the prediction is on fresh data: part of the changes of inputs and reward that it explains after 1, 8 and 16 steps (1 = all)
    with torch.no_grad():
        t, e = pick(m, H); o0 = x = O[t % LEN, e].float(); ok = torch.ones(m, dtype=torch.bool, device=dev); r = {}
        for h in range(H):
            i = (t+h) % LEN; x, rh, d = wm(x, ACT[i, e].float()); rr = R[i, e]; good = ok & (CUT[i, e] == 0); ok = good; y = O[(t+h+1) % LEN, e].float()
            if h+1 in (1, 8, 16): s = wm.ds; a, b = ((x-y)/s)[good].clamp(-20, 20), ((y-o0)/s)[good].clamp(-20, 20); r[h+1] = [round(float(1-(a**2).mean()/(b**2).mean()), 3), round(float(1-((rh-rr)[good]**2).mean()/rr[good].var()), 3)]
        return r
for k in range(K['pre']//250):
    if k < 2: world(250, 1)
    else: ow.param_groups[0]['lr'] = K['wlr']*(1 if k < 4 else .5); print(round(time.time()-t0), 's', 'world', round(world(250), 4), check(), flush=True)
print('critic explains', round(ground(800), 3), flush=True); t1 = time.time()
if K['probe']:      # does practice in the prediction raise the predicted reward of the same 4,096 starts with the same noise? Printed: reward of the steps, share still standing, value of the critic at the end, size of the gradient
    H = K['imagine']; t, e = pick(4096, 1); z = torch.randn(H, 4096, NA, device=dev)
    def look():
        x = O[t % LEN, e].float(); al = torch.ones(4096, device=dev); J = 0
        with torch.no_grad():
            for h in range(H): x, r, d = wm(x, policy(pi, x)+z[h]*sd); q = torch.sigmoid(d); J = J+G**h*al*(1-q)*r*(1-G); al = al*(1-q)
            return [round(float(v), 4) for v in (J.mean(), al.mean(), critic(vf, x).mean())]
    print('start', look(), flush=True)
    for k in range(K['probe']): improve(20, H); print(20*(k+1), look(), 'lr %.1e' % plr, 'gradient %.3g' % float(pi.grad.norm()), flush=True)
    p.stdin.write('end\n'); p.stdin.flush(); sys.exit()
while True:
    el = time.time()-t0; part = steps/1e6/K['million'] if K['million'] else el/60/K['minutes']
    if part >= 1: break
    f = 1 if part < .6 else max(.1, 1-(part-.6)*2.25); ow.param_groups[0]['lr'] = K['wlr']*(.5 if part < .4 else .25); lw = world(K['wups']); ce = ground(4); j = improve(K['pups'], K['imagine']); s = take(); steps += n*T; go(); acc[:len(s)] += s; it += 1
    if it % 20 == 0:
        s = acc; q = dict(it=it, s=round(time.time()-t0, 1), steps=steps, reward=round(s[26]/max(1, s[27]), 3), fail=round(100*s[29]/max(1, s[28]), 1), way=[round(s[22]/max(1, s[20]), 3), round(s[25]/max(1, s[23]), 3)], right=[round(s[21]/max(1, s[20]), 3), round(s[24]/max(1, s[23]), 3)], world=round(lw, 4), hope=round(j, 3), lr=plr, critic=round(ce, 3), explains=check()); log.write(json.dumps(q)+'\n'); log.flush(); acc[:] = 0
        if it % 100 == 0: print(q, flush=True); save()
save(); p.stdin.write('end\n'); p.stdin.flush(); p.wait(); [os.remove(out+x) for x in ('.p', '.d')]; print(f'done: {steps/1e6:.1f} million real steps in {time.time()-t0:.0f} s, {it} rounds')
