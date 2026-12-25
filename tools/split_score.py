"""C1 FP32 cross-attention on two pairs, exchanging queries and statistics only.

Offline research. Both camera-pair workers must process fresh tensors. No
approximated token selection or reduced precision on the exchanged values.
"""
from typing import NamedTuple
import torch
from torch.nn.functional import linear
from paired_attention import Paired, combine, partial_attention


class Stats(NamedTuple):
    mean: torch.Tensor
    log_mass: torch.Tensor


class Worker(NamedTuple):
    scene: Stats
    projected: tuple


def heads(x, n):
    if x.ndim != 3 or x.size(-1) % n:
        raise ValueError('Missing batch, sequence or head dimension')
    return x.unflatten(-1, (n, -1)).transpose(1, 2)


def kv(cross, visual):
    if cross.training or not cross.batch_first or cross.in_proj_weight is None:
        raise ValueError('Expected C1 equal-width attention in inference mode')
    k, v = linear(visual, cross.in_proj_weight[cross.embed_dim:],
                  cross.in_proj_bias[cross.embed_dim:]).chunk(2, dim=-1)
    return heads(k, cross.num_heads), heads(v, cross.num_heads)


def score_query(block, s):
    h = block.n1(s)
    residual = s + block.self_attn(h, h, h, need_weights=False)[0]
    a = block.cross
    q = linear(block.n2(residual), a.in_proj_weight[:a.embed_dim],
               a.in_proj_bias[:a.embed_dim])
    return residual, heads(q, a.num_heads)


def answer(query, projected):
    k, v = projected
    if k.shape != v.shape or k.shape[:2] != query.shape[:2] or k.shape[-1] != query.shape[-1] or k.shape[-2] == 0:
        raise ValueError('Incompatible worker attention shapes')
    return Stats(*partial_attention(query, k, v))


def apply_answers(block, residual, a, b):
    joined = combine(a, b).transpose(1, 2).reshape_as(residual)
    x = residual + block.cross.out_proj(joined)
    return x + block.mlp(block.n3(x))


class SplitScore(Paired):
    def worker(self, tokens, position):
        part = self.partial(tokens, position)
        return Worker(Stats(part.mean, part.log_mass),
                      tuple(kv(block.cross, part.visual) for block in self.m.score_dec))

    def propose(self, a, b, ego, command):
        m = self.m
        r = m.reg_compress
        z = combine(a, b).transpose(1, 2).reshape_as(m.registers)
        reg = m.registers + r.cross.out_proj(z)
        scene = m.scene_proj(reg + r.mlp(r.n3(reg)))
        embedded = m.ego_enc(torch.cat((ego, m.cmd_embed(command)), dim=-1))
        q = m.queries + embedded.unsqueeze(1)
        for block in m.dec:
            q = block(q, scene)
        t = m.traj_head(q).view(1, m.cfg.n_proposals, m.cfg.horizon_steps, m.cfg.traj_dim)
        return t, m.score_q_mlp(t.flatten(2))

    def decode_workers(self, a, b, ego, command):
        # The coordinator only needs b.scene and four sequential replies.
        t, state = self.propose(a.scene, b.scene, ego, command)
        for block, front, rear in zip(self.m.score_dec, a.projected, b.projected, strict=True):
            residual, query = score_query(block, state)
            left = answer(query, front)
            right = answer(query, rear)
            state = apply_answers(block, residual, left, right)
        return t, self.m.score_head(state)
