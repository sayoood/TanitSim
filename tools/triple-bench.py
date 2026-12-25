"""One full C1 batch per replay frame vs three independent TensorRT calls."""
import hashlib, json, os, zipfile, time
os.environ['TANI_REFE_MODE']='reference'
import numpy as np
from trt_runtime import Runtime, PLAN, refe, torch
from commands import packet_at, tensor_hash, execute

def main():
    root=refe.ROOT
    stage=json.loads((root/'evidence'/'pc25-staged-vision16-packed-l3.json').read_text())
    reference=json.loads((root/'evidence'/'pc24a-metrics.json').read_text())
    src=root/'spark-samples24.zip'
    digest=hashlib.sha256(src.read_bytes()).hexdigest()
    assert digest==stage['fixture']==reference['summary']['fixture_sha256']
    assert stage['engine']['engine_sha256']==PLAN and stage['model']==refe.SHA
    def keyed(rows,mode):
        return {(r['source'],r['tick'],r['command']):r[mode] for r in rows}
    previous=keyed(stage['rows'],stage['mode'])
    native=keyed(reference['rows'],'fp32')
    engine=Runtime()
    def independent(packet):
        start=time.perf_counter()
        values=[]
        for cmd in refe.COMMANDS[:3]:
            hashes=[]
            p={**packet,'navigation':{'command':cmd}}
            result=engine.predict('trt-fp16',p,lambda out:hashes.append(tensor_hash(out)))
            values.append(dict(command=cmd,sha256=hashes[0],**result))
        return dict(plans=values,elapsed_ms=(time.perf_counter()-start)*1000)
    def shared(packet):
        return execute(packet,mixed=engine)
    rows=[]
    def normalize(x):
        return {**x,'plan':{k:v for k,v in x['plan'].items() if k!='inference_ms'}}
    with zipfile.ZipFile(src) as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames']):
            packet=packet_at(z,data['sources'][f['source']],f)
            if not i:
                engine.prepare('trt-graph',packet['calibration'])
                independent(packet)
                shared(packet)
            if i%2:a,b=shared(packet),independent(packet)
            else:b,a=independent(packet),shared(packet)
            assert a['backbone_passes']==1 and len(a['plans'])==len(b['plans'])==3
            details=[]
            for x,y in zip(a['plans'],b['plans']):
                assert normalize(x)==normalize(y), (i,x['command'],x['sha256'],y['sha256'])
                p=x['plan']
                key=f['source'],f['tick'],x['command']
                ref=native[key]
                controls=[x[k] for k in ('steer','throttle','brake')]
                assert x['sha256']==previous[key]['sha256']
                details.append(dict(command=x['command'],sha256=x['sha256'],index=p['index'],native=ref['index'],
                                    exact_native_control=controls==ref['controls']))
            # This also probes switching back to the installed graph after a shared call.
            hashes=[]
            engine.predict('trt-graph',packet,lambda out:hashes.append(tensor_hash(out)))
            if f['nav']['command'] in refe.COMMANDS[:3]:
                assert hashes==[previous[f['source'],f['tick'],f['nav']['command']]['sha256']]
            rows.append(dict(source=f['source'],tick=f['tick'],shared_ms=a['elapsed_ms'],three_ms=b['elapsed_ms'],checks=details))
    def stats(k):
        a=np.array([r[k] for r in rows])
        return dict(median_ms=float(np.median(a)),p95_ms=float(np.percentile(a,95)),mean_ms=float(np.mean(a)))
    checks=[q for r in rows for q in r['checks']]
    summary=dict(triples=len(rows),same_raw_and_controls=len(checks),same_native_index=sum(q['index']==q['native'] for q in checks),
                 exact_native_control=sum(q['exact_native_control'] for q in checks),shared=stats('shared_ms'),independent=stats('three_ms'),
                 faster=sum(r['shared_ms']<r['three_ms'] for r in rows),fixture=digest,engine=PLAN,checkpoint=refe.SHA,
                 peak_torch_mib=torch.cuda.max_memory_allocated()/2**20)
    assert len(rows)==40
    print(summary)
    (root/'evidence'/'triple-bench-40.json').write_text(json.dumps(dict(summary=summary,rows=rows),indent=2))
if __name__=='__main__':main()
