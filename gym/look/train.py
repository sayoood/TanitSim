"""Investigation for hall 4: which input lets a robot learn where to look?
  python train.py --see pic|ob|ret|flat|mem|all [--head free|fixed|scan] --minutes 10 --seed 1 --out run.json
see  pic   pictures of the eye (64 x 32 points, colours): now and in the last two looks, each with a second picture 0.3 s earlier
     ob    list of visible things (up to 6 per look), attention over the list
     ret   per direction what it is and how near (64 directions), otherwise like pic
     flat  the same list as ob, but as plain numbers into a plain network: this is what our own engine and the browser can run
     mem   mental map: remembered cars (moved on with their last speed), how long ago each direction was looked at, last sign; plain numbers
     all   knows everything (upper limit, needs no eyes)
head fixed: always looks at the road; scan: road, left mirror, left window, road, right mirror, right window, 0.6 s each"""
import argparse, json, math, sys, time, numpy as np, torch, torch.nn as nn, torch.nn.functional as Fn
from world import *
MICRO = 2048; torch.backends.cudnn.benchmark = True
D = 'cuda' if torch.cuda.is_available() else 'cpu'
def lin(a, b, g=1.): l = nn.Linear(a, b); nn.init.orthogonal_(l.weight, g); nn.init.zeros_(l.bias); return l
class Eye(nn.Module):
    """turns what was seen into 192 numbers"""
    def __init__(s, see):
        super().__init__(); s.see = see
        if see == 'pic': s.register_buffer('pal', torch.tensor(PAL/127.5-1, dtype=torch.float32)); s.c = nn.Sequential(nn.Conv2d(6, 48, 4, 4), nn.ELU(), nn.Conv2d(48, 64, 3, 2, 1), nn.ELU(), nn.Flatten(), nn.Linear(64*4*8, 96), nn.ELU()); s.m = nn.Sequential(lin(96*NL, 192), nn.ELU())
        if see == 'ret': s.c = nn.Sequential(nn.Conv1d(2*C, 48, 5, 2, 2), nn.ELU(), nn.Conv1d(48, 48, 3, 2, 1), nn.ELU(), nn.Flatten(), nn.Linear(48*16, 96), nn.ELU()); s.m = nn.Sequential(lin(96*NL, 192), nn.ELU())
        if see == 'ob': s.e = nn.Sequential(lin(F+NL, 64), nn.ELU(), lin(64, 64), nn.ELU()); s.q = lin(NP, 64*3); s.k = lin(64, 64); s.v = lin(64, 64); s.m = nn.Sequential(lin(64*3+64, 192), nn.ELU())
        if see == 'flat': s.m = nn.Sequential(lin(NL*K*F, 192), nn.ELU())
        if see == 'mem': s.m = nn.Sequential(lin(NM, 192), nn.ELU())
    def forward(s, o, p):
        B = len(p)
        if s.see == 'pic':
            x = s.pal[o.int()].permute(0, 1, 2, 5, 3, 4).reshape(B*NL, 6, ROW, COL)      # both moments of a look as six colour planes
            with torch.autocast(D, dtype=torch.bfloat16): y = s.c(x)
            return s.m(y.float().view(B, -1))
        if s.see == 'ret': return s.m(s.c(o.permute(0, 1, 2, 4, 3).reshape(B*NL, 2*C, COL)).view(B, -1))
        if s.see in ('flat', 'mem'): return s.m(o.reshape(B, -1))
        look = torch.eye(NL, device=o.device)[None, :, None].expand(B, NL, K, NL); x = torch.cat([o, look], -1).view(B, NL*K, F+NL); on = x[..., 0] > 0; e = s.e(x)
        w = torch.einsum('bhd,bkd->bhk', s.q(p).view(B, 3, 64), s.k(e))/8; w = w.masked_fill(~on[:, None], -1e9); w = torch.softmax(w, -1)*on.any(1).float()[:, None, None]      # three questions to the list
        return s.m(torch.cat([torch.einsum('bhk,bkd->bhd', w, s.v(e)).reshape(B, -1), (e*on[..., None]).amax(1)], -1))
class Net(nn.Module):
    def __init__(s, see):
        super().__init__(); s.see = see; n = NCR if see == 'all' else NP+192; s.eye = None if see == 'all' else Eye(see); s.a = nn.Sequential(lin(n, 256), nn.ELU(), lin(256, 192), nn.ELU(), lin(192, NA, .01)); s.ls = nn.Parameter(torch.tensor([-.5, -.5, -.7])); s.c = nn.Sequential(lin(NCR, 256), nn.ELU(), lin(256, 192), nn.ELU(), lin(192, 1, 1.))
    def act(s, o, p, c): return s.a(c if s.see == 'all' else torch.cat([p, s.eye(o, p)], -1))
SCAN = [0., .45, 1.3, 0., -.75, -1.35]
def head(kind, n, k): return None if kind == 'free' else np.zeros(n, np.float32) if kind == 'fixed' else np.full(n, SCAN[(k//6) % 6], np.float32)
def table(R):
    """success per situation from the finished tries"""
    o = {}
    for i, nm in enumerate(NAV):
        q = R[R[:, 0] == i]
        if len(q): ok = (q[:, 2] == 0) & ((q[:, 3] > 0) | (i == 0)); g = q[q[:, 4] >= 0]; m = g[:, 5].astype(int); o[nm] = dict(n=len(q), ok=round(100*float(ok.mean()), 1), crash=round(100*float((q[:, 2] == 1).mean()), 1), cut=round(100*float((q[:, 2] == 2).mean()), 1), red=round(100*float((q[:, 2] == 3).mean()), 1), late=round(100*float(((q[:, 2] == 0) & (q[:, 3] == 0)).mean()) if i else 0, 1), wait=round(float(g[:, 4].mean()), 2) if len(g) else None, looked={PLACE[j]: round(100*float(((m >> j) & 1).mean())) for j in range(6)} if len(g) else {}, time={PLACE[j]: round(100*float(q[:, 6+j].sum()/q[:, 6:12].sum())) for j in range(6)})
    o['all'] = round(float(np.mean([v['ok'] for v in o.values()])), 1); return o
def evaluate(net, see, kind, seed=999, n=2048, tries=2):
    """every robot counts with exactly its first two tries; otherwise short crashes would count more often than long good tries. Acts without exploration"""
    w = Worlds(n, seed, 8, see if see != 'flat' else 'ob'); cnt = np.zeros(n, int); R = []; ob = {'pic': w.pic, 'ret': w.ret, 'mem': w.map}.get(see, w.ob); k = 0
    with torch.no_grad():
        while (cnt < tries).any() and k < 210*tries+10:
            a = net.act(None if see == 'all' else torch.from_numpy(ob).to(D), torch.from_numpy(w.own).to(D), torch.from_numpy(w.crit).to(D)).cpu().numpy(); w.step(a, head(kind, n, k)); e = (w.end > 0) & (cnt < tries); R.append(w.info[e].copy()); cnt[e] += 1; k += 1
    return table(np.vstack(R))
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); [ap.add_argument('--'+k, default=v, type=type(v)) for k, v in dict(see='ob', head='free', minutes=10., seed=1, out='', envs=2048, T=32, epochs=3, mb=8, lr=5e-4, gamma=.99, lam=.95, ent=.002, kl=.015, save='', steps=0.).items()]; A = ap.parse_args(); torch.manual_seed(A.seed); torch.backends.cuda.matmul.allow_tf32 = True
    n, T, see = A.envs, A.T, A.see; w = Worlds(n, A.seed, 8, see if see != 'flat' else 'ob'); src = {'pic': w.pic, 'ret': w.ret, 'mem': w.map, 'all': None}.get(see, w.ob); net = Net(see).to(D); opt = torch.optim.Adam(net.parameters(), A.lr, eps=1e-5); sh = () if src is None else src.shape[1:]
    O = None if src is None else torch.zeros((T, n)+sh, dtype=torch.uint8 if see == 'pic' else torch.float32, device=D); P_ = torch.zeros(T, n, NP, device=D); Q = torch.zeros(T+1, n, NCR, device=D); X = torch.zeros(T, n, NA, device=D); LP = torch.zeros(T, n, device=D); RW = np.zeros((T, n), np.float32); EN = np.zeros((T, n), np.int32); lr = A.lr; steps = 0; it = 0; t0 = time.time(); log = []; hist = []; tick = 0; pause = 0.; nxt = 0
    while True:
        it += 1
        with torch.no_grad():
            for t in range(T):
                if O is not None: O[t] = torch.from_numpy(src).to(D, non_blocking=True)
                P_[t] = torch.from_numpy(w.own).to(D); Q[t] = torch.from_numpy(w.crit).to(D); mu = net.act(None if O is None else O[t], P_[t], Q[t]); sd = net.ls.exp(); a = mu+sd*torch.randn_like(mu); X[t] = a; LP[t] = (-.5*((a-mu)/sd)**2-net.ls).sum(-1); w.step(a.cpu().numpy(), head(A.head, n, tick)); tick += 1; RW[t] = w.rew; EN[t] = w.end; e = w.end > 0
                if e.any(): hist.append(w.info[e].copy())
            Q[T] = torch.from_numpy(w.crit).to(D); V = net.c(Q.view(-1, NCR)).view(T+1, n); r = torch.from_numpy(RW).to(D); en = torch.from_numpy(EN).to(D); r = r+(en == 3)*A.gamma*V[:T]; nd = (en == 0).float(); G = torch.zeros(T, n, device=D); g = 0.
            for t in reversed(range(T)): g = r[t]+A.gamma*V[t+1]*nd[t]-V[t]+A.gamma*A.lam*nd[t]*g; G[t] = g
            ret = (G+V[:T]).view(-1); adv = ((G-G.mean())/(G.std()+1e-8)).view(-1)
        part = max((time.time()-t0)/(A.minutes*60), steps/A.steps if A.steps else 0); top = .3 if part < .6 else .3*(1-(part-.6)/.3)+math.log(.15)*(part-.6)/.3 if part < .9 else math.log(.15)      # less trying out in the last part
        steps += n*T; f = lambda x: None if x is None else x.view((-1,)+tuple(x.shape[2:])); o_, p_, q_, x_, l_ = f(O), f(P_), Q[:T].reshape(-1, NCR), f(X), LP.view(-1); kls = []
        for _ in range(A.epochs):
            for ix in torch.randperm(n*T, device=D).chunk(A.mb):
                opt.zero_grad(set_to_none=True); kk = 0.
                for jx in ix.split(MICRO) if see == 'pic' else (ix,):      # pictures: the same step in small portions, so that it fits into the memory of the graphics card
                    mu = net.act(None if o_ is None else o_[jx], p_[jx], q_[jx]); lp = (-.5*((x_[jx]-mu)/net.ls.exp())**2-net.ls).sum(-1); ra = (lp-l_[jx]).exp(); ad = adv[jx]; loss = -torch.min(ra*ad, ra.clamp(.8, 1.2)*ad).mean()+.5*Fn.mse_loss(net.c(q_[jx]).squeeze(-1), ret[jx])-A.ent*net.ls.sum(); (loss*(len(jx)/len(ix))).backward(); kk += ((ra-1)-(lp-l_[jx])).detach().mean()*len(jx)/len(ix)
                nn.utils.clip_grad_norm_(net.parameters(), 1.); opt.step()
                with torch.no_grad(): net.ls.clamp_(-2.5, top); kls.append(float(kk))
            if np.mean(kls[-A.mb:]) > A.kl*2: break
        k = float(np.mean(kls)); lr = max(1e-5, lr/1.5) if k > A.kl*1.6 else min(2e-3, lr*1.2) if k < A.kl*.5 else lr; [g_.__setitem__('lr', lr) for g_ in opt.param_groups]; el = time.time()-t0-pause
        if len(hist) > 400: hist = hist[-400:]
        if el >= nxt or (A.steps and steps >= A.steps):
            nxt += 30; tb = table(np.vstack(hist[-120:])); log.append([round(el, 1), steps, tb['all']]); print(f"{see} {A.head} {el:5.0f} s {steps/1e6:6.1f} M {steps/el/1e3:5.0f} k/s  ok {tb['all']:5.1f} %  "+' '.join(f"{q} {v['ok']:.0f}" for q, v in tb.items() if q != 'all')+f"  kl {k:.4f} lr {lr:.1e} std {[round(float(v),2) for v in net.ls.exp()]}", flush=True)
        if el > A.minutes*60 or (A.steps and steps >= A.steps): break
    ev = evaluate(net, see, A.head); print('TEST', see, A.head, ev['all'], json.dumps(ev)); res = dict(see=see, head=A.head, seed=A.seed, minutes=round(el/60, 2), steps=steps, params=sum(q.numel() for q in net.a.parameters())+(sum(q.numel() for q in net.eye.parameters()) if net.eye else 0), log=log, test=ev)
    if A.out: json.dump(res, open(A.out, 'w'))
    if A.save: torch.save(net.state_dict(), A.save)
