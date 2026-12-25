"""Specialized FP32 ViT inference. Share read-only weights. No model or driver settings changed."""
import copy
import ctypes as C
from pathlib import Path
import sys
import torch
import torch.nn.functional as F

SHAPE = (4, 1925, 1024)
MODULE = Path(__file__).with_suffix('.cu')


def check(code):
    if code != 0:
        raise RuntimeError(f"CUDA returned {code}")


def compile_kernels():
    if sys.platform != 'win32' or torch.cuda.get_device_capability() != (8, 9) or torch.version.cuda != '12.8':
        raise RuntimeError('Tested target is Windows, CUDA 12.8, compute capability 8.9')
    torch.cuda.current_stream()
    rtc = C.WinDLL(str(Path(torch.__file__).parent / 'lib' / 'nvrtc64_120_0.dll'))
    driver = C.WinDLL('nvcuda.dll')
    program = C.c_void_p()
    source = MODULE.read_bytes()
    check(rtc.nvrtcCreateProgram(C.byref(program), source, b'vision99.cu', 0, None, None))
    try:
        flags = [b'--gpu-architecture=sm_89', b'--fmad=false', b'--ftz=false']
        opts = (C.c_char_p * len(flags))(*flags)
        size = C.c_size_t()
        if rtc.nvrtcCompileProgram(program, len(flags), opts):
            check(rtc.nvrtcGetProgramLogSize(program, C.byref(size)))
            log = C.create_string_buffer(size.value)
            check(rtc.nvrtcGetProgramLog(program, log))
            raise RuntimeError(log.value.decode())
        check(rtc.nvrtcGetCUBINSize(program, C.byref(size)))
        binary = C.create_string_buffer(size.value)
        check(rtc.nvrtcGetCUBIN(program, binary))
    finally:
        check(rtc.nvrtcDestroyProgram(C.byref(program)))
    module = C.c_void_p()
    check(driver.cuModuleLoadData(C.byref(module), binary))
    funcs = {}
    for symbol in ('rotary','residual'):
        fn = C.c_void_p()
        check(driver.cuModuleGetFunction(C.byref(fn), module, symbol.encode()))
        funcs[symbol] = fn

    def call(symbol, count, *tensors):
        pointers = [C.c_void_p(t.data_ptr()) for t in tensors]
        args = (C.c_void_p * len(pointers))(*(C.addressof(p) for p in pointers))
        stream = C.c_void_p(torch.cuda.current_stream().cuda_stream)
        check(driver.cuLaunchKernel(funcs[symbol], (count+255)//256,1,1,256,1,1,0,stream,args,None))
    return call


def require(t, shape, device):
    if (tuple(t.shape) != shape or t.dtype != torch.float32 or not t.is_contiguous()
            or t.device != device or t.is_neg() or t.is_conj()):
        raise ValueError(f'Unsupported tensor {t.shape} {t.stride()} {t.dtype} {t.device}')


class Block(torch.nn.Module):
    def __init__(self, base, kernels):
        super().__init__()
        self.b = base
        self.call = kernels
        att = base.attn
        self.device = base.gamma_1.device
        if att.h != 16 or att.dh != 64 or not all(p.dtype == torch.float32 and p.device == self.device for p in base.parameters()):
            raise ValueError('Expected C1 native FP32 weights')
        if any(layer.scale != 1./32 for layer in (att.q, att.v)):
            raise ValueError('Unexpected LoRA scale')

    def residual(self, x, gamma, branch):
        require(x, SHAPE, self.device)
        require(branch, SHAPE, self.device)
        require(gamma, (1024,), self.device)
        out = torch.empty_like(x)
        self.call('residual', x.numel(), x, gamma, branch, out)
        return out

    def projections(self, x, rope):
        require(x, SHAPE, self.device)
        att = self.b.attn
        def decompose(layer):
            return layer.base(x), F.linear(F.linear(x, layer.A), layer.B)
        q, dq = decompose(att.q)
        k = att.k(x)
        v, dv = decompose(att.v)
        for t in (q,dq,k,v,dv):
            require(t, SHAPE, self.device)
        cs, sn = rope
        for t in (cs,sn):
            require(t, (1920,64), self.device)
        qo = q.new_empty((4,16,1925,64))
        # V has the same layout on input and output, each pair has one writer.
        ko, vo = torch.empty_like(qo), v
        self.call('rotary', q.numel()//2, q,dq,k,v,dv,cs,sn,qo,ko,vo)
        return qo,ko,vo.view(4,1925,16,64).transpose(1,2)

    def forward(self, x, rope=None, rope_offset=0):
        if rope_offset != 5 or torch.is_grad_enabled() or self.b.training or torch.cuda.current_device()!=self.device.index:
            raise ValueError('Unsupported inference state')
        b = self.b
        q, k, v = self.projections(b.n1(x),rope)
        a = F.scaled_dot_product_attention(q,k,v)
        del q, k, v
        x = self.residual(x,b.gamma_1,b.attn.proj(a.transpose(1,2).reshape(SHAPE)))
        del a
        return self.residual(x,b.gamma_2,b.mlp(b.n2(x)))


def fork(net):
    if torch.backends.cuda.matmul.allow_tf32 or torch.backends.cudnn.allow_tf32:
        raise ValueError('TF32 must be disabled')
    call = compile_kernels()
    # A shallow fork changes only this wrapper's module registry.
    replica = copy.copy(net)
    replica._modules = net._modules.copy()
    replica.backbone = copy.copy(net.backbone)
    replica.backbone._modules = net.backbone._modules.copy()
    replica.backbone.blocks = torch.nn.ModuleList(Block(b,call) for b in net.backbone.blocks)
    return replica
