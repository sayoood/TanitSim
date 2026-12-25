"""Measures the trained detector on pictures it has never seen and writes its errors as numbers for the fast training:
python measure.py <in.pt> <folder of test packs> <look_eye.h> <out.json> [least=.4]
The picking of answers is the same as in gym/engine/eyenet.h (Net::found)."""
import sys, json, math, numpy as np, torch, torch.nn.functional as F
from scipy.optimize import minimize
from net import *; from data import Packs
from inputs import inputs
pt, te, header, out = sys.argv[1:5]; opt = dict(a.split('=') for a in sys.argv[5:]); LEAST = float(opt.get('least', .4)); B, dev = 64, 'cuda'
d = torch.load(pt, map_location='cpu'); net = Eyes(d['c']); net.load_state_dict(d['model']); net = net.eval().to(dev).to(memory_format=torch.channels_last); V = Packs(te, dev, keep=True)
GROUP = [0, 0, 1, 2, 1, 3]; same = lambda a, b: a == b
rows, ghosts, seconds, pictures, signs, sghost = [], [], [], 0, [], 0      # rows: group, view, sky, width, found, distance, error of distance (log), said error, bearing error, vx error, vy error, said error, right kind, brake truth and answer
at = 0
with torch.no_grad():
    for img, old, n, T in V.stream(range(V.n), B):
        x = inputs(img, old, n)
        with torch.autocast('cuda'): p = net(*x)
        p = p.float(); meta = [m for _, m in V.meta[at:at+B]]; at += B; pictures += B
        for lo, hi in ((0, 6), (6, NK)):
            v, k = torch.sigmoid(p[:, lo:hi]).max(1); top = (v == F.max_pool2d(v[:, None], 3, 1, 1)[:, 0]) & (v > LEAST); b, i, j = torch.nonzero(top, as_tuple=True); r = p[b, :, i, j].cpu().numpy(); v, k, b, i, j = (t.cpu().numpy() for t in (v[b, i, j], k[b, i, j]+lo, b, i, j)); Tn = T.cpu().numpy()
            for pic in range(B):
                m = b == pic; R, vv, kk = r[m], v[m], k[m]; cx, cy = (j[m]+R[:, OFF])*S, (i[m]+R[:, OFF+1])*S; w, h = 16*np.exp(R[:, SIZE].clip(-3, 4)), 16*np.exp(R[:, SIZE+1].clip(-3, 4)); used = np.zeros(len(R), bool); sky = int(meta[pic]['sky']); t = Tn[pic]; t = t[(t[:, 11] != 0) & (t[:, 0] >= lo) & (t[:, 0] < hi)]; t = t[np.argsort(-t[:, 13])]
                for q in t:      # largest things first; an answer belongs to the thing whose box it lies in (small boxes get some room) and whose size it has
                    x0, y0 = q[1]*S, q[2]*S; tw, th = max(q[3], 6), max(q[4], 6); e = np.hypot((cx-x0)/tw, (cy-y0)/th)+.15*np.abs(np.log(w/q[3]))+.3*(kk != q[0]); e[used | (np.abs(cx-x0) > .6*tw+3) | (np.abs(cy-y0) > .6*th+3)] = 9; g = int(np.argmin(e)) if len(e) else -1; hit = g >= 0 and e[g] < 9
                    if hit: used[g] = True
                    if q[11] < 0: continue
                    if lo: signs.append([sky, q[3], hit, hit and kk[g] == q[0]]); continue
                    base = [GROUP[int(q[0])], int(q[12] > 0), sky, q[3], hit, q[5]]
                    if hit: a = R[g]; base += [a[DIST]-math.log(max(q[5], 1)/20), math.exp(np.clip(a[SD], -6, 2)), a[BEAR]*.1-q[6], a[VEL]*10-q[7], a[VEL+1]*10-q[8], math.exp(np.clip(a[SV], -3, 4)), kk[g] == q[0], q[9], a[FLAG] > 0, (cx[g]-x0)]
                    else: base += [0]*10
                    rows.append(base+[q[8]])
                near = [any(abs(cx[g]-q[1]*S) < .9*max(q[3], 6)+6 and abs(cy[g]-q[2]*S) < .9*max(q[4], 6)+6 for q in t) for g in np.nonzero(~used)[0]]; z = len(near)      # a second answer for a thing that is there, or an invention
                if lo: sghost += z
                else: ghosts += [z-sum(near)]; seconds += [sum(near)]
R = np.array(rows, 'f8'); ACROSS = []
# how much of the speed across the own direction the detector finds: seen directly, in a mirror. The rest of the error is measured after this share is taken out
for v in range(2):
    m = (R[:, 4] > 0) & (R[:, 1] == v) & (np.abs(R[:, 16]) > 3); t = R[m, 16]; ACROSS.append(min(1, max(0, ((R[m, 10]+t)*t).sum()/(t*t).sum())) if m.sum() > 100 else (ACROSS[0] if ACROSS else 1)); k = (R[:, 4] > 0) & (R[:, 1] == v); R[k, 10] += (1-ACROSS[v])*R[k, 16]
print('share of the speed across the own direction: direct %.2f, mirror %.2f' % tuple(ACROSS)); SG = np.array(signs, 'f8'); print(pictures, 'pictures,', len(R), 'road users, found %.1f %%, ghosts per picture %.3f, wrong signs per picture %.4f' % (100*R[:, 4].mean(), np.mean(ghosts), sghost/pictures))
# chance to be found: top / (1 + (half / (width * sky))^steep), one weather factor for everybody, by the largest likelihood
sets = [(g, v) for g in range(4) for v in range(2)]
def unpack(z): s = np.concatenate([[1], 1/(1+np.exp(-z[:4]))*1.2]); return s, z[4:].reshape(9, 3)
def rate(w, half, steep, top): return 1/(1+np.exp(-top))/(1+(np.exp(half)/w)**np.exp(steep))
parts = [R[(R[:, 0] == g) & (R[:, 1] == v)] for g, v in sets]+[np.column_stack([SG[:, 0], SG[:, 0], SG[:, 0], SG[:, 1], SG[:, 2]])]
def cost(z):
    s, q = unpack(z); c = 0
    for k, a in enumerate(parts):
        if len(a): p = rate(a[:, 3]*s[a[:, 2].astype(int)], *q[k]).clip(1e-6, 1-1e-6); c -= (a[:, 4]*np.log(p)+(1-a[:, 4])*np.log(1-p)).sum()
        c += 2*((q[k]-[1.4, 1.2, 3.5])**2/[1, .3, 1]).sum()      # weak wish for usual values where there are few examples
    return c/len(R)
z = np.concatenate([[1.2, .5, .5, 0.], np.tile([1.4, 1.2, 3.5], 9)]); z = minimize(cost, z, method='L-BFGS-B', options=dict(maxiter=600, maxfun=60000)).x; sky, Q = unpack(z)
robust = lambda e: 1.4826*np.median(np.abs(e)) if len(e) else np.nan
def line(a, e, w):      # error = a0 + a1 / width, through the spread in groups of equal size; the tail counts through the 90 % value
    o = np.argsort(w); g = np.array_split(o, max(2, min(12, len(o)//60))); x = np.array([np.mean(1/w[i]) for i in g]); y = np.array([.5*robust(e[i])+.5*np.quantile(np.abs(e[i]), .9)/1.645 for i in g]); A = np.stack([np.ones_like(x), x], 1); from scipy.optimize import nnls; return nnls(A, y)[0]
E = []
for k, (g, v) in enumerate(sets):
    a = parts[k]; f = a[a[:, 4] > 0]; eff = f[:, 3]*sky[f[:, 2].astype(int)] if len(f) else f; half, steep, top = np.exp(Q[k][0]), np.exp(Q[k][1]), 1/(1+np.exp(-Q[k][2]))
    if len(f) < 100: E.append(None); print(g, v, 'only', len(f), 'examples'); continue
    d0, d1 = line(0, f[:, 6], eff); v0, v1 = line(0, np.concatenate([f[:, 9], f[:, 10]]), np.concatenate([eff, eff])); b = .5*robust(f[:, 15])+.5*np.quantile(np.abs(f[:, 15]), .9)/1.645; mix = 1-f[:, 12].mean(); E.append([half, steep, top, d0, d1, b, v0, v1, mix]); print('group %d mirror %d: %5d of %5d | half %.1f px steep %.1f top %.3f | distance %.3f + %.2f/px | bearing %.2f px | speed %.2f + %.1f/px m/s | wrong kind %.3f | brake light right %.3f | real error / said error: distance %.2f, speed %.2f' % (g, v, len(f), len(a), half, steep, top, d0, d1, b, v0, v1, mix, (f[:, 13] == f[:, 14]).mean(), robust(f[:, 6]/f[:, 7]), robust(f[:, 9]/f[:, 11])))
for k, (g, v) in enumerate(sets):
    if E[k] is None: E[k] = E[k-1] if v and E[k-1] else E[0 if not v else 1]; print('group', g, 'mirror', v, 'takes the numbers of a similar group')
sgn = [np.exp(Q[8][0]), np.exp(Q[8][1]), 1/(1+np.exp(-Q[8][2]))]; print('signs: half %.1f px steep %.1f top %.3f, right kind %.3f of %d' % (*sgn, SG[SG[:, 2] > 0][:, 3].mean(), len(SG))); print('weather factors', np.round(sky, 3))
c = lambda v: ('%.4g' % v)+('' if '.' in '%.4g' % v or 'e' in '%.4g' % v else '.')+'f'; names = ['cars, vans, trucks', 'bicycles, motorcycles', 'people', 'ambulance']
s = open(header, encoding='utf8').read(); a, b = s.index('static constexpr Eye EYES[4][2]'), s.index('// Errors last'); a = s.rindex('\n', 0, s.index('// first guess') if '// first guess' in s else s.index('// measured on')+0)+1
s = s[:a]+'// measured on %d pictures with %d road users\n' % (pictures, len(R))+'static constexpr Eye EYES[4][2] = {      // rows: '+', '.join(names)+'; columns: seen directly, seen in a mirror\n'+',\n'.join('  {{'+'}, {'.join(', '.join(c(q) for q in E[2*g+v]) for v in range(2))+'}}' for g in range(4))+'};\nstatic constexpr Eye SIGNEYE = {'+', '.join(c(q) for q in sgn)+', 0, 0, 0, 0, 0, 0};\nstatic constexpr float SKY[5][1] = {'+', '.join('{'+c(q)+'}' for q in sky)+'};      // day, dusk, night, rain, fog: things look smaller for the detector by this factor\nstatic constexpr float GHOST = '+c(np.mean(ghosts))+';                                           // chance per picture that it sees something that is not there\nstatic constexpr float SECOND = '+c(np.sum(seconds)/max(1, R[:, 4].sum()))+';                                         // chance that it gives two answers for one thing\nstatic constexpr float ACROSS[2] = {'+', '.join(c(q) for q in ACROSS)+'};                                   // share of the speed across the own direction that it finds: seen directly, in a mirror\n'+s[b:]
open(header, 'w', encoding='utf8', newline='').write(s)
# for the wall of the hall: found, by distance, seen directly
bins = [5, 10, 20, 35, 50, 70, 100]; edge = [0, 7.5, 15, 27, 42, 60, 85, 125]; L = []
for name, gs in (('Cars and trucks', [0, 3]), ('Bikes', [1]), ('People', [2])):
    m = np.isin(R[:, 0], gs) & (R[:, 1] == 0); f = []
    for i in range(7): q = R[m & (R[:, 5] >= edge[i]) & (R[:, 5] < edge[i+1]), 4]; f.append(round(100*q.mean(), 1) if len(q) >= 25 else None)
    L.append(dict(name=name, found=f))
D = R[(R[:, 4] > 0)]; mir = R[R[:, 1] > 0]; near = R[(R[:, 5] < 50)]
json.dump(dict(bins=bins, lines=L, pictures=pictures, things=len(R), found=100*R[:, 4].mean(), near=100*near[:, 4].mean(), mirrors=100*mir[:, 4].mean(), distance=100*np.median(np.abs(D[:, 6])), speed=float(np.median(np.abs(np.concatenate([D[:, 9], D[:, 10]])))), ghosts=float(np.mean(ghosts)), second=float(np.sum(seconds)/max(1, R[:, 4].sum())), signs=100*SG[:, 3].mean(), kind=100*D[:, 12].mean(), sky={k: 100*R[R[:, 2] == i, 4].mean() for i, k in enumerate(['day', 'dusk', 'night', 'rain', 'fog'])}, eyes=E, skyfactor=list(sky)), open(out, 'w'), indent=1, default=float)
