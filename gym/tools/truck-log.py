"""Hall 5: collects the results of all trainings and writes src/truck-log.js (wall displays, library) and results.json (figures and tables of the paper).
  python gym/tools/truck-log.py <folder>     folder: run.json, next to it or with paths relative to it the files named there
run.json: {"seeds":[1,2,3], "main":"morph-1", "exe":"truck-look.exe",
  "look":"look/{way}-{seed}", "eval":"look/ev-{seed}/eval.json", "evals":{"free":"look/ev-free-{seed}/eval.json"}, "zero":"zero/eval.json", "best":"best/eval.json",      looking brains: logs and tests of every way and seed, the car brain without training, the best yardstick driver
  "body":"body/ev-{way}-{seed}-{cab}.txt", "bodylog":"body/{way}-{seed}", "whole":"extra.json", "mujoco":["mj-1.json"], "where":true, "memory":..., "robots":1056, "stages":[...],
  "library":[{"file":"truck-policy.bin","name":...,"note":...,"brain":"morph-1"}, {..., "policy":"beginner.bin"}]}      numbers of the road train: from the test of this brain, or from a test that is run now
Everything here is counted by the test programs; this file only averages. An error is the standard error over the seeds, or of the tries where there is one brain only."""
import json, math, os, re, subprocess, sys, tempfile
WAYS = ['morph', 'free', 'plain', 'scratch']; S = ['follow', 'left', 'right', 'merge', 'cross', 'turn', 'turnleft', 'zebra', 'pass', 'round', 'rescue']; PLACES = 6
CASES = [(1, [-1]), (2, [-1]), (3, [-1]), (4, [1]), (4, [5]), (4, [2, 4]), (5, [-1]), (6, [-1]), (7, [-1]), (8, [-1]), (9, [-1]), (10, [-1])]      # as in src/truck-board.js
def mean(v): return sum(v)/len(v)
def error(v): return math.sqrt(sum((x-mean(v))**2 for x in v)/(len(v)-1)/len(v)) if len(v) > 1 else 0.
def main():
    d = os.path.abspath(sys.argv[1]); root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); R = json.load(open(os.path.join(d, 'run.json'), encoding='utf8')); at = lambda p, **k: os.path.join(d, p.format(**k)); has = lambda p: p and os.path.exists(p); out = {}
    # ---- looking brain in every vehicle: mean of the seeds
    def table(rows):
        """rows: tests of one way, one entry per seed -> {vehicle: right, error, seeds, situations, crash, cut, away}"""
        o = {}
        for v in sorted({r['vehicle'] for r in rows}):
            q = [r for r in rows if r['vehicle'] == v]; right = [r['right'] for r in q]; per = [[100*r['per'][k][1]/max(1, r['per'][k][0]) for r in q] for k in range(len(S))]; share = lambda j: mean([mean([100*p[j]/max(1, p[0]) for p in r['per']]) for r in q])
            o[v] = dict(right=mean(right), error=error(right) if len(q) > 1 else q[0]['error'], runs=right, per=[mean(p) for p in per], perError=[error(p) for p in per], crash=share(2), cut=share(3), away=mean([r['off'] for r in q]), looks=mean([r['looks'] for r in q]), places=[[mean([100*r['per'][k][9+i]/max(1, r['per'][k][0]) for r in q]) for i in range(PLACES)] for k in range(len(S))])
        return o
    look = {}
    for w in WAYS:
        e = R.get('evals', {}).get(w, R['eval']); rows = [r for s in R['seeds'] if has(at(e, way=w, seed=s)) for r in json.load(open(at(e, way=w, seed=s))) if r['brain'] == f'{w}-{s}']
        if rows: look[w] = table(rows)
    for n in ('zero', 'best'):
        if R.get(n) and has(at(R[n])): look[n] = table(json.load(open(at(R[n]))))
    out['look'] = look
    # ---- learning curves, mean of the seeds on common steps
    curves = {}
    for w in WAYS:
        L = [[json.loads(l) for l in open(at(R['look'], way=w, seed=s)+'.jsonl') if '"right"' in l] for s in R['seeds'] if has(at(R['look'], way=w, seed=s)+'.jsonl')]
        if L: n = min(len(q) for q in L); curves[w] = [[round(mean([q[i]['steps'] for q in L])/1e6, 2), round(mean([q[i]['right'] for q in L]), 1)] for i in range(n) if L[0][i]['steps'] > 5e5]      # at the very beginning only the shortest tries are finished
    out['curves'] = curves; vehicle = {}
    for s in R['seeds']:            # success in every vehicle while the frontier moves (growing vehicle)
        p = at(R['look'], way='morph', seed=s)+'.jsonl'
        if has(p): vehicle[s] = [[json.loads(l)['steps'], json.loads(l)['vehicles']] for l in open(p) if '"vehicles"' in l]
    out['front'] = vehicle
    # ---- hands and feet in every cab
    num = lambda t, k: float(m.group(1)) if (m := re.search(k, t)) else None; body = {}
    for w in ('morph', 'free', 'plain', 'zero'):
        for c in range(9):
            q = []
            for s in R['seeds']:
                p = at(R['body'], way=w, seed=s, cab=c)
                if has(p) and os.path.getsize(p): t = open(p).read(); q.append(dict(finished=num(t, r'finished\D*([\d.]+)\s*%'), steer=num(t, r'steer\w*\D*([\d.]+)\s*deg'), pedals=num(t, r'pedals?\D*([\d.]+)\s*%'), text=t.splitlines()[0]))
            if q: body.setdefault(w, {})[c] = dict(runs=q, **{k: mean([x[k] for x in q]) for k in ('finished', 'steer', 'pedals') if all(x[k] is not None for x in q)})
    out['body'] = body
    for k in ('whole', 'ideal'):
        if R.get(k) and has(at(R[k])): q = json.load(open(at(R[k]))); out[k] = q.get(k, q) if isinstance(q, dict) else q
    out['mujoco'] = [r for f in R.get('mujoco', []) if has(at(f)) for r in json.load(open(at(f)))]
    # ---- numbers of the training that is shown in the hall
    T = {}; p = at(R['look'], way=R['main'].split('-')[0], seed=R['main'].split('-')[1])
    if has(p+'.jsonl'):
        L = [json.loads(l) for l in open(p+'.jsonl') if '"right"' in l]; e = L[-1]; T = dict(seconds=round(e['t']), steps=int(R.get('steps', e['steps'])), speed=int(e['steps']/e['t']), robots=R['robots'], memory=R['memory'], stages=R.get('stages', []))
        if R.get('where'):
            tmp = os.path.join(tempfile.mkdtemp(), 'e.json'); W = []
            for n, rules in CASES:
                Q = []
                for r in rules: a = subprocess.run([at(R['exe']), 'eval', p+'.bin', 'json='+tmp, 'threads=6', 'seed=999', 'veh=16', 'envs=1056', 'parts=22', f'only={n}', f'rule={r}'], capture_output=True, text=True); assert a.returncode == 0, a.stdout+a.stderr; Q.append(json.load(open(tmp))['per'][n])
                t = sum(q[0] for q in Q); W.append([round(100*sum(q[9+i] for q in Q)/max(1, t)) for i in range(PLACES)])
            T['where'] = out['where'] = W
    # ---- library of the page: every brain with its own result in the road train and in the car
    lib = []
    for m in R.get('library', []):
        m = dict(m); f, brain = m.pop('policy', None), m.pop('brain', None); q = {}
        for v in (16, 0):
            if f: tmp = os.path.join(tempfile.mkdtemp(), 'e.json'); a = subprocess.run([at(R['exe']), 'eval', at(f), 'json='+tmp, 'threads=6', 'seed=5', f'veh={v}', 'envs=2112', 'parts=22', 'tries=2'], capture_output=True, text=True); assert a.returncode == 0, a.stdout+a.stderr; q[v] = json.load(open(tmp))
            else: q[v] = next(r for r in json.load(open(at(R['eval'], seed=brain.split('-')[1]))) if r['brain'] == brain and r['vehicle'] == v)
        if brain and has(at(R['look'], way=brain.split('-')[0], seed=brain.split('-')[1])+'.jsonl'): m['time'] = f"{json.loads([l for l in open(at(R['look'], way=brain.split('-')[0], seed=brain.split('-')[1])+'.jsonl') if '\"right\"' in l][-1])['t']/60:.0f} minutes, three trainings side by side"
        bad = mean([100*(p[2]+p[3])/max(1, p[0]) for p in q[16]['per']]); m['note'] = m['note'].replace('{car}', f"{q[0]['right']:.0f}").replace('{truck}', f"{q[16]['right']:.0f}"); lib.append(dict(m, right=round(q[16]['right'], 1), bad=round(bad, 1), away=round(q[16]['off'], 1), car=round(q[0]['right'], 1)))
    out['trained'] = T; fam = {w: {v: [round(q['right'], 1), round(q['right']-q['error'], 1), round(q['right']+q['error'], 1)] for v, q in t.items()} for w, t in look.items() if w in ('morph', 'plain', 'scratch', 'zero')}
    both = {w: {v: [round(q['right'], 1), round(q['right']-q['error'], 1), round(q['right']+q['error'], 1), round(q['falls'], 1)] for v, q in t.items()} for w, t in out.get('whole', {}).items() if w in ('morph', 'plain', 'zero')}
    thin = lambda L, n=70: [q for i, q in enumerate(L) if i % max(1, len(L)//n) == 0 or i == len(L)-1]; j = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(root, 'src', 'truck-log.js'), 'w', encoding='utf8', newline='\n').write('// Results of the trainings of hall 5 for the wall displays and the library. Written by gym/tools/truck-log.py.\nexport const trained='+j(T)+'\n// situations done right in every vehicle: mean, one standard error down and up\nexport const family='+j(fam or None)+'\n// the same with both networks and full physics, and how often the wheel is lost per hour\nexport const whole='+j(both or None)+'\n// while they learn: million decisions, situations done right\nexport const curves='+j({k: thin(v) for k, v in curves.items() if k in fam} or None)+'\nexport const library=['+''.join('\n '+j(m)+',' for m in lib).rstrip(',')+('\n' if lib else '')+']\n')
    json.dump(out, open(os.path.join(d, 'results.json'), 'w'), indent=1)
    for w, t in look.items(): print(f'{w:8s}', ' '.join(f"{v}:{q['right']:.1f}±{q['error']:.1f}" for v, q in t.items()))
    for w, t in body.items(): print(f'body {w:8s}', ' '.join(f"{c}:{q.get('finished') or 0:.1f} %/{q.get('steer') or 0:.1f}°" for c, q in t.items()))
if __name__ == '__main__': main()
