"""Offline C1 camera partition experiment. All heads and exchanged values are FP32."""
from typing import NamedTuple
import torch
from torch.nn.functional import linear


class Partial(NamedTuple):
    visual: torch.Tensor
    mean: torch.Tensor
    log_mass: torch.Tensor


def partial_attention(q, k, v):
    # The query axis contains the same learned registers on both camera pairs.
    logits = (q @ k.transpose(-2, -1)) * (q.shape[-1] ** -.5)
    return logits.softmax(-1) @ v, torch.logsumexp(logits, dim=-1, keepdim=True)


def combine(a, b):
    # Each partial softmax needs its own normalization restored before mixing.
    if a.mean.shape != b.mean.shape or a.log_mass.shape != b.log_mass.shape:
        raise ValueError('Different register or head shapes')
    w = torch.cat((a.log_mass, b.log_mass), dim=-1).softmax(-1)
    return w[..., :1] * a.mean + w[..., 1:] * b.mean


class Paired:
    def __init__(self, m):
        self.m = m
        r = m.reg_compress
        cross = r.cross
        if m.training or m.cfg.nav_mode != 'command' or m.cfg.n_cameras != 4 or not cross.batch_first:
            raise ValueError('Requires C1 in command inference mode')
        self.heads = cross.num_heads
        self.d = cross.head_dim
        self.w = cross.in_proj_weight.chunk(3)
        self.b = cross.in_proj_bias.chunk(3)
        self.q = self.project(r.n1(m.registers), 0)

    def project(self, x, i):
        z = linear(x, self.w[i], self.b[i])
        return z.reshape(1, -1, self.heads, self.d).transpose(1, 2)

    def partial(self, tokens, position):
        if tokens.shape != (2, 1920, 1024) or position.shape != (1, 3840, 1024):
            raise ValueError('Requires exactly two cameras and corresponding position embeddings')
        if tokens.dtype != torch.float32 or position.dtype != torch.float32:
            raise ValueError('Feature transport requires FP32')
        visual = tokens.reshape_as(position) + position
        z = self.m.reg_compress.n2(visual)
        mean, mass = partial_attention(self.q, self.project(z, 1), self.project(z, 2))
        return Partial(self.m.scene_proj(visual), mean, mass)

    def merge(self, front_left, right_rear):
        m = self.m
        r = m.reg_compress
        z = combine(front_left, right_rear).transpose(1, 2).reshape_as(m.registers)
        reg = m.registers + r.cross.out_proj(z)
        reg = reg + r.mlp(r.n3(reg))
        return m.scene_proj(reg), torch.cat((front_left.visual, right_rear.visual), dim=1)

    def decode(self, context, ego, command):
        m = self.m
        scene, visual = context
        embedded = m.ego_enc(torch.cat((ego, m.cmd_embed(command)), dim=-1))
        q = m.queries + embedded.unsqueeze(1)
        for block in m.dec:
            q = block(q, scene)
        traj = m.traj_head(q).view(1, m.cfg.n_proposals, m.cfg.horizon_steps, m.cfg.traj_dim)
        s = m.score_q_mlp(traj.flatten(2))
        for block in m.score_dec:
            s = block(s, visual)
        return traj, m.score_head(s)
