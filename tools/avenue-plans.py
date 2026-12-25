"""Measured model sensitivity to the central avenue and render repeats."""
import os, json, hashlib
os.environ['TANI_REFE_MODE']='reference'
import numpy as np
from trt_runtime import Runtime, PLAN, refe
from commands import valid_rig, execute
from precision import compare

folder=refe.ROOT/'evidence'
tags=['42','43','trial']
def read(tag):
    return json.loads((folder/f'avenue-sensor-{tag}.json').read_text(encoding='utf-8-sig'))

def solve(engine, f, tag):
    p=f['packet']
    assert [c['name'] for c in p['cameras']]==list(refe.ORDER)
    assert valid_rig(p['cameras']) and f['tick']==p['tick'] and p['t_us']==round(f['tick']*1e6/60)
    data={c:(folder/('avenue-sensor-'+tag+'-'+f['label']+s+'.jpg')).read_bytes()
          for c,s in zip(refe.ORDER,['','-left','-right','-rear'])}
    packet=dict(images=data,calibration=p['cameras'],t_us=p['t_us'],navigation=p['navigation'],ego=p['ego'])
    result=dict(jpeg=[hashlib.sha256(d).hexdigest() for d in data.values()])
    for name,runtime in [('native',None),('mixed',engine)]:
        plans=execute(packet,mixed=runtime)['plans']
        result[name]={}
        for v in plans:
            plan=v['plan']
            result[name][v['command']]=dict(index=plan['index'],value=plan['predicted_score'],path=plan['trajectory'],
                                              sha256=v['sha256'],controls=[v[k] for k in ('steer','throttle','brake')])
    return result

def main():
    a,b,c=map(read,tags)
    assert [x['material'] for x in (a,b,c)]==['original','revised','revised']
    assert len(a['frames'])==10
    assert all(f['history']>0 for f in a['frames'] if f['weather']['snow'])
    assert a['frames']==b['frames']==c['frames']
    engine=Runtime()
    rows=[]
    for f in a['frames']:
        result={t:solve(engine,f,t) for t in tags}
        rows.append(dict(label=f['label'],command=f['packet']['navigation']['command'],tick=f['tick'],results=result))
        print(f['label'],f['tick'],flush=True)
    stats={}
    for label,first,m1,second,m2 in [('repeat','43','native','trial','native'),('surface','42','native','43','native'),
                    ('mixedSurface','42','mixed','43','mixed'),('oldPrecision','42','native','42','mixed'),
                    ('newPrecision','43','native','43','mixed')]:
        for group in ('recorded','all'):
            pairs=[]
            for row in rows:
                choice=[row['command']] if group=='recorded' else refe.COMMANDS[:3]
                for cmd in choice:
                    a1=row['results'][first][m1][cmd]
                    b1=row['results'][second][m2][cmd]
                    pairs.append(dict(case=row['label']+' '+cmd,indices=[a1['index'],b1['index']],**compare(a1,b1)))
            s={k:sum(p[k] for p in pairs) for k in ('index_same','controls_same','raw_same','action_same','steer_same')}
            peak=max(pairs,key=lambda p:p['max_xy_m'])
            s.update(n=len(pairs),mismatches=[x['case'] for x in pairs if not x['index_same']],
                     max_xy_m=peak['max_xy_m'],case=peak['case'],indices=peak['indices'])
            stats[label+'_'+group]=s
    def matched(t):
        return sum(a==b for r in rows for a,b in zip(r['results']['43']['jpeg'],r['results'][t]['jpeg']))
    stats['exact_repeat_jpegs']=matched('trial')
    stats['exact_legacy_jpegs']=matched('42')
    print(stats)
    (folder/'avenue-sensor-plans-43.json').write_text(json.dumps(dict(model=refe.SHA,plan=PLAN,stats=stats,rows=rows),allow_nan=False))

if __name__=='__main__':main()

