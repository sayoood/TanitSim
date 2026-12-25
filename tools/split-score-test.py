"""Numerical checks with the actual C1 block definition, CPU only."""
import unittest
import torch
from c1_model import CrossBlock
from split_score import kv, score_query, answer, apply_answers


class SplitTest(unittest.TestCase):
    @torch.inference_mode()
    def test_splits(self):
        torch.manual_seed(55)
        b = CrossBlock(64, 8, 64).double().eval()
        for scale in [1, 200]:
            q = torch.randn(2, 19, 64, dtype=torch.float64)
            v = torch.randn(2, 45, 64, dtype=torch.float64) * scale
            res, x = score_query(b, q)
            for i in [1, 13, 44]:
                a, c = v[:, :i], v[:, i:]
                y = apply_answers(b, res, answer(x, kv(b.cross, a)), answer(x, kv(b.cross, c)))
                torch.testing.assert_close(y, b(q, v), atol=1e-10, rtol=1e-11)

    def test_invalid(self):
        q = torch.ones(1, 8, 19, 32)
        for k in [q[:, :, :0], q[:, :7], q[..., :31]]:
            with self.assertRaises(ValueError):
                answer(q, (k, k))
        with self.assertRaises(ValueError):
            kv(CrossBlock(64, 8, 64).cross, torch.ones(1, 10, 64))


if __name__ == '__main__':
    unittest.main()
