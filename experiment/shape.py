"""Step 6, first piece: the real field shape. A ring of plasma held in place by its own current (Grad-Shafranov balance), inside a metal can.

psi is flux / 2 pi, zero on the skin of the closed region, negative inside. Pressure depends on psi alone, so pressure pushes out exactly as hard
as the field pushes in, everywhere. tag: physics, for a plasma that does not spin and has no field going round the ring.
Units: can radius = 1, field far from the plasma = 1, pressure in units where field^2 / 2 balances it.
"""
import math
import numpy as np
from scipy.sparse import diags, identity, kron
from scipy.sparse.linalg import splu


class Grid:
    def __init__(s, nr, nz, length, radius=1.0):
        s.r, s.z = np.linspace(0, radius, nr + 1), np.linspace(-length / 2, length / 2, nz + 1); s.dr, s.dz = s.r[1], s.z[1] - s.z[0]; s.R, s.Z = np.meshgrid(s.r, s.z, indexing="ij"); s.shape = s.R.shape; r = s.r[1:-1]
        s.up, s.dn = r / (r + s.dr / 2) / s.dr ** 2, r / (r - s.dr / 2) / s.dr ** 2; A = diags([s.dn[1:], -(s.up + s.dn), s.up[:-1]], [-1, 0, 1]); n = nz - 1; B = diags([np.ones(n - 1), -2 * np.ones(n), np.ones(n - 1)], [-1, 0, 1]) / s.dz ** 2
        s.lu = splu((kron(A, identity(n)) + kron(identity(nr - 1), B)).tocsc())

    def solve(s, source, edge):
        """psi with r d/dr(1/r dpsi/dr) + d2psi/dz2 = source, and psi = edge all round the outside."""
        b = source[1:-1, 1:-1].copy(); b[0] -= s.dn[0] * edge[0, 1:-1]; b[-1] -= s.up[-1] * edge[-1, 1:-1]; b[:, 0] -= edge[1:-1, 0] / s.dz ** 2; b[:, -1] -= edge[1:-1, -1] / s.dz ** 2
        out = edge.copy(); out[1:-1, 1:-1] = s.lu.solve(b.ravel()).reshape(b.shape); return out


def balance(g, edge, depth, slope, start, rounds=300, tol=1e-9, ease=.5):
    """Finds the ring whose deepest psi is -depth. slope(x) is the shape of dp/dpsi against x = -psi / depth (1 at the ring's heart, 0 at the skin).
    Returns psi, the size of the current, and how far the last round still moved it."""
    psi, calm, C, err = start.copy(), g.solve(np.zeros(g.shape), edge), 0.0, 1.0
    for _ in range(rounds):
        own = g.solve(g.R ** 2 * slope(-psi / depth), 0 * edge); deep = lambda c: (calm + c * own).min() + depth; lo, hi = 0.0, 1.0
        while deep(hi) > 0: hi *= 2
        for _ in range(50): mid = (lo + hi) / 2; lo, hi = (mid, hi) if deep(mid) > 0 else (lo, mid)
        new = calm + hi * own; err = np.abs(new - psi).max() / depth; psi, C = (1 - ease) * psi + ease * new, hi
        if err < tol: break
    return psi, C, err


def hill(R, Z, a=.5):
    """Hill's vortex: a round plasma ring with an exact answer. Its current is exactly 7.5 / a^2 per r."""
    d = np.sqrt(R ** 2 + Z ** 2) + 1e-300; return np.where(d < a, -.75 * R ** 2 * (1 - d ** 2 / a ** 2), .5 * R ** 2 * (1 - a ** 3 / np.maximum(d, a) ** 3))


def hollow(c):
    """A current that is weaker at the ring's heart than at its skin, which is what makes a ring long. c = 0 is even. Above about 1 the search stops settling."""
    return lambda x: (x > 0) * (1 - c * x)


def facts(g, psi, C, slope, depth):
    """Skin radius, length, average pressure over the skin's circle, and what the textbook rule for long rings says it should be (1 - half the skin radius squared)."""
    x = np.linspace(0, 1, 2001); v = slope(x); I = np.concatenate([[0], np.cumsum((v[1:] + v[:-1]) / 2) * x[1]]); p = C * depth * np.interp(-psi / depth, x, I, left=0); m = psi.shape[1] // 2; r, row = g.r, psi[:, m]; j = np.where(row[1:] < 0)[0].max() + 1
    skin = r[j] + (r[j + 1] - r[j]) * row[j] / (row[j] - row[j + 1]); on = np.where(psi[1] < 0)[0]; wall = 2 * (psi[-1, m] - psi[-2, m]) / (r[-1] ** 2 - r[-2] ** 2); f = np.linspace(0, skin, 4001)
    return dict(skin=float(skin), length=float(g.z[on.max()] - g.z[on.min()]), beta=float(2 * (np.interp(f, r, p[:, m]) * f).sum() / f.sum() / wall ** 2), rule=float(1 - skin ** 2 / 2), wall=float(wall))


def ring(depth=.05, c=.8, nr=48, nz=192, length=8.0):
    """A long ring in a can. Returns the grid, psi, the size of the current, and the facts about it."""
    g = Grid(nr, nz, length); q = (g.R / .6) ** 2 + (g.Z / 2.5) ** 2; start = np.where(q < 1, -4 * depth * (g.R / .6) ** 2 * (1 - q), .5 * g.R ** 2)
    psi, C, err = balance(g, .5 * g.R ** 2, depth, hollow(c), start, rounds=400, ease=.3, tol=1e-7); assert err < 1e-6; return g, psi, C, facts(g, psi, C, hollow(c), depth)


def princeton(depth=.122, K=.5, d=-.5, nr=96, nz=288, length=9.0):
    """The ring in Belova et al., Phys. Plasmas 7, 4996 (2000), equation 23, runs RH3 to RH5: pressure K + x - d x^2 / 2 inside and K exp(x / K) outside, with x = -psi / depth and d = -0.5.
    depth, K and length are ours, picked so that length over width, skin over can and edge pressure all come out as in their table 2: 3.9, 0.71 and 0.30. Returns the grid, psi, pressure (wall field^2 / 2 = facts["wall"]^2 / 2) and the facts."""
    g = Grid(nr, nz, length); slope = lambda x: np.where(x > 0, 1 - d * np.maximum(x, 0), np.exp(np.minimum(x, 0) / K)); q = (g.R / .7) ** 2 + (g.Z / 2.5) ** 2; start = np.where(q < 1, -4 * depth * (g.R / .7) ** 2 * (1 - q), .5 * g.R ** 2)
    psi, C, err = balance(g, .5 * g.R ** 2, depth, slope, start, rounds=500, ease=.3, tol=1e-6); assert err < 1e-5; x = -psi / depth; p = C * depth * np.where(x > 0, K + x - d / 2 * np.maximum(x, 0) ** 2, K * np.exp(np.minimum(x, 0) / K))
    f = facts(g, psi, C, slope, depth); f.update(edge=float(2 * C * depth * K / f["wall"] ** 2), tall=f["length"] / 2 / f["skin"], per_orbit=float(depth / f["skin"] ** 2 / f["wall"] / math.sqrt(2))); return g, psi, p, f   # per_orbit: their s-bar for each ion orbit in the skin radius


def racetrack(a, b, half, length, nr=48, nz=192, width=.7):
    """The longer, squarer rings in the same paper, equation 21, runs RH6 to RH8: pressure goes as tanh(a x + b) + 1 with x = -psi / depth. a, b and the length are theirs, half is half the length in can radii.
    These rings are balanced on a knife edge: a hair more depth and they jump from short to very long. So the length is held and the depth finds itself. The can has to be long enough that its ends do not squeeze the ring.
    Width and edge pressure are not picked: they have to come out right by themselves."""
    g = Grid(nr, nz, length); slope = lambda x: 1 / np.cosh(a * x + b) ** 2; q = (g.R / width) ** 2 + (g.Z / half) ** 2; psi = np.where(q < 1, -.6 * (g.R / width) ** 2 * (1 - q), .5 * g.R ** 2); none = np.zeros(g.shape); calm = g.solve(none, .5 * g.R ** 2); end = lambda F: np.interp(half, g.z, F[1])
    for _ in range(1500):
        own = g.solve(g.R ** 2 * slope(psi / psi.min()), none); C = -end(calm) / end(own); new = calm + C * own; err = np.abs(new - psi).max() / -psi.min(); psi = (psi + new) / 2
        if err < 2e-6: break
    assert err < 1e-4, err; depth = float(-psi.min()); press = lambda x: C * depth * (np.tanh(a * x + b) + 1) / a
    f = facts(g, psi, C, slope, depth); f.update(depth=depth, edge=float(2 * press(0) / f["wall"] ** 2), tall=f["length"] / 2 / f["skin"], per_orbit=float(depth / f["skin"] ** 2 / f["wall"] / math.sqrt(2))); return g, psi, C, slope, press, f


def free(depth, K, d, length, nr=48, nz=192, tall=3.0):
    """Any ring of the family in princeton(), with every number free. Used by the hunt (hunt.py). Refuses shapes that will not settle, touch the ends, or are not one ring."""
    g = Grid(nr, nz, length); slope = lambda x: np.where(x > 0, 1 - d * np.maximum(x, 0), np.exp(np.minimum(x, 0) / K)); q = (g.R / .7) ** 2 + (g.Z / (.7 * tall)) ** 2; start = np.where(q < 1, -4 * depth * (g.R / .7) ** 2 * (1 - q), .5 * g.R ** 2)
    psi, C, err = balance(g, .5 * g.R ** 2, depth, slope, start, rounds=1500, ease=.5, tol=3e-6); assert err < 1e-4, "will not settle"; press = lambda x: C * depth * np.where(x > 0, K + x - d / 2 * np.maximum(x, 0) ** 2, K * np.exp(np.minimum(x, 0) / K))
    f = facts(g, psi, C, slope, depth); f.update(edge=float(2 * press(0) / f["wall"] ** 2), tall=f["length"] / 2 / f["skin"], per_orbit=float(depth / f["skin"] ** 2 / f["wall"] / math.sqrt(2))); assert f["length"] < .85 * length and f["tall"] > .8 and f["skin"] < .93, "bad shape"; return g, psi, C, slope, press, f


def wheel(kick, mu, half, length=8.0, nr=48, nz=154):
    """The spinning rings in the same paper, equation 19, runs RH1 and RH2: ions turn like a wheel and carry all the current. Density goes as exp(kick x + mu r^2): kick from the spin crossing the field, mu from the outward fling.
    The length is held, as in racetrack(). kick and mu then fix the ring's size in ion orbits, its s-bar and its spin over the magnetic wave speed. Width, edge pressure and spin have to come out like theirs."""
    g = Grid(nr, nz, length); q = (g.R / .76) ** 2 + (g.Z / half) ** 2; psi = np.where(q < 1, -.6 * (g.R / .76) ** 2 * (1 - q), .5 * g.R ** 2); none = np.zeros(g.shape); calm = g.solve(none, .5 * g.R ** 2); end = lambda F: np.interp(half, g.z, F[1])
    for _ in range(1500):
        low = psi.argmin(); rn = g.R.flat[low]; own = g.solve(g.R ** 2 * np.exp(kick * (psi / psi.min() - 1) + mu * (g.R ** 2 - rn ** 2)), none); C = -end(calm) / end(own); new = calm + C * own; err = np.abs(new - psi).max() / -psi.min(); psi = (psi + new) / 2
        if err < 2e-6: break
    assert err < 1e-4, err; depth = float(-psi.min()); m = nz // 2; row = psi[:, m]; k = np.where(row[1:] < 0)[0].max() + 1; skin = float(g.r[k] - g.dr * row[k] / (row[k + 1] - row[k])); on = np.where(psi[1] < 0)[0]; w = float(2 * (psi[-1, m] - psi[-2, m]) / (g.r[-1] ** 2 - g.r[-2] ** 2)); a = math.sqrt(2 * mu); R = kick * w / a / depth; spin = -a / R; va = math.sqrt(a * R * w / C)
    return g, psi, dict(skin=skin, depth=depth, wall=w, null=float(rn), length=2 * half, tall=half / skin, R=float(R), spin=float(spin), va=float(va), sbar=float(kick / a / skin / math.sqrt(2)), mach=float(a * skin / va), edge=float(np.exp(-kick + mu * (skin ** 2 - rn ** 2)) * 2 / va ** 2), err=float(err))


def beamed(size, K, d, half, length, share=0.0, speed=0.0, Tb=10.0, width=.7, nr=48, nz=None):
    """A princeton() style ring of plasma with a fast beam of ions going round inside it, all in balance. Units for the inputs: size = skin in ion orbits, speed = how fast the beam goes round at the ring's heart over the plasma ions' thermal speed, Tb = beam temperature over theirs.
    share: beam ions over plasma ions at the heart. The beam turns like a wheel, and the still voltage that holds the plasma ions pushes on it too: density as exp((energy of the turn) / Tb). Electrons carry the rest of the current. The length is held, as in racetrack()."""
    nz = nz or int(nr * length / 2.5) // 2 * 2; g = Grid(nr, nz, length); q = (g.R / width) ** 2 + (g.Z / half) ** 2; psi = np.where(q < 1, -.6 * (g.R / width) ** 2 * (1 - q), .5 * g.R ** 2); none = np.zeros(g.shape); calm = g.solve(none, .5 * g.R ** 2); end = lambda F: np.interp(half, g.z, F[1]); m = nz // 2; top = K + 1 - d / 2
    plasma = lambda x: np.where(x > 0, K + x - d / 2 * np.maximum(x, 0) ** 2, K * np.exp(np.minimum(x, 0) / K)) / top; slope = lambda x: np.where(x > 0, 1 - d * np.maximum(x, 0), np.exp(np.minimum(x, 0) / K)) / top; skin = width
    for n_ in range(3000):
        row = psi[:, m]; k = np.where(row[1:] < 0)[0].max() + 1; skin = float(g.r[k] - g.dr * row[k] / (row[k + 1] - row[k])); w = float(2 * (psi[-1, m] - psi[-2, m]) / (g.r[-1] ** 2 - g.r[-2] ** 2)); k = int(row.argmin()); e, h = (row[k - 1] - row[k + 1]) / 2, row[k - 1] - 2 * row[k] + row[k + 1]; rn = float(g.r[k] + g.dr * e / h); depth = float(-row[k] + e * e / 2 / h); R = size / skin; a = speed / rn; go = min(1, n_ / 60);   # the heart's place between grid points, or it jumps about and never settles; the beam is let in gently
        x = -psi / depth
        beam = lambda x, r, go=go, a=a, R=R, depth=depth, w=w, rn=rn: go * share * np.exp(np.clip(((a * R * depth / w) * (x - 1) + a * a / 2 * (r * r - rn * rn) + np.log(np.maximum(plasma(x), 1e-300))) / Tb, -700, 5)); n, b = plasma(x), beam(x, g.R); src = (n + b) * slope(x) / np.maximum(n, 1e-300) + b * a * R * depth / w   # electrons drift with the slope of the voltage, the beam with its own turn
        own = g.solve(g.R ** 2 * src, none); C = -end(calm) / end(own); new = calm + C * own; err = np.abs(new - psi).max() / depth; psi = .8 * psi + .2 * new
        if err < 2e-6 and n_ > 80: break
    assert err < 1e-4, err; va = w / math.sqrt(C * depth); on = np.where(psi[1] < 0)[0]
    J = lambda f: float((f * g.R).sum()); f = dict(skin=skin, depth=depth, wall=w, null=rn, length=2 * half, tall=half / skin, R=R, spin=-a / R, va=va, sbar=depth * size / skin ** 2 / w / math.sqrt(2), sstar=size / va, amps=J(b * a * R * depth / w) / J(src), ions=J(b) / J(n), lost=float(b[-1].max() / max(b.max(), 1e-300)), err=float(err)); return g, psi, plasma, slope, beam, f
