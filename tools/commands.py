"""Evaluate left, straight and right on the very same C1 observation.
The /commands comparison always uses the native model. The explicit
/commands/trt-fp16 variant shares only within one mixed-precision request.
"""
import argparse
import copy
import hashlib
import json
import math
import re
from tracking import TRACKER, LEGACY
from pathlib import Path
import time
import zipfile

import numpy as np
import torch

import refe


class SharedImage(torch.nn.Module):
    """Memoize one backbone invocation while replaying the decoder on the same input."""
    def __init__(self, backbone, frames):
        super().__init__()
        self.training = False
        self.source = backbone
        self.frames = frames.flatten(0, 1)
        self.tokens = None
        self.calls = 0

    def forward(self, x):
        original = self.frames
        if not (x.data_ptr() == original.data_ptr() and x.device == original.device and
                x.dtype == original.dtype and x.shape == original.shape and x.stride() == original.stride()):
            raise RuntimeError("Only one contiguous four-camera tensor may be reused")
        if self.tokens is None:
            self.tokens = self.source(x)
            self.calls += 1
        return self.tokens


def valid_rig(rig):
    if len(rig) != 4 or tuple(c['name'] for c in rig) != refe.ORDER:
        return False
    if refe.exact_profile(rig, refe.model) is not None:
        return True
    for c, (yaw, right, forward, up) in zip(rig, [(1,.016,.271,1.499),(-55,-.143,.253,1.504),
                                                (55,.17,.225,1.506),(180,-.015,-1.901,1.45)]):
        if (c['width'], c['height'], c['yaw'], c['pitch'], c['roll'], c['fov'],
            c['right'], c['forward'], c['up']) != (960, 512, yaw, -1.6, 0, 71, right, forward, up):
            return False
        f = 480 / math.tan(math.radians(35.5))
        if (c.get('fps') != 10 or c.get('exposure') != 1 or c.get('optics') or c.get('distortion') or
            not np.allclose(c['K'], [[f,0,480],[0,f,256],[0,0,1]], rtol=0, atol=1e-8)):
            return False
    return True


def tensor_hash(pair):
    digest = hashlib.sha256()
    for x in pair:
        digest.update(x.contiguous().view(torch.uint8).cpu().numpy().tobytes())
    return digest.hexdigest()


@torch.inference_mode()
def execute(packet, shared=True, *, mixed=None, tracker=TRACKER):
    if tracker not in (TRACKER, LEGACY):
        raise ValueError('Invalid comparison tracker')
    if mixed is not None:
        if not shared:
            raise ValueError("Mixed comparison requires a single vision pass")
        with torch.cuda.stream(mixed.stream):
            return _execute(packet, shared, mixed, tracker)
    return _execute(packet, shared, mixed, tracker)


def _execute(packet, shared, mixed, tracker):
    if refe.PROFILE != "reference" or refe.DTYPE != torch.float32 or refe.SCALE != 1:
        raise ValueError("Command comparison requires the reference FP32 bridge")
    if not valid_rig(packet["calibration"]):
        raise ValueError("Select the four-camera C1 preset")
    torch.cuda.synchronize()
    start = time.perf_counter()
    model = refe.model
    trunk = model.backbone if mixed is None else mixed.head.backbone
    if shared:
        x, k, _, calibration = refe.inputs(**packet, pool=None if mixed is None else mixed.pool)
        # Keep the live module untouched. All source layers remain in eval mode.
        branch = copy.copy(model)
        branch._modules = model._modules.copy()
        branch.backbone = SharedImage(trunk, x)
        if mixed is not None:
            # One immutable position embedding for these exact camera parameters.
            # Do not replace the live graph or change its calibration.
            if not torch.isfinite(calibration).all():
                raise ValueError("Nonfinite calibration")
            pos = model._pos3d(x, 4, calibration)
            branch._pos3d = lambda *a, **k: pos
    plans = []
    for command in refe.COMMANDS[:3]:
        t = time.perf_counter()
        if shared:
            nav = torch.tensor([[float(c == command) for c in refe.COMMANDS]], device=x.device, dtype=x.dtype)
            output = branch(x, k, nav, calib=calibration)
        else:
            x, k, nav, calibration = refe.inputs(**{**packet, "navigation":{"command":command}})
            output = model(x, k, nav, calib=calibration)
        result = refe.finish(*output, packet["ego"]["vx"], packet["t_us"], t, packet["ego"].get("wheelbase_m", 2.8), refe.feedback(packet["ego"]), tracker=tracker)
        if mixed is None:
            result['plan'].pop('inference_ms')
            result['plan'].update(backend='PyTorch', checkpoint=refe.SHA, graph=False)
        else:
            from trt_runtime import PLAN, BUILD, GPU
            result['plan'].update(profile="trt-fp16", dtype="mixed-fp16-fp32", backend="TensorRT",
                                  engine_sha256=PLAN, version=BUILD, device=GPU, checkpoint=refe.SHA, graph=False)
        plans.append(dict(command=command, sha256=tensor_hash(output), **result))
    torch.cuda.synchronize()
    if shared and (branch.backbone.calls != 1 or branch.backbone.source is not trunk):
        raise RuntimeError('Invalid feature reuse')
    return dict(t_us=packet['t_us'], plans=plans, elapsed_ms=round((time.perf_counter()-start)*1000,3),
                backbone_passes=1 if shared else 3)


def packet_at(z, meta, f):
    e = f['ego']
    images = {}
    for c in refe.ORDER:
        info = z.getinfo(f['paths'][c])
        if info.file_size > 2**21:
            raise ValueError('Large JPEG')
        images[c] = z.read(info)
    return dict(t_us=f['t_us'], calibration=meta['rig'], images=images,
                navigation={'command':f['nav']['command']},
                ego=dict(vx=e['v'],vy=0,ax=e['acc'],ay=-e['yaw']*e['v'],yaw_rate=-e['yaw'],**({'tire_steering_angle':-e['steer']} if meta['config'].get('refeMode')=='feedback' else {}),**({'wheelbase_m':2.95} if e.get('model') in ('a6','avant') else {'wheelbase_m':2.764} if e.get('model')=='q4' else {})))


def proof(result, independent):
    left, right = result["plans"], independent["plans"]
    if len(left)!=3 or len(right)!=3 or result['t_us']!=independent['t_us']:
        raise RuntimeError("Invalid command count or timestamp")
    for a, b in zip(left, right):
        if a['sha256'] != b['sha256'] or a != b:
            raise RuntimeError(f"FP32 mismatch at {result['t_us']} / {a['command']}")
    return dict(t_us=result['t_us'], independent_ms=independent['elapsed_ms'], shared_ms=result['elapsed_ms'],
                digests=[p['sha256'] for p in right])


def native_identity(plan):
    fields = ('backend', 'checkpoint', 'graph')
    if any(k in plan for k in fields):
        if (plan.get('backend') != 'PyTorch' or plan.get('checkpoint') != refe.SHA or
                plan.get('graph') is not False):
            raise ValueError('Wrong native engine metadata')
    else:
        # Legacy native captures omitted this whole group.
        plan.update(backend='PyTorch', checkpoint=refe.SHA, graph=False)


def analyze(source, output, checks, stride):
    with source.open('rb') as raw:
        sha = hashlib.file_digest(raw, 'sha256').hexdigest()
    rows, proofs, logged = [], [], 0
    with zipfile.ZipFile(source) as z:
        if z.getinfo('manifest.json').file_size > 80 * 2**20:
            raise ValueError('Large manifest')
        meta = json.loads(z.read('manifest.json'))
        if not valid_rig(meta['rig']):
            raise ValueError('Choose a C1 recording')
        if any(f['t_us'] != round(f['tick']*1e6/60) or not math.isclose(f['time'],f['tick']/60,rel_tol=0,abs_tol=1.e-9)
               for f in meta['frames']):
            raise ValueError('Inconsistent recording clock')
        frames = [f for f in meta['frames'] if all(n in f['paths'] for n in refe.ORDER)][::stride]
        if not frames:
            raise ValueError('No synchronized images')
        selected = set(np.linspace(0,len(frames)-1,min(checks,len(frames)),dtype=int))
        build = re.fullmatch(r'TaniWorld 0\.(54|55)(?:\.\d+)?', meta.get('build') or '')
        tracker = LEGACY if build else TRACKER
        execute(packet_at(z,meta,frames[0]), tracker=tracker)
        torch.cuda.reset_peak_memory_stats()
        for i, f in enumerate(frames):
            packet = packet_at(z,meta,f)
            before = len(proofs)%2==0
            if i in selected and before:
                reference = execute(packet,False,tracker=tracker)
            result = execute(packet,tracker=tracker)
            if i in selected:
                if not before:
                    reference = execute(packet,False,tracker=tracker)
                proofs.append(proof(result,reference))
            original = f.get('result') or {}
            if (original.get('plan') or {}).get('profile')=='reference' and original['tick']==f['tick']:
                command = f['nav']['command']
                expected = next((p for p in result['plans'] if p['command']==command),None)
                if expected:
                    plan = original['plan'].copy()
                    plan.pop('inference_ms',None)
                    native_identity(plan)
                    overlay = plan.pop('cameraBrake', None)
                    if overlay is not None:
                        if meta.get('signalAssist') != 'front-stripe-3' or overlay.get('version') != meta.get('signalAssist'):
                            raise ValueError('Unrecognized camera brake')
                        original = overlay['raw']
                    steer = original['steer']
                    if plan.get('tracker') == 'support-2m':
                        # The comparison reports base pursuit for all three commands.
                        import conditioned
                        plan.pop('tracker')
                        weight = plan.pop('steering_weight')
                        steer = plan.pop('base_steer')
                        if (original['steer'] != steer*weight or
                            weight != conditioned.support(plan['trajectory'][5][0])):
                            raise ValueError(f'Unexpected support law at tick {f["tick"]}')
                    if (expected['plan'] != plan or steer != expected['steer'] or
                        not all(original[k] == expected[k] for k in ('brake','throttle'))):
                        raise ValueError(f'Native replay disagrees with recorded command at tick {f["tick"]}')
                    logged += 1
            rows.append(dict(tick=f['tick'],**result))
            if i%10==0:
                print(i, 'of', len(frames), f['tick'], result['elapsed_ms'],len(proofs), 'triples verified', flush=True)
    stats = dict(source=source.name,model=refe.SHA,device=torch.cuda.get_device_name(),torch=str(torch.__version__),
                 dtype=str(refe.DTYPE),inputs=len(rows),same_raw_tensors=3*len(proofs),same_plans_and_controls=3*len(proofs),
                 logged_exact=logged,peak_MiB=torch.cuda.max_memory_allocated()/2**20)
    for k in ('independent_ms','shared_ms'):
        times = [r[k] for r in proofs]
        stats[k] = dict(median=float(np.median(times)),p95=float(np.percentile(times,95)))
    stats['ratio'] = stats['independent_ms']['median']/stats['shared_ms']['median']
    print(stats)
    output.write_text(json.dumps(dict(schema='tani.commands/1',archive=sha,summary=stats,rows=rows,proofs=proofs),
                                 separators=(',',':'),allow_nan=False),encoding='utf-8')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('--output',type=Path)
    parser.add_argument('--checks',type=int,default=16)
    parser.add_argument('--stride',type=int,default=1)
    args = parser.parse_args()
    if not 1<=args.checks<=4000 or not 1<=args.stride<=4000:
        parser.error('Use positive checks and stride between 1 and 4000')
    output = args.output or args.source.with_suffix('.commands.json')
    if output.suffix.lower()!='.json' or output.resolve()==args.source.resolve():
        parser.error('Use a separate .json destination')
    analyze(args.source,output,args.checks,args.stride)
