"""Small episodic policy search. No access to the parking pilot or to its path."""
import json
from pathlib import Path
import sys
import time
from datetime import datetime

import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tanitrl import TanitEnv

# Analytic controller family. Only the returns of complete episodes are used
# for estimating cruise fraction, stopping distance bias and feedback gains.
def run(env, theta, task, cap, seed, save=None):
    obs, _ = env.reset(seed=seed, options=dict(task=task, targetSpeed=cap))
    fraction, decel, gain, bias = theta
    done = False
    peak = 0
    while not done:
        features = dict(zip(env.columns, obs))
        gap = float(features["goal_z"]) - bias
        speed = float(features["speed"])
        target = min(fraction * float(features["target_speed"]), np.sqrt(2 * decel * max(0, gap)))
        pedal = np.clip(gain * (target - speed), -.75, .85)
        obs, _, term, trunc, info = env.step([0, pedal, 1])
        peak = max(peak, abs(float(obs[0])))
        done = term or trunc
    if save:
        env.save_trace(save)
    return dict(task=task, cap=cap, seed=seed, peak=peak, success=info["success"],
                seconds=info["tick"]/60, metres=info["remaining"], contacts=info["contacts"],
                reason=info["reason"], score=info["total"])


def main():
    out = Path("evidence") / datetime.now().strftime("tanitrl-%Y%m%d-%H%M%S-%f")
    out.mkdir(parents=True, exist_ok=False)
    print("New experiment", out.resolve(), flush=True)
    start = time.perf_counter()
    rng = np.random.default_rng(95277)
    initial = np.array([.56, 1.6, .28, 1.3])
    center = initial.copy()
    sigma = np.array([.32, .95, .25, 1.05])
    log = []
    with TanitEnv("parking", repeat=12, horizon=155) as env:
        for iteration in range(5):
            candidates = np.clip(rng.normal(center, sigma, size=(12, 4)),
                                 [.4, .18, .07, -.5], [1.32, 4, .99, 2.4])
            candidates[0] = center
            scores = []
            for theta in candidates:
                trials = [run(env, theta, 11, cap, iteration) for cap in [2.05, 2.75]]
                scores.append(float(np.mean([t["score"] for t in trials])))
            elite = candidates[np.argsort(scores)[-4:]]
            center = elite.mean(axis=0)
            sigma = np.maximum(.15*sigma+.85*elite.std(axis=0), [.012, .04, .01, .022])
            log.append(dict(iteration=iteration, mean=float(np.mean(scores)), best=max(scores),
                            policy=center.tolist()))
            print(iteration, round(log[-1]["mean"], 4), round(max(scores), 4), flush=True)
        tests = [(task, cap, task*100+i) for task in (12, 13, 14)
                 for i, cap in enumerate([1.92, 2.24, 2.56, 2.72])]
        baseline = [run(env, initial, *t) for t in tests]
        learned = [run(env, center, *t, save=(out / "ramp.json") if i == 7 else None) for i, t in enumerate(tests)]
    result = dict(algorithm="cross-entropy method", rng=95277, episodes=120,
                  train_task=11, initial=initial.tolist(), history=log, baseline=baseline, learned=learned,
                  elapsed_s=time.perf_counter()-start)
    (out / "study.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    for split in [baseline, learned]:
        print(sum(t["success"] for t in split), "of", len(split), "mean return",
              round(float(np.mean([t["score"] for t in split])), 4))


if __name__ == "__main__":
    main()
