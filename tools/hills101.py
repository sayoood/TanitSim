"""Cross-entropy policy search in TanitRL. CPU only. See docs/iteration-101.md."""
from pathlib import Path
import json
import sys
import tempfile
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tanitrl import TanitEnv


def drive(env, theta, task, cap, offset, grip, trace=None):
    spec = dict(task=task, targetSpeed=cap, rampStart=offset, grip=grip)
    raw, _ = env.reset(seed=101, options=spec)
    fraction, decel, gain, bias, up, down = theta
    peak = retreat = overspeed = 0.
    while True:
        x = dict(zip(env.columns, map(float, raw)))
        target = min(fraction * x["target_speed"],
                     np.sqrt(2 * decel * max(0, x["goal_z"] - bias)))
        slope = np.sin(x["grade"])
        pedal = gain * (target - x["speed"]) + (up if slope > 0 else down) * slope
        raw, _, term, trunc, info = env.step([0, np.clip(pedal, -.75, .85), 1])
        speed = float(raw[0])
        peak = max(peak, abs(speed))
        overspeed = max(overspeed, abs(speed)-cap)
        retreat = max(retreat, -speed)
        if term or trunc:
            break
    if trace is not None:
        env.save_trace(trace)
    return dict(**spec, peak=peak, overspeed=overspeed, rollback=retreat,
                seconds=info["tick"]/60, metres=info["remaining"], contacts=info["contacts"],
                reason=info["reason"], score=info["total"])


def main():
    out = Path(tempfile.mkdtemp(prefix="hills101-", dir=ROOT / "evidence"))
    print("New experiment", out.name, flush=True)
    old = json.loads((ROOT / "evidence/rl96-study.json").read_text(encoding="utf-8-sig"))
    baseline = np.array(old["history"][-1]["policy"] + [0., 0.])
    center = baseline.copy()
    sigma = np.array([.055, .38, .052, .16, 1.65, .71])
    rng = np.random.default_rng(977101)
    history = []
    with TanitEnv("parking", repeat=12, horizon=155, rampPhysics=True) as env:
        for i in range(6):
            limits = [(.83, 1.), (.7, 3.2), (.14, .45), (.01, .8), (0., 3.3), (0., 1.75)]
            candidates = np.clip(rng.normal(center, sigma, size=(14, 6)), *zip(*limits))
            candidates[0] = center
            scores = []
            cases = [(11, 1.94, 0, .65), (13, 2.45, 0, .65),
                     (11, 2.65, 12, .43), (13, 1.82, 16, .43)]
            for theta in candidates:
                trials = [drive(env, theta, *c) for c in cases]
                scores.append(float(np.mean([t["score"] for t in trials])))
            elite = candidates[np.argsort(scores)[-4:]]
            center = elite.mean(axis=0)
            sigma = np.maximum(.15*sigma+.85*elite.std(axis=0), [.005, .04, .004, .012, .04, .025])
            history.append(dict(iteration=i, mean=float(np.mean(scores)), best=max(scores),
                                policy=center.tolist()))
            print(i, round(history[-1]["mean"], 4), round(max(scores), 4), flush=True)
        tests = [(task, cap, offset, grip) for task in (12, 14)
                 for cap in (1.87, 2.24, 2.7) for offset, grip in ((0, .55), (8, .36), (13, .33), (28, .27))]
        base = [drive(env, baseline, *t) for t in tests]
        learned = [drive(env, center, *t, trace=out / "ramp.json" if i == 22 else None)
                   for i, t in enumerate(tests)]
    result = dict(algorithm="cross-entropy method", rng=977101, episodes=336, train=cases,
                  initial=baseline.tolist(), history=history, baseline=base, learned=learned)
    (out / "study.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    for group in [base, learned]:
        print(sum(t["reason"] == "success" for t in group), "of", len(group),
              "mean return", round(float(np.mean([t["score"] for t in group])), 4),
              "largest excess", max(t["overspeed"] for t in group), flush=True)


if __name__ == "__main__":
    main()
