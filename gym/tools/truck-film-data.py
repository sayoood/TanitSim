"""Hall 5: the numbers that the film shows, read from the measurement files, so that no number is typed by hand.
  python gym/tools/truck-film-data.py <results.json> <extra.json> <mj.json> <out film.json>
results.json: truck-log.py; extra.json: truck-checks.py; mj.json: truck-mujoco.py. The output goes to truck-film.mjs --data=..."""
import json, math, sys
R, X, M = (json.load(open(f, encoding='utf8')) for f in sys.argv[1:4]); W = X['whole']; f1 = lambda v: f'{v:.1f}'
new = lambda w: sum(W[w][v]['right'] for v in ('17', '18', '19', '20'))/4; turn = X['turn']['morph']; done = sum(r['end'] == 'done' for r in M); share = lambda L: sum(r['end'] == 'done' for r in L)/len(L)
steer = math.sqrt(sum(r['wheel']**2*r['time'] for r in M)/sum(r['time'] for r in M)); deep = max(r['deep'] for r in M)
end = dict(numbers=[[f1(W['morph']['16']['right'])+' %', f"right in the road train (car driver: {f1(W['zero']['16']['right'])} %)"], [f1(W['morph']['0']['right'])+' %', f"right in the car (car driver: {f1(W['zero']['0']['right'])} %)"], [f1(new('morph'))+' %', f"right in 4 vehicles never practised (car driver: {f1(new('zero'))} %)"],
                    [f1(W['morph']['16']['falls']), f"lost wheels per hour in the road train (car driver: {f1(W['zero']['16']['falls'])})"], [f'{done} of {len(M)}', 'drives finished in MuJoCo, without new training'], [f1(X['best']['16'])+' %', 'right with a look into the future: the upper limit']],
           limits=[f"Both networks together with full physics, three trainings. In {f1(turn['cut'])} % of the right turns past cyclists it still forces somebody to brake hard: far too many for a road.", 'Everything is a simulation, and single scenes are chosen examples. The robot gets sizes, angles and speeds of the road users, no camera pictures.'])
json.dump(dict(res=R, end=end, zero=[round(W['zero'][v]['right']) for v in ('0', '16')], mujoco=[[f'{done} of {len(M)}', 'drives finished with both hands on the wheel'], [f'{steer:.1f}°', 'mean error of the steering wheel'], [f'{deep:.1f} mm', 'deepest contact of hands and feet']]), open(sys.argv[4], 'w', encoding='utf8'))
for n, s in end['numbers']: print(f'{n:>10s}  {s}')
for l in end['limits']: print(l)
