"""Test an action-aware selective rerun. Offline and deliberately outside the bridge."""
import json
import torch
from pair70 import api, p, r, ev, digest, clock, observations
from commands import tensor_hash
from sequence73 import NAMES, window, control, snapshot
from trt_runtime import Runtime, PLAN, MARGIN
from tracking import pursue

LIMIT = .001
MAX_DELTA = .05


def action(a):
    return 'power' if a[1] > 0 else 'brake' if a[2] > 0 else 'coast'


def choose(out, e, winner):
    path, logits = out
    assert r.feedback(e)
    q = r.rank(logits[0].float().sigmoid(), True)
    ids = torch.argsort(q, descending=True, stable=True)[:2]
    first, second = map(int, ids.tolist())
    assert winner == first
    gap = float(q[first]-q[second])
    assert 0 <= gap <= 1
    controls = []
    triggered = gap <= MARGIN
    if not triggered and gap <= LIMIT:
        for i in [first, second]:
            cmd = pursue(path[0, i].float().cpu().numpy(), e['vx'], e.get('wheelbase_m', 2.8))
            controls.append([cmd[k] for k in ('steer','throttle','brake')])
        a,b = controls
        triggered = (a[0]*b[0] < 0 or action(a) != action(b) or
                     max(abs(x-y) for x,y in zip(a,b)) >= MAX_DELTA)
    return dict(first=first, second=second, gap=gap, controls=controls, triggered=triggered)


def samples():
    ref = json.loads((ev/'native73.json').read_text())
    trt = json.loads((ev/'cadence73.json').read_text())
    assert trt['graph'] == PLAN and trt['reference'] == digest(ev/'native73.json')
    assert ref['checkpoint'] == r.SHA and ref['tracker'] == r.TRACKER
    n = 0
    exclude = set()
    for name in NAMES:
        for key,pkt in window(name):
            assert key == {k:v for k,v in ref['rows'][n].items() if k != 'native'}
            yield 'sequence', key, pkt, ref['rows'][n]['native'], trt['rows'][n]['result']['graph']
            exclude.add((key['source'],key['tick']))
            n += 1
    assert n == len(ref['rows'])
    prev = json.loads((ev/'pair70.json').read_text())
    for item,row in zip(observations(), prev['rows'], strict=True):
        name,source,tick,pkt,_ = item
        assert (name,source,tick) == (row['scenario'],row['source'],row['tick'])
        if (source,tick) not in exclude:
            yield 'other',dict(name=name,source=source,tick=tick),pkt,row['reference'],row['deployed']


@torch.inference_mode()
def measure():
    live = Runtime()
    rows = []
    for group,key,pkt,ref,mixed in samples():
        if not rows:
            live.prepare('trt-graph', pkt['calibration'])
            live.predict('trt-graph', pkt)
        torch.cuda.synchronize()
        start = clock()
        u = live.predict('trt-graph', pkt)
        out = live.output
        review = choose(out, pkt['ego'], u['plan']['index'])
        if review['triggered']:
            x,k,cmd,cal = r.inputs(**pkt)
            out = r.model(x,k,cmd,calib=cal)
            u = control(out, pkt, start)
        state = snapshot(out, u, start)
        assert tensor_hash(live.output) == mixed['sha256']
        assert state['sha256'] == (ref if review['triggered'] else mixed)['sha256']
        rows.append(dict(group=group, **key, state=state, audit=review, delta=p.compare(ref,state)))
        if len(rows) % 32 == 0:
            print(group,len(rows),sum(q['audit']['triggered'] for q in rows),flush=True)
    spec = dict(inputs={k:digest(ev/k) for k in ['native73.json','cadence73.json','pair70.json']},
                small=MARGIN, review=LIMIT, delta=MAX_DELTA, rows=rows)
    (ev/'decision73.json').write_text(json.dumps(spec, allow_nan=False))
    live.pool.shutdown()


if __name__ == '__main__':
    measure()
