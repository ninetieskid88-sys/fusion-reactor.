"""Step 5: turbulence the plasma makes itself. A small gyrokinetic solver: ions averaged round their orbits, electrons smoothed along the field.

A flat-density slab with a steady temperature slope (length LT) and a straight field, tilted a little so waves can run along it.
Units: orbit size (thermal gyroradius) across, time LT / thermal speed, potential (T / e) x (orbit / LT). In these units the slope drops out,
and what is left is the tilt (angle x LT / orbit) and the electron over ion temperature. Heat leak: orbit^2 x thermal speed / LT.
Every ion speed is on a grid, so there is no random noise. tag: physics, for orbits much smaller than LT.
"""
import math
import os
import time
import numpy as np
from scipy import fft
from scipy.optimize import newton
from scipy.special import ive, j0, wofz


def growth(k, tilt, te, start=(-.3 + .3j, -.1 + .1j, -.6 + .2j, -1 + .1j)):
    """tag: physics. Exact pitch + i x growth of the fastest wave at wavenumber k straight across the slope. None if all fade."""
    k, tilt = float(k), float(tilt); r = math.sqrt(2) * k * tilt; b = k * k; G0, G1 = ive(0, b), ive(1, b); Z = lambda z: 1j * math.sqrt(math.pi) * wofz(z); out = None
    def D(w): z = w / r; I0 = -Z(z) / r; return 1 + 1 / te - (w * G0 * I0 + k * (G0 * -(z + z * z * Z(z)) / r + (b * (G1 - G0) - .5 * G0) * I0))
    with np.errstate(all="ignore"):
        for s in start:
            try: w = complex(newton(D, s * 2 * k, maxiter=80))
            except (RuntimeError, OverflowError, ZeroDivisionError): continue
            if abs(D(w)) < 1e-8 and w.imag > 1e-6 and abs(w) < 4 * k and (out is None or w.imag > out.imag): out = w
    return out


class Slab:
    def __init__(s, tilt=.11, te=1.0, nx=64, ny=64, box=(62.8, 62.8), nv=32, nm=8, dt=.1, damp=.01, blur=.002, drive=1.0, seed=1, start=1e-3, drag=0.0, push=0.0, bands=1, late=0.0):
        s.late = late  # when the outside flow is switched on
        s.drag = drag  # a brake on the flat flows alone: they fade at exactly this rate if nothing feeds them
        s.kx = 2 * math.pi * np.fft.fftfreq(nx, box[0] / nx)[:, None]; s.ky = 2 * math.pi * np.arange(ny // 2 + 1)[None] / box[1]; s.shape = (nx, ny); s.dt, s.drive, s.te, s.tilt = dt, drive, te, tilt
        s.keep = (np.abs(s.kx) < np.abs(s.kx).max() * 2 / 3) & (s.ky < s.ky.max() * 2 / 3); k2 = s.kx ** 2 + s.ky ** 2; s.v = ((np.arange(nv) + .5) / nv * 2 - 1) * 5.0; m, wm = np.polynomial.laguerre.laggauss(nm)
        s.wv = np.exp(-s.v ** 2 / 2); s.wv /= s.wv.sum(); s.w = wm[:, None] * s.wv[None]; s.E = m[:, None] + s.v[None] ** 2 / 2 - 1.5  # w is the resting bell curve, so g below is the change over it
        s.E = s.E - (s.w * s.E).sum(); s.J = j0(np.sqrt(2 * m)[:, None, None] * np.sqrt(k2)[None]); s.G0 = (wm[:, None, None] * s.J ** 2).sum(0)
        s.den = 1 - s.G0 + (s.ky > 0) / te; s.den[0, 0] = 1; s.kpar = s.ky * tilt; s.k2 = k2; s.two = np.where(s.ky > 0, 2.0, 1.0); s.damp, s.blur = damp, blur * (k2 / k2[s.keep].max()) ** 2
        r = np.random.default_rng(seed); s.g = np.zeros((nm, nv, nx, ny // 2 + 1), complex); s.g += start * (s.keep * np.exp(-k2) * np.exp(2j * math.pi * r.random(k2.shape)))[None, None]; s.g[..., 0] = 0  # no flat flows to begin with: the swirls have to make them
        s.g = s.g.astype(np.complex64); s.t, s.nl = 0.0, True
        a = s.wv; f = np.sqrt(a[1:] * a[:-1]) / (s.v[1] - s.v[0]) ** 2; s.hop = np.zeros((nv, nv))  # gentle smoothing in speed: keeps the number of ions, leaves the bell curve alone
        for i in range(nv - 1): s.hop[i, i] -= f[i] / a[i]; s.hop[i, i + 1] += f[i] / a[i]; s.hop[i + 1, i + 1] -= f[i] / a[i + 1]; s.hop[i + 1, i] += f[i] / a[i + 1]

        s.outer = np.zeros(k2.shape); s.outer[bands, 0] = s.outer[-bands, 0] = push / math.sqrt(2); s.push = push  # a steady flat flow held from outside (rms strength), like electrodes at the edge would
        n = int(s.keep.any(0).sum())  # the finest third of the waves is always zero, so it is not carried
        for a in ("ky", "keep", "J", "G0", "den", "kpar", "k2", "two", "blur", "g", "outer"): setattr(s, a, getattr(s, a)[..., :n].copy())
        for n, q in list(vars(s).items()):
            if isinstance(q, np.ndarray) and q.dtype == np.float64: setattr(s, n, q.astype(np.float32))

    def phi(s, g): return (s.J * np.einsum("mv,mvxy->mxy", s.w, g)).sum(0) / s.den * s.keep

    def smooth(s, H): m, v = H.shape[:2]; return (s.hop @ H.view(H.real.dtype).reshape(m, v, -1)).view(H.dtype).reshape(H.shape)  # neighbouring speeds share

    def rate(s, g):
        p = s.phi(g); out = np.empty_like(g); iky, ikx, n = 1j * s.ky, 1j * s.kx, s.ky.shape[1]
        def F(a): return fft.irfft(fft.ifft(a, axis=-2, norm="forward"), s.shape[1], norm="forward")
        for m in range(len(g)):  # one orbit size at a time, so the work fits in the processor's fast memory
            Jp = s.J[m] * p; H = g[m] + Jp; o = (-1j * s.kpar * s.v[:, None, None] - s.blur) * H; o += iky * s.drive * s.E[m, :, None, None] * Jp
            if s.damp: o += s.damp * s.smooth(H[None])[0]
            if s.nl:
                a, b = F(ikx * (Jp + s.J[m] * s.outer) if s.t >= s.late else ikx * Jp), F(iky * Jp)
                for v in range(0, len(H), 4):
                    q = g[m, v:v + 4]; w = a * F(iky * q); w -= b * F(ikx * q); o[v:v + 4] -= fft.fft(fft.rfft(w, norm="forward")[..., :n], axis=-2, norm="forward", overwrite_x=True) * s.keep
            out[m] = o
        if s.drag: out[..., 0] -= s.drag * g[..., 0]
        return out

    def step(s):
        """Fourth-order Runge-Kutta, adding up as it goes to use less memory."""
        g, h = s.g, s.dt; a = s.rate(g); new = g + h / 6 * a
        a *= h / 2; a += g; a = s.rate(a); new += h / 3 * a
        a *= h / 2; a += g; a = s.rate(a); new += h / 3 * a
        a *= h; a += g; new += h / 6 * s.rate(a); s.g = new; s.t += h

    def heat(s): p = s.phi(s.g); return float((s.two * np.real(np.conj(1j * s.ky * s.J * p) * np.einsum("mv,mv,mvxy->mxy", s.w, s.E, s.g))).sum())

    def work(s):
        """Heat per time that the outside flow puts into the swirls by shoving them about."""
        F = lambda a: fft.irfft(fft.ifft(a, axis=-2, norm="forward"), s.shape[1], norm="forward"); G = np.einsum("mv,mvxy->mxy", s.w, s.g); n = s.ky.shape[1]
        N = -fft.fft(fft.rfft(F(1j * s.kx * s.J * s.outer) * F(1j * s.ky * G), norm="forward")[..., :n], axis=-2, norm="forward") * s.keep; return float((s.two * np.real(np.conj(s.phi(s.g)) * (s.J * N).sum(0))).sum())

    def size(s):
        """Average wavenumber along the swirls' drift (weighted by how strong each is), and the share of the potential in flat sheared flows."""
        P = s.two * np.abs(s.phi(s.g)) ** 2; q = P * (s.ky > 0); return float((q * s.ky).sum() / q.sum()), float(P[:, 0].sum() / P.sum())

    def store(s, flat=False):
        """What the swirls themselves can never create or destroy: only the slope feeds it, and only friction eats it."""
        p = s.phi(s.g); return float(.5 * (s.two * s.keep * (np.einsum("mv,mvxy->xy", s.w, np.abs(s.g) ** 2) + s.den * np.abs(p) ** 2 * (s.k2 > 0)))[:, :1 if flat else None].sum())

    def loss(s):
        H = s.g + (s.J * s.phi(s.g))[:, None]; C = s.damp * s.smooth(H) - s.blur * H; return float(-(s.two * np.einsum("mv,mvxy->xy", s.w, np.real(np.conj(H) * C))).sum()) + s.drag * 2 * s.store(flat=True) - (s.work() if s.push and s.t >= s.late else 0)


TILTS, GROWING = (.08, .11, .15), ((.3, .11), (.5, .11), (.7, .11), (.5, .15))  # main tilts, and the (wavenumber, tilt) pairs whose growth is checked
LAST = time.time() + 60 * float(os.environ.get("TRIAL_MINUTES", "1e9"))
MAIN, LONG = dict(nm=6, nv=24, nx=192, ny=192, box=(94.2, 94.2), dt=.04, blur=.1), 1000.0
FALLS2, FALLS10 = .114, .826  # orbit / wavelength at which our own A1 result (strength 1) has the leak down 2 times and 10 times


def jobs(size):
    q = size == "quick"; out = []
    def add(tag, tilt=.11, T=LONG, seed=1, **kw): out.append(dict(kind="swirls", tag=tag, tilt=tilt, T=10.0 if q else T, seed=seed, kw={**MAIN, "start": .05, **kw, **(dict(nx=24, ny=24, box=(62.8, 62.8)) if q else {})}))
    for k, tilt in GROWING: out.append(dict(kind="swirls", tag="growth", tilt=tilt, k=k, T=60.0 if q else 250.0, seed=1, kw={}))
    for t in TILTS: add("main", t)
    add("again", seed=2); add("again", seed=3); add("no slope", T=200.0, drive=0.0); add("short machine", tilt=1.0, T=200.0)
    wide = dict(nx=256, ny=256); add("half step", T=600.0, dt=.02); add("finer speeds", T=600.0, nm=10, nv=40); add("finer grid", T=800.0, **wide); add("bigger box", T=800.0, box=(125.6, 125.6), **wide)
    add("less friction", damp=.005, blur=.05); add("more friction", damp=.03, blur=.2); add("long machine", tilt=.05)
    for t in (.08, .11): add("strong start", t, T=600.0, start=.4, dt=.0125, nx=128, ny=128, box=(62.8, 62.8))  # reported, not marked
    return [dict(j, i=i, ions=0) for i, j in enumerate(out)]


def trials(size):
    """Look-only runs, used to choose settings before marks are locked. They are never marked and never count as a result. Fifth round: how strong must a flow held from outside be to stop swirls growing from faint ones?"""
    todo = [(.11, n, A, 128) for n in (1, 2) for A in (1, 2, 4, 8)] + [(.11, 3, 1, 128), (.11, 3, 2, 128), (.08, 1, 2, 128), (.08, 1, 4, 128), (.08, 1, 8, 128), (.08, 2, 2, 128), (.08, 2, 4, 128), (.11, 1, 4, 192)]
    return [dict(kind="swirls", tag=f"push {A} bands {n} grid {g}", tilt=t, T=10.0 if size == "quick" else 800.0, seed=10, trial=True, kw=dict(nm=6, nv=24, nx=24 if size == "quick" else g, ny=24 if size == "quick" else g, dt=.04, blur=.1, start=.05, push=float(A), bands=n), i=i, ions=0) for i, (t, n, A, g) in enumerate(todo)]


def do(j, seed, load=None, keep=None, wait=None):
    """load() gives back a half-done run or None, keep(state) saves one, wait() can hold the run up between steps. The PC runner uses them; none changes the answer."""
    if j["tag"] == "growth":
        s = Slab(tilt=j["tilt"], nx=4, ny=8, box=(2 * math.pi / j["k"],) * 2, nv=48, nm=12, damp=0, blur=0, dt=.1); s.nl = False; s.keep = s.keep & (s.kx == 0) & (s.ky > 0); s.g = s.g * s.keep; a = []
        for _ in range(round(j["T"] / s.dt)): s.step(); a.append(complex(s.phi(s.g)[0, 1]))
        n = len(a) // 5; w = np.log(np.array(a[-n:]) / np.array(a[-n - 1:-1])) / s.dt; return dict(growth=float(w.real.mean()), pitch=float(-w.imag.mean()))
    s = Slab(tilt=j["tilt"], seed=seed * 100 + j["seed"], **j["kw"]); W0, books, into, q0, l0, rows = s.store(), 0.0, 0.0, s.heat(), s.loss(), []; every = round(5 / s.dt)
    old = load() if load else None; first = 1
    if old: s.g, s.t, books, into, q0, l0, W0, rows, first = old["g"], *(float(x) for x in old["sums"]), [list(map(float, x)) for x in old["rows"]], int(old["n"]) + 1
    for n in range(first, round(j["T"] / s.dt) + 1):
        if wait: wait()
        if j.get("trial") and rows and time.time() > LAST: break  # a look-only run out of time hands over what it has. A marked run never does this
        s.step(); q, l = s.heat(), s.loss(); books += (s.drive * (q0 + q) - (l0 + l)) / 2 * s.dt; into += (abs(q0) + abs(q)) / 2 * s.dt; q0, l0 = q, l
        if n % every == 0: k, flat = s.size(); rows.append([s.t, q, k, flat, float(np.sqrt((s.two * np.abs(s.phi(s.g)) ** 2 * (s.ky > 0)).sum()))])
        if keep and n % every == 0: keep(dict(g=s.g, sums=[s.t, books, into, q0, l0, W0], rows=rows, n=n))
    assert j.get("trial") or np.isfinite(rows[-1]).all(); return dict(rows=rows, books=abs(s.store() - W0 - books) / into)


def settled(r):
    """Averages over the second half: heat leak, wavenumber of the swirls, share in flat flows, and how much the last quarter differs from the one before."""
    a = np.array(r["rows"]); n = len(a); h = a[n // 2:]; x, y = a[n // 2:3 * n // 4, 1].mean(), a[3 * n // 4:, 1].mean()
    return dict(leak=float(h[:, 1].mean()), k=float(h[:, 2].mean()), flat=float(h[:, 3].mean()), drift=float(abs(y - x) / h[:, 1].mean()))


def judge(res):
    grow = {(r["k"], r["tilt"]): (r["growth"] / growth(r["k"], r["tilt"], 1.0).imag, r["pitch"] / abs(growth(r["k"], r["tilt"], 1.0).real)) for r in res if r["tag"] == "growth"}; runs = [r for r in res if r["tag"] != "growth"]
    R = {(r["tag"], r["tilt"], r["seed"]): r for r in runs}; main = {t: settled(R["main", t, 1]) for t in TILTS}; mid = [settled(R["main", .11, 1]), settled(R["again", .11, 2]), settled(R["again", .11, 3])]
    leak, k = (float(np.mean([m[q] for m in mid])) for q in ("leak", "k")); luck = float(np.std([m["leak"] for m in mid], ddof=1) / math.sqrt(3) / leak); books = max(r["books"] for r in runs)
    fade = {n: R[n, t, 1]["rows"][-1][4] / R[n, t, 1]["rows"][0][4] for n, t in (("no slope", .11), ("short machine", 1.0))}
    fine = {n: (s := settled(R[n, .11, 1]), s["leak"] / leak, s["k"] / k)[1:] for n in ("half step", "finer speeds", "finer grid", "bigger box", "less friction", "more friction")}; long = settled(R["long machine", .05, 1]); calm = {str(t): settled(R["strong start", t, 1]) for t in (.08, .11)}
    r = {t: m["k"] / (2 * math.pi) for t, m in main.items()}; sizes = [*r.values(), *(m["k"] / (2 * math.pi) for m in mid), *(b * k / (2 * math.pi) for _, b in fine.values())]; small, big = min(sizes), max(sizes); verdict = "supports" if small > FALLS10 else "kills" if big < FALLS2 else "partial"; pc = lambda v: f"{100 * (v - 1):+.1f}%"
    T = [("S1", "Swirls start growing at the exact rate", all(abs(q - 1) < .01 for g in grow.values() for q in g), ", ".join(f"{pc(a)} at {q[0]:g}" for q, (a, _) in grow.items())),
        ("S2", "The books balance", books < 1e-3, f"at worst {100 * books:.3f}% of the heat unaccounted for"),
        ("S3", "No temperature slope, no swirls", fade["no slope"] < .3, f"faded to {fade['no slope']:.2f} of the start"),
        ("S4", "A short enough machine has none either", fade["short machine"] < .3, f"faded to {fade['short machine']:.2f}, where theory says none can grow"),
        ("S5", "The turbulence has settled", all(m["drift"] < .25 for m in main.values()), ", ".join(f"{100 * m['drift']:.0f}%" for m in main.values()) + " change late on"),
        ("S6", "Finer settings give the same answer", all(abs(a - 1) < .25 and abs(b - 1) < .10 for n, (a, b) in fine.items() if "friction" not in n), ", ".join(f"{n}: leak {pc(a)}, wavenumber {pc(b)}" for n, (a, b) in fine.items() if "friction" not in n)),
        ("S7", "Luck is too small to matter", luck < .10, f"{100 * luck:.1f}% on the leak"),
        ("S8", "Friction does not decide how big the swirls are", all(abs(b - 1) < .20 for n, (_, b) in fine.items() if "friction" in n), ", ".join(f"{n}: wavenumber {pc(b)}, leak {pc(a)}" for n, (a, b) in fine.items() if "friction" in n))]
    if not all(ok for _, _, ok, _ in T): verdict = "no answer yet"
    x = leak / max(m["leak"] for m in calm.values()); how = f"held the swirls down and cut the leak {x:.0f} times or more" if x > 3 else "did not hold the swirls down for good"
    finding = f"Left to itself, this plasma makes swirls that repeat every {1 / big:.0f} to {1 / small:.0f} orbit sizes. By our own earlier result, big orbits only cut the leak 10 times when that number is below {1 / FALLS10:.1f}, and not even 2 times when it is above {1 / FALLS2:.0f}. The verdict on self-made swirls is: {verdict}. The heat leak depends on friction, so no single number is claimed for it. Started from strong swirls instead, the plasma made flat flows that {how}. This is a simple straight slab without electrons of its own, not a reactor."
    if verdict == "no answer yet": finding = "No answer yet, because not every check passed. For the record: " + finding
    return [dict(id=i, name=n, ok=bool(ok), result=x) for i, n, ok, x in T], dict(verdict=verdict, orbit_over_wavelength={str(t): v for t, v in r.items()}, leak=leak, k=k, main={str(t): m for t, m in main.items()}, long=long, calm=calm, fine=fine, luck=luck, books=books, fade=fade, growth={f"{a:g} {b:g}": v for (a, b), v in grow.items()}, finding=finding)


SHEAR, WEAK, CUT = .2, .05, 3.0  # rms shear of the outside flow (wavenumber^2 x strength), strong and weak; how many times the leak must fall


def push_jobs(size):
    q = size == "quick"; out = []
    def add(tag, tilt=.11, T=800.0, seed=1, shear=SHEAR, bands=3, box=94.2, **kw):
        k = 2 * math.pi * bands / box; out.append(dict(kind="swirls", tag=tag, tilt=tilt, T=10.0 if q else T, seed=seed, i=len(out), ions=0, kw={**MAIN, "box": (box, box), "start": .05, "push": shear / k ** 2, "bands": bands, **kw, **(dict(nx=24, ny=24, box=(62.8, 62.8)) if q else {})}))
    for t in TILTS: add("no push", t, shear=0.0)
    add("weak push", shear=WEAK); add("push"); add("push again", seed=2); add("push again", seed=3); add("wide bands", bands=2); add("narrow bands", bands=4); add("push", .08); add("push", .15); add("push with drag", drag=.01)
    add("half step", T=500.0, dt=.02); add("finer speeds", T=500.0, nm=10, nv=40); add("finer grid", T=600.0, nx=256, ny=256); add("bigger box", T=600.0, nx=256, ny=256, bands=4, box=125.6)
    add("switched on late", T=1000.0, late=400.0, bands=2, box=62.8, nx=128, ny=128)  # reported, not marked
    return out


def push_judge(res):
    R = {(r["tag"], r["tilt"], r["seed"]): r for r in res}; S = {k: settled(r) for k, r in R.items()}; base = {t: S["no push", t, 1] for t in TILTS}; cut = {k: base[k[1]]["leak"] / max(v["leak"], 1e-9) for k, v in S.items()}; books = max(r["books"] for r in res)
    weak = S["weak push", .11, 1]["leak"] / base[.11]["leak"]; group = lambda *tags: {f"{t}, tilt {k[1]:g}, start {k[2]}": c for k, c in cut.items() for t in tags if k[0] == t}; say = lambda d: ", ".join(f"{n.split(', tilt 0.11, start 1')[0]}: {c:.1f} times" for n, c in d.items())
    fine, luck, width, tilts, drag = group("half step", "finer speeds", "finer grid", "bigger box"), {k: v for k, v in group("push", "push again").items() if "0.11" in k}, group("wide bands", "narrow bands"), {k: v for k, v in group("push").items() if "0.11" not in k}, group("push with drag"); good = lambda d: all(c >= CUT for c in d.values())
    T = [("P1", "The books balance", books < 1e-3, f"at worst {100 * books:.3f}% of the heat unaccounted for"), ("P2", "The swirls without a push have settled", all(b["drift"] < .25 for b in base.values()), ", ".join(f"{100 * b['drift']:.0f}%" for b in base.values()) + " change late on"),
        ("P3", "Control: a weak push does next to nothing", abs(weak - 1) < .25, f"leak {100 * (weak - 1):+.0f}%"), ("P4", "A strong push stops the swirls, three starts out of three", good(luck), say(luck)), ("P5", "Finer settings agree", good(fine), say(fine)),
        ("P6", "It is the shear that counts, not the width of the bands", good(width), say(width)), ("P7", "It works at other tilts", good(tilts), say(tilts)), ("P8", "It works with drag on the flows", good(drag), say(drag))]
    ok = {i: bool(o) for i, _, o, _ in T}; verdict = "no answer yet" if not (ok["P1"] and ok["P2"] and ok["P3"]) else "supports" if all(ok.values()) else "ruled out" if not any(c >= CUT for c in luck.values()) else "partial"
    a = np.array(R["switched on late", .11, 1]["rows"]); late = float(a[(a[:, 0] > 200) & (a[:, 0] <= 400), 1].mean() / max(a[a[:, 0] > 700, 1].mean(), 1e-9)) if a[-1, 0] > 700 else None; low = min(c for d in (luck, fine, width, tilts, drag) for c in d.values())
    finding = f"Can a flow pushed from outside stop the swirls? The verdict is: {verdict}. The strong push cut the heat leak {low:.1f} times at least across every run, and the weak one changed it {100 * (weak - 1):+.0f}%." + (f" Switched on after the swirls had grown, it cut the leak {late:.1f} times." if late else "") + " This is a simple straight slab. It does not show that a machine could make such a flow, or that the flow is safe."
    return [dict(id=i, name=n, ok=bool(o), result=x) for i, n, o, x in T], dict(verdict=verdict, cut={f"{a}, tilt {b:g}, start {c}": v for (a, b, c), v in cut.items()}, leaks={f"{a}, tilt {b:g}, start {c}": v for (a, b, c), v in S.items()}, weak=weak, late=late, books=books, finding=finding)
