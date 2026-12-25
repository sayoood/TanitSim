"""Charts and summary.json of docs/notes-111/rl-evidence from the run files written by tools/rl-evidence.mjs.
python tools/rl-plot.py   (needs matplotlib)"""
import json, glob, re
from collections import defaultdict
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

root = Path(__file__).resolve().parents[1] / "docs" / "notes-111" / "rl-evidence"
runs = {}
for f in sorted(glob.glob(str(root / "runs" / "*.json"))):
    n = Path(f).stem
    runs[n] = json.loads(Path(f).read_text())
COL = {"ppo": "#2a9d8f", "sac": "#e76f51", "td3": "#e9c46a", "dqn": "#264653", "cem": "#8e5ea2", "es": "#4c78a8"}
PRE = {"safe": "#2a9d8f", "comfort": "#4c78a8", "comfortsoft": "#8ab4ff", "sport": "#e76f51"}
plt.rcParams.update({"font.size": 9, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 130})


DEFAULT = {"lane_keep": "safe", "ebrake": "safe", "race": "sport", "park_parallel": "parking", "park_guided": "guided", "drift": "driftbc"}


def group(task, key):
    g = defaultdict(list)
    for n, r in runs.items():
        m = re.match(r"(.+?)-([a-z0-9]+)-([a-z]+)-s(\d+)$", n)
        if m and m.group(1) == task and (key != "algo" or task != "lane_keep" or m.group(3) == "safe"):
            g[(m.group(2) + ("" if m.group(3) == DEFAULT.get(task, m.group(3)) else "-" + m.group(3))) if key == "algo" else m.group(3)].append((int(m.group(4)), r))
    return g


def curves(ax, g, field, colors, ylabel):
    for k, lst in g.items():
        xs = None
        for s, r in lst:
            x = [e["step"] for e in r["evals"]]
            y = [e[field] for e in r["evals"]]
            ax.plot(x, y, color=colors.get(k.split("-")[0], "gray"), alpha=.28, lw=1)
        # mean on the common grid of the first run
        x = [e["step"] for e in lst[0][1]["evals"]]
        ys = np.array([[e[field] for e in r["evals"]][:len(x)] for _, r in lst if len(r["evals"]) >= len(x)])
        if len(ys):
            ax.plot(x, ys.mean(0), color=colors.get(k, "gray"), lw=2.2, label=f"{k} (n={len(lst)})")
    ax.set_xlabel("environment steps"); ax.set_ylabel(ylabel)


def baselines(ax, lst, field):
    r = lst[0][1]
    for name, ls in (("built-in pilot", "--"), ("random policy", ":")):
        v = r.get("pilot" if name.startswith("built") else "random")
        if v: ax.axhline(v[field], color="k", ls=ls, lw=1, label=name)


summary = {"runs": {}, "groups": {}}
for n, r in runs.items():
    f = r["final"]
    summary["runs"][n] = dict(task=r["args"]["task"], algo=r["args"]["algo"], seed=r["args"]["seed"], steps=r["args"]["steps"], wall_s=round(r["wall"], 1),
                              final=dict(success=f["success"], ret=f["return"], speed=f["mean_speed"], rms_jerk=f["rms_jerk"], rms_lat_acc=f["rms_lat_acc"], min_gap=f["min_gap"], max_offset=f["max_offset"], contacts=f["contacts"], reasons=f["reasons"]),
                              random=dict(success=r["random"]["success"], ret=r["random"]["return"]), pilot=r.get("pilot") and dict(success=r["pilot"]["success"], ret=r["pilot"]["return"], speed=r["pilot"]["mean_speed"], rms_jerk=r["pilot"]["rms_jerk"], max_offset=r["pilot"]["max_offset"]))
tasks = sorted({r["args"]["task"] for r in runs.values()})
for task in tasks:
    ga = group(task, "algo")
    if len(ga) < 1:
        continue
    fig, axs = plt.subplots(1, 3, figsize=(13, 3.6))
    curves(axs[0], ga, "success", COL, "evaluation success rate")
    curves(axs[1], ga, "return", COL, "evaluation return")
    for ax, field in ((axs[0], "success"), (axs[1], "return")):
        if ga: baselines(ax, next(iter(ga.values())), field)
    axs[0].set_ylim(-.05, 1.05); axs[0].legend(fontsize=7, loc="lower right")
    # wall time
    for i, (k, lst) in enumerate(ga.items()):
        w = [r["wall"] for _, r in lst]
        axs[2].bar(i, np.mean(w), color=COL.get(k.split("-")[0], "gray")); axs[2].scatter([i] * len(w), w, color="k", s=10, zorder=3)
    axs[2].set_xticks(range(len(ga))); axs[2].set_xticklabels(list(ga)); axs[2].set_ylabel("wall time (s)")
    fig.suptitle(f"{task}: learning curves (thin: seeds, thick: mean), evaluation on fixed seeds, 5 episodes per point")
    fig.tight_layout(); fig.savefig(root / f"{task}-learning.png"); plt.close(fig)
    # final table
    rows = {}
    for k, lst in ga.items():
        fin = [r["final"] for _, r in lst]
        rows[k] = dict(seeds=len(lst), success_mean=float(np.mean([f["success"] for f in fin])), success_per_seed=[f["success"] for f in fin], return_mean=float(np.mean([f["return"] for f in fin])),
                       speed=float(np.mean([f["mean_speed"] for f in fin])), rms_jerk=float(np.mean([f["rms_jerk"] for f in fin])), wall_s=float(np.mean([r["wall"] for _, r in lst])),
                       random_success=float(np.mean([r["random"]["success"] for _, r in lst])), pilot_success=float(np.mean([r["pilot"]["success"] for _, r in lst if r.get("pilot")] or [np.nan])))
    summary["groups"][task] = rows
# reward ablation
gp = group("lane_keep", "preset")
by = defaultdict(dict)
for n, r in runs.items():
    m = re.match(r"lane_keep-ppo-([a-z]+)-s(\d+)$", n)
    if m: by[m.group(1)][int(m.group(2))] = r["final"]
if len(by) >= 2:
    fig, axs = plt.subplots(1, 5, figsize=(14, 3.2))
    for ax, (key, lab) in zip(axs, (("mean_speed", "mean speed (m/s)"), ("rms_jerk", "rms jerk (m/s^3)"), ("rms_lat_acc", "rms lateral acc (m/s^2)"), ("max_offset", "max lane offset (m)"), ("success", "success rate"))):
        for i, p in enumerate(["safe", "comfort", "comfortsoft", "sport"]):
            if p in by:
                v = [f[key] for f in by[p].values()]
                ax.bar(i, np.mean(v), color=PRE[p]); ax.scatter([i] * len(v), v, color="k", s=12, zorder=3)
        ax.set_xticks(range(4)); ax.set_xticklabels(["safe", "comfort", "comfort\nretuned", "sport"], fontsize=7); ax.set_title(lab, fontsize=9)
    fig.suptitle("Reward ablation: PPO on lane_keep, same seeds and hyperparameters, only the reward preset differs (dots: seeds)")
    fig.tight_layout(); fig.savefig(root / "reward-ablation.png"); plt.close(fig)
    summary["ablation"] = {p: {k: float(np.mean([f[k] for f in d.values()])) for k in ("mean_speed", "rms_jerk", "rms_lat_acc", "max_offset", "success", "return")} | {"seeds": len(d)} for p, d in by.items()}
(root / "summary.json").write_text(json.dumps(summary, indent=1))
print("charts:", [p.name for p in root.glob("*.png")])

# ebrake ablation: distances and decelerations
eb = defaultdict(dict)
for n, r in runs.items():
    m = re.match(r"ebrake-ppo-([a-z]+)-s(\d+)$", n)
    if m: eb[m.group(1)][int(m.group(2))] = r["final"]
if len(eb) >= 2:
    fig, axs = plt.subplots(1, 5, figsize=(14, 3.2))
    spec = (("success", "success rate", lambda f: f["success"]), ("gap", "final gap to the target (m)", lambda f: f.get("extra", {}).get("final_gap", np.nan)), ("jerk", "rms jerk (m/s^3)", lambda f: f["rms_jerk"]),
            ("speed", "mean speed (m/s)", lambda f: f["mean_speed"]), ("len", "episode length (steps)", lambda f: f["length"]))
    for ax, (k, lab, fn) in zip(axs, spec):
        for i, p in enumerate(["safe", "comfort", "sport"]):
            if p in eb:
                v = [fn(f) for f in eb[p].values()]
                ax.bar(i, np.nanmean(v), color=PRE[p]); ax.scatter([i] * len(v), v, color="k", s=12, zorder=3)
        ax.set_xticks(range(3)); ax.set_xticklabels(["safe", "comfort", "sport"]); ax.set_title(lab, fontsize=9)
    fig.suptitle("Reward ablation: PPO on ebrake (NCAP style braking to a stopped car), presets safe / comfort / sport (dots: seeds)")
    fig.tight_layout(); fig.savefig(root / "reward-ablation-ebrake.png"); plt.close(fig)
    summary["ablation_ebrake"] = {p: {k: float(np.nanmean([fn(f) for f in d.values()])) for k, _, fn in spec} | {"seeds": len(d)} for p, d in eb.items()}
(root / "summary.json").write_text(json.dumps(summary, indent=1))
print("charts:", [q.name for q in root.glob("*.png")])
