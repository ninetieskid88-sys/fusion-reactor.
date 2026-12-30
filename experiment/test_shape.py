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
