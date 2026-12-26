"""The exact answer the collision tests are marked against, found without any random numbers.

Braginskii's 1965 formula is a two-term approximation. Here the same linearised collision operator is solved with as many
terms as we like, by exact Gauss quadrature. With two terms it must give Braginskii's own numbers back, which is the check.
Units as in sim.py: mass, temperature and gyrofrequency 1, collision time x.
"""
from functools import lru_cache
import math
import numpy as np
from scipy.special import eval_genlaguerre, roots_genlaguerre, roots_legendre


@lru_cache(None)
def matrices(n):
    """tag: physics. Heat flux basis v L_p(v^2/2), p = 1..n, order 3/2. Returns overlap S and collision matrix M times tau.

    Every collision turns the relative velocity u, diffusing it by 12 sqrt(pi) (1 - uu/u^2) / (tau u) per direction.
    That gives M = 3 sqrt(pi) / 4 <D_p . (1 - uu/u^2) / u . D_q>, where D is the difference of the basis gradients.
    """
    # pair averages: centre of mass V (variance 1/2) and relative u (variance 2), angle between them
    a, wa = roots_genlaguerre(n + 6, 0.5); s, ws = roots_genlaguerre(n + 6, 0.0); c, wc = roots_legendre(2 * n + 8)
    V, U, C = np.meshgrid(np.sqrt(a), 2 * np.sqrt(s), c, indexing="ij")  # V^2 = a, u^2 / 4 = s; the 1/u is folded into order 0
    W = np.einsum("i,j,k->ijk", wa / wa.sum(), ws / math.gamma(1.5) / 2, wc / 2)
    hat = np.stack([np.sqrt(1 - C**2), 0 * C, C], -1); cm = np.stack([0 * V, 0 * V, V], -1)
    P = np.eye(3) - hat[..., :, None] * hat[..., None, :]
    def grad(v):  # d/dv_j of v_i L_p(v^2/2)
        e = (v**2).sum(-1) / 2
        return [eval_genlaguerre(p, 1.5, e)[..., None, None] * np.eye(3) - eval_genlaguerre(p - 1, 2.5, e)[..., None, None] * v[..., :, None] * v[..., None, :] for p in range(1, n + 1)]
    half = (U[..., None] / 2) * hat
    D = [f - g for f, g in zip(grad(cm + half), grad(cm - half))]
    M = np.array([[(np.einsum("...ij,...jk,...ik->...", p, P, q) * W).sum() for q in D] for p in D]) / 3 * 0.75 * math.sqrt(math.pi)
    S = np.diag([math.gamma(p + 2.5) / math.gamma(2.5) / math.factorial(p) for p in range(1, n + 1)])
    return S, M


def chi(x, n=12):
    """tag: physics. Cross-field ion heat diffusivity, in rho^2 * gyrofrequency. n = 2 is Braginskii's level."""
    S, M = matrices(n)
    e = np.zeros(n); e[0] = S[0, 0]
    return float(np.linalg.solve(M / x + 1j * S, e)[0].real * S[0, 0])


def wander(x, t, n=12):
    """tag: physics. What method 1 should measure: <wander^2> / 4 of the guiding centres after time t, per ion."""
    S, M = matrices(n)
    r = np.sqrt(np.diag(S)); A = M / x / np.outer(r, r)
    lam, Q = np.linalg.eig(A + 1j * np.eye(n))
    # G = integral of J + turned J at the ends; its rate is the collisional change of J, turned
    q0 = np.zeros(n); q0[0] = r[0]
    L, R = q0 @ A @ Q, np.linalg.solve(Q, A @ q0)
    # jumps give a prompt part <J A J>, then the memory -(A J) e^{-(A + i) s} (A J)
    prompt = q0 @ A @ q0
    return float((prompt * t - (L * R * (t / lam - (1 - np.exp(-lam * t)) / lam**2)).sum()).real)
