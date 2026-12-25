"""Alternate two installed, hash-verified full-size TensorRT vision plans on the same PC inputs."""
from pathlib import Path
import gc, json, runpy, zipfile
import numpy as np
import torch

api=runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import precision as p
from commands import packet_at, valid_rig
root=api['root']
digest=api['digest']

@torch.inference_mode()
def run():
    labels=['vision16-packed-l3','vision16-packed-rope-l3']
    modes=['trt-'+name for name in labels]
    fixture=root/'spark-samples24.zip'
    base=json.loads((root/'evidence/pc24a-metrics.json').read_text())
    meta=base['summary']
    assert meta['fixture_sha256']==digest(fixture)
    assert meta['device']==torch.cuda.get_device_name() and meta['model']==p.refe.SHA
    assert meta['torch']==str(torch.__version__)
    assert p.refe.SCALE==1 and p.refe.DTYPE==torch.float32 and p.refe.PROFILE=='reference'
    bank=[json.loads((root/'evidence'/('pc25-'+m+'.json')).read_text()) for m in modes]
    p.refe.model.backbone=torch.nn.Identity()
    gc.collect()
    torch.cuda.empty_cache()
    free=torch.cuda.mem_get_info()[0]
    if free < 3*2**30:raise RuntimeError('Insufficient free GPU memory for both plans')
    models=[]
    for label,b in zip(labels,bank):
        manifest=json.loads((api['private']/(label+'.json')).read_text())
        assert b['engine']['engine_sha256']==manifest['engine_sha256']
        assert manifest['export']['model']==p.refe.SHA and manifest['tf32'] is False
        models.append(api['Trt'](label))
    rows=[]
    with zipfile.ZipFile(fixture) as z:
        data=json.loads(z.read('manifest.json'))
        assert len(data['frames'])==40
        for i,f in enumerate(data['frames']):
            src=data['sources'][f['source']]
            assert valid_rig(src['rig'])
            pkt=packet_at(z,src,f)
            if i==0:
                for _ in range(3):
                    for engine in models:p.observe(pkt,engine)
            order=(i%2,1-i%2)
            result={j:dict(p.observe(pkt,models[j])) for j in order}
            for cmd in result[0]:
                k=len(rows)
                ref=base['rows'][k]
                key=f['source'],f['tick'],cmd
                for item in (ref,bank[0]['rows'][k],bank[1]['rows'][k]):
                    assert (item['source'],item['tick'],item['command'])==key
                row=dict(source=key[0],tick=key[1],command=cmd,recorded=cmd==f['nav']['command'],first=modes[order[0]])
                for j,m in enumerate(modes):
                    out=result[j][cmd]
                    assert out['sha256']==bank[j]['rows'][k][m]['sha256']
                    out['vs_fp32']=p.compare(ref['fp32'],out)
                    row[m]=out
                row['between']=p.compare(row[modes[0]],row[modes[1]])
                rows.append(row)
    assert len(rows)==120
    summary={m:p.stats(rows,m) for m in modes}
    summary['between']={k:sum(r['between'][k] for r in rows) for k in ('raw_same','index_same','controls_same')}
    summary['between']['max_xy_m']=max(r['between']['max_xy_m'] for r in rows)
    for k in ['ms','net_ms']:
        diffs=np.array([r[modes[0]][k]-r[modes[1]][k] for r in rows if r['recorded']])
        assert len(diffs)==40
        summary[k+'_paired_saving']=dict(median=float(np.median(diffs)),faster=int((diffs>0).sum()),
            first_legacy=float(np.median(diffs[::2])),first_rope=float(np.median(diffs[1::2])))
    report=dict(summary=summary,device=meta['device'],fixture=meta['fixture_sha256'],model=p.refe.SHA,
        engines=[net.info for net in models],rows=rows)
    (root/'evidence/rope-comparison-42.json').write_text(json.dumps(report,separators=(',',':'),allow_nan=False))
    print(json.dumps(summary,indent=2))
if __name__=='__main__':run()
