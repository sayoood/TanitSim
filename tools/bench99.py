"""Paired resident FP32 trials with interleaved timing on previously recorded camera data."""
import os
import hashlib
import json
import statistics
import math
import time
from pathlib import Path
import torch

from packets99 import r, inputs, ev, digest
from vision99 import fork, MODULE


def cases():
    sources, packets, meta = inputs()
    samples = [('rear', row['tick'], pair['on']) for pair,row in zip(packets,meta)]
    os.chdir(ev.parent)
    from stages85 import observations
    for i,(_,pkt) in enumerate(observations()):
        if i % 15 == 0:
            samples.append(('rain', i*6, pkt))
    for f in ('stone85-rain.json','stone85-rain-trace.jsonl'):
        sources[f] = digest(ev/f)
    return sources, samples


def trial(net, packet):
    torch.cuda.synchronize()
    torch.cuda.reset_peak_memory_stats()
    start = time.perf_counter()
    x, k, cmd, calibration = r.inputs(**packet)
    result = net(x, k, cmd, calib=calibration)
    ego = packet['ego']
    answer = r.finish(*result,ego['vx'],packet['t_us'],start,ego.get('wheelbase_m', 2.8),r.feedback(ego))
    torch.cuda.synchronize()
    ms = (time.perf_counter()-start)*1000
    peak = torch.cuda.max_memory_allocated()
    answer['plan'].pop('inference_ms')
    path, logits = result
    assert path.shape == (1,64,20,3) and logits.shape == (1,64,6)
    assert all(t.dtype == torch.float32 and torch.isfinite(t).all() for t in result)
    raw = [t.contiguous().cpu().numpy().tobytes() for t in result]
    hashes = [hashlib.sha256(b).hexdigest() for b in raw]
    return (raw,answer), dict(ms=ms, peak=peak, path=hashes[0], logits=hashes[1],
                              control=hashlib.sha256(json.dumps(answer,sort_keys=True,allow_nan=False).encode()).hexdigest(),
                              index=answer['plan']['index'])


@torch.inference_mode()
def run():
    assert not r.shared_pool and r.PROFILE == 'reference' and __debug__
    assert torch.cuda.get_device_name()=='NVIDIA GeForce RTX 4060'
    sources,samples = cases()
    assert len(samples)==42
    nets={'stock':r.model,'fused':fork(r.model)}
    print('Warming',len(samples),'packets',flush=True)
    for i in range(2):
        for net in nets.values():
            trial(net,samples[i][2])
    rows = []
    for i,(tag,tick,pkt) in enumerate(samples):
        row = dict(tag=tag,tick=tick,t_us=pkt['t_us'],command=pkt['navigation']['command'],
                   jpeg=[hashlib.sha256(v).hexdigest() for v in pkt['images'].values()])
        result = {}
        for mode in list(nets)[::(-1 if i%2 else 1)]:
            result[mode],row[mode] = trial(nets[mode],pkt)
        assert result['stock']==result['fused'], (tag,tick,row)
        rows.append(row)
        if i%10==0:
            print(i,tag,tick,*(round(row[k]['ms'],2) for k in nets),flush=True)
    summary={}
    for mode in nets:
        times=sorted(row[mode]['ms'] for row in rows)
        summary[mode]=dict(median=statistics.median(times),p95=times[math.ceil(.95*len(times))-1],
                           peak=max(row[mode]['peak'] for row in rows), under100=sum(t<100 for t in times))
    report=dict(sources=sources, model=r.SHA, kernel=digest(MODULE), adapter=digest(MODULE.with_suffix('.py')),
                torch=torch.__version__, gpu=torch.cuda.get_device_name(), summary=summary, rows=rows)
    print(summary)
    (ev/'bench99.json').write_text(json.dumps(report,indent=2)+'\n')


if __name__ == '__main__':
    run()
