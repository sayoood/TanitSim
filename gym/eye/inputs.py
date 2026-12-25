"""From stored pictures to what the detector gets: older pictures turned to the present direction; for the training also changes of light, colour and noise."""
import torch, torch.nn.functional as F
from net import turn
def inputs(img, old, n, train=False):
    dev = img.device
    g = [turn(n[:, 0]+n[:, 2], n[:, 1], n[:, 7+3*k]+n[:, 9+3*k], n[:, 8+3*k], n[:, 4], n[:, 5:7]) for k in range(2)]; o = torch.cat([F.grid_sample(old[:, k:k+1], g[k], align_corners=False) for k in range(2)], 1); has = torch.ones(len(n), device=dev)
    if train:
        # without older pictures (first moments of a situation) the present one takes their place
        m = torch.rand(len(n), device=dev) < .06; now = F.avg_pool2d((img*torch.tensor([.3, .59, .11], device=dev)[None, :, None, None]).sum(1, True), 2); o = torch.where(m[:, None, None, None], now.expand(-1, 2, -1, -1), o); has = 1-m.float(); r = lambda k: 1+(torch.rand(len(n), 1, 1, 1, device=dev)*2-1)*k; c, l = r(.25), r(.2); me = img.mean((1, 2, 3), True); gray = img.mean(1, True); img = (((img-gray)*r(.4)+gray-me)*c+me*l).clamp(0, 1); o = ((o-me)*c+me*l).clamp(0, 1)
        img = (img+torch.randn_like(img)*.03*torch.rand(len(n), 1, 1, 1, device=dev)).clamp(0, 1)
    return img.to(memory_format=torch.channels_last), o, torch.stack([torch.sin(n[:, 0]), torch.cos(n[:, 0]), n[:, 3]/15, has], 1)
