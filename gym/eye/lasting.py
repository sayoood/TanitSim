"""Errors of the detector that last from one picture to the next: python lasting.py <follow.jsonl> [out.json]
measure.py counts pictures one by one. A thing that is overlooked in this picture is often overlooked in the next one too, and an invention often stays at its place. The fast training has to know this, or the robots trust their eyes too much."""
import sys, json, math, numpy as np
from collections import defaultdict, Counter
sys.stdout.reconfigure(encoding='utf8'); L = [json.loads(l) for l in open(sys.argv[1], encoding='utf8')]; KIND = ['', 'car', 'truck', 'bike', 'person', 'motorcycle', 'ambulance']; GROUP = {1: 0, 2: 0, 3: 1, 5: 1, 4: 2, 6: 3}
hits, ghosts, kinds, pics, where = defaultdict(list), [], Counter(), 0, Counter()      # (robot, scene, road user, view) -> [(t, found, width, distance, log error of the distance, ...)]
for l in L:
    for q in l:
        pics += 1; T = [s for s in q['seen'] if s[1] < 10]; R = q['rows']; used = [False]*len(R)
        for s in sorted(T, key=lambda s: -(s[4]-s[2])*(s[5]-s[3])):
            w, h, cx, cy = max(s[4]-s[2], 6), max(s[5]-s[3], 6), (s[2]+s[4])/2, (s[3]+s[5])/2; best, g = 1.2, -1
            for k, r in enumerate(R):
                x, y = (r[2]+r[4])/2, (r[3]+r[5])/2
                if used[k] or abs(x-cx) > .6*w+3 or abs(y-cy) > .6*h+3: continue
                e = math.hypot((x-cx)/w, (y-cy)/h)+.15*abs(math.log(max(1, r[4]-r[2])/max(1, s[4]-s[2])))+.3*(r[1] != s[1])
                if e < best: best, g = e, k
            if g >= 0: used[g] = True; r = R[g]; kinds[(s[1], r[1])] += 1
            hits[(q['i'], q['scene'], s[13], s[0])].append((q['t'], g >= 0, s[4]-s[2], s[7], math.log(max(1, R[g][7])/max(1, s[7])) if g >= 0 else None, R[g][9]-s[10] if g >= 0 else None, s[1], q['sky'], s[6]/max(1, (s[4]-s[2])*(s[5]-s[3])), R[g][1] if g >= 0 else 0))
        for k, r in enumerate(R):
            if used[k]: continue
            near = any(abs((r[2]+r[4])/2-(s[2]+s[4])/2) < .9*max(s[4]-s[2], 6)+6 and abs((r[3]+r[5])/2-(s[3]+s[5])/2) < .9*max(s[5]-s[3], 6)+6 for s in T)
            if not near: ghosts.append((q['i'], q['scene'], q['t'], r[0], r[1], (r[2]+r[4])/2, (r[3]+r[5])/2, r[7], r[8], q['nav'], q['sky'], r[6])); where[(r[0], KIND[r[1]], int((r[2]+r[4])/2//32)*32, int((r[3]+r[5])/2//32)*32)] += 1
print(pics, 'pictures;', len(ghosts), 'inventions = %.3f per picture' % (len(ghosts)/pics)); print('kinds of inventions', Counter(KIND[g[4]] for g in ghosts), 'view', Counter(g[3] for g in ghosts), 'weather', Counter(g[10] for g in ghosts), 'situation', Counter(g[9] for g in ghosts)); print('most frequent places', where.most_common(14))
print('taken for something else:', [(KIND[a], KIND[b], n) for (a, b), n in kinds.most_common() if a != b][:12]); print('right kinds', {KIND[k]: '%d of %d' % (kinds[(k, k)], sum(n for (a, _), n in kinds.items() if a == k)) for k in range(1, 7)})
# how long does an error last? agreement of two pictures dt apart, compared with chance
def lasts(series, name):
    A = defaultdict(list)
    for s in series:
        d = dict((round(t*10), v) for t, v in s)
        for t, v in d.items():
            for k in (1, 2, 3, 5, 8, 12):
                if t+k in d: A[k].append((v, d[t+k]))
    print(name, {k/10: round(float(np.corrcoef(np.array(v, 'f8').T)[0, 1]), 2) for k, v in A.items() if len(v) > 50})
H = [h for h in hits.values() if len(h) > 5]; use = lambda h: [x for x in h if x[8] > .3 and x[2] >= 6]; print(len(H), 'things followed; found', round(100*np.mean([x[1] for h in H for x in use(h)]), 1), '%')
lasts([[(x[0], x[1]) for x in use(h)] for h in H], 'found or not'); lasts([[(x[0], x[4]) for x in h if x[4] is not None] for h in H], 'error of the distance'); lasts([[(x[0], x[5]) for x in h if x[5] is not None] for h in H], 'error of the speed forwards')
by = defaultdict(list)
for h in H:
    for x in use(h): by[(KIND[x[6]], '<10' if x[2] < 10 else '<20' if x[2] < 20 else '<40' if x[2] < 40 else '40+')].append(x[1])
print('found by width in pixels', {k: '%d%% of %d' % (100*np.mean(v), len(v)) for k, v in sorted(by.items())})
G = defaultdict(list)
for g in ghosts: G[(g[0], g[1])].append(g)
runs = []
for l in G.values():
    l.sort(key=lambda g: g[2]); open_ = []
    for g in l:
        for r in open_:
            if g[2]-r[-1][2] < .35 and g[2] > r[-1][2] and abs(g[8]-r[-1][8]) < .12 and abs(math.log(g[7]/max(1, r[-1][7]))) < .4: r.append(g); break
        else: open_.append([g])
    runs += open_
n = np.array([len(r) for r in runs]); print(len(runs), 'different inventions; pictures each: mean %.1f, half of all sightings in runs of %d or more; longer than 0.5 s: %.0f %% of the sightings' % (n.mean(), sorted(n.repeat(n))[len(n.repeat(n))//2] if len(n) else 0, 100*n[n > 5].sum()/max(1, n.sum())))
