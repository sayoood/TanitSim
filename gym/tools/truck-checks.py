"""Hall 5: the tests around the comparison of the trainings. Writes extra.json for the paper (truck-paper.py --extra) and the film.
  python gym/tools/truck-checks.py <folder> --exe <truck-look.exe> --zero <widened brain of the car> --body0 <hands and feet of the car> [--node node] [--seeds 1,2,3] [--threads 6] [--seconds 300]
folder: look/<way>-<seed>.bin and body/<way>-<seed>.bin of truck-train.ps1 and truck-body.ps1. Every part is stored in <folder>/checks and not repeated.
  whole    both networks with full physics, in nine vehicles
  mixed    only one of the two networks is the new one: which of them does the work?
  cover    wide-angle, front and kerb mirrors covered;  sharp: the eye as in the car, not sharper in the mirrors
  turn     only right turns over the cycle path, in the road train
  best     a driver that looks into the future with a copy of the world (truck-look.exe oracle)"""
import argparse, json, math, os, re, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); ALL = '0,4,8,12,16,17,18,19,20'
def mean(v): return sum(v)/len(v)
def error(v): return math.sqrt(sum((x-mean(v))**2 for x in v)/(len(v)-1)/len(v)) if len(v) > 1 else None
def main():
    p = argparse.ArgumentParser(); p.add_argument('folder'); [p.add_argument('--'+k, required=True) for k in ('exe', 'zero', 'body0')]; p.add_argument('--node', default='node'); p.add_argument('--seeds', default='1,2,3'); p.add_argument('--threads', type=int, default=6); p.add_argument('--seconds', type=int, default=300); p.add_argument('--only', default=''); A = p.parse_args()
    d = os.path.abspath(A.folder); c = os.path.join(d, 'checks'); os.makedirs(c, exist_ok=True); exe = os.path.abspath(A.exe); seeds = [int(s) for s in A.seeds.split(',')]; look = lambda w, s: A.zero if w == 'zero' else os.path.join(d, 'look', f'{w}-{s}.bin'); body = lambda w, s: A.body0 if w == 'zero' else os.path.join(d, 'body', f'{w}-{s}.bin'); X = {}
    want = lambda k: not A.only or k in A.only.split(',')
    def whole(name, pairs, veh):
        """pairs: (looking brain, hands and feet), one per seed"""
        f = os.path.join(c, name+'.json')
        if not os.path.exists(f):
            print(name, flush=True); r = subprocess.run([A.node, os.path.join(HERE, 'truck-test.mjs'), 'look='+','.join(a for a, _ in pairs), 'body='+','.join(b for _, b in pairs), 'veh='+veh, 'robots=64', f'seconds={A.seconds}', f'threads={A.threads}', 'json='+f], capture_output=True, text=True); open(f[:-5]+'.txt', 'w').write(r.stdout+r.stderr)
            if r.returncode: raise SystemExit(r.stderr[-600:])
        o = {}
        for q in json.load(open(f)): o.setdefault(q['vehicle'], []).append(q)
        return {v: dict(right=mean([r['right'] for r in q]), runs=[r['right'] for r in q], error=error([r['right'] for r in q]) or q[0]['error'], falls=mean([r['falls'] for r in q]), fallRuns=[r['falls'] for r in q], wheel=mean([r['wheel'] for r in q]), pedals=mean([r['pedals'] for r in q]), tries=sum(r['tries'] for r in q)) for v, q in o.items()}
    def looks(name, w, s, veh, *more):
        f = os.path.join(c, f'{name}-{w}-{s}-{veh}.json')
        if not os.path.exists(f):
            r = subprocess.run([exe, 'eval', look(w, s), 'tries=2', 'envs=2112', 'parts=22', f'threads={A.threads}', f'veh={veh}', 'seed=5', 'json='+f, *more], capture_output=True, text=True)
            if r.returncode or not os.path.exists(f): raise SystemExit(f'{name} {w} {s}: {r.stdout[-300:]} {r.stderr[-300:]}')
        return json.load(open(f))
    have = lambda w: w == 'zero' or all(os.path.exists(look(w, s)) and os.path.exists(body(w, s)) for s in seeds)
    if want('whole'): X['whole'] = {w: whole('whole-'+w, [(look(w, s), body(w, s)) for s in (seeds if w != 'zero' else [1])], ALL) for w in ('zero', 'plain', 'free', 'morph') if have(w)}
    if want('mixed') and have('morph'): X['mixed'] = {'look': whole('mixed-look', [(look('morph', s), A.body0) for s in seeds], '0,8,16'), 'body': whole('mixed-body', [(A.zero, body('morph', s)) for s in seeds], '0,8,16')}
    brains = [w for w in ('zero', 'scratch', 'plain', 'morph') if w == 'zero' or all(os.path.exists(look(w, s)) for s in seeds)]; of = lambda w: [1] if w == 'zero' else seeds
    for k, more in (('cover', ['cover=56']), ('sharp', ['sharp=1'])):
        if not want(k): continue
        X[k] = {}
        for w in ('zero', 'morph'):
            if w not in brains: continue
            X[k][w] = {}
            for v in (8, 16):
                a = [looks('open', w, s, v) for s in of(w)]; b = [looks(k, w, s, v, *more) for s in of(w)]; dif = [y['right']-x['right'] for x, y in zip(a, b)]; per = lambda q: [mean([100*r['per'][i][1]/max(1, r['per'][i][0]) for r in q]) for i in range(11)]
                X[k][w][v] = dict(open=mean([x['right'] for x in a]), right=mean([y['right'] for y in b]), change=mean(dif), error=error(dif), perOpen=per(a), per=per(b))
    if want('turn'):
        X['turn'] = {}
        for w in brains:
            q = [looks('turn', w, s, 16, 'only=5')['per'][5] for s in of(w)]; share = lambda i: mean([100*r[i]/r[0] for r in q]); X['turn'][w] = dict(tries=sum(r[0] for r in q), right=share(1), crash=share(2), cut=share(3), red=share(4), never=share(5), error=error([100*r[1]/r[0] for r in q]), crashRuns=[100*r[2]/r[0] for r in q])
    if want('best'):
        X['best'] = {}
        for v in (0, 8, 16, 18):
            f = os.path.join(d, 'oracle', f'{v}.txt')
            if not os.path.exists(f) or 'right' not in open(f).read(): os.makedirs(os.path.dirname(f), exist_ok=True); r = subprocess.run([exe, 'oracle', A.zero, 'n=64', f'threads={A.threads}', f'veh={v}'], capture_output=True, text=True); open(f, 'w').write(r.stdout)
            X['best'][v] = float(re.search(r'right\s+([\d.]+)', open(f).read())[1])
    f = os.path.join(d, 'extra.json'); old = json.load(open(f)) if os.path.exists(f) else {}; old.update(json.loads(json.dumps(X))); json.dump(old, open(f, 'w'), indent=1)
    for w, t in X.get('whole', {}).items(): print(f'whole {w:6s}', ' '.join(f"{v}:{q['right']:.1f}/{q['falls']:.1f}" for v, q in t.items()))
    for w, t in X.get('mixed', {}).items(): print(f'only the new {w:5s}', ' '.join(f"{v}:{q['right']:.1f}/{q['falls']:.1f}" for v, q in t.items()))
    for k in ('cover', 'sharp'):
        for w, t in X.get(k, {}).items(): print(k, w, ' '.join(f"{v}:{q['open']:.1f} -> {q['right']:.1f}" for v, q in t.items()))
    for w, q in X.get('turn', {}).items(): print(f'right turns {w:8s}', ' '.join(f'{k} {q[k]:.1f}' for k in ('right', 'crash', 'cut', 'red', 'never')), int(q['tries']))
    if 'best' in X: print('looks into the future', X['best'])
if __name__ == '__main__': main()
