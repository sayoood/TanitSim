"""Sensitivity of the short forward chord on immutable v54 REFe paths."""
from pathlib import Path
import math
import hashlib
import json
import zipfile
import tracking

folder = Path('evidence')


def check(guard=False):
    rows = []
    for src in sorted(folder.glob('quick54-*.json')):
        data = json.loads(src.read_text())
        name = data['scenario']['id']
        n = len(rows)
        for f in data['updated']['files']:
            path = Path(f['path'])
            assert path.parent.resolve() == folder.resolve()
            with path.open('rb') as inp:
                assert hashlib.file_digest(inp,'sha256').hexdigest() == f['sha256']
            with zipfile.ZipFile(path) as z:
                m = json.loads(z.read('manifest.json'))
                for frame in m['frames']:
                    u = frame.get('result')
                    if not u:
                        continue
                    v = frame['ego']['v']
                    p = u['plan']['trajectory']
                    assert u['plan']['tracker'] == tracking.LEGACY
                    wheelbase = u['plan']['wheelbase_m']
                    control = tracking.pursue(p, v, wheelbase, tracker=tracking.LEGACY)
                    assert all(abs(u[k]-val)<1e-8 for k,val in control.items())
                    dx, dy = [p[2][i]-p[0][i] for i in (0,1)]
                    if guard:
                        new = tracking.pursue(p, v, wheelbase)
                        assert all(abs(new[k]-val)<1e-8 for k,val in control.items())
                    def action(delta):
                        path = [x.copy() for x in p]
                        path[2][0] += delta
                        c = tracking.pursue(path, v, wheelbase, tracker=tracking.TRACKER if guard else tracking.LEGACY)
                        return c['throttle']-c['brake']
                    rows.append(dict(scenario=name, tick=frame['tick'], speed=v, dx=dx, dy=dy,
                                     chord=math.hypot(dx, dy)/.4, pedal=action(0),
                                     low=action(-.001), high=action(.001)))
        assert len(rows)-n == data['updated']['result']['count']
    near = [r for r in rows if abs(r['dx'])<=.001]
    changed = [r for r in rows if abs(r['high']-r['low'])>.01]
    report = dict(controls=len(rows), negative=sum(r['dx']<=0 for r in rows),
                  within1mm=len(near), pedalChangeAbove1pct=len(changed),
                  affected=sorted(set(r['scenario'] for r in changed)), peak=max(changed,key=lambda r:abs(r['high']-r['low']),default=None))
    if guard:
        report.update(tracker=tracking.TRACKER,unchanged=len(rows),unmarked_start=near[0] if near else None)
    print(report)
    (folder/('chord56.json' if guard else 'chord55.json')).write_text(json.dumps(dict(summary=report, rows=rows),allow_nan=False))


if __name__ == '__main__':
    import sys
    check("--guard" in sys.argv)
