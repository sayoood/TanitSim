"""Detector of hall 4: from the picture of a robot's eye (512 x 320) and two older, smaller grey ones to a list of road users and signs.
Older pictures are first turned to the present direction of the head, so that only real movement is left between them.
Answer: 64 x 40 places with 23 numbers each: 11 kinds (car, truck, bicycle, person, motorcycle, ambulance; give way, priority, red, green, zebra), place in the cell (2), size (2), distance and its
uncertainty, step from the middle of the box to the true bearing, speed forward and left and its uncertainty, brake light, indicator to the right."""
import math, torch, torch.nn as nn, torch.nn.functional as F
W, H, S = 512, 320, 8
KINDS = ['car', 'truck', 'bike', 'person', 'moto', 'ambulance', 'give way', 'priority', 'red', 'green', 'zebra']; NK = len(KINDS)
CLASS_OF = {1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 11: 6, 12: 7, 13: 8, 14: 9, 16: 10}      # kind of the engine, or 10 + rule for signs
OFF, SIZE, DIST, SD, BEAR, VEL, SV, FLAG = 11, 13, 15, 16, 17, 18, 20, 21; NO = 23
def cbr(a, b, k=1, s=1, g=1, act=True): return nn.Sequential(nn.Conv2d(a, b, k, s, k//2, groups=g, bias=False), nn.BatchNorm2d(b), *([nn.ReLU(inplace=True)] if act else []))
class Sep(nn.Module):      # depthwise, then pointwise; with a short cut when the size stays the same
    def __init__(s, a, b, k=3, st=1): super().__init__(); s.dw = cbr(a, a, k, st, a, act=False); s.pw = cbr(a, b); s.same = a == b and st == 1
    def forward(s, x): y = s.pw(s.dw(x)); return x+y if s.same else y
class Eyes(nn.Module):
    def __init__(s, c=(16, 40, 80, 144, 208)):
        super().__init__(); a, b, c8, c16, c32 = c; s.c = c; s.stem = cbr(3, a, 3, 2); s.s4 = nn.Sequential(Sep(a+2, b, 3, 2), Sep(b, b)); s.s8 = nn.Sequential(Sep(b, c8, 3, 2), *[Sep(c8, c8) for _ in range(3)]); s.s16 = nn.Sequential(Sep(c8, c16, 5, 2), *[Sep(c16, c16, 5) for _ in range(4)]); s.s32 = nn.Sequential(Sep(c16, c32, 5, 2), *[Sep(c32, c32, 5) for _ in range(3)])
        s.know = nn.Linear(4, c16); s.l32 = cbr(c32, c16, act=False); s.f16 = Sep(c16, c16, 5); s.l16 = cbr(c16, c8, act=False); s.f8 = nn.Sequential(Sep(c8, c8), Sep(c8, c8)); s.head = cbr(c8, c8); s.out = nn.Conv2d(c8, NO, 1); nn.init.constant_(s.out.bias, 0); s.out.bias.data[:NK] = -4.6
    # img: B 3 H W, 0..1; old: B 2 H/2 W/2; know: B 4 (sine and cosine of the head, speed / 15, 1 when older pictures exist)
    def forward(s, img, old, know):
        x = torch.cat([s.stem(img*2-.9), old*2-.9], 1); x = s.s4(x); x8 = s.s8(x); x16 = s.s16(x8)+s.know(know)[:, :, None, None]; x32 = s.s32(x16); y = s.f16(F.interpolate(s.l32(x32), scale_factor=2, mode='nearest')+x16); y = s.f8(F.interpolate(s.l16(y), scale_factor=2, mode='nearest')+x8); return s.out(s.head(y))
# grid with which an older picture is read so that it fits the present one. yaw: direction of the head in the street (head + car); a, out: lens
def turn(yaw, pitch, yaw0, pitch0, a, out, w=W//2, h=H//2):
    d = yaw.device; x = (torch.arange(w, device=d)+.5)/w*2-1; y = 1-(torch.arange(h, device=d)+.5)/h*2; Y, X = torch.meshgrid(y, x, indexing='ij'); v = lambda t: t[:, None, None]; X = X[None]*v(out[:, 0]); Y = Y[None]*v(out[:, 1]); a = v(a).clamp(min=1e-3)
    r = torch.sqrt(X*X+Y*Y)+1e-9; k = torch.tan((r*a).clamp(max=1.54))/(a*r); X, Y, Z = X*k, Y*k, -torch.ones_like(X); c, s = torch.cos, torch.sin; p = v(pitch); Y, Z = c(p)*Y-s(p)*Z, s(p)*Y+c(p)*Z; q = v(yaw-yaw0); X, Z = c(q)*X+s(q)*Z, -s(q)*X+c(q)*Z; p = v(pitch0); Y, Z = c(p)*Y+s(p)*Z, -s(p)*Y+c(p)*Z
    z = (-Z).clamp(min=1e-3); X, Y = X/z, Y/z; r = torch.sqrt(X*X+Y*Y)+1e-9; k = torch.atan(a*r)/(a*r); X, Y = X*k/v(out[:, 0]), Y*k/v(out[:, 1]); X = torch.where(-Z > 1e-2, X, torch.full_like(X, 9.)); return torch.stack([X, -Y], -1)
def macs(net):
    n = [0]; hs = [m.register_forward_hook(lambda m, i, o: n.__setitem__(0, n[0]+m.weight[0].numel()*o.numel())) for m in net.modules() if isinstance(m, nn.Conv2d)]; net.eval(); d = next(net.parameters()).device
    with torch.no_grad(): net(torch.zeros(1, 3, H, W, device=d), torch.zeros(1, 2, H//2, W//2, device=d), torch.zeros(1, 4, device=d))
    [h.remove() for h in hs]; return n[0]
if __name__ == '__main__': n = Eyes(); print('parameters', sum(p.numel() for p in n.parameters()), 'multiplications %.0f million' % (macs(n)/1e6))
