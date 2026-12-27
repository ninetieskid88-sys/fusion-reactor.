"""Step 4's exact answers against textbook limits, and its marking on made-up results."""
import math
import numpy as np
from . import across as X


def test_long_waves_are_the_textbook_compression_wave():
    assert abs(X.pitches(.05)[0] / (.05 * math.sqrt(2 / X.BETA + 2 + 1)) - 1) < 2e-3  # field, ions squeezed in two directions, electrons


def test_the_fastest_twist_is_where_we_look():
    assert abs(X.twist(.42).imag - .162047) < 1e-5 and all(X.twist(k).imag < X.twist(X.TWIST).imag for k in (.36, .39, .45, .48))


def fake(noise=.002, sharp=1.0, fast=1.0, spoil=0.0):
    rng, out = np.random.default_rng(1), []
    for j in X.jobs("full"):
        t = np.arange(241) * j["dt"] * j["every"]; n = lambda: noise * rng.normal(size=241)
        if j["what"] == "across":
            W = X.pitches(j["k"]) * sharp; h = X.BUMP * (.4 - .15 * np.cos(W[0] * t) - .23 * np.cos(W[1] * t) + spoil * np.cos(.5 * t) + n()); v = [h.tolist(), (0 * h).tolist()]
        else:
            w = X.twist(j["k"]); a = .003 * np.exp((w.imag * fast if j["hot"] > 1 else -.2) * t - 1j * w.real * t) * (1 + n()); z = (0 * t).tolist(); v = [[a.real.tolist(), z], [a.imag.tolist(), z]]
        out.append(dict(j, t=t.tolist(), h=v))
    return {x["id"]: x["ok"] for x in X.judge(out)[0]}


def test_marks():
    ok = fake(); assert all(ok.values()), ok
    assert not fake(sharp=1.02)["G1"] and not fake(fast=1.05)["G3"] and not fake(spoil=.05)["G2"]
