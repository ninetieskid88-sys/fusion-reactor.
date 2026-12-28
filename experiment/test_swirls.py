"""Step 5's solver against exact theory and its own energy books, and its marking on made-up results."""
import math
import numpy as np
from scipy.integrate import quad
from . import swirls as S, waves


def test_exact_growth_against_adding_up_the_ions_directly():
    from scipy.special import ive
    k, tilt = .5, .11; w = S.growth(k, tilt, 1.0); b = k * k; G0, G1 = ive(0, b), ive(1, b)
    f = lambda v: (w * G0 + k * (G0 * (v * v / 2 - 1.5) + G0 + b * (G1 - G0))) / (w - k * tilt * v) * math.exp(-v * v / 2) / math.sqrt(2 * math.pi)
    whole = quad(lambda v: f(v).real, -9, 9, limit=400)[0] + 1j * quad(lambda v: f(v).imag, -9, 9, limit=400)[0]; assert abs(whole - 2) < 1e-6


def test_books_balance_while_swirls_push_each_other():
    r = S.do(dict(tag="main", tilt=.11, T=10.0, seed=1, kw=dict(S.MAIN, nx=24, ny=24, box=(62.8, 62.8), dt=.1, start=.3)), 1); assert r["books"] < 1e-3


def test_marks_on_size_come_from_our_own_a1_result():
    import json, pathlib
    c = json.loads((pathlib.Path(__file__).parents[1] / "runs/20261226-2259-github-waves/manifest.json").read_text())["numbers"]["curves"]["1.0"]
    x = sorted(float(q) for q in c if float(q) > 0); y = [c[str(q)][0] for q in x]; at = lambda v: math.exp(np.interp(-math.log(v), -np.log(y), np.log(x)))
    assert abs(at(.5) - S.FALLS2) < .01 and abs(at(.1) - S.FALLS10) < .02


def fake(k=.4, grow=1.0, books=1e-5, fade=.05, noise=.01):
    rng, out = np.random.default_rng(1), []
    for j in S.jobs("full"):
        if j["tag"] == "growth": w = S.growth(j["k"], j["tilt"], 1.0); out.append(dict(j, growth=w.imag * grow, pitch=-w.real)); continue
        n = round(j["T"] / 5); a = np.linspace(1, fade, n) if j["tag"] in ("no slope", "short machine") else np.ones(n); out.append(dict(j, books=books, rows=[[5 * (i + 1), 2 * (1 + noise * rng.normal()), k, .3, a[i]] for i in range(n)]))
    t, num = S.judge(out); return {x["id"]: x["ok"] for x in t}, num["verdict"]


def test_marks():
    ok, v = fake(); assert all(ok.values()) and v == "kills", ok
    assert fake(k=.8)[1] == "partial" and fake(k=2.0)[1] == "partial" and fake(k=6.0)[1] == "supports"
    for bad, kw in (("S1", dict(grow=1.02)), ("S2", dict(books=.01)), ("S3", dict(fade=.9))): ok, v = fake(**kw); assert not ok[bad] and v == "no answer yet"


def test_drag_fades_flat_flows_at_its_own_rate_and_stays_in_the_books():
    s = S.Slab(nx=16, ny=16, nm=6, nv=24, damp=0, blur=0, drag=.05, drive=0.0); s.g *= 0; s.g[..., 1, 0] = s.g[..., -1, 0] = .1; a = abs(s.phi(s.g)[1, 0]); w = s.store(); lost = 0.0
    for _ in range(100): l = s.loss(); s.step(); lost += (l + s.loss()) / 2 * s.dt
    assert abs(abs(s.phi(s.g)[1, 0]) / a / math.exp(-.5) - 1) < 1e-4 and abs((w - s.store()) / lost - 1) < 1e-3


def test_a_flow_held_from_outside_is_counted_in_the_books():
    r = S.do(dict(tag="main", tilt=.11, T=20.0, seed=1, kw=dict(S.MAIN, nx=24, ny=24, box=(62.8, 62.8), dt=.05, start=.3, push=3.0, bands=2)), 1); assert r["books"] < 1e-3


def test_an_even_push_just_carries_waves_along():
    """Where the outside flow is steepest, a wave far shorter than the bands moves at the flow's own speed."""
    s = S.Slab(nx=64, ny=16, nm=4, nv=8, damp=0, blur=0, drive=0.0, tilt=0.0, push=2.0, dt=.01); s.g *= 0; s.J = s.J * 0 + 1; s.G0 = s.G0 * 0; s.den = s.den * 0 + 1e9; s.g[..., 0, 1] = 1
    for _ in range(100): s.step()
    f = np.fft.ifft(s.g[0, 0, :, 1]) * 64; x = np.arange(64) / 64 * 62.8; k = .1000507; v = -k * 2 * math.sqrt(2) * np.sin(k * x); assert np.abs(f - np.exp(-1j * k * v * 1.0)).max() < 1e-3


def test_push_marks():
    def go(strong=.02, weak=.2, drag=.02, books=1e-5):
        out = []
        for j in S.push_jobs("full"):
            v = .2 if j["tag"] == "no push" else weak if j["tag"] == "weak push" else drag if j["tag"] == "push with drag" else strong; n = round(j["T"] / 5); out.append(dict(j, books=books, rows=[[5 * (i + 1), .2 if j["tag"] == "switched on late" and i < 80 else v, .4, .3, 1] for i in range(n)]))
        t, num = S.push_judge(out); return {x["id"]: x["ok"] for x in t}, num["verdict"], num["late"]
    ok, v, late = go(); assert all(ok.values()) and v == "supports" and abs(late - 10) < .1
    assert go(strong=.15)[1] == "ruled out" and go(drag=.15)[1] == "partial" and go(weak=.1)[1] == "no answer yet" and go(books=.01)[1] == "no answer yet"


def test_a_late_push_changes_nothing_before_its_time():
    j = lambda **k: dict(tag="x", tilt=.11, T=10.0, seed=1, kw=dict(S.MAIN, nx=24, ny=24, box=(62.8, 62.8), start=.3, **k)); a, b, c = (S.do(j(**k), 1)["rows"] for k in ({}, dict(push=5.0, bands=2, late=5.5), dict(push=5.0, bands=2)))
    assert a[0] == b[0] != c[0] and a[1] != b[1]
