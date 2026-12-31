"""Looking for new answers: is there a plasma ring that does not tip over? Look-only, never marked.

Invents rings, balances each one, measures how fast it tips with the small-change engine (tip.py), then breeds from the slowest. One ring size per computer.
Score: the faster of the two ways of tipping (ends opposite, ends together), as growth per time the magnetic wave takes to cross the skin radius. Lower is better. Zero would be a ring that does not tip.
A low score here is a lead, not a result: anything good is run again finer and longer, and later has to face the whole-plasma simulation.
"""
import json, math, os, pathlib, sys, time
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
import numpy as np
from . import tip

SIZES = (8.0, 11.0, 16.0, 24.0)   # skin radius in ion orbits. 11 is about The dream
SPAN = dict(depth=(.05, .2, True), K=(.08, .9, True), d=(-1.0, .9, False), long=(4.0, 14.0, True), te=(0.0, 3.0, False))   # lowest, highest, spread by powers. K: how far pressure leaks past the skin. d: hollow (-) or peaked (+). te: electrons over ions
TINY = .1   # slower than this in speed / half length cannot be told from standing still in one run


def invent(rng): return {k: float(math.exp(rng.uniform(math.log(a), math.log(b))) if log else rng.uniform(a, b)) for k, (a, b, log) in SPAN.items()}


def breed(p, q, rng, step):
    out = {}
    for k, (a, b, log) in SPAN.items():
        x, y = (p[k], q[k]) if rng.random() < .8 else (q[k], p[k]); f, g = (math.log, math.exp) if log else (float, float); v = f(x) + .3 * rng.random() * (f(y) - f(x)) + step * rng.normal() * (f(b) - f(a)); out[k] = float(min(max(g(v), a), b))
    return out


def test(ring, size, seed=1, fine=False, turns=10):
    """Rates both ways, in speed / half length and per skin crossing. Longer and finer if asked."""
    t0 = time.time(); base = dict(kind="free", depth=ring["depth"], c=(ring["K"], ring["d"], ring["long"]), te=ring["te"], size=size)
    try: _, u = tip.ring(dict(tip.MAIN, **base)); f = tip.made("free", base["depth"], base["c"])[-1]
    except (AssertionError, IndexError, ValueError, RuntimeError) as e: return dict(ring=ring, size=size, bad=str(e)[:60] or type(e).__name__)
    nr = int(min(64, max(28, round((30 if fine else 20) / f["skin"] / 4) * 4))); nz = int(min(256, max(48, round(nr * ring["long"] / 2.5 / 8) * 8))); out = dict(ring=ring, size=size, shape={k: f[k] for k in ("skin", "tall", "edge", "beta")}, sbar=u["sbar"], fine=fine, rates={})
    for par in (-1, 1):
        r = tip.do(dict(base, par=par, nr=nr, nz=nz, ions=2 ** 17 if fine else 2 ** math.ceil(math.log2(8 * nr * nz)), dt=.1, safe=1.5, T=(20 if fine else turns) / u["unit"], every=(20 if fine else turns) / u["unit"] / 60, seed=seed)); a, b, c = tip.rate(r); q, h = r["rows"][-1], r["rows"][len(r["rows"]) // 2]
        out["rates"][str(par)] = dict(rate=a, first=b, last=c, turn=float(np.median([o[2] for o in r["rows"][len(r["rows"]) // 2:]]) / u["unit"]), books=float((q[5] + q[6] - h[5] - h[6] - q[7] + h[7]) / max(o[5] + o[6] for o in r["rows"][len(r["rows"]) // 2:])), rough=q[4])
    # clean: growth has to be paid for and smooth. A change that is dying away has no growth to check
    worst = max(max(v["rate"], v["last"]) for v in out["rates"].values()); out.update(score=worst / f["tall"], worst=worst, clean=all(abs(v["books"]) < .05 and v["rough"] < .25 or max(v["rate"], v["last"]) < TINY for v in out["rates"].values()), seconds=time.time() - t0); return out


def hunt(size, minutes, seed, cores=4, first=48):
    """Invent at first, then breed. The last fifth of the time goes on checking the best ones properly."""
    rng, t0, all_, best = np.random.default_rng(seed), time.time(), [], lambda n: sorted((r for r in all_ if "score" in r and r["clean"]), key=lambda r: r["score"])[:n]; left = lambda: minutes * 60 - (time.time() - t0)
    with ProcessPoolExecutor(cores) as ex:
        new = lambda: invent(rng) if len(best(12)) < 12 or len(all_) < first or rng.random() < .15 else breed(*(best(12)[i]["ring"] for i in rng.integers(0, 12, 2)), rng, .12 * rng.random()); go = set()
        while left() > minutes * 60 * .25:
            while len(go) < cores: go.add(ex.submit(test, new(), size))
            done, go = wait(go, return_when=FIRST_COMPLETED); all_ += [q.result() for q in done]
        all_ += [q.result() for q in go]; top, picks = [], best(40); some = []
        for r in picks:   # the best few that are really different from each other
            if all(abs(math.log(r["shape"]["tall"] / s["shape"]["tall"])) + abs(r["ring"]["te"] - s["ring"]["te"]) + abs(math.log(r["ring"]["K"] / s["ring"]["K"])) > .25 for s in some): some.append(r)
        jobs = [ex.submit(test, r["ring"], size, s, True) for r in some[:4] for s in (1, 2)]
        for q in jobs:
            try: top.append(q.result(timeout=max(1, left())))
            except Exception as e: print("not checked:", type(e).__name__, flush=True); q.cancel()
        if left() < 5: [p.kill() for p in list(ex._processes.values())]
    return dict(size=size, seed=seed, minutes=(time.time() - t0) / 60, tried=len(all_), balanced=sum("score" in r for r in all_), all=all_, checked=top)


if __name__ == "__main__":
    part = int(sys.argv[1]); minutes = float(os.environ.get("HUNT_MINUTES", 300)); out = hunt(SIZES[part], minutes, 100 + part); pathlib.Path("parts").mkdir(exist_ok=True); pathlib.Path(f"parts/hunt-{part}.json").write_text(json.dumps(out)); print(out["tried"], out["balanced"], [round(r.get("score", 9), 3) for r in out["checked"]])
