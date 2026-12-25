"""Trains the detector: python train.py <folder of training packs> <folder of test packs> <out.pt> [epochs=40] [batch=64] [init=<earlier .pt>] [lr=3e-3: highest learning rate] [side=0: 1 = learn the speed of crossing traffic with more weight; pictures with somebody who moves sideways come three times] [parts=1: the batch goes through the card in this many parts, for less memory] [gpu=0: most memory on the graphics card in GB, 0 no limit]"""
import sys, math, time, copy, numpy as np, torch, torch.nn.functional as F
from net import *; from data import Packs, MOST; from inputs import inputs
tr, te, out = sys.argv[1:4]; opt = dict(a.split('=') for a in sys.argv[4:]); EP, B = int(opt.get('epochs', 40)), int(opt.get('batch', 64)); dev = 'cuda'; torch.manual_seed(int(opt.get('seed', 1))); rng = np.random.default_rng(int(opt.get('seed', 1))); PARTS = int(opt.get('parts', 1)); LR = float(opt.get('lr', 3e-3)); SIDE = float(opt.get('side', 0)); M = B//PARTS; torch.backends.cudnn.benchmark = not opt.get('gpu')
if opt.get('gpu'): torch.cuda.set_per_process_memory_fraction(float(opt['gpu'])*2**30/torch.cuda.get_device_properties(0).total_memory)      # on Windows this memory also counts as memory of the PC
D, V = Packs(tr, dev), Packs(te, dev); print(D.n, 'training pictures,', V.n, 'test pictures'); net = Eyes().to(dev).to(memory_format=torch.channels_last); opt.get('init') and net.load_state_dict(torch.load(opt['init'], map_location=dev)['model']); print('multiplications %.0f million, parameters %d' % (macs(net)/1e6, sum(p.numel() for p in net.parameters()))); ema = copy.deepcopy(net).eval()
gy, gx = torch.meshgrid(torch.arange(H//S, device=dev)+.5, torch.arange(W//S, device=dev)+.5, indexing='ij')
from fast import full_speed; full_speed()
def loss(p, T):
    b, j = torch.nonzero(T[..., 11] != 0, as_tuple=True); t = T[b, j]; c, x, y = t[:, 0].long(), t[:, 1], t[:, 2]; good = t[:, 11] > 0; w, h = t[:, 3]/S, t[:, 4]/S; sx, sy = (w*.16).clamp(.55, 4), (h*.16).clamp(.55, 4); ix, iy = x.floor().clamp(0, W//S-1).long(), y.floor().clamp(0, H//S-1).long()
    G = torch.exp(-((gx[None]-ix[:, None, None]-.5)**2/(2*sx**2)[:, None, None]+(gy[None]-iy[:, None, None]-.5)**2/(2*sy**2)[:, None, None])); hm = torch.zeros(len(T), NK, H//S, W//S, device=dev); flat = b*NK+c; hm = hm.view(-1, H//S, W//S).index_reduce(0, flat[good], G[good].to(hm.dtype), 'amax').view_as(hm); ign = torch.zeros(len(T), H//S, W//S, device=dev)
    if (~good).any(): ign = ign.index_reduce(0, b[~good], (G[~good] > .3).float(), 'amax')
    q = p[:, :NK].float(); s = torch.sigmoid(q).clamp(1e-5, 1-1e-5); pos = hm > .999; L = torch.where(pos, -(1-s)**2*torch.log(s), -(1-hm)**4*s**2*torch.log(1-s)); L = L*torch.where(pos, 1., (1-ign)[:, None]); n = max(1, int(good.sum())); hl = L.sum()/n
    b, t, c, x, y, ix, iy = b[good], t[good], c[good], x[good], y[good], ix[good], iy[good]; r = p[b, :, iy, ix].float(); far = t[:, 0] < 6; one = lambda v: v.sum()/n
    nll = lambda e, lv: .5*(e.abs()*torch.exp(-lv)*1.4142+lv*1.)*1.        # error with a long tail, uncertainty learned with it (Laplace)
    lo = one((r[:, OFF]-(x-ix)).abs()+(r[:, OFF+1]-(y-iy)).abs()); ls = one((r[:, SIZE]-torch.log(t[:, 3]/16)).abs()+(r[:, SIZE+1]-torch.log(t[:, 4]/16)).abs())*.2; f = far.float(); sd, sv = r[:, SD].clamp(-6, 2), r[:, SV].clamp(-3, 4)
    ld = one(nll(r[:, DIST]-torch.log(t[:, 5].clamp(min=1)/20), sd)*f)*2; lb = one((r[:, BEAR]-t[:, 6]*10).abs()*f); ex, ey = r[:, VEL]*10-t[:, 7], r[:, VEL+1]*10-t[:, 8]; many = 1+SIDE*t[:, 8].abs().clamp(max=12)*.4; lv = one((nll(ex, sv)+nll(ey, sv)*many)*f)*.5+SIDE*one((ex.abs()*.25+ey.abs()*many)*f)*.12;      # second part: a network that says 'I am not sure' would otherwise stop learning the speed
    lf = one((F.binary_cross_entropy_with_logits(r[:, FLAG:FLAG+2], t[:, 9:11], reduction='none')*f[:, None]).sum(1))*.5
    return hl+lo*.5+ls+ld+lb+lv+lf, [v.item() for v in (hl, lo, ld, lb, lv, lf)]
MOVE = ((D.T[..., 8].abs() > 3) & (D.T[..., 11] > 0) & (D.T[..., 0] < 6)).any(1).nonzero().flatten().numpy(); LIST = np.concatenate([np.arange(D.n)]+([MOVE, MOVE] if SIDE else [])); LEN = len(LIST); print('pictures with crossing traffic', len(MOVE), ', in one round', LEN); steps = EP*(LEN//B); o = torch.optim.AdamW([dict(params=[p for p in net.parameters() if p.ndim > 1], weight_decay=.02), dict(params=[p for p in net.parameters() if p.ndim <= 1], weight_decay=0)], lr=LR); sch = torch.optim.lr_scheduler.OneCycleLR(o, LR, total_steps=steps+1, pct_start=.04 if opt.get('init') else .1); scaler = torch.amp.GradScaler(); it, t0 = 0, time.time()
def test():
    s = np.zeros(6); k = 0; hit = tot = 0; ed = []; ev = []; sw = []; fp = 0
    with torch.no_grad():
        for img, old, n, T in V.stream(range(V.n), M):
            x = inputs(img, old, n)
            with torch.autocast('cuda'): p = ema(*x)
            l, q = loss(p.float(), T); s += q; k += 1; b, j = torch.nonzero(T[..., 11] > 0, as_tuple=True); t = T[b, j]; ix, iy = t[:, 1].floor().clamp(0, W//S-1).long(), t[:, 2].floor().clamp(0, H//S-1).long(); r = p.float()[b, :, iy, ix]; g = torch.sigmoid(p[:, :NK].float()); mx = F.max_pool2d(g, 3, 1, 1); z = mx.max(1).values[b, iy, ix] > .3; hit += z.sum().item(); tot += len(z); m = z & (t[:, 0] < 6); ed.append((r[m, DIST]-torch.log(t[m, 5].clamp(min=1)/20)).abs().cpu()); ev.append((r[m, VEL:VEL+2]*10-t[m, 7:9]).abs().mean(1).cpu()); q2 = t[:, 8].abs() > 3; q2 &= m; sw.append(torch.stack([r[q2, VEL+1]*10*t[q2, 8], t[q2, 8]**2]).sum(1).cpu()); fp += ((g == mx) & (g > .3)).sum().item()
    return s/k, hit/tot, torch.cat(ed).median().item(), torch.cat(ev).median().item(), fp/tot, (torch.stack(sw).sum(0)[0]/torch.stack(sw).sum(0)[1]).item()
EA, NA = ([a for a in m.state_dict().values() if a.dtype.is_floating_point] for m in (ema, net))
for ep in range(EP):
    P = rng.permutation(LIST); acc = np.zeros(6); part = 0
    for img, old, n, T in D.stream(P[:LEN//B*B], M):
        x = inputs(img, old, n, True)
        with torch.autocast('cuda'): p = net(*x)
        l, q = loss(p, T); scaler.scale(l/PARTS).backward(); acc += np.array(q)/PARTS; part += 1
        if part % PARTS: continue
        scaler.unscale_(o); torch.nn.utils.clip_grad_norm_(net.parameters(), 10); scaler.step(o); scaler.update(); o.zero_grad(); sch.step(); it += 1
        with torch.no_grad():
            k = min(.999, (1+it)/(10+it))
            torch._foreach_lerp_(EA, NA, 1-k)
    v = test(); print('%3d %5.0f s | train %s | test %s | found %.3f, distance %.3f, speed %.2f m/s, answers per thing %.2f, share of the sideways speed %.2f' % (ep+1, time.time()-t0, np.round(acc/(LEN//B), 3), np.round(v[0], 3), *v[1:]), flush=True); torch.save(dict(model=ema.state_dict(), c=net.c), out)
