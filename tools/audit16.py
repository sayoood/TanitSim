"""Audit TaniWorld 0.16 visibility ZIPs with Python, NumPy and Pillow.

Run from the project directory with python tools/audit16.py [path-to-zip].
Only reads data. Writes a JSON report to stdout. This is an independent
registration diagnostic for the supplied example, not a sensor certificate.
The source rays are snapped to texel centres to match the ID pass. GPU
roundoff may select a neighbouring texel at boundaries. The exported boxes
are rest bounds. Animated people and accessory meshes can exceed them.
"""
import argparse
import io
import json
import math
import zipfile

import numpy as np
from PIL import Image


def require(condition, message):
    if not condition:
        raise ValueError(message)


def rays(camera):
    """Invert the lens equation in float64 independently of the WebGL shader."""
    w, h = camera["width"], camera["height"]
    k = camera["K"]
    lens = camera.get("distortion", {})
    k1, k2, p1, p2, k3 = (lens.get(key, 0) for key in ("k1", "k2", "p1", "p2", "k3"))
    yd, xd = np.mgrid[0.5:h+0.5, 0.5:w+0.5]
    xd = (xd-k[0][2])/k[0][0]
    yd = (yd-k[1][2])/k[1][1]
    x, y = xd, yd
    for _ in range(24):
        r = x*x+y*y
        a = 1+r*(k1+r*(k2+r*k3))
        x, y = ((xd-2*p1*x*y-p2*(r+2*x*x))/a,
                (yd-p1*(r+2*y*y)-2*p2*x*y)/a)
    r = x*x+y*y
    a = 1+r*(k1+r*(k2+r*k3))
    err_x = np.abs(x*a+2*p1*x*y+p2*(r+2*x*x)-xd).max()*k[0][0]
    err_y = np.abs(y*a+2*p2*x*y+p1*(r+2*y*y)-yd).max()*k[1][1]
    residual = float(max(err_x, err_y))
    require(residual < 1e-3, "Inverse lens failed to converge")
    cover = lens.get("cover", 1)
    half = math.tan(math.pi*camera["fov"]/360)*cover

    def snap(component, radius, size):
        n = math.ceil(size*cover)
        source = np.floor((component/radius+1)*n/2).clip(0, n-1)
        return ((source+0.5)*2/n-1)*radius

    return snap(x, half, w), snap(y, half*h/w, h), residual


def labelled_image(archive, frame, name, size):
    with Image.open(io.BytesIO(archive.read(frame["paths"][name]))) as img:
        require(img.size == size and img.format == "JPEG", "Wrong image dimensions or format")
        luma = np.asarray(img.convert("L"), dtype=np.int16)
    labels = []
    for kind in ("depth", "instance"):
        path = frame["rasters"][name][kind]
        require(path == f"{kind}/{name}/{frame['tick']:09d}.png", "Mismatched label path")
        raw = archive.read(path)
        require(raw[24:29] == bytes([16, 0, 0, 0, 0]), "Wrong grayscale PNG depth or format")
        with Image.open(io.BytesIO(raw)) as img:
            require(img.size == size and img.format == "PNG", "Wrong label dimensions or format")
            labels.append(np.asarray(img))
    return luma, labels[0], labels[1]


def audit_camera(archive, manifest, camera):
    w, h, name = camera["width"], camera["height"], camera["name"]
    x, y, residual = rays(camera)
    mat = np.array(camera["opticalFromRightUpForward"])
    require(np.allclose(mat[:3, :3].T @ mat[:3, :3], np.eye(3)), "Non-orthogonal optical matrix")
    count, frames, bad, clipped = 0, 0, 0, 0
    tracks = set()
    stats = {}
    offsets = range(-4, 5)
    sums = np.zeros((2, len(offsets)), dtype=np.int64)
    counts = np.zeros(2, dtype=np.int64)
    centered = evaluable = 0
    for frame in manifest["frames"]:
        if name not in frame["paths"]:
            continue
        frames += 1
        luma, depth, ids = labelled_image(archive, frame, name, (w, h))
        # Sample the absolute luma step at ID transitions and at neighbouring
        # offsets along the same axis. Count only unique maxima as centered.
        for axis in (0, 1):
            g = np.abs(np.diff(luma, axis=axis))
            mask = np.diff(ids, axis=axis) != 0
            if axis == 0:
                g, mask = g.T, mask.T
            rows, cols = np.nonzero(mask[:, 4:-4])
            cols += 4
            if len(cols):
                counts[axis] += len(rows)
                score = np.array([g[rows, cols+t].sum() for t in offsets])
                sums[axis] += score
                centered += int(score[4] > np.delete(score, 4).max())
                evaluable += 1
        actors = frame["cars"]+frame["people"]+frame.get("elevated", [])+manifest.get("parked", [])
        table = {a["id"]+1: a for a in actors}
        require(len(table) == len(actors), "Duplicate actor ID")
        q = np.nonzero(ids)
        codes, cm = ids[q], depth[q]
        bad += int(np.count_nonzero(cm == 0))
        clipped += int(np.count_nonzero(cm == 65535))
        count += len(codes)
        # Centimetres are optical Z, not slant range. Undo camera translation
        # and orientation, then the ego transform to world east and south.
        z = cm*0.01
        xx, yy, zz = x[q]*z-mat[0, 3], y[q]*z-mat[1, 3], z-mat[2, 3]
        right, up, forward = (mat[0, i]*xx+mat[1, i]*yy+mat[2, i]*zz for i in range(3))
        ego = frame["ego"]
        co, si = math.cos(ego["h"]), math.sin(ego["h"])
        east = ego["x"]+right*co+forward*si
        south = ego["z"]+right*si-forward*co
        for code in np.unique(codes):
            require(int(code) in table, f"Unknown actor code {code}")
            actor = table[int(code)]
            tracks.add(actor.get("trackId", actor["id"]))
            variant = actor.get("variant") or manifest["variants"][str(actor["id"])]
            width, height, length = manifest["boxes"][variant]
            co, si = math.cos(actor["h"]), math.sin(actor["h"])
            selected = (codes == code) & (cm > 0) & (cm < 65535)
            if not np.any(selected):
                continue
            dx, dz = east[selected]-actor["x"], south[selected]-actor["z"]
            fallback = 0.165 if actor["kind"] == "person" and abs(actor.get("d", 0)) > 10 else 0.018
            dy = up[selected]-actor.get("ground", fallback)-height/2
            # Maximum single-axis protrusion outside the local rest AABB.
            error = np.maximum.reduce([abs(dx*co+dz*si)-width/2,
                                       abs(dx*si-dz*co)-length/2, abs(dy)-height/2])
            rec = stats.setdefault(variant, {"pixels": 0, "max_excess_m": 0,
                                               "over_2cm": 0, "over_5cm": 0, "over_12cm": 0})
            rec["pixels"] += len(error)
            for limit in (2, 5, 12):
                rec[f"over_{limit}cm"] += int(np.count_nonzero(error > limit/100))
            if error.max() > rec["max_excess_m"]:
                rec.update(max_excess_m=float(error.max()), worst_tick=frame["tick"], worst_id=actor["id"])
    require(bad == 0, "Foreground without depth")
    return {
        "camera": name, "samples": frames, "visible_tracks": len(tracks),
        "foreground_pixels": count, "actor_without_depth": bad,
        "saturated_foreground_pixels": clipped, "inverse_residual_px": residual,
        "over_5cm": sum(v["over_5cm"] for v in stats.values()),
        "over_12cm": sum(v["over_12cm"] for v in stats.values()),
        "per_variant": stats, "edge_offsets_px": list(offsets),
        "edge_counts_y_x": counts.tolist(),
        "mean_abs_luma_gradient_y_x": (sums/np.maximum(counts[:, None], 1)).round(5).tolist(),
        "frame_axes_evaluated": evaluable, "frame_axes_peak_at_zero": centered,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", nargs="?", default="evidence/TaniWorld-visibility.zip")
    args = parser.parse_args()
    with zipfile.ZipFile(args.zip) as archive:
        require(archive.testzip() is None, "ZIP CRC failure")
        meta = json.loads(archive.read("manifest.json"))
        cameras = [audit_camera(archive, meta, c) for c in meta["rig"] if c.get("maps")]
        require(cameras and sum(c["samples"] for c in cameras) == meta["mapSamples"], "Unexpected map count")
        print(json.dumps({"build": meta.get("build"), "entries_crc_checked": len(archive.namelist()),
                          "state_rows": len(meta["frames"]), "cameras": cameras}, indent=2))


if __name__ == "__main__":
    main()
