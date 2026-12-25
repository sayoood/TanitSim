"""Inspect recorded C1 proposals, including rejected hypotheses."""
import sys
import json
from pathlib import Path
import numpy as np
from tracking import pursue

def read(name):
    data = np.fromfile(Path('evidence')/(name+'-raw.bin'),dtype='<f4').reshape(-1,64,66)
    logs = [json.loads(r) for r in Path('evidence',name+'-trace.jsonl').read_text().splitlines()]
    return data, logs

if __name__ == '__main__':
    data, logs = read(sys.argv[1])
    print(len(logs))
    for k in [int(v) for v in sys.argv[2:]] or [0,len(logs)//2,len(logs)-1]:
        t = logs[k]
        v = t['ego']['vx']
        paths = data[k,:,:60].reshape(-1,20,3)
        p = 1/(1+np.exp(-data[k,:,60:]))
        w = p[:,0]*p[:,1]*(5*p[:,2]+5*p[:,3]+2*p[:,4])/12*p[:,5]
        print(k, 'v', round(v,3),'winner',t['winner'],'top', int(np.argmax(w)))
        q = np.array([list(pursue(path,v,2.764).values()) for path in paths])
        print('steer, throttle, brake, end x y, six scores, final')
        np.set_printoptions(precision=3,suppress=True,linewidth=190)
        order = np.argsort(-w)
        print(np.column_stack((q,paths[:,-1,:2],p,w))[order[:7]])
        print('supported', [(float(thr),sum(w>=thr*w.max()),float(q[w>=thr*w.max(),1].max())) for thr in [.98,.90,.80]])
