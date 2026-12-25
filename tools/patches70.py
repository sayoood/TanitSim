"""Offline screen. Operate on fresh 960 x 512 images and preserve the original ray lattice."""
from pathlib import Path
import runpy,zipfile,json
import numpy as np
api=runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import torch
root,digest=api['root'],api['digest']
ev=root/'evidence'

def pattern(label):
    """Groups contain adjacent patches. For staggered sampling keep each original centre."""
    grid=np.arange(1920).reshape(32,60)
    if label=='checker':
        cols=grid.reshape(32,30,2)
        return np.where(np.arange(32)[:,None,None]%2==0,cols,cols[:,:,::-1]).reshape(-1,2)
    if label=='quarter':
        return grid.reshape(16,2,30,2).transpose(0,2,1,3).reshape(-1,4)
    if label=='triple':
        return grid.reshape(-1,3)[:,[1,0,2]]
    if label=='band':
        # Detail around the horizon including near road. Repeat singletons solely for averaging.
        dense=grid[10:18].reshape(-1,1).repeat(4,axis=1)
        return np.r_[dense,np.delete(grid,np.s_[10:18],axis=0).reshape(12,2,30,2).transpose(0,2,1,3).reshape(-1,4)]
    raise ValueError(label)

def maps(label):
    idx=pattern(label)
    flat=np.full(1920,-1,dtype=np.int64)
    flat[idx]=np.arange(len(idx))[:,None]
    assert flat.min()>=0 and np.all(flat[idx]==np.arange(len(idx))[:,None])
    return idx.astype(np.int64),flat

def fixtures():
    import precision as p
    from commands import packet_at,valid_rig
    refpath=ev/'pc24a-metrics.json'
    fp=json.loads(refpath.read_text())
    meta=fp['summary']
    assert p.refe.SHA==meta['model'] and torch.cuda.get_device_name()==meta['device'] and meta['torch']==str(torch.__version__)
    fixture=root/'spark-samples24.zip'
    scale=json.loads((ev/'scales67.json').read_text())
    assert digest(fixture)==meta['fixture_sha256']==scale['fixture']
    lookup={(r['source'],r['tick'],r['command']):r['fp32'] for r in fp['rows']}
    with zipfile.ZipFile(fixture) as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames']):
            src={'config':{},**data['sources'][f['source']]}
            assert valid_rig(src['rig'])
            ref={c:lookup[(f['source'],f['tick'],c)] for c in p.refe.COMMANDS[:3]}
            yield i,i in scale['indices'],packet_at(z,src,f),ref,dict(source=f['source'],tick=f['tick'],frame=i)

def screen_variant(src,name):
    if name=='full':return 'fp16'
    label,op,depth=name.split('-')
    front=label=='focus'
    ix,restore=maps('quarter' if front else label)
    ix=torch.as_tensor(ix,device='cuda')
    restore=torch.as_tensor(restore,device='cuda')
    def visual(img):
        with torch.autocast('cuda',dtype=torch.float16):
            x=src.patch_embed((img-src.img_mean)/src.img_std).flatten(2).transpose(1,2)
            x=torch.cat([src.cls_token.expand(4,-1,-1),src.reg_token.expand(4,-1,-1),x],1)
            assert x.shape==(4,1925,1024)
            rope=src._rope(32,60,x.device,x.dtype)
            for block in src.blocks[:int(depth)]:x=block(x,rope,5)
            if front:
                f=x[:1]
                for block in src.blocks[int(depth):]:f=block(f,rope,5)
                f=src.norm(f)[:,5:]
                x=x[1:]
            def compact(rows):
                if op=='mean':return rows[:,ix].mean(2)
                assert op=='pick'
                return rows.index_select(1,ix[:,0])
            x=torch.cat((x[:,:5],compact(x[:,5:])),1)
            rope=tuple(t.index_select(0,ix[:,0]) for t in rope)
            for block in src.blocks[int(depth):]:x=block(x,rope,5)
            out=src.norm(x)[:,5:].index_select(1,restore)
            return (torch.cat([f,out]) if front else out).float()
    return visual

@torch.inference_mode()
def screen():
    import precision as p
    variants=['full','checker-pick-0','checker-mean-2','checker-mean-5','triple-mean-3',
              'band-mean-1','band-mean-3','band-pick-3','focus-mean-0','focus-mean-2','focus-pick-2','focus-mean-4']
    panels=[x for x in fixtures() if x[1]]
    assert len(panels)==8
    results={}
    for name in variants:
        run=screen_variant(p.refe.model.backbone,name)
        rows=[]
        for i,_,packet,ref,info in panels:
            for cmd,out in p.observe(packet,run):
                rows.append(dict(**info,command=cmd,recorded=cmd==packet['navigation']['command'],
                                 **{name:{**out,'vs_fp32':p.compare(ref[cmd],out)}}))
        s=p.stats(rows,name)
        results[name]=dict(rows=rows,summary=s)
        print(name,s['index_same'],s['action_same'],round(s['mean_xy_m']['mean'],3),round(s['max_xy_m']['maximum'],3),round(s['max_control']['maximum'],3),flush=True)
        (ev/'patches70-screen.json').write_text(json.dumps(results,allow_nan=False))

if __name__=='__main__':screen()
