"""The plasma ring solver against the one round ring with an exact answer."""
import numpy as np
from . import shape as S


def off(n):
    g = S.Grid(n, 2 * n, 2.0); e = S.hill(g.R, g.Z); D = .75 / 16; psi, C, err = S.balance(g, e, D, lambda x: (x > 0) * 1.0, e); assert err < 1e-8; return abs(C / 30 - 1), np.abs(psi - e).max() / D


def test_round_ring_matches_the_exact_answer_and_gets_closer_on_finer_grids():
    a, b = off(40), off(160); assert b[0] < .005 and b[1] < .02 and b[0] < a[0] / 3 and b[1] < a[1] / 3


def test_a_long_ring_obeys_the_textbook_pressure_rule():
    f, h = S.ring()[3], S.ring(nr=72, nz=288)[3]; assert f["length"] / f["skin"] / 2 > 3 and abs(f["beta"] / f["rule"] - 1) < .05 and abs(h["skin"] / f["skin"] - 1) < .02 and abs(h["length"] / f["length"] - 1) < .05, (f, h)


def test_the_princeton_ring_matches_their_table():
    f = S.princeton(nr=48, nz=144)[3]; assert abs(f["skin"] - .71) < .02 and abs(f["tall"] - 3.9) < .3 and abs(f["edge"] - .30) < .02, f


def test_the_squarer_rings_have_their_width_and_edge_and_do_not_feel_the_can_ends():
    for (a, b, half, wide, edge), cans in (((1.7, -1.0, 4.15 * .76, .76, .15), (10.0, 13.0)), ((1.2, -.5, 7.25 * .64, .64, .33), (14.0, 17.0))):
        f, h = (S.racetrack(a, b, half, L, 32, int(16 * L / 2.5) * 2, wide)[5] for L in cans); assert abs(f["skin"] - wide) < .01 and abs(f["edge"] - edge) < .01, f; assert abs(h["skin"] / f["skin"] - 1) < .002 and abs(h["per_orbit"] / f["per_orbit"] - 1) < .01, (f, h)


def test_a_spinning_ring_balances():
    """Pressure push + outward fling + field push = 0, all over the ring. And the pressure is what the field can hold."""
    k, m = 1.669, .5087; g, psi, f = S.wheel(k, m, 1.326); n = np.exp(k * (-psi / f["depth"] - 1) + m * (g.R ** 2 - f["null"] ** 2)); O, w, R = f["spin"], f["wall"], f["R"]; i = slice(3, 40); bz = np.gradient(psi, g.r, axis=0)[i] / g.R[i] / w
    push = -np.gradient(n, g.r, axis=0)[i] / R + n[i] * O ** 2 * g.R[i] * R + n[i] * O * g.R[i] * R * bz; assert np.abs(push).max() < .02 * np.abs(np.gradient(n, g.r, axis=0)[i] / R).max(); assert abs(f["sbar"] - 1.5) < .02 and abs(f["skin"] - .78) < .01


def test_a_ring_with_no_beam_is_the_plain_ring_and_a_beam_settles():
    a = S.princeton()[3]; f = S.beamed(23.5, .5, -.5, a["length"] / 2, 9.0)[-1]; assert abs(f["skin"] / a["skin"] - 1) < .01 and abs(f["depth"] / .122 - 1) < .02, f
    b = S.beamed(23.5, .5, -.5, 2.74, 9.0, .03, 6.0, 10.0)[-1]; assert .1 < b["amps"] < .25 and b["skin"] > f["skin"]
