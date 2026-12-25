"""Paired scenery sensitivity with frozen FP32 weights and calibrated observations."""
import json
import sys
import hashlib
import zipfile
import statistics
import torch
import numpy as np
from bench99 import trial, r, ev, digest


def packets(source):
    with zipfile.ZipFile(source) as z:
        meta = json.loads(z.read('manifest.json'))
        assert meta == json.loads(source.with_suffix('.json').read_text())
        assert len(meta['rows']) == 16 and not meta['errors']
        rig = meta['rig']
        assert tuple(c['name'] for c in rig) == r.ORDER
        assert r.exact_profile(rig, r.model) is not None
        for row in meta['rows']:
            images = {}
            for c in r.ORDER:
                f = row['files'][c]
                images[c] = z.read(f['path'])
                assert hashlib.sha256(images[c]).hexdigest() == f['sha']
            assert r.feedback(row['ego']) and row['t_us']==round(row['tick']*1e6/60)
            yield row, dict(images=images,ego=row['ego'],navigation=row['navigation'],
                            calibration=rig,t_us=row['t_us'])


@torch.inference_mode()
def run():
    assert not r.shared_pool and r.PROFILE == 'reference' and __debug__
    source = ev / 'orchard103-installed.zip'
    pairs = list(packets(source))
    records = []
    trial(r.model,pairs[0][1])
    for i in range(0,len(pairs),2):
        (a,p),(b,q) = pairs[i:i+2]
        assert a['current'] is False and b['current'] is True
        assert all(a[k]==b[k] for k in ('tick','hour','navigation','position','ego','t_us'))
        assert all(p[k]==q[k] for k in p if k!='images')
        row = dict(tick=a['tick'],hour=a['hour'],command=a['navigation']['command'],
                   changed=[c for c in r.ORDER if p['images'][c]!=q['images'][c]])
        (_,before),row['old'] = trial(r.model,p)
        (_,after),row['new'] = trial(r.model,q)
        def xy(answer):
            return np.asarray(answer['plan']['trajectory'])[:,:2]
        d = np.linalg.norm(xy(before)-xy(after),axis=-1)
        row['last_m'],row['max_m'] = float(d[-1]),float(np.max(d))
        row['index_change'] = row['old']['index'] != row['new']['index']
        row['delta'] = {k:after[k]-before[k] for k in ('steer','brake','throttle')}
        for mode,answer in (('new',after),('old',before)):
            row[mode]['trajectory'] = xy(answer).tolist()
            row[mode]['controls'] = {k:answer[k] for k in row['delta']}
        records.append(row)
        print(row['tick'],row['hour'],row['index_change'],row['max_m'],flush=True)
    summary = dict(pairs=len(records),changes=sum(x['index_change'] for x in records),
                   mean_last_m=statistics.mean(x['last_m'] for x in records),
                   max_m=max(x['max_m'] for x in records),
                   max_delta={k:max(abs(x['delta'][k]) for x in records) for k in records[0]['delta']})
    report = dict(source=digest(source),model=r.SHA,torch=torch.__version__,gpu=torch.cuda.get_device_name(),
                  summary=summary,rows=records)
    target = 'orchard103-repeat.json' if '--repeat' in sys.argv else 'orchard103-responses.json'
    (ev/target).write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    print(summary)


if __name__=='__main__':
    run()
