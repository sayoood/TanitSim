"""Training of hall 4 with the learning step on the graphics card: python look_gpu.py <tanitlook> train <policy> [key=value ...]
The robots drive in the C++ engine on the processor (tanitlook ... gpu=<name>). After every 64 decisions of each robot the engine puts what they have experienced into shared memory; this program does the same PPO step
as gym/engine/learn.h on the graphics card and gives the new numbers of the networks back. check=1 compares the gradient of both."""
import sys, os, time, mmap, subprocess, numpy as np, torch
exe, args = sys.argv[1], sys.argv[2:]; name = 'tanitlook%d' % os.getpid(); dev = 'cuda'; torch.set_num_threads(1)
H = mmap.mmap(-1, 4096, name+'h'); hi, hf = np.frombuffer(H, 'i4'), np.frombuffer(H, 'f4'); hi[:] = 0; proc = subprocess.Popen([exe]+args+['gpu='+name])
def wait(f):
    t = 0
    while not f():
        t += 1
        if t > 200: time.sleep(.0003)
        if t % 3000 == 0 and proc.poll() is not None: sys.exit(proc.returncode)
wait(lambda: hi[0] > 0); nt, NC, NO, NA, NP, EP, MB, h1, h2, c1, c2, PICK = (int(v) for v in hi[2:14]); size = 4*(NP+nt*8*(NC+2*NA+3)); M = mmap.mmap(-1, size, name+'d'); D = np.frombuffer(M, 'f4'); parts, o = {}, 0
for k, s in (('P', (NP,)), ('obs', (nt, NC, 8)), ('act', (nt, NA, 8)), ('mu', (nt, NA, 8)), ('logp', (nt, 8)), ('adv', (nt, 8)), ('ret', (nt, 8))): n = int(np.prod(s)); parts[k] = torch.from_numpy(D[o:o+n].reshape(s)); o += n
try: torch.cuda.cudart().cudaHostRegister(D.ctypes.data, D.nbytes, 0)      # lets the card fetch the numbers directly
except Exception: pass
N = nt*8; P = torch.zeros(NP, device=dev); m, v = torch.zeros_like(P), torch.zeros_like(P); b1p = b2p = 1.
def layers(i, a, b, o_, at): out = []; [out.append((slice(at0, at0+y*x), (y, x), slice(at0+y*x, at0+y*x+y))) for (x, y, at0) in ((i, a, at), (a, b, at+a*(i+1)), (b, o_, at+a*(i+1)+b*(a+1)))]; return out, at+a*(i+1)+b*(a+1)+o_*(b+1)
pi, np_ = layers(NO, h1, h2, NA, 0); vn, _ = layers(NC, c1, c2, 1, np_); act = lambda x: x.clamp(min=0)+(lambda n: n/(1-n))(x.clamp(max=0))
def net(q, L, x):
    for k, (w, s, b) in enumerate(L):
        x = torch.nn.functional.linear(x, q[w].view(s), q[b])
        if k < 2: x = act(x)
    return x
def step(q, x, A, MU, lp0, ad, ret):
    clip, vc, ent, pick = (float(hf[k]) for k in (32, 33, 34, 35)); y = net(q, pi, x[:, :NO]); ls = q[NP-NA:]; g = PICK; on = A[:, :g] < 1e8; e = torch.where(on, (A[:, :g]-y[:, :g])*torch.exp(-ls[:g]), 0.); dm = torch.where(on, (MU[:, :g]-y[:, :g])*torch.exp(-ls[:g]), 0.); lp = (-.5*e*e-on*(ls[:g]+.918938533)).sum(1); kl = (.5*dm*dm).sum(1)
    op = (A[:, g] < 1e8).float(); lg = torch.log_softmax(y[:, g:], 1); pr = lg.exp(); lo = torch.log_softmax(MU[:, g:], 1); hit = A[:, g:].argmax(1, True); own = lg.gather(1, hit)[:, 0]; dare = float(hf[44]); own = torch.log((1-dare)*own.clamp(min=-60).exp()+dare/(NA-g)) if dare > 0 else own; lp = lp+op*own; kl = kl+op*(lo.exp()*(lo-lg)).sum(1); ent_pick = -(op*(pr*lg).sum(1))
    r = torch.exp((lp-lp0).clamp(-10, 10)); pg = -torch.minimum(r*ad, r.clamp(1-clip, 1+clip)*ad); val = net(q, vn, x)[:, 0]; dv = (val-ret)**2; n = len(x); return (pg.sum()-ent*(on*ls[:g]).sum()-pick*ent_pick.sum()+vc*dv.sum())/n, kl.detach().mean(), dv.detach().mean()
seen = 0; tl = 0
while True:
    wait(lambda: hi[0] > seen or hi[1] < 0)
    if hi[1] < 0: break
    seen = int(hi[0]); t0 = time.time(); P.copy_(parts['P']); X = parts['obs'].to(dev, non_blocking=True).permute(0, 2, 1).reshape(N, NC); A, MU = (parts[k].to(dev).permute(0, 2, 1).reshape(N, NA) for k in ('act', 'mu')); L, AD, RT = (parts[k].to(dev).reshape(N) for k in ('logp', 'adv', 'ret')); AD = (AD-float(hf[40]))*float(hf[41]); lr, top, target, gomax = (float(hf[k]) for k in (36, 37, 38, 39)); kls = vls = 0; c = 0
    if hi[15]:      # comparison with the gradient of the processor for all samples at once
        q = P.clone().requires_grad_(); l, k, d_ = step(q, X, A, MU, L, AD, RT); l.backward(); parts['P'].copy_(q.grad.cpu()); hi[1] = seen; continue
    for ep in range(EP):
        perm = torch.randperm(N, device=dev)
        for b in range(MB):
            i = perm[N*b//MB:N*(b+1)//MB]; q = P.detach().requires_grad_(); l, k, d_ = step(q, X[i], A[i], MU[i], L[i], AD[i], RT[i]); g, = torch.autograd.grad(l, q); k = k.item(); kls += k; vls += d_; c += 1
            if k > target*2 and lr > 1e-5: lr /= 1.5
            elif k < target*.5 and lr < 2e-3: lr *= 1.5
            lr = min(lr, top*1.5); g[np_:NP-NA] *= (1/(g[np_:NP-NA].norm()+1e-12)).clamp(max=1); s = (1/((g[:np_].square().sum()+g[NP-NA:].square().sum()).sqrt()+1e-12)).clamp(max=1); g[:np_] *= s; g[NP-NA:] *= s
            b1p *= .9; b2p *= .999; m.lerp_(g, .1); v.lerp_(g*g, .001); P = P.detach().addcdiv(m, v.sqrt()+1e-8, value=-lr*(1-b2p)**.5/(1-b1p)); P[NP-NA:].clamp_(min=-2.5); P[NP-NA].clamp_(max=gomax); P[NP-NA+1:].clamp_(max=0)
    parts['P'].copy_(P.cpu()); hf[36] = lr; hf[42] = kls/c; hf[43] = float(vls)/c; tl += time.time()-t0; hi[1] = seen
proc.wait(); print('learning on the graphics card: %.0f s' % tl); sys.exit(proc.returncode)
