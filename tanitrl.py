"""TanitRL Gym. Use a distinct local Node worker per environment."""
from pathlib import Path
import copy
import json
import subprocess

import gymnasium as gym
from gymnasium import spaces
import numpy as np


class TanitEnv(gym.Env):
    """Three continuous actions for steering, signed pedal and gear sign."""
    metadata = {"render_modes": []}
    render_mode = None

    def __init__(self, scenario="boulevard", **options):
        super().__init__()
        self.options = copy.deepcopy(dict(scenario=scenario, **options))
        self._process = None
        self._done = True
        self.trace = None
        self.action_space = spaces.Box(-1, 1, shape=(3,), dtype=np.float32)
        self.observation_space = spaces.Box(-1e6, 1e6, shape=(31,), dtype=np.float32)

    def _send(self, **payload):
        command = json.dumps(payload, allow_nan=False, separators=(",", ":"))
        if self._process is None:
            worker = Path(__file__).resolve().parent / "tools" / "gym-worker.mjs"
            self._process = subprocess.Popen(
                ["node", str(worker)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                text=True, encoding="utf-8", bufsize=1,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        proc = self._process
        proc.stdin.write(command + "\n")
        proc.stdin.flush()
        line = proc.stdout.readline()
        if not line:
            self.close()
            raise RuntimeError("TanitRL worker exited")
        result = json.loads(line)
        if "error" in result:
            raise ValueError(result["error"])
        return result

    def _observe(self, resp):
        obs = np.array(resp["observation"], dtype=np.float32)
        if not self.observation_space.contains(obs):
            raise ValueError("Invalid simulator state")
        return obs

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        cfg = {**self.options, **(options or {})}
        if seed is not None:
            cfg["seed"] = int(seed % (2**31))
        elif "seed" not in cfg:
            cfg["seed"] = int(self.np_random.integers(2**31))
        self._done = True
        self.trace = None
        data = self._send(op="reset", options=cfg)
        self.columns = tuple(data["columns"])
        self.scenarios = tuple(data["scenarios"])
        self.trace = dict(schema="tanitrl/1", options=data["options"], actions=[], result=copy.deepcopy(data["info"]))
        self._done = False
        return self._observe(data), data["info"]

    def step(self, action):
        if self._done:
            raise gym.error.ResetNeeded("Call reset before another step")
        act = np.asarray(action, dtype=np.float64)
        if act.shape != (3,) or not np.isfinite(act).all() or np.max(np.abs(act)) > 1:
            raise ValueError("Expected three finite actions within [-1, 1]")
        vector = act.astype(np.float32).tolist()
        data = self._send(op="step", action=vector)
        self._done = data["terminated"] or data["truncated"]
        self.trace["actions"].append(vector)
        self.trace["result"] = copy.deepcopy(data["info"])
        return (self._observe(data), float(data["reward"]), data["terminated"],
                data["truncated"], data["info"])

    def save_trace(self, path):
        if self.trace is None:
            raise gym.error.ResetNeeded("No episode")
        Path(path).write_text(json.dumps(self.trace, allow_nan=False), encoding="utf-8")

    def close(self):
        self._done = True
        proc, self._process = self._process, None
        if proc is not None:
            try:
                proc.stdin.close()
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
            finally:
                proc.stdout.close()


if "TanitRL-v0" not in gym.registry:
    gym.register(id="TanitRL-v0", entry_point="tanitrl:TanitEnv")



# ---------------------------------------------------------------- 0.111 task gym
class _Bridge:
    """One Node process (tools/gym-worker.mjs) that holds the vector of environments."""

    def __init__(self):
        worker = Path(__file__).resolve().parent / "tools" / "gym-worker.mjs"
        self.p = subprocess.Popen(["node", str(worker)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
                                  encoding="utf-8", bufsize=1, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))

    def call(self, **payload):
        self.p.stdin.write(json.dumps(payload, allow_nan=False, separators=(",", ":")) + "\n")
        self.p.stdin.flush()
        line = self.p.stdout.readline()
        if not line:
            raise RuntimeError("TanitRL worker exited")
        out = json.loads(line)
        if "error" in out:
            raise ValueError(out["error"])
        return out

    def close(self):
        try:
            self.p.stdin.close()
            self.p.wait(timeout=3)
        except Exception:
            self.p.kill()
        self.p.stdout.close()


def _space(s):
    if s.get("type") == "discrete":
        return spaces.Discrete(s["n"])
    return spaces.Box(-1.0, 1.0, shape=tuple(s["shape"]), dtype=np.float32)


class TanitVecEnv:
    """n environments of one task behind one worker process; one round trip per step.
    Same-step auto reset: when env i ends, infos[i]['final_observation'] holds its last observation and the returned
    observation is already the first of the next episode (like gymnasium.vector with the SAME_STEP mode).
    reset(seed) -> (obs, infos); step(actions) -> (obs, reward, terminated, truncated, infos).
    options go to makeVecEnv: obs=[...], action='continuous'|'pedals'|'discrete'|'lane', reward={preset, weights, shaping, costs, lagrangian},
    random=True|{...}, horizon, repeat, seed."""

    def __init__(self, task="lane_keep", n=1, auto_reset=True, **options):
        self.bridge = _Bridge()
        self.task, self.n = task, n
        self.num_envs = n
        made = self.bridge.call(op="make", task=task, n=n, autoReset=auto_reset, options=options)
        sp = made["spaces"]
        self.single_observation_space = spaces.Box(-10.0, 10.0, shape=tuple(sp["observation"]["shape"]), dtype=np.float32)
        self.single_action_space = _space(sp["action"])
        self.observation_space, self.action_space = self.single_observation_space, self.single_action_space
        self.weights = made["weights"]
        self.spaces_info = sp

    def reset(self, seed=None, options=None):
        if seed is None:
            seeds = None
        elif np.isscalar(seed):
            seeds = [int(seed) + 7919 * i for i in range(self.n)]
        else:
            seeds = [int(s) for s in seed]
        r = self.bridge.call(op="vreset", seeds=seeds)
        return np.array(r["observations"], np.float32), r["infos"]

    def step(self, actions):
        acts = np.asarray(actions)
        acts = acts.astype(int).tolist() if isinstance(self.single_action_space, spaces.Discrete) else acts.astype(np.float64).tolist()
        r = self.bridge.call(op="vstep", actions=acts)
        for info in r["infos"]:
            if "final_observation" in info:
                info["final_observation"] = np.array(info["final_observation"], np.float32)
        return (np.array(r["observations"], np.float32), np.array(r["rewards"], np.float64), np.array(r["terminated"], bool),
                np.array(r["truncated"], bool), r["infos"])

    def expert(self, episodes=5, seed=1, **options):
        """(observations, actions) of the built-in pilot, for behaviour cloning."""
        r = self.bridge.call(op="expert", task=self.task, options=options, params=dict(episodes=episodes, seed=seed))
        return np.array(r["obs"], np.float32), np.array(r["act"]), r["episodes"]

    def close(self):
        if getattr(self, "bridge", None):
            self.bridge.close()
            self.bridge = None


class TanitTaskEnv(gym.Env):
    """Gymnasium environment of the configurable task gym. terminated: the task ended (goal, crash, left the road, stalled).
    truncated: the horizon was reached. info['terms'] holds every weighted reward term, info['cost'] the safety cost,
    info['episode'] the summary (return, success, mean_speed, rms_jerk, min_gap ...) in the last step."""
    metadata = {"render_modes": []}

    def __init__(self, task="lane_keep", **options):
        super().__init__()
        self.task, self.options = task, options
        self._v = TanitVecEnv(task, 1, auto_reset=False, **options)
        self.observation_space, self.action_space = self._v.single_observation_space, self._v.single_action_space
        self._done = True

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        if seed is None:
            seed = int(self.np_random.integers(2**31))
        self._done = False
        obs, infos = self._v.reset(seed=[int(seed)])
        return obs[0], infos[0]

    def step(self, action):
        if self._done:
            raise gym.error.ResetNeeded("Call reset before another step")
        a = np.asarray(action)
        if isinstance(self.action_space, spaces.Box) and (a.shape != self.action_space.shape or not np.isfinite(a).all() or np.abs(a).max() > 1):
            raise ValueError("Expected finite actions within [-1, 1] of shape %s" % (self.action_space.shape,))
        obs, r, term, trunc, infos = self._v.step([a])
        self._done = bool(term[0] or trunc[0])
        return obs[0], float(r[0]), bool(term[0]), bool(trunc[0]), infos[0]

    def close(self):
        self._v.close()


if "TanitRL-v1" not in gym.registry:
    gym.register(id="TanitRL-v1", entry_point="tanitrl:TanitTaskEnv")
