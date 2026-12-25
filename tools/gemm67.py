"""Isolated CUDA kernel screen for the C1 backbone. Not an inference benchmark."""
import json, statistics as stats
from pathlib import Path
import torch

def measure():
    torch.manual_seed(67)
    torch.backends.cuda.matmul.allow_tf32=False
    report={'gpu':torch.cuda.get_device_name(),'torch':str(torch.__version__),'cases':[]}
    one=torch.ones([],device='cuda')
    low=torch.float8_e4m3fn
    for name,k,n in [('up',1024,4096),('down',4096,1024),('qkv',1024,3072),('out',1024,1024)]:
        m=7700
        a=torch.randn(m,k,device='cuda',dtype=torch.float16)
        b=torch.randn(n,k,device='cuda',dtype=torch.float16).T
        x=a.to(low)
        w=b.to(low)
        def fast(x,fast=False):
            return torch._scaled_mm(x,w,one,one,out_dtype=torch.float16,use_fast_accum=fast)
        funcs={'half':lambda:a@b,'fp8':lambda:fast(x),'fp8_fast':lambda:fast(x,True),'fp8_cast':lambda:fast(a.to(low),True)}
        sample={'op':name,'m':m,'n':n,'k':k,'ms':{}}
        times={k:[] for k in funcs}
        for i in range(32):
            for tag in (list(funcs)[::-1] if i%2 else funcs):
                start,end=torch.cuda.Event(enable_timing=True),torch.cuda.Event(enable_timing=True)
                start.record()
                for j in range(3):out=funcs[tag]()
                end.record()
                end.synchronize()
                if i>=6:times[tag].append(start.elapsed_time(end)/3)
        sample['ms']={k:stats.median(v) for k,v in times.items()}
        sample['samples']=times
        report['cases'].append(sample)
        print(name,sample['ms'],flush=True)
    report['ms_24_blocks']={tag:24*sum(v['ms'][tag] for v in report['cases']) for tag in funcs}
    print(report['ms_24_blocks'])
    Path('evidence/gemm67.json').write_text(json.dumps(report,indent=2))
if __name__=='__main__':measure()
