import functools
import numpy as np
from . import cross, tilt, tip


@functools.lru_cache(None)
def mode(): return cross.Mode("RH6", tip.SIZE["RH6"], p=13, crossings=1.0, nr=24, nz=64)


def test_both_codes_hold_the_same_ring():
    s, u = tilt.setup(cross.BASE | cross.RH6), mode().u
    for a, b in ((s["R"] / s["rho"], u["R"]), (s["L"] / s["rho"], u["L"]), (s["half"] / s["rho"], u["half"]), (s["va"] / s["vt"], u["va"])): assert abs(a / b - 1) < 1e-6


def test_the_ions_handed_over_carry_the_pattern_and_nothing_else():
    M = mode(); rng = lambda: np.random.default_rng(1); R = M.u["R"] * .97; (x, y, z), V, up = M.ions(rng(), 400000, R, .01); dn = M.ions(rng(), 400000, R, -.01)[2]; none = M.ions(rng(), 400000, R, 0.0)[2]; in_ = M.P[:, 0] < R
    assert np.allclose((up + dn) / 2, none) and abs(none.sum() / M.c[in_].sum() - 1) < .02 and abs(np.var(V[2]) - 1) < .05   # the same ions both ways, the right number, the right heat
    a = np.arctan2(y, x); got = ((up - dn) / .01 * np.exp(-1j * a) * z).sum(); want = (M.c * M.W * M.P[:, 1])[in_].sum(); assert abs(got / want - 1) < .15   # once round the ring, and the size the engine has


def test_the_field_goes_once_round():
    M = mode(); k = M.r[5], M.z[20]; f = lambda x, y: np.array(M.field(np.array([x]), np.array([y]), np.array([k[1]])))[:, 0]
    east, north = f(k[0], 0), f(0, k[0]); b = M.b[:, 5, 20]; assert np.allclose(east, b.real) and np.allclose(north, [b[1].imag, -b[0].imag, -b[2].imag]) and np.allclose(f(2 * M.u["R"], 0), 0)


def test_speed_reads_the_tipping_and_ignores_noise_and_turning():
    shape, noise = (q[:, 0] + 1j * q[:, 1] for q in np.random.default_rng(1).normal(size=(2, 2, 2, 128))); u = dict(half=70.0); noise2 = noise * 0 + np.random.default_rng(2).normal(size=(2, 128)); noise2 = noise2 - shape * ((shape.conj() * noise2).sum(1) / (abs(shape) ** 2).sum(1))[:, None]   # noise2: unlike the pattern
    def rows(w): return [dict(t=t, once=np.stack([F.real, F.imag], 1).tolist()) for t in range(0, 100, 5) for F in [5 * noise * (1 + t) + w * (shape * np.exp(.03 * t + .1j * t) + noise2 * t / 50)]]
    v = cross.speed(dict(rows=rows(1), unit=u), dict(rows=rows(-1), unit=u)); assert np.allclose(v["speed"], .03 * 70 / np.sqrt(2)) and np.allclose(v["like"][0], 1)
