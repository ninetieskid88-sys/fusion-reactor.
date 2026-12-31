"""The hunt: breeding stays in bounds, bad shapes are refused, and a full short hunt works."""
import numpy as np
from . import hunt as H


def test_breeding_stays_in_bounds():
    rng = np.random.default_rng(1)
    for _ in range(200):
        r = H.breed(H.invent(rng), H.invent(rng), rng, .3); assert all(a <= r[k] <= b for k, (a, b, _) in H.SPAN.items())


def test_a_bad_shape_is_refused(): assert "bad" in H.test(dict(depth=.15, K=.08, d=.56, long=10.9, te=1.4), 24.0)


def test_a_known_ring_scores_like_the_main_test():
    r = H.test(dict(depth=.122, K=.5, d=-.5, long=9.0, te=0.0), 45.0, turns=5); assert .8 < r["rates"]["-1"]["rate"] < 1.6 and r["clean"]
