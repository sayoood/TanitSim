"""Tests the looking brains of hall 4 in the same way and writes src/look-log.js (wall displays, library).
  python look-log.py <tanitlook> <folder>     folder: run.json with the list of models, the training log, the comparison and the detector; files next to it
Every model gets the same situations: 4,096 drivers, each one counts with exactly its first two tries, without trial and error."""
import sys, json, os, subprocess, tempfile
exe, d = sys.argv[1:3]; root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); R = json.load(open(os.path.join(d, 'run.json'), encoding='utf8')); tmp = os.path.join(tempfile.mkdtemp(), 'e.json'); NAVS, PLACES = 11, 6
def ev(policy, **k):
    r = subprocess.run([exe, 'eval', policy, 'json='+tmp, 'threads=%d' % R.get('threads', 12), 'seed=%d' % R.get('seed', 999)]+[f'{a}={b}' for a, b in k.items()], capture_output=True, text=True); assert r.returncode == 0, r.stdout+r.stderr; return json.load(open(tmp))
# situation and rules, as src/look-board.js (cases)
CASES = [(1, [-1]), (2, [-1]), (3, [-1]), (4, [1]), (4, [5]), (4, [2, 4]), (5, [-1]), (6, [-1]), (7, [-1]), (8, [-1]), (9, [-1]), (10, [-1])]
lib, out = [], {}
for m in R['models']:
    p = os.path.join(root, 'public', m['file']); e = ev(p); per = [q for q in e['per'] if q[0]]; mean = lambda f: round(100*sum(f(q)/q[0] for q in per)/len(per), 1)
    row = dict(m, right=mean(lambda q: q[1]), bad=mean(lambda q: q[2]+q[3]+q[4]), late=mean(lambda q: q[5]), away=round(e['off'], 1), looks=round(e['looks'], 1), length=round(e['length'], 2)); row['situations'] = [round(100*q[1]/q[0], 1) if q[0] else None for q in e['per']]; row['net'] = '227-256-160-8'; lib.append(row); print(m['name'], row['right'], row['bad'], row['late'], row['away'], row['situations'])
    if m.get('main'):
        W = []
        for n, rules in CASES:
            Q = [ev(p, only=n, rule=r)['per'][n] for r in rules]; t = sum(q[0] for q in Q); W.append([round(100*sum(q[9+i] for q in Q)/max(1, t)) for i in range(PLACES)])
        out['where'] = W
L = [json.loads(l) for l in open(os.path.join(d, R['log']))]; curve = [[0, R['start']]]+[[round(q['t']), round(q['right'], 1)] for q in L]; end = L[-1]
T = dict(curve=curve, marks=R.get('marks', []), stages=R['stages'], seconds=round(end['t']), steps=int(R.get('steps', end['steps'])), speed=int(end['steps']/end['t']), robots=R['robots'], memory=R['memory'], where=out['where'])
C = []
for c in R.get('compare', []):
    J = [json.load(open(os.path.join(d, f))) for f in c['files']]; v = [q['right'] for q in J]; w = [q['off'] for q in J]
    C.append(dict(name=c['name'], note=c['note'], right=round(sum(v)/len(v), 1), runs=[round(x, 1) for x in v], away=round(sum(w)/len(w), 1), length=round(sum(q['length'] for q in J)/len(J), 2), main=c.get('main', False), limit=c.get('limit', False)))
D = None
if R.get('detector'):
    q = json.load(open(os.path.join(d, R['detector']))); D = dict(bins=q['bins'], lines=q['lines'], tiles=[['%.0f %%' % q['near'], 'found within 50 m'], ['%.0f %%' % q['distance'], 'typical error of the distance'], ['%.1f m/s' % q['speed'], 'typical error of the speed']], numbers={k: q[k] for k in ('pictures', 'things', 'found', 'near', 'mirrors', 'distance', 'speed', 'ghosts', 'signs', 'kind', 'sky')})
j = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
open(os.path.join(root, 'src', 'look-log.js'), 'w', encoding='utf8', newline='\n').write('// Results of the trainings of hall 4 for the wall displays and the library. Written by gym/tools/look-log.py from the logs in evidence/gym117.\nexport const trained='+j(T)+'\n// lines in the learning curve: other ways to solve the same task\nexport const controls='+j(R['controls'])+'\n// the same training with other rules for the head: mean and single runs of all seeds\nexport const compare='+j(C)+'\nexport const library=[\n '+',\n '.join(j({k: v for k, v in m.items() if k != 'main'}) for m in lib)+'\n]\n// how well the detector finds things in pictures it has never seen, measured by gym/eye/measure.py\nexport const detector='+j(D)+'\n'); json.dump(dict(library=lib, trained=T, compare=C), open(os.path.join(d, 'tested.json'), 'w'), indent=1); print('written')
