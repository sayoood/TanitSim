"""Integration checks with the real local Gymnasium package and Node worker."""
from pathlib import Path
import sys
import json
import numpy as np
import gymnasium as gym
from gymnasium.utils.env_checker import check_env
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from tanitrl import TanitEnv

for name in ("parking", "valley", "signal"):
    with gym.make("TanitRL-v0", scenario=name, traffic=3, walkers=2) as env:
        check_env(env.unwrapped, skip_render_check=True)
        a, b = env.reset(seed=724)
        x, y = env.reset(seed=724)
        np.testing.assert_array_equal(a, x)
        assert b == y
        print("Gymnasium passed", name)

with TanitEnv() as env:
    env.reset(seed=1, options={"horizon": 1})
    for invalid in [[np.nan, 0, 0], [1, 0, 1.01], [0, 1]]:
        try:
            env.step(invalid)
        except ValueError:
            continue
        raise AssertionError(invalid)
    _, _, terminated, truncated, _ = env.step([0, .4, 1])
    assert truncated and not terminated
    try:
        env.step([0, 0, 0])
        raise AssertionError("Continued past horizon")
    except gym.error.ResetNeeded:
        pass
    trace = json.loads((root / "evidence" / "rl96-ramp.json").read_text())
    env.reset(options=trace["options"])
    total = 0
    for action in trace["actions"]:
        obs, reward, terminated, truncated, info = env.step(action)
        assert abs(sum(info["parts"].values()) - reward) < 1e-8
        total += reward
    assert terminated and not truncated and info == trace["result"]
    assert abs(total - info["total"]) < 1e-8 and info["success"] and not info["contacts"]
    print("Gymnasium replay passed", info["tick"], total)

vector = gym.vector.SyncVectorEnv([lambda: TanitEnv("valley", traffic=3) for _ in range(2)])
try:
    vec, _ = vector.reset(seed=[81, 81])
    for i in range(10):
        vec, reward, term, trunc, _ = vector.step(np.array([[.15, .4, 1]]*2, np.float32))
        np.testing.assert_array_equal(vec[0], vec[1])
        assert reward[0] == reward[1]
    print("Two-worker check passed")
finally:
    vector.close()

# ---- 0.111 task gym (TanitRL-v1): Gymnasium conformance, vector env, discrete and pedal action sets
from tanitrl import TanitTaskEnv, TanitVecEnv
for task, kw in (("lane_keep", {}), ("park_parallel", {}), ("ebrake", {"action": "discrete"}), ("lane_keep", {"action": "pedals", "obs": ["state", "lane", "neighbors:3"]})):
    with gym.make("TanitRL-v1", task=task, **kw) as env:
        check_env(env.unwrapped, skip_render_check=True)
        a, _ = env.reset(seed=5)
        b, _ = env.reset(seed=5)
        np.testing.assert_array_equal(a, b)
        done, n, info = False, 0, {}
        while not done and n < 12:
            _, r, term, trunc, info = env.step(env.action_space.sample())
            assert abs(sum(info["terms"].values()) - r) < 1e-8
            done = term or trunc
            n += 1
        print("TanitRL-v1 passed", task, kw)
with TanitTaskEnv("lane_keep", horizon=2) as env:
    env.reset(seed=1)
    env.step([0, .3])
    _, _, term, trunc, info = env.step([0, .3])
    assert trunc and not term and info["reason"] == "time_limit" and "episode" in info
    try:
        env.step([0, 0])
        raise AssertionError("Continued past the horizon")
    except gym.error.ResetNeeded:
        pass
vec = TanitVecEnv("lane_keep", 3, horizon=3)
try:
    o, _ = vec.reset(seed=9)
    ends = 0
    for _ in range(7):
        o, r, term, trunc, infos = vec.step(np.zeros((3, 2)))
        for i in range(3):
            if term[i] or trunc[i]:
                ends += 1
                assert "final_observation" in infos[i]
    assert o.shape == (3, vec.single_observation_space.shape[0]) and ends >= 3
    print("TanitVecEnv passed")
finally:
    vec.close()
