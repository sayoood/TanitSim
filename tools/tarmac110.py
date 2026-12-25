"""Pack the photographed ground used by the photographic mode, build 0.110.

Sources (Poly Haven, CC0): asphalt_pit_lane (2 m tile), asphalt_04 (4 m),
leafy_grass (2 m) and withered_grass (2 m).
tarmac.jpg   R aggregate and G mottling as relative linear luminance,
             value = 4*code^2 with mean 1; B roughness
tarmac-n.jpg tangent-space normal, OpenGL convention
turf.jpg     R relative luminance of living grass, G share of green cover,
             B relative luminance of dry grass

usage: python -I tarmac110.py <source folder> <public folder>
"""
import sys
import numpy as np
from pathlib import Path
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])


def read(name):
    return np.asarray(Image.open(src / name).convert('RGB'), np.float32) / 255


def linear(a):
    return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def blur(a, sigma):
    """Periodic Gaussian blur, so the result still tiles."""
    f = [np.fft.fftfreq(n) for n in a.shape]
    k = np.exp(-2 * (np.pi * sigma) ** 2 * (f[0][:, None] ** 2 + f[1][None] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * k).real


def relative(name, sigma, keep):
    y = linear(read(name)) @ [.2126, .7152, .0722]
    low = blur(y, sigma)
    # Large blotches would repeat visibly. Retain a fraction of them only.
    y = y / (low / low.mean()) ** (1 - keep)
    return y / y.mean()


grain = relative('asphalt_pit_lane_diff_2k.jpg', 26, .22)
mottle = blur(relative('asphalt_04_diff_2k.jpg', 400, .6), 22)
rough = read('asphalt_pit_lane_rough_2k.jpg')[..., 0]
code = np.stack([np.sqrt(grain / 4), np.sqrt(mottle / 4), rough], -1)
print('clipped', [(c > 1).mean().round(5) for c in code.transpose(2, 0, 1)], 'mean', code.mean((0, 1)).round(3), 'std', code.std((0, 1)).round(3))
save = dict(quality=90, subsampling=0, optimize=True)
Image.fromarray((code.clip(0, 1) * 255 + .5).astype(np.uint8)).save(out / 'tarmac.jpg', **save)
Image.open(src / 'asphalt_pit_lane_nor_gl_2k.jpg').convert('RGB').save(out / 'tarmac-n.jpg', **save)
turf = linear(read('leafy_grass_diff_2k.jpg'))
cover = blur(turf[..., 1] / (turf[..., 0] + 1e-3), 3)
low, high = np.percentile(cover, (8, 92))
cover = np.clip((cover - low) / (high - low), 0, 1)
turf = np.stack([np.sqrt(relative('leafy_grass_diff_2k.jpg', 120, .3) / 4), cover, np.sqrt(relative('withered_grass_diff_2k.jpg', 120, .3) / 4)], -1)
print('turf mean', turf.mean((0, 1)).round(3), 'std', turf.std((0, 1)).round(3))
Image.fromarray((turf.clip(0, 1) * 255 + .5).astype(np.uint8)).save(out / 'turf.jpg', **{**save, 'quality': 86})
for f in ('tarmac.jpg', 'tarmac-n.jpg', 'turf.jpg'):
    print(f, (out / f).stat().st_size)
