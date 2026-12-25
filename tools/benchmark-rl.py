"""One local worker. Include IPC and encoding, exclude reset and render time."""
import json
from pathlib import Path
import sys
import time
import numpy as np
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from tanitrl import TanitEnv
trace = json.loads((root / "evidence" / "rl96-ramp.json").read_text())
results = []
for title, cfg, actions in [
    ("ramp policy", trace["options"], trace["actions"]),
    ("boulevard drive", dict(scenario="boulevard", repeat=6, seed=3), [[0, .35, 1]] * 170),
    ("boulevard traffic", dict(scenario="boulevard", repeat=6, seed=3, traffic=32, walkers=12), [[0, .24, 1]] * 170),
]:
    with TanitEnv(**cfg) as env:
        timings, frames, rounds = [], 0, []
        for iteration in range(7):
            obs, info = env.reset()
            start = time.perf_counter_ns()
            for a in actions:
                t = time.perf_counter_ns()
                _, _, term, trunc, info = env.step(a)
                if iteration:
                    timings.append((time.perf_counter_ns()-t)*1e-6)
                    frames += info["ticks"]
                if term or trunc:
                    break
            if iteration:
                rounds.append((time.perf_counter_ns()-start)*1e-9)
        result = dict(task=title, runs=len(rounds), decisions=len(timings), ticks=frames,
                      last_reason=info["reason"], last_contacts=info["contacts"],
                      decisions_per_s=len(timings)/sum(rounds), realtime_factor=frames/60/sum(rounds),
                      median_ms=float(np.median(timings)), p95_ms=float(np.percentile(timings,95)))
        print(result)
        results.append(result)
Path("evidence/rl97-workload.json").write_text(json.dumps(results,indent=2),encoding="utf-8")
