"""Example training on the TaniWorld 0.111 task gym through the Node bridge (tools/gym-worker.mjs).

    python tools/train111.py --algo ppo --task lane_keep --steps 100000 --envs 4 --out ppo.policy.json
    python tools/train111.py --algo sac --task lane_keep --steps 50000
    python tools/train111.py --algo sb3-ppo --task lane_keep      (needs stable-baselines3)

ppo and sac are short, clean torch implementations (CPU). The policy is written in the tanitrl-policy/1 format,
so rl-core.js makePolicy() and the RL lab can drive with it. Rewards come from the environment: --preset safe|comfort|sport|eco|parking|drift.
"""
import argparse, base64, json, sys, time
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tanitrl import TanitVecEnv


def mlp(sizes, act):
    import torch.nn as nn
    layers = []
    for i in range(len(sizes) - 1):
        layers.append(nn.Linear(sizes[i], sizes[i + 1]))
        if i < len(sizes) - 2:
            layers.append(act())
    return nn.Sequential(*layers)


class RunningNorm:
    def __init__(self, n, clip=10.0):
        self.mean, self.var, self.count, self.clip = np.zeros(n), np.ones(n), 1e-4, clip

    def update(self, x):
        x = np.atleast_2d(x)
        bm, bv, bc = x.mean(0), x.var(0), len(x)
        d, t = bm - self.mean, self.count + bc
        self.mean = self.mean + d * bc / t
        self.var = (self.var * self.count + bv * bc + d**2 * self.count * bc / t) / t
        self.count = t

    def __call__(self, x):
        return np.clip((x - self.mean) / np.sqrt(self.var + 1e-8), -self.clip, self.clip).astype(np.float32)


def export_policy(path, net, norm, obs_dim, act_dim, post, act_name="tanh"):
    import torch
    params = []
    for m in net:
        if hasattr(m, "weight"):
            params += [m.weight.detach().cpu().numpy().ravel(), m.bias.detach().cpu().numpy().ravel()]
    sizes = [obs_dim] + [m.out_features for m in net if hasattr(m, "weight")]
    flat = np.concatenate(params).astype("<f4")
    spec = dict(schema="tanitrl-policy/1", algo="torch", sizes=sizes, act=act_name, post=post, obs=obs_dim, actions=act_dim, discrete=False,
                norm=dict(mean=norm.mean.tolist(), std=np.sqrt(norm.var + 1e-8).tolist(), clip=norm.clip), params=base64.b64encode(flat.tobytes()).decode(), dtype="f32")
    Path(path).write_text(json.dumps(spec))


def evaluate(env_kwargs, act_fn, episodes=10, seed=50000):
    env = TanitVecEnv(n=1, auto_reset=False, **env_kwargs)
    out = []
    for k in range(episodes):
        obs, _ = env.reset(seed=[seed + k])
        done = False
        while not done:
            obs, r, t, tr, info = env.step(np.array([act_fn(obs[0])]))
            done = bool(t[0] or tr[0])
        out.append(info[0]["episode"])
    env.close()
    return dict(success=float(np.mean([e["success"] for e in out])), ret=float(np.mean([e["return"] for e in out])), speed=float(np.mean([e["mean_speed"] for e in out])),
                jerk=float(np.mean([e["rms_jerk"] for e in out])), contacts=float(np.mean([e["contacts"] for e in out])))


def ppo(env, a, kw):
    import torch, torch.nn as nn
    torch.manual_seed(a.seed)
    od, ad, n = env.single_observation_space.shape[0], env.single_action_space.shape[0], env.n
    pi, vf = mlp([od, 64, 64, ad], nn.Tanh), mlp([od, 64, 64, 1], nn.Tanh)
    with torch.no_grad():
        pi[-1].weight.mul_(0.01)
    log_std = nn.Parameter(torch.full((ad,), np.log(a.init_std), dtype=torch.float32))
    opt = torch.optim.Adam([*pi.parameters(), *vf.parameters(), log_std], lr=3e-4)
    norm = RunningNorm(od)
    obs, _ = env.reset(seed=a.seed)
    T, curve, t0, steps, ret = 256, [], time.time(), 0, np.zeros(n)
    while steps < a.steps:
        B = dict(o=[], a=[], lp=[], v=[], r=[], d=[])
        for _ in range(T):
            norm.update(obs)
            o = torch.as_tensor(norm(obs))
            with torch.no_grad():
                mu = pi(o)
                dist = torch.distributions.Normal(mu, log_std.exp())
                act = dist.sample()
                B["lp"].append(dist.log_prob(act).sum(-1)); B["v"].append(vf(o).squeeze(-1))
            nxt, r, term, trunc, infos = env.step(act.clamp(-1, 1).numpy())
            r = r.copy()
            for i, info in enumerate(infos):  # bootstrap on time limits
                if trunc[i] and not term[i]:
                    with torch.no_grad():
                        r[i] += 0.99 * vf(torch.as_tensor(norm(info["final_observation"]))).item()
            B["o"].append(o); B["a"].append(act); B["r"].append(torch.as_tensor(r, dtype=torch.float32)); B["d"].append(torch.as_tensor(term | trunc, dtype=torch.float32))
            for i, info in enumerate(infos):
                if "episode" in info:
                    curve.append((steps + n * len(B["o"]), info["episode"]["return"], float(info["episode"]["success"])))
            obs = nxt
        steps += T * n
        with torch.no_grad():
            last = vf(torch.as_tensor(norm(obs))).squeeze(-1)
        adv, g = [], 0
        for t in reversed(range(T)):
            nv = last if t == T - 1 else B["v"][t + 1]
            delta = B["r"][t] + 0.99 * nv * (1 - B["d"][t]) - B["v"][t]
            g = delta + 0.99 * 0.95 * (1 - B["d"][t]) * g
            adv.append(g)
        adv = torch.stack(adv[::-1]); v = torch.stack(B["v"]); ret_t = (adv + v).flatten(); adv = adv.flatten()
        adv = (adv - adv.mean()) / (adv.std() + 1e-8)
        o, ac, lp0 = torch.cat(B["o"]), torch.cat(B["a"]), torch.cat(B["lp"])
        for _ in range(8):
            for idx in torch.randperm(len(o)).split(128):
                dist = torch.distributions.Normal(pi(o[idx]), log_std.exp())
                ratio = (dist.log_prob(ac[idx]).sum(-1) - lp0[idx]).exp()
                loss = -torch.min(ratio * adv[idx], ratio.clamp(.8, 1.2) * adv[idx]).mean() + .5 * (vf(o[idx]).squeeze(-1) - ret_t[idx]).pow(2).mean()
                opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_([*pi.parameters(), *vf.parameters()], .5); opt.step()
        print(f"step {steps} recent success {np.mean([c[2] for c in curve[-20:]] or [0]):.2f} wall {time.time() - t0:.0f}s", flush=True)
    act = lambda x: np.clip(pi(torch.as_tensor(norm(x))).detach().numpy(), -1, 1)
    return act, curve, lambda p: export_policy(p, pi, norm, od, ad, "clip")


def sac(env, a, kw):
    import torch, torch.nn as nn
    torch.manual_seed(a.seed)
    od, ad, n = env.single_observation_space.shape[0], env.single_action_space.shape[0], env.n
    actor, q1, q2 = mlp([od, 64, 64, 2 * ad], nn.ReLU), mlp([od + ad, 64, 64, 1], nn.ReLU), mlp([od + ad, 64, 64, 1], nn.ReLU)
    t1, t2 = mlp([od + ad, 64, 64, 1], nn.ReLU), mlp([od + ad, 64, 64, 1], nn.ReLU)
    t1.load_state_dict(q1.state_dict()); t2.load_state_dict(q2.state_dict())
    log_alpha = torch.zeros(1, requires_grad=True)
    oa, oq, oal = torch.optim.Adam(actor.parameters(), 3e-4), torch.optim.Adam([*q1.parameters(), *q2.parameters()], 3e-4), torch.optim.Adam([log_alpha], 3e-4)
    norm = RunningNorm(od)
    cap = 100000
    R = dict(o=np.zeros((cap, od), np.float32), a=np.zeros((cap, ad), np.float32), r=np.zeros(cap, np.float32), o2=np.zeros((cap, od), np.float32), d=np.zeros(cap, np.float32))
    cnt = 0

    def sample(o):
        mu, ls = actor(o).chunk(2, -1)
        ls = (-5 + 3.5 * (torch.tanh(ls) + 1))
        u = mu + ls.exp() * torch.randn_like(mu)
        a_ = torch.tanh(u)
        lp = (-.5 * ((u - mu) / ls.exp()) ** 2 - ls - .9189385).sum(-1) - torch.log(1 - a_ ** 2 + 1e-6).sum(-1)
        return a_, lp

    obs, _ = env.reset(seed=a.seed)
    curve, t0, steps = [], time.time(), 0
    while steps < a.steps:
        norm.update(obs)
        if cnt < 1000:
            act = np.random.uniform(-1, 1, (n, ad)).astype(np.float32)
        else:
            with torch.no_grad():
                act = sample(torch.as_tensor(norm(obs)))[0].numpy()
        nxt, r, term, trunc, infos = env.step(act)
        for i in range(n):
            nxt_i = infos[i].get("final_observation", nxt[i])
            j = cnt % cap
            R["o"][j], R["a"][j], R["r"][j], R["o2"][j], R["d"][j] = obs[i], act[i], r[i], nxt_i, float(term[i])
            cnt += 1; steps += 1
            if "episode" in infos[i]:
                curve.append((steps, infos[i]["episode"]["return"], float(infos[i]["episode"]["success"])))
        obs = nxt
        if cnt >= 1000:
            for _ in range(n):
                idx = np.random.randint(0, min(cnt, cap), 64)
                o, ac, rr, o2, d = (torch.as_tensor(norm(R["o"][idx])), torch.as_tensor(R["a"][idx]), torch.as_tensor(R["r"][idx]), torch.as_tensor(norm(R["o2"][idx])), torch.as_tensor(R["d"][idx]))
                with torch.no_grad():
                    a2, lp2 = sample(o2); x2 = torch.cat([o2, a2], -1)
                    y = rr + .99 * (1 - d) * (torch.min(t1(x2), t2(x2)).squeeze(-1) - log_alpha.exp() * lp2)
                x = torch.cat([o, ac], -1)
                lq = (q1(x).squeeze(-1) - y).pow(2).mean() + (q2(x).squeeze(-1) - y).pow(2).mean()
                oq.zero_grad(); lq.backward(); oq.step()
                an, lp = sample(o); xa = torch.cat([o, an], -1)
                la = (log_alpha.exp().detach() * lp - torch.min(q1(xa), q2(xa)).squeeze(-1)).mean()
                oa.zero_grad(); la.backward(); oa.step()
                lal = -(log_alpha * (lp.detach() - ad)).mean()
                oal.zero_grad(); lal.backward(); oal.step()
                with torch.no_grad():
                    for s, t in ((q1, t1), (q2, t2)):
                        for ps, pt in zip(s.parameters(), t.parameters()):
                            pt.mul_(.995).add_(.005 * ps)
        if steps % 5000 < n:
            print(f"step {steps} recent success {np.mean([c[2] for c in curve[-20:]] or [0]):.2f} wall {time.time() - t0:.0f}s", flush=True)
    det = lambda x: np.tanh(actor(torch.as_tensor(norm(x))).detach().numpy()[:ad])
    head = nn.Sequential(*[m for m in actor])  # export the mean head only
    last = head[-1]
    mean_head = nn.Linear(last.in_features, ad)
    mean_head.weight.data, mean_head.bias.data = last.weight.data[:ad].clone(), last.bias.data[:ad].clone()
    exp_net = nn.Sequential(*list(actor)[:-1], mean_head)
    return det, curve, lambda p: export_policy(p, exp_net, norm, od, ad, "tanh", "relu")


def sb3(env, a, kw):
    from stable_baselines3 import PPO, SAC
    from stable_baselines3.common.vec_env import VecEnv
    import gymnasium as gym

    class Vec(VecEnv):
        def __init__(self, v):
            super().__init__(v.n, v.single_observation_space, v.single_action_space)
            self.v, self.seed_ = v, 0

        def reset(self):
            return self.v.reset(seed=self.seed_)[0]

        def step_async(self, actions):
            self.acts = actions

        def step_wait(self):
            obs, r, t, tr, infos = self.v.step(self.acts)
            for i, info in enumerate(infos):
                info["TimeLimit.truncated"] = bool(tr[i] and not t[i])
                if "episode" in info:
                    info["episode"] = dict(r=info["episode"]["return"], l=info["episode"]["length"])
                if "final_observation" in info:
                    info["terminal_observation"] = info.pop("final_observation")
            return obs, r.astype(np.float32), t | tr, infos

        def close(self): self.v.close()
        def get_attr(self, name, indices=None): return [None] * self.num_envs
        def set_attr(self, name, value, indices=None): pass
        def env_method(self, name, *args, indices=None, **kw): return [None] * self.num_envs
        def env_is_wrapped(self, wrapper_class, indices=None): return [False] * self.num_envs
        def seed(self, seed=None): self.seed_ = seed or 0; return [seed] * self.num_envs
        def get_images(self): return [None] * self.num_envs

    venv = Vec(env)
    cls = PPO if a.algo == "sb3-ppo" else SAC
    model = cls("MlpPolicy", venv, seed=a.seed, verbose=0, device="cpu", **({} if cls is SAC else dict(n_steps=256, batch_size=128)))
    model.learn(a.steps)
    return (lambda x: model.predict(x, deterministic=True)[0]), [], None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--algo", default="ppo", choices=["ppo", "sac", "sb3-ppo", "sb3-sac"])
    ap.add_argument("--task", default="lane_keep")
    ap.add_argument("--steps", type=int, default=100000)
    ap.add_argument("--envs", type=int, default=4)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--preset", default=None)
    ap.add_argument("--init-std", type=float, default=0.3)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    import torch
    torch.set_num_threads(1)
    kw = dict(task=a.task, seed=a.seed * 1000 + 7, **({"reward": {"preset": a.preset}} if a.preset else {}))
    env = TanitVecEnv(n=a.envs, **kw)
    fn = sb3 if a.algo.startswith("sb3") else ppo if a.algo == "ppo" else sac
    t0 = time.time()
    act, curve, export = fn(env, a, kw)
    env.close()
    res = evaluate(kw, act, 10)
    res.update(algo=a.algo, task=a.task, steps=a.steps, wall=time.time() - t0)
    print(json.dumps(res))
    if a.out:
        Path(a.out).write_text(json.dumps(dict(result=res, curve=curve)))
        if export:
            export(str(Path(a.out).with_suffix(".policy.json")))


if __name__ == "__main__":
    main()
