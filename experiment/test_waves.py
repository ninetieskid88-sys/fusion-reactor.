"""The marking of the turbulence run, on made-up results."""
import math
import numpy as np
from scipy.special import j0
from . import waves


def fake(fall, spoil=1.0):
    out = []
    for j in waves.jobs("full"):
        n, T = 16 * j["batches"], j["T"]
        if j["tag"].startswith("weak"): v = [waves.theory(*(j[k] for k in ("rho", "one", "drift", "K", "broad")), h) * spoil for h in (False, True)]
        elif j["tag"] == "strong": v = [1e-3 * {0: 1, **waves.PUBLISHED}[round(j["rho"] / math.sqrt(2), 6)]] * 2
        elif j["tag"] in ("still", "none"): v = [0, 0]
        else: v = [1e-2 / (1 + (fall - 1) * min(1, j["rho"] / waves.WAVELENGTH / 9.9))] * 2
        M = [[x * T * (i + 1) / 10 * n for i in range(10)] for x in v]
        out.append(dict(j, sums=M[0] + M[1] + [n, v[0] * n, v[0]**2 * 1.01 * n, v[1] * n, v[1]**2 * 1.01 * n, 0]))
    t, num = waves.judge(out); return {x["id"]: x["ok"] for x in t}, num["a1"]


def test_marks_and_verdicts():
    ok, a = fake(50); assert all(ok.values()), ok
    assert a == "supports" and fake(4)[1] == "partial" and fake(1.5)[1] == "kills"
    assert fake(50, 1.04)[1] == "no answer yet" and not fake(50, 1.04)[0]["W1"] and not fake(50, 1.04)[0]["W2"]


def test_theory_limits():
    assert math.isclose(waves.theory(0, 1, 1, 1, 0), math.sqrt(math.pi / 2)) and math.isclose(waves.theory(0, 0, 1, 1, 1, True), math.sqrt(math.pi / 2), rel_tol=1e-6)


def test_heat_theory_against_a_plain_sum():
    """Add up a bell curve of speeds and all the wave sizes the long way."""
    k = np.linspace(1e-3, 9, 1200); w = k**3 * np.exp(-k * k / 2); v = np.linspace(0, 9, 6001); e = v * v / 2; u = v * np.exp(-e); h = ((e - 1)**2 + .5) / 1.5
    for rho in (.5, 1., 5.):
        slow = sum(a * (u * h * j0(q * v * rho)**2).sum() / u.sum() for q, a in zip(k, w)) / w.sum()
        assert math.isclose(waves.theory(rho, 0, 1, 1, 1, True) / math.sqrt(math.pi / 2), slow, rel_tol=1e-3)
