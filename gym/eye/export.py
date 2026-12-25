"""Writes the trained detector for the browser: python export.py <in.pt> <out.bin>. Half precision, the batch normalisation is worked into the weights. Order as in gym/engine/eyenet.h."""
import sys, struct, numpy as np, torch
from net import Eyes
def flat(net):
    out = []
    def conv(seq, bias=True): c, b = seq[0], seq[1]; g = b.weight/torch.sqrt(b.running_var+b.eps); out.append((c.weight*g[:, None, None, None]).flatten()); out.append(b.bias-b.running_mean*g)
    def sep(m): conv(m.dw); conv(m.pw)
    conv(net.stem); [sep(m) for s in (net.s4, net.s8, net.s16) for m in s]; out.append(net.know.weight.flatten()); out.append(net.know.bias); [sep(m) for m in net.s32]; conv(net.l32); sep(net.f16); conv(net.l16); [sep(m) for m in net.f8]; conv(net.head); out.append(net.out.weight.flatten()); out.append(net.out.bias)
    return torch.cat([o.detach().float().cpu() for o in out]).numpy()
def write(net, path): f = flat(net); open(path, 'wb').write(b'TEYE'+struct.pack('<6i', *net.c, len(f))+f.astype('<f2').tobytes()); return len(f)
if __name__ == '__main__': d = torch.load(sys.argv[1], map_location='cpu'); n = Eyes(d['c']); n.load_state_dict(d['model']); n.eval(); print(write(n, sys.argv[2]), 'numbers')
