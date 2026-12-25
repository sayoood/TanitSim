"""Vary only the turn command on matched Q4 observations. Offline and PC only."""
import hashlib
import json
import math
import statistics
import zipfile
from sensitivity58 import compact, Runtime, PLAN, refe
from commands import packet_at


def observations(record):
    # Dense sampling just after the transition and then every two seconds.
    ticks = set(range(2232, 2352, 12)) | set(range(2352, 4800, 120))
    for file in record["files"]:
        path = (refe.ROOT / file["path"]).resolve()
        assert path.parent == (refe.ROOT / "evidence").resolve()
        with path.open("rb") as stream:
            assert hashlib.file_digest(stream, "sha256").hexdigest() == file["sha256"]
        with zipfile.ZipFile(path) as z:
            meta = json.loads(z.read("manifest.json"))
            for frame in meta["frames"]:
                if frame["tick"] not in ticks:
                    continue
                ticks.remove(frame["tick"])
                assert frame["nav"]["command"] == "straight"
                plan = frame["result"]["plan"]
                assert plan["engine_sha256"] == PLAN and plan["checkpoint"] == refe.SHA
                assert plan["tracker"] == "arc-ddc-v2" and plan["cameraBrake"]["action"] == "observe"
                raw = plan["cameraBrake"]["raw"]
                yield frame, packet_at(z, meta, frame), compact(dict(raw, plan=plan))
    assert not ticks


def target(plan):
    p = plan["trajectory"]
    dx, dy = [p[2][k] - p[0][k] for k in (0, 1)]
    return min(32., math.hypot(dx, dy) / .4, 2 * max(0., dx - .002) / .4)


def compare():
    base = refe.ROOT / "evidence"
    record = json.loads((base / "tires59-turn.json").read_text())["updated"]
    assert record["result"]["count"] == 800
    runtime = Runtime()
    rows = []
    for frame, packet, saved in observations(record):
        if not rows:
            runtime.prepare("trt-graph", packet["calibration"])
        alt = dict(packet, navigation={"command": "right"})
        actual = compact(runtime.predict("trt-graph", packet))
        other = compact(runtime.predict("trt-graph", alt))
        assert saved == actual, "Original engine replay did not match"
        control = other["controls"][0] - actual["controls"][0]
        row = dict(tick=frame["tick"], x=frame["ego"]["x"], heading=math.degrees(frame["ego"]["h"]),
                   straight=actual, right=other, dSteer=control, dTarget=target(other)-target(actual),
                   dHeading=math.degrees(actual["trajectory"][-1][2]-other["trajectory"][-1][2]))
        if len(rows) in (0, 4, 9, 10, 11, 12, 14, 16, 20, 25, 30):
            # Two independently evaluated native packets. No intermediate cache.
            ns = compact(refe.predict(**packet))
            nr = compact(refe.predict(**alt))
            row["native"] = dict(straight=ns, right=nr, dSteer=nr["controls"][0]-ns["controls"][0],
                                 dTarget=target(nr)-target(ns))
        rows.append(row)
    assert len(rows) == 31

    def summary(batch):
        return dict(n=len(batch), moreRight=sum(r["dSteer"]>0 for r in batch),
                    indexChanges=sum(r["straight"]["index"]!=r["right"]["index"] for r in batch),
                    medianDSteer=statistics.median(r["dSteer"] for r in batch),
                    medianDTarget=statistics.median(r["dTarget"] for r in batch))
    summary_rows = {"firstTwoSeconds":summary(rows[:10]),"later":summary(rows[10:]),
                    "native":summary([r["native"] for r in rows if "native" in r])}
    print(json.dumps(summary_rows))
    (base / "turn-command59.json").write_text(json.dumps(dict(
        engine=PLAN, checkpoint=refe.SHA, observedMatches=len(rows),
        summary=summary_rows, rows=rows), indent=2, allow_nan=False))


if __name__ == "__main__":
    compare()
