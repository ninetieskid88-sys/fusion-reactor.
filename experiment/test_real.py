"""Quick checks of the exact solver and the marking. The real test is the full run."""
import numpy as np, pytest
from . import exact, real


def test_exact_gives_braginskii_back_and_settles():
    for x in (5, 40): assert exact.chi(x, 2) == pytest.approx(x * (2 * x**2 + 2.645) / (x**4 + 2.70 * x**2 + .677), rel=5e-4)
    assert exact.chi(5, 12) == pytest.approx(exact.chi(5, 16), rel=1e-5)
    assert exact.wander(10, 2000) / 2000 == pytest.approx(exact.chi(10), rel=1e-3)


def fake(size, off):
    out = []
    for j in real.jobs(size):
        if j["kind"] == "walk": q = exact.wander(j["x"], 2 * j["x"]) / (2 * j["x"]) * (1 + off) * j["on"]; n = 16 * j["batches"]; r = dict(sums=[q * n, 2 * q * q * n, n])
        elif j["kind"] == "stripe": r = dict(chi=exact.chi(10) * (1 + 1e-4 * (j["i"] % 2)))
        elif j["kind"] == "single": r = dict(orbit=1e-4, period=1e-4)
        elif j["kind"] == "invariants": r = dict(energy=1e-14, momentum=[4e-4 * (j["dt"] / .05) ** 2] * 3, stayed=[True, True, False])
        else: r = dict(inside=[.4])
        out.append(dict(j, **r))
    return {t["id"]: t["ok"] for t in real.judge(out)[0]}


def test_marks_pass_a_good_answer_and_fail_a_slightly_wrong_one():
    good, bad = fake("full", .001), fake("full", .012)
    assert all(good.values()), good
    assert not bad["T3"] and not bad["T4"]
