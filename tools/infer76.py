"""Fresh, offline four-view REFe evaluation. No control is sent to the car."""
import json
import statistics
import sys
import torch
from crossing75 import read, assess, Runtime, PLAN, ev, digest, r, p


@torch.inference_mode()
def run():
    assert r.PROFILE == 'reference' and r.SCALE == 1 and r.DTYPE == torch.float32
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    before_file = ev/'crossing75-results.json'
    before = json.loads(before_file.read_text())
    assert before['checkpoint'] == r.SHA and before['engine'] == PLAN
    assert before['tracker'] == r.TRACKER
    orig, _, packets = read('new', 74)
    assert orig == before['comparison']
    prepared = '--prepared' in sys.argv
    source, _, actual = read('warm-installed' if prepared else 'installed', 76, prefix='sensors76-')
    rows = []
    for row, x, y in zip(before['rows'], actual, packets, strict=True):
        assert {k: v for k,v in x.items() if k != 'images'} == {k: v for k,v in y.items() if k != 'images'}
        changes = [c for c in r.ORDER if x['images'][c] != y['images'][c]]
        rows.append(dict(tick=row['tick'], changed=changes))
    print('Camera exceptions', [(v['tick'], v['changed']) for v in rows if v['changed']], flush=True)
    for mode in ('native','graph'):
        runtime = None if mode=='native' else Runtime()
        if runtime:
            runtime.prepare('trt-graph', actual[0]['calibration'])
        for _ in range(2):
            assess(actual[0], runtime)
        for i, (row, packet) in enumerate(zip(rows, actual, strict=True)):
            result = assess(packet, runtime)
            assert packet['t_us'] == round(row['tick']*1e6/60)
            previous = before['rows'][i][mode]['new']
            row[mode] = result
            row[mode+'_equal'] = all(result[k] == previous[k] for k in ('index','path','value','controls','sha256'))
            if row['changed']:
                row[mode+'_camera_effect'] = p.compare(previous, result)
                row[mode+'_recheck'] = assess(packets[i], runtime)
            if runtime:
                row['precision'] = p.compare(row['native'], result)
        if runtime:
            runtime.pool.shutdown()
        print(mode, sum(row[mode+'_equal'] for row in rows), 'same of', len(rows),
              statistics.median(row[mode]['ms'] for row in rows), 'ms', flush=True)
    spec = dict(checkpoint=r.SHA, engine=PLAN, gpu=torch.cuda.get_device_name(), torch=str(torch.__version__),
                reference=orig, comparison=source, previous_results=digest(before_file), tracker=r.TRACKER, rows=rows)
    (ev/('infer76-prepared.json' if prepared else 'infer76.json')).write_text(json.dumps(spec, allow_nan=False))


if __name__ == '__main__':
    run()
