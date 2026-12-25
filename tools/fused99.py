"""An explicitly selected, PC-only FP32 path for the serialized sensor bridge."""
from pathlib import Path
import hashlib
import sys
import time

import torch
import refe

KERNEL = '9cc027cfc28f79a1500bbd7414622444828b2e2538d056130f02e85bbee859c8'
ADAPTER = 'eceb612f41a883dfb1287bff7fef9e874739dc4c67205bb7c67dc8361b3c3373'
PROFILE = 'fp32-fused'
GPU = 'NVIDIA GeForce RTX 4060'
VERSION = '2.11.0+cu128'


def verified_files():
    for suffix,expected in (('.cu',KERNEL),('.py',ADAPTER)):
        path = Path(__file__).with_name('vision99'+suffix)
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
            return False
    return True


def supported():
    return (sys.platform=='win32' and not refe.shared_pool and refe.PROFILE=='reference'
            and torch.__version__==VERSION and torch.cuda.get_device_name()==GPU
            and torch.cuda.get_device_capability()==(8,9)
            and not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
            and (Path(torch.__file__).parent/'lib'/'nvrtc64_120_0.dll').is_file())


class Engine:
    def __init__(self):
        if not supported() or not verified_files():
            raise RuntimeError('Unverified C1 fusion target or source')
        self.net = None

    @torch.inference_mode()
    def predict(self, packet):
        start = time.perf_counter()
        if not supported() or torch.is_autocast_enabled():
            raise RuntimeError('C1 fusion requires full FP32 execution')
        if self.net is None:
            if not verified_files():
                raise RuntimeError('C1 fusion source changed')
            from vision99 import fork
            self.net = fork(refe.model)
        x, kin, cmd, calibration = refe.inputs(**packet)
        traj, logits = self.net(x,kin,cmd,calib=calibration)
        e = packet['ego']
        result = refe.finish(traj, logits, e['vx'], packet['t_us'], start,
                             e.get('wheelbase_m',2.8), refe.feedback(e))
        result['plan'].update(profile=PROFILE,backend='PyTorch + CUDA',checkpoint=refe.SHA,
                              device=GPU,version=VERSION,graph=False,kernel_sha256=KERNEL,
                              adapter_sha256=ADAPTER)
        return result
