"""Results of the integration hall for its walls: reads the training logs and the tests of every skill and writes src/charge-log.js.

  python charge-log.py <folder with the logs a.jsonl b.jsonl> 

evidence/gym118/skills/: s0 = policy of the trip (before), s1 = with "plug in", s2 = with "finish"; cols-1 = the lesson "plug in" with new nodes, old ones locked; plain-1 = every weight goes on learning, only the new lesson; mix-1 = the old lessons stay in the mix and the network is pulled to its former self (second runs: b)."""
import json, pathlib, sys
P = pathlib.Path(__file__).resolve().parents[2]; D = pathlib.Path(sys.argv[1]); S = P/'evidence/gym118/skills'; load = lambda n: json.loads((S/f'{n}.json').read_text('utf8')) if (S/f'{n}.json').exists() else None
keys = ['enter', 'drive', 'leave', 'plug', 'finish']; names = ['Get in', 'Drive', 'Get out', 'Plug in', 'Finish']; stages = []
for n, name, note, fresh, known in (('s0', 'Trip only', 'policy of hall 2 and 3', None, 3), ('s1', '+ Plug in', 'new nodes, old ones frozen', 3, 4), ('s2', '+ Finish charging', 'again new nodes', 4, 5)):
    r = load(n)
    if r: stages.append(dict(name=name, note=note, fresh=fresh, values=[r['short'][k] if i < known else None for i, k in enumerate(keys)], mission=r['short']['mission'], tries=r['tries']))
ways = []
for name, n in (('New nodes, old ones frozen', 'cols-1'), ('All nodes learn, only the new lesson', 'plain-1'), ('All nodes learn, old lessons mixed in', 'mix-1')):      # the lesson "plug in" on top of the policy of the trip: same start, steps, robots and rewards for all three; mean of all runs (cols-1, cols-1b, ...)
    r = [q['short'] for q in map(load, (n, n+'b', n+'c')) if q]; s = r and {k: sum(q[k] or 0 for q in r)/len(r) for k in keys}; ways.append(dict(name=name, old=s and round(sum(s[k] for k in keys[:3])/3, 1), worst=s and round(min(s[k] for k in keys[:3]), 1), fresh=s and round(s['plug'], 1), runs=len(r)))
runs = []
for n, name, title, part in (('a', 'plug', 'New skill: plug in', 0), ('b', 'finish', 'New skill: finish charging', 1)):
    f = D/f'{n}.jsonl'
    if not f.exists(): continue
    L = [json.loads(l) for l in f.read_text('utf8').splitlines() if l.strip()]; m = json.loads((D/f'{n}.meta.json').read_text('utf8')); sec = [l['s'] for l in L]; k = max(1, len(L)//60); C = [[round(l['s'], 1), round(100*l['way'][part], 1), round(100*l['right'][part], 1)] for l in L[::k]+[L[-1]]]
    runs.append(dict(name=name, title=title, names=['Way done in a try', 'Tries that reach the goal'], note=m['note'], seconds=round(sec[-1]), speed=round(L[-1]['steps']/sec[-1]), steps=L[-1]['steps'], robots=m['robots'], memory=m['memory'], fresh=m['fresh'], curve=C))
J = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
(P/'src/charge-log.js').write_text('// Results of the integration hall. Made by gym/tools/charge-log.py from the training logs and the tests in evidence/gym118/skills.\nexport const skills='+(J(dict(tries=min(s['tries'] for s in stages), names=names, stages=stages, ways=ways)) if stages else 'null')+'\nexport const runs='+J(runs)+'\n', encoding='utf8', newline='\n'); print(len(stages), 'stages', [w['fresh'] for w in ways], len(runs), 'curves')
