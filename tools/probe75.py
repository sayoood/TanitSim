"""Isolate the command and each camera on a fixed manual approach. Offline only."""
import json
import torch
from crossing75 import assess, read, Runtime, PLAN, r, ev, digest


@torch.inference_mode()
def measure():
    old, source, a = read('old', 73)
    new, target, b = read('new', 74)
    ref = ev/'crossing75-results.json'
    data = json.loads(ref.read_text())
    assert (data['reference'], data['comparison'], data['engine']) == (old, new, PLAN)
    assert (data['checkpoint'], data['gpu'], data['torch']) == (r.SHA, torch.cuda.get_device_name(), str(torch.__version__))
    assert all(v['navigation']['command'] == 'straight' for v in b)
    rows = []
    for i, v in enumerate(b):
        # A controlled intervention. The simulator never sent a right command here.
        forced = {**v, 'navigation': {'command':'right', 'one_hot':[0,0,1,0], 'instruction':'Turn right'}}
        if not i:
            assess(forced, None)
        row = dict(tick=target['poses'][i]['row']['tick'], right=assess(forced, None))
        assert row['tick'] == data['rows'][i]['tick']
        rows.append(row)
        if i%10 == 0:
            print('right', i, flush=True)
    live = Runtime()
    live.prepare('trt-graph', b[0]['calibration'])
    assess(b[0], live)
    for i, row in enumerate(rows):
        if i%10==0:
            for tag, packet in [('old', a[i]), ('new', b[i])]:
                assert assess(packet, live)['sha256'] == data['rows'][i]['graph'][tag]['sha256']
        # Synthetic combinations are intentional here. Positions, time and rig match.
        row['only'] = {name: assess({**a[i], 'images': {**a[i]['images'], name:b[i]['images'][name]}}, live)
                       for name in r.ORDER}
        if i%10 == 0:
            print('view', i, flush=True)
    live.pool.shutdown()
    (ev/'probe75.json').write_text(json.dumps(dict(source=digest(ref), rows=rows), allow_nan=False))


if __name__ == '__main__':
    measure()