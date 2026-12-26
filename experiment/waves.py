"""Phase 4: do big ion orbits average out turbulence? (docs/PREDICTIONS.md, W1 to W8 and question A1.)

Run through experiment.real with --suite waves. The physics is waves() in model/ions.c.
Orbit size is the thermal gyroradius. Wavelength is 2 pi / (rms wavenumber), which is 4.44 eddy sizes.
"""
import math
import numpy as np
from scipy.special import ive, j0

MARKS, WAVELENGTH = 10, 2 * math.pi / math.sqrt(2)
RATIOS = (0.1, 0.3, 1.0, 3.0, 10.0)  # orbit size / wavelength
STRENGTHS = (0.3, 1.0, 3.0, 18.0)    # Kubo number. 1 is the main case, fixed beforehand
# Hauff's thesis (2009, genecode.org/PAPERS_1/hauff.pdf), figure 3.2 at K = 18: orbit in his eddy sizes -> spread against no orbit, read off the plot
PUBLISHED = {0.75: .85, 3.0: .37, 10.0: .20}  # his eddy size, where the correlation falls to 1/e, is sqrt(2) of ours
KEYS = ("rho", "one", "drift", "K", "broad", "N", "dt", "T")


def step(rho): return min(0.1, 0.5 / max(rho, 1e-9))


def jobs(size):
    share, out = (0.001 if size == "quick" else 1), []
    def add(tag, rho, ions, one=0, drift=.02, K=1.0, broad=1, N=64, dt=None, T=None, cut=1):
        T = T or (math.ceil((40 if K < 10 else 25) * max(K, .5) / drift / 100) * 100 if K else 500); dt = (dt or step(rho)) / cut
        dt = T / (math.ceil(T / dt / MARKS) * MARKS); pieces = 1 if size == "quick" else max(1, round(ions * T / dt * N / 6e10)); each = max(1, round(ions * share / pieces / 16))
        for _ in range(pieces): out.append(dict(kind="waves", tag=tag, rho=rho, one=one, drift=drift, K=K, broad=broad, N=N, dt=dt, T=T, batches=each))
    for rho in (0.0, 1.0, 2.404826, 5.0): add("weak", rho, 400000, one=1, drift=.005, K=.05, broad=0, T=500)
    for rho in (1.0, 5.0): add("weak spread", rho, 1000000, drift=.005, K=.05, T=500)
    add("still", 1.0, 3200, K=0); add("none", 1.0, 3200, drift=0.0, K=0)
    for r in (0.0, *PUBLISHED): add("strong", r * math.sqrt(2), 12000, one=1, K=18.0)
    for K in STRENGTHS:
        for r in (0.0, *RATIOS): add("main", r * WAVELENGTH, 100000 if K < 10 else 60000, K=K)
    for r in (.1, 10.0): add("half step", r * WAVELENGTH, 40000, cut=2); add("double waves", r * WAVELENGTH, 40000, N=128)
    for r in RATIOS: add("one size", r * math.sqrt(2) * WAVELENGTH, 20000, broad=0); add("faster", r * WAVELENGTH, 20000, drift=.05)
    return [dict(j, i=i) for i, j in enumerate(out)]


def theory(rho, one, drift, K, broad, heat=False):
    """tag: physics. The exact spread for weak waves: each wave's push is cut by J0(k rho)^2, averaged over the ions and the waves."""
    k = np.linspace(1e-4, 9, 3001) if broad else np.array([1.0]); w = k**3 * np.exp(-k * k / 2) if broad else np.ones(1)
    if one: g = j0(k * rho) ** 2
    elif not heat: g = ive(0, (k * rho) ** 2)
    else:  # ions carry heat in proportion to ((e - 1)^2 + 1/2) / 1.5, e = circling energy / temperature
        # exact: with b = (k rho)^2, the averages of J0^2, e J0^2 and e^2 J0^2 over a bell curve of speeds (the first run used a sum that was 6% low at orbit 5)
        b = (k * rho) ** 2; G, H = ive(0, b), ive(1, b); d1 = H - G; d2 = 2 * G - 2 * H - ive(1, b) / np.maximum(b, 1e-12)
        g = np.where(b < 1e-10, 1.0, ((2 * G + 4 * b * d1 + b * b * d2) - 2 * (G + b * d1) + 1.5 * G) / 1.5)
    return drift * K * math.sqrt(math.pi / 2) * float((g * w).sum() / w.sum())


class Points:
    def __init__(self, res): self.res = [r for r in res if r["kind"] == "waves"]
    def get(self, tag, rho, K=None, heat=False):
        rs = [r for r in self.res if r["tag"] == tag and abs(r["rho"] - rho) < 1e-9 and (K is None or r["K"] == K)]
        o = np.sum([r["sums"] for r in rs], 0); n = o[20]; i = 23 if heat else 21; m = o[i] / n; M = (o[10:20] if heat else o[:10]) / n; t = rs[0]["T"] / MARKS
        return dict(v=m, e=math.sqrt(max(0, o[i + 1] / n - m * m) / n), late=((M[7] - M[4]) / (3 * t), (M[9] - M[7]) / (2 * t)), dH=math.sqrt(o[25] / n), n=n, j=rs[0])


def judge(res):
    P = Points(res); pc = lambda v: f"{100 * (v - 1):+.1f}%"; row = lambda f, xs: ", ".join(f(x) for x in xs)
    th = lambda p, heat=False: theory(*(p["j"][k] for k in ("rho", "one", "drift", "K", "broad")), heat)
    zero = P.get("weak", 0.0); weak = {r: P.get("weak", r) for r in (0.0, 1.0, 5.0)}; w1 = {r: p["v"] / th(p) for r, p in weak.items()}; null = P.get("weak", 2.404826)["v"] / zero["v"]
    w2 = {(r, h): (lambda p: p["v"] / th(p, h))(P.get("weak spread", r, heat=h)) for r in (1.0, 5.0) for h in (False, True)}
    still = P.get("still", 1.0)["dH"] / .02; none = abs(P.get("none", 1.0)["v"]) / zero["v"]; s0 = P.get("strong", 0.0)["v"]; strong = {r: P.get("strong", r * math.sqrt(2))["v"] / s0 for r in PUBLISHED}
    main = {K: {r: P.get("main", r * WAVELENGTH, K, True) for r in (0.0, *RATIOS)} for K in STRENGTHS}; mid = main[1.0]
    fine = {(t, r): P.get(t, r * WAVELENGTH, heat=True)["v"] / mid[r]["v"] for t in ("half step", "double waves") for r in (.1, 10.0)}
    steady = max(abs(p["late"][1] / p["late"][0] - 1) for m in main.values() for p in m.values()); luck = max(p["e"] / p["v"] for m in main.values() for p in m.values())
    def fall(a, b): f = a["v"] / b["v"]; return f, f * math.hypot(a["e"] / a["v"], b["e"] / b["v"])
    falls = {str(K): fall(m[.1], m[10.0]) for K, m in main.items()}; one = fall(P.get("one size", .1 * math.sqrt(2) * WAVELENGTH, heat=True), P.get("one size", 10 * math.sqrt(2) * WAVELENGTH, heat=True)); fast = fall(P.get("faster", .1 * WAVELENGTH, heat=True), P.get("faster", 10 * WAVELENGTH, heat=True))
    T = [("W1", "Weak waves match exact theory", all(abs(v - 1) < .02 for v in w1.values()) and abs(null) < .01, row(lambda r: f"{pc(w1[r])} at orbit {r:g}", w1) + f", and {100 * null:.2f}% left where theory says none"),
        ("W2", "So do hot ions in mixed waves", all(abs(v - 1) < .02 for v in w2.values()), row(lambda q: f"{pc(w2[q])} {'heat' if q[1] else 'ions'} at orbit {q[0]:g}", w2)),
        ("W3", "Steady waves add no energy", still < .02, f"{100 * still:.2f}% of the wave size"),
        ("W4", "Strong waves behave as published", all(abs(strong[r] / v - 1) < .2 for r, v in PUBLISHED.items()), row(lambda r: f"{strong[r]:.2f} at orbit {r:g} (published {PUBLISHED[r]:.2f})", strong)),
        ("W5", "Finer settings give the same answer", all(abs(v - 1) < .05 for v in fine.values()), row(lambda q: f"{q[0]} {pc(fine[q])} at {q[1]:g}", fine)),
        ("W6", "The spread is steady", steady < .10, f"late rate changes by at most {100 * steady:.1f}%"),
        ("W7", "No waves, no spread", none < 1e-4, f"{none:.0e} of normal"),
        ("W8", "Luck is too small to matter", luck < .03, f"at most {100 * luck:.1f}%")]
    f = falls["1.0"][0]; verdict = "supports" if f >= 10 else "partial" if f >= 2 else "kills"
    finding = f"Going from small orbits to big ones (0.1 to 10 wavelengths) cut the heat leak {f:.3g} times, give or take {falls['1.0'][1]:.2g}. The mark was 10 to support the idea, 2 to kill it: {verdict}. Weaker waves: {falls['0.3'][0]:.3g} times. Stronger waves: {falls['3.0'][0]:.3g} times. Very strong: {falls['18.0'][0]:.3g} times. These waves were made up, so this does not show that a reactor works."
    curve = lambda m: {str(r): [p["v"] / m[0.0]["v"], p["e"] / m[0.0]["v"]] for r, p in m.items()}
    if not all(ok for _, _, ok, _ in T): finding, verdict = f"No answer yet, because not every check passed. For the record: {finding}", "no answer yet"
    return [dict(id=i, name=n, ok=bool(ok), result=t) for i, n, ok, t in T], dict(a1=verdict, finding=finding, falls=falls, one_size=one, faster=fast, curves={str(K): curve(m) for K, m in main.items()}, strong={str(k): v for k, v in strong.items()})
