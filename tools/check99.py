"""Audit every block of the specialized kernel on an actual four-camera frame."""
import torch
import json
from c1_model import apply_rope
from packets99 import r, inputs, ev, digest
from vision99 import fork, MODULE


def match(a,b,site):
    if a.shape != b.shape or a.dtype != torch.float32 or b.dtype != torch.float32:
        raise ValueError(f"{site} unexpected output")
    diff = (a.contiguous().view(torch.int32) != b.contiguous().view(torch.int32)).sum().item()
    if diff or not torch.isfinite(a).all():
        raise ValueError(f"{site} {diff} bitwise mismatches, max delta {(a-b).abs().max()}")
    return a.numel()


@torch.inference_mode()
def check():
    src, packets, _ = inputs()
    print('Auditing', torch.cuda.get_device_name(), r.SHA, flush=True)
    net = fork(r.model)
    x = r.inputs(**packets[0]['on'])[0].squeeze(0)
    base = r.model.backbone
    pe = base.patch_embed((x - base.img_mean) / base.img_std)
    t = torch.cat([base.cls_token.expand(4,-1,-1), base.reg_token.expand(4,-1,-1),
                   pe.flatten(2).transpose(1,2)], dim=1)
    rope = base._rope(*pe.shape[-2:], x.device, x.dtype)
    counts = []
    for i,(b,f) in enumerate(zip(base.blocks,net.backbone.blocks,strict=True)):
        n = b.n1(t)
        def project(layer):
            return layer(n).view(4,1925,16,64).transpose(1,2)
        q,k,v = f.projections(n,rope)
        a = b.attn
        counts.append([match(apply_rope(project(a.q),*rope,5),q,f'q{i}'),
                       match(apply_rope(project(a.k),*rope,5),k,f'k{i}'),
                       match(project(a.v),v,f'v{i}')])
        fresh = f(t,rope,5)
        t = b(t,rope,5)
        counts[-1].append(match(t,fresh,f'block{i}'))
    if len(counts) != 24:
        raise ValueError('incomplete coverage')
    report = dict(sources=src, gpu=torch.cuda.get_device_name(), torch=torch.__version__,
                  model=r.SHA, kernel=digest(MODULE), comparisons=['q','k','v','out'],
                  per_block=counts, elements=sum(map(sum,counts)), mismatches=0)
    (ev/'check99.json').write_text(json.dumps(report,indent=2)+'\n')
    print(report['elements'],'finite values identical by bits')


if __name__ == '__main__':
    check()
