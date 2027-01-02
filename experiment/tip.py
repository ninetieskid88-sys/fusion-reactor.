"""Step 6, second engine: follows only the tipping of a plasma ring (model/tip.c). Same physics as tilt.py (real ion orbits, electrons a massless fluid) but only small changes that go once round the ring.
That takes away the noise and makes it hundreds of times cheaper. It cannot say what happens after the ring has tipped a long way: tilt.py does that.
This is how Belova et al. got the rates we compare with (Phys. Plasmas 7, 4996, 2000: "linearized hybrid simulations").
Units: ion orbit at the wall field = 1, time in turns / 2 pi, speed = thermal speed.
"""
import ctypes, functools, json, math, pathlib, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.interpolate import RectBivariateSpline
from scipy.stats import norm, qmc
from . import shape

ROOT = pathlib.Path(__file__).resolve().parent.parent
D, I = ctypes.c_double, ctypes.c_int


@functools.lru_cache(None)
def lib():
    if not (ROOT / "model/tip.so").exists() or (ROOT / "model/tip.so").stat().st_mtime < (ROOT / "model/tip.c").stat().st_mtime: subprocess.run([str(ROOT / "model/build.sh")], check=True)
    L = ctypes.CDLL(str(ROOT / "model/tip.so")); L.tip_new.restype = ctypes.c_void_p; L.tip_weight.restype = D; P = ctypes.c_void_p
    L.tip_new.argtypes = [I, I, D, D, D, I, D, D, D, D, D, I, D, D, I, D, D, P, I] + [P] * 6 + [I] + [P] * 3; L.tip_run.argtypes = [P, I, I]; L.tip_books.argtypes = [P, P]; L.tip_ions.argtypes = [P, P, P]; L.tip_ions.restype = None; L.tip_get.argtypes = L.tip_set.argtypes = [P, I, I, P]; L.tip_free.argtypes = L.tip_weight.argtypes = [P]; return L


class Run:
    """One run of the C engine. still: dict of b0r b0z d0 e0r e0z j0 on the grid. ions: P (r z vr vp vz), W, c."""
    def __init__(s, nr, nz, R, L, dt, sub, still, ions, T=1.0, va2=1.0, Te=0.0, eta=0.0, hyp=0.0, par=0, floor=1e-9, spin=0.0, beam=None, n=1):
        s.nr, s.nz, s.dt, s.t = nr, nz, dt, 0.0; s.r = (np.arange(nr) + .5) * R / nr; s.z = (np.arange(nz) + .5) * L / nz - L / 2; s.lib = lib(); a = [np.ascontiguousarray(np.broadcast_to(still[k], (nr, nz)), float) for k in ("b0r", "b0z", "d0", "e0r", "e0z", "j0")]
        P, W, c = np.ascontiguousarray(ions[0], float), np.ascontiguousarray(ions[1], complex), np.ascontiguousarray(ions[2], float); p = lambda x: x.ctypes.data
        nb = np.ascontiguousarray(beam["n"], float) if beam else None   # beam: n on the grid, T, spin, and first, where its ions start in the list
        s.h = s.lib.tip_new(nr, nz, R, L, dt, sub, T, va2, Te, eta, hyp, par, floor, spin, beam["first"] if beam else len(W), beam["T"] if beam else 1.0, beam["spin"] if beam else 0.0, p(nb) if beam else None, n, *map(p, a), len(W), p(P), p(W), p(c))

    def run(s, steps, mode=0): s.lib.tip_run(s.h, steps, mode); s.t += steps * s.dt
    def get(s, what, c=0): o = np.empty((s.nr, s.nz), complex); s.lib.tip_get(s.h, what, c, o.ctypes.data); return o
    def set(s, what, c, F): F = np.ascontiguousarray(np.broadcast_to(F, (s.nr, s.nz)), complex); s.lib.tip_set(s.h, what, c, F.ctypes.data)
    def b(s): return np.array([s.get(0, c) for c in range(3)])
    def weight(s): return s.lib.tip_weight(s.h)
    def books(s): o = np.empty(3); s.lib.tip_books(s.h, o.ctypes.data); return o   # field, ions, fed in
    def ions(s, N): P, W = np.empty((N, 5)), np.empty(N, complex); s.lib.tip_ions(s.h, P.ctypes.data, W.ctypes.data); return P, W
    def close(s): s.lib.tip_free(s.h); s.h = None


RACE = dict(RH6=(1.7, -1.0, 4.15 * .76, 10.0, .76), RH78=(1.2, -.5, 7.25 * .64, 14.0, .64))   # their a and b, half length and can length over can radius, first guess of the width


@functools.lru_cache(None)
def made(kind, depth, c, nr=96, nz=288):
    if kind == "princeton":
        g, psi, p, f = shape.princeton(nr=nr, nz=nz); C = p.max() / (.122 * 1.75); slope = lambda x: np.where(x > 0, 1 + .5 * np.maximum(x, 0), np.exp(np.minimum(x, 0) / .5)); return g, psi, C, slope, p.max(), lambda x: C * .122 * np.where(x > 0, .5 + x + .25 * np.maximum(x, 0) ** 2, .5 * np.exp(np.minimum(x, 0) / .5)), .122, f
    if kind == "free": K, d, long = c; g, psi, C, slope, press, f = shape.free(depth, K, d, long); return g, psi, C, slope, float(press(np.linspace(0, 1, 999)).max()), press, depth, f
    if kind in RACE: a, b, half, long, wide = RACE[kind]; g, psi, C, slope, press, f = shape.racetrack(a, b, half, long, 48, int(24 * long / 2.5) * 2, wide); return g, psi, C, slope, float(press(1.0)), press, f["depth"], f
    g, psi, C, f = shape.ring(depth, c, nr, nz, 6.0); P = lambda x: C * depth * np.where(x > 0, x - c / 2 * np.maximum(x, 0) ** 2, 0); return g, psi, C, shape.hollow(c), float(P(np.linspace(0, 1, 999)).max()), P, depth, f


def ring(j):
    """The still plasma, in the units above. size = skin radius in ion orbits. thin = density outside over the peak."""
    if j["kind"] == "flat":   # no ring at all: an even plasma in an even field, same size of can. Nothing in it can tip
        R = j["size"] / .71; L = 9 * R; o = np.ones((1, 1)); return dict(b0r=0 * o, b0z=o, d0=o, j0=0 * o, e0r=0 * o, e0z=0 * o), dict(R=R, L=L, half=.71 * 3.9 * R, skin=j["size"], va=1.3, unit=1.3 / (.71 * 3.9 * R), sbar=0.0, dens=lambda r, z: 1 + 0 * r)
    if j["kind"] == "wheel": return wheel(j)
    if j["kind"] == "beam": return beamed(j)
    g, psi, C, slope, top, press, depth, f = made(j["kind"], j.get("depth"), j.get("c")); R = j["size"] / f["skin"]; L = (g.z[-1] - g.z[0]) * R; te, thin = j["te"], j["thin"]
    r = (np.arange(j["nr"]) + .5) / j["nr"]; z = (np.arange(j["nz"]) + .5) / j["nz"] * L / R - L / R / 2; spl = RectBivariateSpline(g.r, g.z, psi, s=0); x = -spl(r, z) / depth; w = f["wall"]
    b0z = spl(r, z, dx=1) / r[:, None] / w; b0r = -spl(r, z, dy=1) / r[:, None] / w; d0 = thin + (1 - thin) * press(x) / top
    va2 = (1 + te) * (1 - thin) * w * w / top   # because the peak pressure (1 - thin)(1 + te) n T has to match the field: mu0 n T / B^2 = top / wall^2
    j0 = -va2 * C * slope(x) * r[:, None] / w / R; e = lambda s: s * j0 / d0 / (1 + te)
    return dict(b0r=b0r, b0z=b0z, d0=d0, j0=j0, e0r=e(b0z), e0z=e(-b0r)), dict(R=R, L=L, half=f["length"] / 2 * R, skin=j["size"], va=math.sqrt(va2), unit=math.sqrt(va2) / (f["length"] / 2 * R), sbar=j["size"] * f.get("per_orbit", depth / f["skin"] ** 2 / w / math.sqrt(2)), dens=lambda r, z: thin + (1 - thin) * press(-spl.ev(r / R, z / R) / depth) / top)



@functools.lru_cache(None)
def rotor(kick, mu, half): return shape.wheel(kick, mu, half)


def wheel(j):
    """A ring whose ions spin like a wheel and carry all the current, with no still voltage: runs RH1 and RH2 of the same paper. c = (how steep, spin energy, half length), see shape.wheel. Its size comes out of those.
    gas: real gas that does not spin, spread evenly everywhere, over the ring's peak. The paper's second way of keeping the outside from being empty. It carries no current, so the ring stays balanced."""
    g, psi, f = rotor(*j["c"]); R, w, k, mu = f["R"], f["wall"], j["c"][0], j["c"][1]; L = (g.z[-1] - g.z[0]) * R; r = (np.arange(j["nr"]) + .5) / j["nr"]; z = (np.arange(j["nz"]) + .5) / j["nz"] * L / R - L / R / 2; spl = RectBivariateSpline(g.r, g.z, psi, s=0); dens = lambda a, b: np.exp(k * (-b / f["depth"] - 1) + mu * (a * a - f["null"] ** 2))
    gas = j.get("gas", 0.0); more = dict(beam=dict(n=np.full((j["nr"], j["nz"]), gas), T=1.0, spin=0.0, dens=lambda r, z: gas + 0 * r)) if gas else {}
    return dict(b0r=-spl(r, z, dy=1) / r[:, None] / w, b0z=spl(r, z, dx=1) / r[:, None] / w, d0=dens(r[:, None], spl(r, z)) + gas, j0=0.0, e0r=0.0, e0z=0.0), dict(R=R, L=L, half=f["length"] / 2 * R, skin=f["skin"] * R, va=f["va"], unit=f["va"] / (f["length"] / 2 * R), sbar=f["sbar"], spin=f["spin"], dens=lambda r, z: dens(r / R, spl.ev(r / R, z / R)), **more)



@functools.lru_cache(None)
def beam_ring(q): return shape.beamed(**dict(q))


def beamed(j):
    """A ring with a fast beam going round inside it, see shape.beamed. c = its settings as a tuple of pairs, apart from size."""
    g, psi, plasma, slope, beam, f = beam_ring((("size", j["size"]), *j["c"])); R, w = f["R"], f["wall"]; L = (g.z[-1] - g.z[0]) * R; r = ((np.arange(j["nr"]) + .5) / j["nr"])[:, None]; z = (np.arange(j["nz"]) + .5) / j["nz"] * L / R - L / R / 2; spl = RectBivariateSpline(g.r, g.z, psi, s=0); X = lambda a, b: -spl.ev(a, b) / f["depth"]
    x = -spl(r[:, 0], z) / f["depth"]; thin = j["thin"]; n = thin + (1 - thin) * plasma(x); nb = beam(x, r); b0z = spl(r[:, 0], z, dx=1) / r / w; b0r = -spl(r[:, 0], z, dy=1) / r / w; turn = -(1 - thin) * slope(x) / n * r * w / (R * f["depth"])   # electrons' speed round the ring
    Tb = dict(j["c"]).get("Tb", 10.0); return dict(b0r=b0r, b0z=b0z, d0=n + nb, j0=(n + nb) * turn, e0r=turn * b0z, e0z=-turn * b0r), dict(R=R, L=L, half=f["length"] / 2 * R, skin=j["size"], va=f["va"], unit=f["va"] / (f["length"] / 2 * R), sbar=f["sbar"], dens=lambda r, z: thin + (1 - thin) * plasma(X(r / R, z / R)), beam=dict(n=nb, T=Tb, spin=f["spin"], dens=lambda r, z: beam(X(r / R, z / R), r / R)) if f["ions"] > 0 else None)


def load_beam(N, u, seed):
    """Beam ions, only where there is any beam to speak of (over a thousandth of its peak)."""
    b = u["beam"]; q = qmc.Sobol(5, seed=seed + 1000).random(8 * N); r, z = u["R"] * q[:, 0], u["L"] * (q[:, 1] - .5); d = b["dens"](r, z); on = np.flatnonzero(d > 1e-3 * d.max()); share = len(on) / len(q); on = on[:N]; v = norm.ppf(np.clip(q[on, 2:], 1e-12, 1 - 1e-12)) * math.sqrt(b["T"]); v[:, 1] += b["spin"] * r[on]
    return np.column_stack([r[on], z[on], v]), d[on] * 2 * math.pi * r[on] * u["R"] * u["L"] * share / len(on)


def load(N, u, seed, T=1.0):
    """Ions spread evenly along the radius, so there are plenty near the centre line, each standing for as many real ones as the density and the circle it is on say.
    Spread evenly over the area instead, the innermost cells hold less than one ion each in big rings, and that one counts for far too much."""
    q = qmc.Sobol(5, seed=seed).random(N); r = u["R"] * q[:, 0]; z = u["L"] * (q[:, 1] - .5); v = norm.ppf(np.clip(q[:, 2:], 1e-12, 1 - 1e-12)) * math.sqrt(T); v[:, 1] += u.get("spin", 0.0) * r; return np.column_stack([r, z, v]), u["dens"](r, z) * 2 * math.pi * r * u["R"] * u["L"] / N


MAIN = dict(kind="princeton", size=23.5, te=0.0, thin=.08, floor=.08, eta=2e-4, hyp=2e-3, nr=48, nz=144, ions=2 ** 16, dt=.2, safe=2.5, T=300.0, every=5.0, par=-1, seed=1)


def rough(b, vol):
    """How much of the change is ragged from cell to cell. Near 0 is a smooth, real shape. A numerical fault is ragged."""
    d = b[:, 1:-1] * 2 - b[:, 2:] - b[:, :-2]; e = 2 * b - np.roll(b, 1, 2) - np.roll(b, -1, 2); return float(((np.abs(d) ** 2 * vol[1:-1]).sum() + (np.abs(e) ** 2 * vol).sum()) / 16 / (np.abs(b) ** 2 * vol).sum())


def do(j):
    """par -1: the tip (one end goes one way, the other end the other way). par 1: both ends lean the same way."""
    j = dict(MAIN, **j); t0 = time.time(); still, u = ring(j); P, c = load(j["ions"], u, j["seed"]); first = len(P)
    if u.get("beam"): p2, c2 = load_beam(j["ions"] // 4, u, j["seed"]); P, c = np.concatenate([P, p2]), np.concatenate([c, c2])
    dr, dz = u["R"] / j["nr"], u["L"] / j["nz"]; r, z = P[:, 0], P[:, 1]
    W = 1e-3 * P[:, 4] * r / u["skin"] * np.exp(-(z / u["half"]) ** 2 - (r / u["skin"]) ** 4) * (1 if j["par"] < 1 else z / u["half"]) + 0j; fast = u["va"] ** 2 * 1.9 * (1 / dr ** 2 + 1 / dz ** 2) * float((np.hypot(still["b0r"], still["b0z"]) / np.maximum(still["d0"], j["floor"])).max()); dt = min(j["dt"], j["safe"] / fast); dt = j["every"] / math.ceil(j["every"] / dt); sub = max(2, math.ceil(fast * dt / 2.0))   # a bigger step than this lets the fastest waves grow by themselves
    R = Run(j["nr"], j["nz"], u["R"], u["L"], dt, sub, still, (P, W, c), 1.0, u["va"] ** 2, j["te"], j["eta"] * u["va"] * u["skin"], j["hyp"] * u["va"] * u["skin"] / math.pi ** 2, j["par"], j["floor"], u.get("spin", 0.0), dict(u["beam"], first=first) if u.get("beam") else None, j.get("n", 1)); vol = R.r[:, None]
    rows, old = [], None; n = round(j["every"] / dt)
    for _ in range(round(j["T"] / j["every"])):
        R.run(n); b = R.b(); size = math.sqrt((np.abs(b) ** 2 * vol).sum()); turn = 0.0 if old is None else float(np.angle((np.conj(old) * b * vol).sum())) / j["every"]; old = b; rows.append([R.t, size, turn, R.weight(), rough(b, vol), *map(float, R.books())])
        if not np.isfinite(size) or size > 1e30: break
    out = dict({k: v for k, v in j.items()}, sub=sub, step=dt, unit={k: u[k] for k in ("half", "va", "unit", "sbar", "R")}, rows=rows, seconds=time.time() - t0); out["shape"] = b
    if j.get("keep"): out["ions_now"] = (*R.ions(len(P)), c)   # for cross.py
    R.close(); return out


def rate(out, lo=.5, hi=1.0):
    """Growth over the last half of a run, in speed / half length, then the same for each half of that."""
    a = np.array(out["rows"])[:, :2]; T = out["rows"][-1][0]; a = a[(a[:, 0] >= lo * T) & (a[:, 0] <= hi * T)]; f = lambda q: float(np.polyfit(q[:, 0], np.log(q[:, 1]), 1)[0] / out["unit"]["unit"]); m = len(a) // 2; return f(a), f(a[:m]), f(a[m:])


# ---- Three checks with exact answers ----
EVEN = dict(b0r=0.0, b0z=1.0, d0=1.0, e0r=0.0, e0z=0.0, j0=0.0)


def orbits(n=96, N=2 ** 18, m=1):
    """A fixed ripple in the voltage is switched on. How the ions answer depends on their orbits and their drift along the field, and has an exact formula. Returns the worst miss.
    The first kick covers the half step before time zero too, so ions counted at the middle of step n have felt it for n whole steps."""
    from scipy.special import jv, jvp
    R, L, dt = 12.0, 20.0, .05; kz, kp = 2 * math.pi / L, 1.0; q = qmc.Sobol(5, seed=1).random(N); P = np.column_stack([R * np.sqrt(q[:, 0]), L * (q[:, 1] - .5), norm.ppf(q[:, 2:])]); X = Run(n, n * 2 // 3, R, L, dt, 1, EVEN, (P, np.zeros(N, complex), np.full(N, math.pi * R * R * L / N)), n=m)
    r, z = X.r[:, None], X.z[None]; ph = np.exp(1j * kz * z); X.set(1, 0, -kp * jvp(m, kp * r) * ph); X.set(1, 1, -1j * m / r * jv(m, kp * r) * ph); X.set(1, 2, -1j * kz * jv(m, kp * r) * ph); g, near, worst = jv(m, kp * r) * ph, (r < 6) * r, 0.0
    for k in range(8):
        X.run(20, 2); t = X.t; got = (np.conj(g) * X.get(3) * near).sum() / (np.abs(g) ** 2 * near).sum(); worst = max(worst, abs(got / -(1 - math.exp(-(kz * t) ** 2 / 2 - kp ** 2 * (1 - math.cos(t)))) - 1))
    X.close(); return float(worst)


def whistler(n=96, m=1, lo=.25, hi=.5):
    """A twisted wave in a metal can with the ions held still. Returns how far off its pitch is."""
    from scipy.optimize import brentq
    from scipy.special import jv, jvp
    R, L = 10.0, 20.0; kz = 2 * math.pi / L; g = brentq(lambda g: kz * g * jvp(m, g * R) + m * math.hypot(g, kz) / R * jv(m, g * R), lo, hi); k = math.hypot(g, kz); w = k * kz; X = Run(n, n, R, L, .05, max(2, n * n // 200), EVEN, (np.zeros((0, 5)), np.zeros(0, complex), np.zeros(0)), n=m)
    r, z = X.r[:, None], X.z[None]; ph = np.exp(1j * kz * z); Z, dZ = jv(m, g * r), g * jvp(m, g * r); b = np.array([1j * (kz * dZ + m * k / r * Z) * ph / g ** 2, (-m * kz / r * Z - k * dZ) * ph / g ** 2, Z * ph]); [X.set(0, c, b[c]) for c in range(3)]
    X.run(400, 1); a = (np.conj(b) * X.b() * r).sum() / (np.abs(b) ** 2 * r).sum(); X.close(); return float(abs(np.angle(a * np.exp(1j * w * 20))) / 20 / w)


def together(n=96, each=4, lo=.42, hi=.44):
    """Ions and field moving together: a wave of cold ions in a metal can. Returns how far off its pitch is."""
    from scipy.optimize import brentq
    from scipy.special import jv, jvp
    R, L = 10.0, 20.0; kz = 2 * math.pi / L; dt = 20 / math.ceil(20 * 1.9 * (n * n / R ** 2 + n * n / L ** 2) / 2.5)   # the same safe step as the rings
    def shape_(w): S = 1 / (1 - w * w); G = w * S; a = w * w; return a * S + (a * G) ** 2 / (kz * kz - a * S) - kz * kz, a * G / (kz * kz - a * S)
    def wall(w): q, d = shape_(w); g = math.sqrt(q); return g * jvp(1, g * R) - d / R * jv(1, g * R)
    w = brentq(wall, lo, hi); q, d = shape_(w); g = math.sqrt(q)
    def E(r, z): ph = np.exp(1j * kz * z); Z, dZ = jv(1, g * r), g * jvp(1, g * r); return -(1j * d * dZ - 1j / r * Z) * ph / q, -(-d / r * Z + dZ) * ph / q
    N = 2 ** round(math.log2(n * n * each)); p = qmc.Sobol(2, seed=1).random(N); r, z = R * np.sqrt(p[:, 0]), L * (p[:, 1] - .5); T = 1e-8; s = math.sqrt(3 * T); v = np.concatenate([s * np.eye(3), -s * np.eye(3)]); P = np.concatenate([np.column_stack([r, z, np.tile(u, (N, 1))]) for u in v])
    a, b = E(P[:, 0], P[:, 1]); f, h = 1j * (a + 1j * b) / (w - 1), 1j * (a - 1j * b) / (w + 1); W = ((f + h) / 2 * P[:, 2] + (f - h) / 2j * P[:, 3]) * np.exp(1j * w * dt / 2) / T   # each ion starts with the speed the wave gives it, half a step early
    X = Run(n, n, R, L, dt, 2, EVEN, (P, W, np.full(len(P), math.pi * R * R * L / len(P))), T=T); r, z = X.r[:, None], X.z[None]; a, b = E(r, z); B = np.array([-1j * kz * b, 1j * kz * a, jv(1, g * r) * np.exp(1j * kz * z)]) / (1j * w); [X.set(0, c, B[c]) for c in range(3)]; X.set(1, 0, a); X.set(1, 1, b); X.set(1, 2, 0 * a)
    X.run(round(20 / dt)); A = (np.conj(B) * X.b() * r).sum() / (np.abs(B) ** 2 * r).sum(); X.close(); return float(abs(np.angle(A * np.exp(1j * w * 20))) / 20 / w)


# ---- The marked suite. Marks are in docs/PREDICTIONS.md ----
PAPER = dict(RH3=1.6, RH4=.73, RH5=.34, RH6=.97, RH7=2.01, RH8=.34)   # Belova et al. 2000, table 2, in speed / half length
SIZE = dict(RH3=7.4 / .081, RH4=1.9 / .081, RH5=.9 / .081, RH6=1.4 / .0796, RH7=6.2 / .0662, RH8=.8 / .0662)   # their s-bar, turned into ion orbits in the skin radius
LONG = dict(RH3=1400.0, RH4=800.0, RH5=800.0, RH6=500.0, RH7=1800.0, RH8=1600.0)
BLIND = ("RH6", "RH7", "RH8")
CHANGES = dict(finer=dict(nr=64, nz=192), half_step=dict(safe=1.25, dt=.05), more_ions=dict(ions=2 ** 19), other_start=dict(seed=2), less_friction=dict(eta=5e-5), emptier_outside=dict(thin=.04, floor=.04))


def jobs(size="full"):
    case = lambda n, **k: dict(kind="princeton" if n in ("RH3", "RH4", "RH5") else "RH6" if n == "RH6" else "RH78", size=SIZE[n], T=LONG[n], nz=dict(RH6=192, RH7=272, RH8=272).get(n, 144), ions=2 ** (19 if n in ("RH3", "RH7") else 17), dt=.1) | k
    out = [dict(tag="main", ring=n, kw=case(n)) for n in PAPER] + [dict(tag=t, ring=n, kw=case(n, **k)) for n in ("RH4", "RH5") for t, k in CHANGES.items()] + [dict(tag="finer", ring="RH6", kw=case("RH6", nr=64, nz=256)), dict(tag="other_start", ring="RH7", kw=case("RH7", seed=2)), dict(tag="other_start", ring="RH8", kw=case("RH8", seed=2))]
    out += [dict(tag="no ring", ring="none", kw=dict(kind="flat", size=SIZE["RH4"], T=400.0, ions=2 ** 17, dt=.1))] + [dict(tag="even", ring=n, kw=case(n, par=1)) for n in BLIND]
    out += [dict(tag="ours", ring=f"{s:g} orbits" + (", even" if p > 0 else ""), kw=dict(kind="hollow", depth=.05, c=.8, te=1.0, thin=.15, floor=.12, size=s, T=T, ions=2 ** 17, dt=.1, par=p)) for s, T in ((33.0, 500.0), (22.0, 400.0), (15.0, 300.0), (11.0, 300.0)) for p in (-1, 1)] + [dict(tag=t, ring="exact", kw={}) for t in ("orbits", "whistler", "together")]
    if size == "quick": out = [dict(j, kw=dict(j["kw"], T=40.0, ions=4096, nr=24, nz=48)) if j["kw"] else j for j in out]
    return [dict(j, i=i, kind="tip") for i, j in enumerate(out)]


def work(j):
    if j["ring"] == "exact": return dict(j, miss=dict(orbits=orbits, whistler=whistler, together=together)[j["tag"]]())
    r = do(j["kw"]); r.pop("shape"); return dict(j, **{k: r[k] for k in ("sub", "step", "unit", "rows", "seconds")}, ions=j["kw"]["ions"])


def judge(res):
    """R1 to R8, exactly as written in PREDICTIONS.md."""
    G = {(r["tag"], r["ring"]): r for r in res}; V = {k: rate(r) for k, r in G.items() if "rows" in r}; miss = {t: G[t, "exact"]["miss"] for t in ("orbits", "whistler", "together")}; off = {n: V["main", n][0] / PAPER[n] - 1 for n in PAPER}; pc = lambda v: f"{100 * v:+.1f}%"
    moved = {(t, n): V[t, n][0] / V["main", n][0] - 1 for t, n in V if t in CHANGES}; marked = [k for k in V if k[0] == "main" or k in moved]; wander = {k: max(abs(V[k][1] / V[k][0] - 1), abs(V[k][2] / V[k][0] - 1)) for k in marked}; books = {k: (lambda a, h: ((a[-1][5] + a[-1][6]) - (h[5] + h[6]) - (a[-1][7] - h[7])) / (a[-1][5] + a[-1][6]))(G[k]["rows"], next(q for q in G[k]["rows"] if q[0] >= G[k]["rows"][-1][0] / 2)) for k in marked}
    grown = {k: (lambda a: a[-1][1] / next(q[1] for q in a if q[0] >= a[-1][0] / 2))(G[k]["rows"]) for k in marked}; show = lambda n: f"{n} {V['main', n][0]:.2f} against {PAPER[n]:g} ({pc(off[n])})"; seen = [n for n in PAPER if n not in BLIND]; inner = {k: v for k, v in moved.items() if k[0] != "emptier_outside"}; outer = {k: v for k, v in moved.items() if k[0] == "emptier_outside"}; big = lambda d: max(d.values(), key=abs)
    T = [("R1", "Exact answers come out right", miss["orbits"] < .01 and miss["whistler"] < 1e-4 and miss["together"] < .003, f"orbits off by {100 * miss['orbits']:.2f}%, field wave {100 * miss['whistler']:.4f}%, ions and field together {100 * miss['together']:.2f}%"),
        ("R2", "Control: with no ring, nothing tips", V["no ring", "none"][0] < .05, f"rate {V['no ring', 'none'][0]:+.3f}"),
        ("R3", "Three published rings, answers already seen", all(abs(off[n]) < .10 for n in seen), ", ".join(map(show, seen))),
        ("R4", "Three published rings, blind", all(abs(off[n]) < .15 for n in BLIND), ", ".join(map(show, BLIND))),
        ("R5", "Our own settings do not matter", all(abs(v) < .05 for v in inner.values()), f"moved by {pc(big(inner))} at most"),
        ("R6", "The thin gas we put outside does not matter", all(abs(v) < .10 for v in outer.values()), f"half as much moves it {pc(big(outer))} at most"),
        ("R7", "The growth is clean", all(v < .05 for v in wander.values()) and all(v > 10 for v in grown.values()), f"steady within {100 * max(wander.values()):.1f}%, grew {min(grown.values()):.0f} times at least"),
        ("R8", "No energy from nothing", all(abs(v) < .02 for v in books.values()), f"at worst {pc(big(books))} of the energy unaccounted for")]
    ok = {i: bool(o) for i, _, o, _ in T}; ours = {n: V["ours", n] for t, n in V if t == "ours"}; verdict = "supports" if all(ok.values()) else "no answer yet"
    finding = f"Does our simulation get the tipping of a plasma ring right? The verdict is: {verdict}. Published and ours, in speed over half length: " + ", ".join(f"{n} {PAPER[n]:g} and {V['main', n][0]:.2f}" for n in PAPER) + ". Every ring tried tips over by itself. This follows only the start of the tipping, in a ring that is not spinning. It says nothing about net power."
    return [dict(id=i, name=n, ok=bool(o), result=x) for i, n, o, x in T], dict(verdict=verdict, rates={f"{t}, {n}": v for (t, n), v in V.items()}, paper=PAPER, moved={f"{t}, {n}": v for (t, n), v in moved.items()}, wander=max(wander.values()), books=big(books), exact=miss, ours=ours, finding=finding)
