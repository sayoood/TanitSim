"""Cross-check the live bindings against stored outputs from the same PC."""
from pathlib import Path
import json, time, zipfile, hashlib, sys, os
os.environ['TANI_REFE_MODE']='reference'
import numpy as np
from trt_runtime import Runtime, PLAN, refe
# This historical benchmark checks unmodified mixed outputs against L3.
MODES = ("trt-fp16", "trt-graph")
import precision as p
from commands import packet_at, tensor_hash

def run(smoke):
    root=refe.ROOT
    stage=json.loads((root/'evidence'/'pc25-staged-vision16-packed-l3.json').read_text())
    reference=json.loads((root/'evidence'/'pc24a-metrics.json').read_text())
    fixture=root/'spark-samples24.zip'
    assert hashlib.sha256(fixture.read_bytes()).hexdigest()==stage['fixture']
    assert stage['engine']['engine_sha256']==PLAN and stage['model']==refe.SHA
    def lookup(rows,mode):
        return {(r['source'],r['tick'],r['command']):r[mode] for r in rows}
    previous=lookup(stage['rows'],stage['mode'])
    native=lookup(reference['rows'],'fp32')
    t=time.perf_counter()
    engine=Runtime()
    startup=time.perf_counter()-t
    print('runtime',startup,flush=True)
    records=[]
    with zipfile.ZipFile(fixture) as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames'][:1 if smoke else 40]):
            packet=packet_at(z,data['sources'][f['source']],f)
            if not i:
                for mode in MODES:
                    if '--prepare' in sys.argv:
                        print('prepare',engine.prepare(mode,packet['calibration']),flush=True)
                    for _ in range(2):
                        v=engine.predict(mode,packet)
                        print('warm',mode,v['plan']['inference_ms'],flush=True)
            for cmd in refe.COMMANDS[:3]:
                packet['navigation']={'command':cmd}
                key=f['source'],f['tick'],cmd
                row=dict(source=f['source'],tick=f['tick'],command=cmd,recorded=cmd==f['nav']['command'])
                for mode in (MODES if i%2 else reversed(MODES)):
                    hashes=[]
                    response=engine.predict(mode,packet,lambda output:hashes.append(tensor_hash(output)))
                    plan=response['plan']
                    assert plan['profile']==mode and plan['engine_sha256']==PLAN
                    v=dict(index=plan['index'],value=plan['predicted_score'],path=plan['trajectory'],
                       controls=[response[k] for k in ('steer','throttle','brake')],sha256=hashes[0],
                       ms=plan['inference_ms'])
                    v.update(vs_fp32=p.compare(native[key],v),vs_engine=p.compare(previous[key],v))
                    row[mode]=v
                records.append(row)
            if i%8==0:print(i,[(m,row[m]['ms'],row[m]['vs_engine']['raw_same']) for m in MODES],flush=True)
    summary={}
    for m in MODES:
        ms=[r[m]['ms'] for r in records if r['recorded']]
        count=lambda k,v:sum(1 for r in records if r[m][k][v])
        summary[m]=dict(rows=len(records),timed=len(ms),median=float(np.median(ms)),p95=float(np.percentile(ms,95)),
            same_engine=count('vs_engine','raw_same'),same_controls=count('vs_engine','controls_same'),
            same_native_index=count('vs_fp32','index_same'),same_native_raw=count('vs_fp32','raw_same'))
        print(m,summary[m],flush=True)
    if not smoke:
        (root/'evidence'/('runtime-30.json' if '--prepare' in sys.argv else 'runtime-29.json')).write_text(json.dumps(dict(plan=PLAN,startup=startup,
          fixture=stage['fixture'],rows=records,summary=summary),allow_nan=False,separators=(',',':')))
    assert all(v['same_engine']==len(records) and v['same_controls']==len(records) for v in summary.values())
if __name__=='__main__':run('--smoke' in sys.argv)
