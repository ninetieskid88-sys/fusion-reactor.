"""The tipping engine: exact answers, a balanced start, and marks that can fail."""
import copy
import numpy as np
from . import tip as S


def test_field_wave(): assert S.whistler(48) < 5e-4


def test_ions_and_field_together(): assert S.together(48, 8) < .006


def test_orbits(): assert S.orbits(48, 2 ** 17) < .02


def test_starts_balanced():
    for k in ("princeton", "RH6", "RH78"):
        s, u = S.ring(dict(S.MAIN, kind=k, nz=192)); dr, dz = u["R"] / 48, u["L"] / 192; c = u["va"] ** 2 * ((np.roll(s["b0r"], -1, 1) - np.roll(s["b0r"], 1, 1))[1:-1] / 2 / dz - (s["b0z"][2:] - s["b0z"][:-2]) / 2 / dr); assert np.abs(c - s["j0"][1:-1])[:, 3:-3].max() < .06 * np.abs(s["j0"]).max()   # the field's own current is the one the pressure needs


def test_warm_electrons_balance_too():
    for k in ("princeton", "flat"): a = S.do(dict(kind=k, size=23.5, te=1.0, T=60.0, nr=24, nz=72, ions=2 ** 15, dt=.03))["rows"]; q, h = a[-1], a[5]; assert abs(q[5] + q[6] - h[5] - h[6] - q[7] + h[7]) < .03 * (q[5] + q[6]), k


def test_a_spinning_ring_tips_and_the_books_balance():
    """Ions that carry all the current. Take the spin terms out of the weights or the books and this fails."""
    a = S.do(dict(kind="wheel", size=0.0, c=(1.669, .5087, 1.326), T=130.0, nr=24, nz=80, ions=2 ** 14, dt=.1, floor=.1)); q, h = a["rows"][-1], a["rows"][13]; assert abs(q[5] + q[6] - h[5] - h[6] - q[7] + h[7]) < .01 * (q[5] + q[6]) and .8 < S.rate(a)[0] < 1.7, S.rate(a)


def test_changes_that_go_round_two_or_three_times_have_exact_answers_too():
    for m, lo, hi in ((2, .35, .5), (3, .5, .65)): assert S.whistler(48, m, lo, hi) < 1e-3 and S.orbits(48, 2 ** 16, m) < .02, m


def test_two_groups_of_the_same_ions_are_the_same_as_one():
    """Call a third of the ions "the beam", spin and all. Nothing may change, down to rounding."""
    def one(kind, split):
        j = dict(S.MAIN, kind=kind, size=23.5, c=(1.669, .5087, 1.326), nr=24, nz=80, floor=.1); still, u = S.ring(j); P, c = S.load(2 ** 12, u, 1); W = 1e-3 * P[:, 4] * P[:, 0] + 0j; O = u.get("spin", 0.0); b = None
        if split: b = dict(n=np.broadcast_to(still["d0"] * split, (24, 80)), T=1.0, spin=O, first=len(W)); P, W, c = np.concatenate([P, P]), np.concatenate([W, W]), np.concatenate([c * (1 - split), c * split])
        R = S.Run(24, 80, u["R"], u["L"], .02, 4, still, (P, W, c), 1.0, u["va"] ** 2, 0.0, 1e-3, 1e-3, -1, .1, O, b); R.run(200); return R.b(), R.books()
    for k in ("princeton", "wheel"): (a, x), (b, y) = one(k, 0), one(k, .3); assert np.abs(a - b).max() < 1e-10 * np.abs(a).max() and np.allclose(x, y, rtol=1e-10), k


def test_with_a_real_beam_the_books_balance():
    from . import beams
    r = beams.work(dict(size=23.5, share=.02, speed=6.0, Tb=10.0, par=-1), p=13, X=4.0); assert abs(r["books"]) < .03 and r["ring"]["ions"] > .005, r["books"]


def test_shapes_match_the_paper():
    for k, want in dict(RH6=(.76, 4.1, .15), RH78=(.64, 7.2, .33)).items(): f = S.made(k, None, None)[-1]; assert abs(f["skin"] / want[0] - 1) < .02 and abs(f["tall"] / want[1] - 1) < .05 and abs(f["edge"] - want[2]) < .01


def test_a_small_ring_tips_and_no_ring_does_not():
    a, b = (S.do(dict(kind=k, size=23.5, T=200.0, nr=24, nz=72, ions=2 ** 15, dt=.1)) for k in ("princeton", "flat")); assert .4 < S.rate(a)[0] < 1.0 and S.rate(b)[0] < .05
    q, h = a["rows"][-1], a["rows"][20]; assert abs(q[5] + q[6] - h[5] - h[6] - q[7] + h[7]) < .03 * (q[5] + q[6])   # every bit of the growth is paid for by the ring's own current


def fake(change={}, **k):
    out = []
    for j in S.jobs():
        if j["ring"] == "exact": out.append(dict(j, miss=k.get("miss", 1e-5))); continue
        g = S.PAPER.get(j["ring"], .5) * change.get((j["tag"], j["ring"]), 1.0) if j["ring"] != "none" else k.get("none", 0.0); T = j["kw"]["T"]; u = 8 / T / max(g, .3); out.append(dict(j, unit=dict(unit=u), rows=[[t, np.exp(g * u * t), 0.0, 1.0, 0.0, np.exp(2 * g * u * t), 0.0, np.exp(2 * g * u * t) * k.get("fed", 1.0)] for t in np.linspace(T / 80, T, 80)]))
    return {t["id"]: t["ok"] for t in S.judge(out)[0]}


def test_marks():
    good = fake(); assert len(good) == 8 and all(good.values()); bad = lambda *a, **k: {i for i, o in fake(*a, **k).items() if not o}
    assert bad(miss=.02) == {"R1"} and bad(none=.2) == {"R2"} and bad({("main", "RH3"): 1.12}) == {"R3"} and bad({("main", "RH7"): .8}) >= {"R4"} and bad({("finer", "RH4"): 1.06}) == {"R5"} and bad({("emptier_outside", "RH5"): .88}) == {"R6"} and bad(fed=.95) == {"R8"}
