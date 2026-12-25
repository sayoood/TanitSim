"""Compare a CUDA graph with the eager reference. Experimental, never switched on by this test."""
import hashlib
import json
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import torch

import refe


def packets(name, count=None):
    with zipfile.ZipFile(refe.ROOT/'evidence'/name) as z:
        meta = json.loads(z.read('manifest.json'))
        frames = [r for r in meta['frames'] if all(k in r['paths'] for k in refe.ORDER)]
        step = 1 if not count else max(1,len(frames)//count)
        for row in frames[::step][:count]:
            e = row['ego']
            yield dict(images={k:z.read(row['paths'][k]) for k in refe.ORDER},
                       ego=dict(vx=e['v'],vy=0,ax=e['acc'],ay=-e['yaw']*e['v'],yaw_rate=-e['yaw'],**({'tire_steering_angle':-e['steer']} if meta['config'].get('refeMode')=='feedback' else {}),**({'wheelbase_m':2.95} if e.get('model') in ('a6','avant') else {'wheelbase_m':2.764} if e.get('model')=='q4' else {})),
                       navigation=dict(command=row['nav']['command']),calibration=meta['rig'][:4], t_us=row['t_us'])


def digest(tensors):
    sha = hashlib.sha256()
    for t in tensors:
        sha.update(t.contiguous().view(torch.uint8).cpu().numpy().tobytes())
    return sha.hexdigest()


class Graph:
    def __init__(self,args):
        self.x, self.k, self.nav, self.calib = args
        stream = torch.cuda.Stream()
        stream.wait_stream(torch.cuda.current_stream())
        with torch.cuda.stream(stream):
            for _ in range(3):
                refe.model(self.x,self.k,self.nav,calib=self.calib)
        torch.cuda.current_stream().wait_stream(stream)
        self.graph = torch.cuda.CUDAGraph()
        # At fixed calibration, the embedding is constant and _pos3d has
        # a CPU index construction, which cannot run during CUDA capture.
        self.pos = refe.model._pos3d(self.x, self.x.shape[1], self.calib)
        try:
            refe.model._pos3d = lambda *a, **k: self.pos
            with torch.cuda.graph(self.graph):
                self.outputs = refe.model(self.x,self.k,self.nav,calib=self.calib)
        finally:
            del refe.model._pos3d

    def __call__(self,x,k,nav,calib):
        if not torch.equal(calib,self.calib):
            raise ValueError('A single graph belongs to one fixed calibration')
        for old,new in zip((self.x,self.k,self.nav),(x,k,nav)):
            old.copy_(new)
        self.graph.replay()
        return self.outputs


@torch.inference_mode()
def benchmark():
    assert refe.PROFILE=='reference'
    rows=[]
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name,count in [('TaniWorld-sample.zip',None),('REFe-standing.zip',8)]:
            graph=None
            for i,packet in enumerate(packets(name,count)):
                if not graph:
                    graph=Graph(refe.inputs(**packet))
                results=[]
                for method in (['eager','graph'] if i%2==0 else ['graph','eager']):
                    torch.cuda.synchronize()
                    start=time.perf_counter()
                    args=refe.inputs(**packet,pool=pool if method=='graph' else None)
                    if method=='eager':
                        x,k,nav,calib=args
                        outputs=refe.model(x,k,nav,calib=calib)
                    else:
                        outputs=graph(*args)
                    data=refe.finish(*outputs,packet['ego']['vx'],packet['t_us'],start,packet['ego'].get('wheelbase_m',2.8),refe.feedback(packet['ego']))
                    timing=data['plan'].pop('inference_ms')
                    results.append((method,digest(outputs),data,timing))
                a,b=results
                rows.append(dict(source=name,time_us=packet['t_us'],bitwise=a[1]==b[1],same_control_and_plan=a[2]==b[2],
                                 **{r[0]:dict(ms=r[3],sha256=r[1]) for r in results}))
                if i%5==0:print(name,i,rows[-1]['bitwise'],a[3],b[3],flush=True)
            del graph
    summary=dict(model=refe.SHA,device=torch.cuda.get_device_name(),torch=torch.__version__,dtype=str(refe.DTYPE),
                 comparisons=len(rows),same_tensors=sum(r['bitwise'] for r in rows),
                 same_control_and_plan=sum(r['same_control_and_plan'] for r in rows),
                 peak_MiB=torch.cuda.max_memory_allocated()/2**20)
    for k in ['eager','graph']:
        times=[r[k]['ms'] for r in rows]
        summary[k]=dict(median_ms=float(np.median(times)),p95_ms=float(np.percentile(times,95)))
    print(summary)
    (refe.ROOT/'evidence'/'refe-parity.json').write_text(json.dumps(dict(summary=summary,rows=rows),indent=2))
    if summary['same_tensors']!=len(rows) or summary['same_control_and_plan']!=len(rows):
        raise SystemExit('Reject graph')


if __name__=='__main__':
    benchmark()
