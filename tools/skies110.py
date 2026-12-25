"""Convert Poly Haven "pure sky" HDR captures (CC0) for the browser.

  python -I tools/skies110.py <folder with *.hdr> <public folder>

Each upper hemisphere becomes a small linear HDR base (256 x 64, float RGBE)
and a 4096 x 1024 JPEG of the residual detail (measured / base). Smooth sky
gradients travel through the float base, so 8 bit JPEG cannot band them.
The sun (or the brightest region) is rolled to u = 0.5 and clamped: the
simulator draws its own solar disc and light. Radiance is normalised to a
mean of one over the hemisphere, solid angle weighted.
"""
import sys, json, io
from pathlib import Path
import numpy as np
from PIL import Image

ORDER = ['kloofendal_48d_partly_cloudy', 'kloofendal_43d_clear', 'kloofendal_38d_partly_cloudy',
         'syferfontein_18d_clear', 'table_mountain_2', 'syferfontein_6d_clear', 'kloppenheim_06',
         'qwantani_dusk_2', 'overcast_soil', 'kloofendal_overcast', 'kloofendal_28d_misty',
         'kloppenheim_02', 'kloppenheim_07']
W, H, LW, LH, TOP = 4096, 1024, 256, 64, 6.0

def read_rgbe(path, rows):
    raw = Path(path).read_bytes()
    end = raw.index(b'\n\n') + 2
    eol = raw.index(b'\n', end)
    dims = raw[end:eol].split()
    assert dims[0] == b'-Y' and dims[2] == b'+X', dims
    height, width = int(dims[1]), int(dims[3])
    assert 8 <= width <= 32767 and 0 < height <= 16384
    buf, i = memoryview(raw), eol + 1
    out = np.zeros((rows, 4, width), np.uint8)
    for y in range(rows):
        assert buf[i] == 2 and buf[i + 1] == 2 and (buf[i + 2] << 8 | buf[i + 3]) == width
        i += 4
        for c in range(4):
            x, line = 0, out[y, c]
            while x < width:
                n = buf[i]; i += 1
                if n > 128:
                    n -= 128; line[x:x + n] = buf[i]; i += 1
                else:
                    line[x:x + n] = np.frombuffer(buf[i:i + n], np.uint8); i += n
                x += n
            assert x == width
    e = out[:, 3].astype(np.int32)
    scale = np.where(e > 0, np.ldexp(1.0, e - 136), 0).astype(np.float32)
    return np.stack([out[:, c].astype(np.float32) * scale for c in range(3)], -1), height, width

def rgbe(img):
    peak = img.max(-1)
    m, e = np.frexp(np.maximum(peak, 1e-30))
    s = np.where(peak > 1e-28, m * 256.0 / np.maximum(peak, 1e-30), 0)
    rgb = np.clip(img * s[..., None], 0, 255).astype(np.uint8)
    return np.concatenate([rgb, np.where(peak > 1e-28, e + 128, 0).astype(np.uint8)[..., None]], -1)

def bilinear(low):
    # Same reconstruction as the shader: wrap in azimuth, clamp in elevation.
    x = (np.arange(W) + .5) * LW / W - .5
    y = np.clip((np.arange(H) + .5) * LH / H - .5, 0, LH - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[None, :, None], (y - y0)[:, None, None]
    y1 = np.minimum(y0 + 1, LH - 1)
    a = low[y0][:, x0 % LW] * (1 - fx) + low[y0][:, (x0 + 1) % LW] * fx
    b = low[y1][:, x0 % LW] * (1 - fx) + low[y1][:, (x0 + 1) % LW] * fx
    return a * (1 - fy) + b * fy

def main(src, dst):
    lows, info = [], []
    el = (1 - (np.arange(H) + .5) / H) * np.pi / 2
    solid = np.cos(el)[:, None]
    for name in ORDER:
        img, height, width = read_rgbe(Path(src) / (name + '.hdr'), H)
        assert (width, height) == (4096, 2048)
        lum = img @ np.array([.2126, .7152, .0722], np.float32)
        # Smooth over about 1.5 degrees before finding the light source.
        small = lum.reshape(H // 16, 16, W // 16, 16).mean((1, 3))
        wide = sum(np.roll(small, k, 1) for k in range(-2, 3)) * np.cos(el[8::16])[:, None] ** .25
        row, col = np.unravel_index(np.argmax(wide), wide.shape)
        sun = 90 * (1 - (row + .5) * 16 / H)
        img = np.roll(img, W // 2 - (col * 16 + 8), 1)
        mean = (lum * solid).sum() / (solid.sum() * W)
        capped = np.minimum(lum, 9 * np.median(lum))
        mean = (capped * solid).sum() / (solid.sum() * W)
        img = img / mean
        L = img @ np.array([.2126, .7152, .0722], np.float32)
        cap = 7.0
        img *= np.where(L > cap, (cap + 1.5 * (1 - np.exp(-(L - cap) / 40))) / np.maximum(L, 1e-6), 1)[..., None]
        low = img.reshape(LH, H // LH, LW, W // LW, 3).mean((1, 3))
        low = np.maximum(low, 1e-4)
        ratio = np.clip(img / bilinear(low), 0, TOP)
        code = np.sqrt(ratio / TOP) * 255
        rng = np.random.default_rng(110)
        code = np.clip(code + rng.random(code.shape[:2])[..., None] - .5, 0, 255).round().astype(np.uint8)
        out = Path(dst) / ('sky-' + name.replace('_', '-') + '.jpg')
        Image.fromarray(code).save(out, quality=88, subsampling=0, optimize=True, progressive=False)
        lows.append(low)
        info.append(dict(name=name, sun=round(float(sun), 2), bytes=out.stat().st_size,
                         mean=[round(float(v), 4) for v in (img * solid[..., None]).sum((0, 1)) / (solid.sum() * W)]))
        print(info[-1], flush=True)
    sheet = np.concatenate(lows, 0)
    body = rgbe(sheet)
    assert not (body[:, 0, 0] == 2).any() or not (body[:, 0, 1] == 2).any()
    head = f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {sheet.shape[0]} +X {LW}\n'.encode()
    (Path(dst) / 'sky-base.hdr').write_bytes(head + body.tobytes())
    print(json.dumps(info))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
