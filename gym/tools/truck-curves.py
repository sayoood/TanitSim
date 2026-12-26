"""Hall 5: how the tries of a training end, by situation. python gym/tools/truck-curves.py <log.jsonl> [situations, e.g. cross,turn] [rows=7]"""
import json, sys
S = ['follow', 'left', 'right', 'merge', 'cross', 'turn', 'turnleft', 'zebra', 'pass', 'round', 'rescue']
rows = [json.loads(l) for l in open(sys.argv[1])]; N = [q for q in rows if 'nav' in q]; V = [q for q in rows if 'vehicles' in q]
want = [S.index(s) for s in (sys.argv[2].split(',') if len(sys.argv) > 2 else S)]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 7
pick = sorted({round(i*(len(N)-1)/max(1, n-1)) for i in range(n)})
for i in want:
    print(f"{S[i]:9s}   M steps  tries | right | crash  cut  red | late | other numbers")
    for k in pick:
        r = N[k]['nav'][i]; print(f"            {N[k]['steps']/1e6:6.1f} {r[0]:6.0f} | {100*r[1]:4.0f}  | {100*r[2]:4.0f} {100*r[3]:4.0f} {100*r[4]:4.0f} | {100*r[5]:4.0f} | "+' '.join(f'{v:.2f}' for v in r[6:]))
if V:
    q = V[-1]['vehicles']; print('vehicles at the end (with trying out):', ' '.join(f'{k}:{100*v:.0f}' for k, v in enumerate(q) if v >= 0)); print('frontier:', ' '.join(f"{r['front']}@{r['steps']/1e6:.1f}M" for r in rows if 'front' in r))
