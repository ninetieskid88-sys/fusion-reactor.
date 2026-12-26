"""Ion simulations for Phase 2. The same code runs on CPU and GPU (JAX).

Units for the collision tests: ion mass, temperature, thermal speed sqrt(T/m) and gyrofrequency are all 1, so the
gyroradius rho is 1 and the collision time tau equals x = gyrofrequency * collision time.
Units for the FRC: length = plasma radius, time = 1 / gyrofrequency at field B0, axis along x (as in web/src/physics/ions.ts).
"""
from functools import partial
import math
import jax
import jax.numpy as jnp
import numpy as np

jax.config.update("jax_enable_x64", True)
F = jnp.float32  # the collision tests are statistical, so single precision is plenty; orbits use double


def boris(v, b, dt):
    """tag: physics. Turn velocities v around field b (in units of gyrofrequency) for one step."""
    t = b * (dt / 2)
    s = 2 * t / (1 + jnp.sum(t * t, -1, keepdims=True))
    return v + jnp.cross(v + jnp.cross(v, t), s)


def chi_theory(x):
    """tag: physics. Braginskii cross-field ion heat diffusivity, in rho^2 * gyrofrequency."""
    return x * (2 * x**2 + 2.645) / (x**4 + 2.70 * x**2 + 0.677)


def collide(key, a, b, dt, tau):
    """tag: physics. Takizuka-Abe collisions between ion pairs a and b of one species, constant Coulomb logarithm.

    The spread of tan(angle/2) is q^4 n L dt / (8 pi eps0^2 (m/2)^2 u^3). With Braginskii's
    tau = 12 pi^1.5 eps0^2 sqrt(m) T^1.5 / (n L q^4) and m = T = 1 that is 6 sqrt(pi) dt / (tau u^3).
    """
    k1, k2 = jax.random.split(key)
    u = a - b
    up = jnp.sqrt(u[..., 0] ** 2 + u[..., 1] ** 2) + 1e-12
    um = jnp.sqrt(up**2 + u[..., 2] ** 2)
    d = jax.random.normal(k1, um.shape, u.dtype) * jnp.sqrt(6 * math.sqrt(math.pi) * dt / (tau * um**3))
    phi = jax.random.uniform(k2, um.shape, u.dtype) * 2 * math.pi
    sin, om = 2 * d / (1 + d * d), 2 * d * d / (1 + d * d)
    c, s = sin * jnp.cos(phi), sin * jnp.sin(phi)
    du = jnp.stack([
        u[..., 0] / up * u[..., 2] * c - u[..., 1] / up * um * s - u[..., 0] * om,
        u[..., 1] / up * u[..., 2] * c + u[..., 0] / up * um * s - u[..., 1] * om,
        -up * c - u[..., 2] * om], -1)
    return a + du / 2, b - du / 2


def mix(key, v, dt, tau):
    """Pair up the ions within each group at random and collide them. v is (groups, ions in a group, 3)."""
    k1, k2 = jax.random.split(key)
    n = v.shape[1]
    v = v[:, jax.random.permutation(k1, n)]
    a, b = collide(k2, v[:, : n // 2], v[:, n // 2:], dt, tau)
    return jnp.concatenate([a, b], 1)


@partial(jax.jit, static_argnames=("groups", "size", "steps", "windows", "on"))
def walk(key, x, dt, groups, size, steps, windows, on=True):
    """tag: physics-method. Method 1: how far does heat wander in a uniform plasma?

    Each group is a small separate plasma. Its heat flux J = sum (v^2/2 - 5/2) v carries heat along; adding J x b takes
    out the circling, leaving the wander of the guiding centres. chi = <wander^2> / (4 * time * ions) (Green-Kubo,
    in Einstein's form). Returns one estimate per window.
    """
    bz = jnp.array([0, 0, 1], F)
    k0, key = jax.random.split(key)
    v = jax.random.normal(k0, (groups, size, 3), F)

    def flux(v):
        return jnp.sum((0.5 * jnp.sum(v * v, -1, keepdims=True) - 2.5) * v[..., :2], 1)

    def turned(j):  # j x b
        return jnp.stack([j[:, 1], -j[:, 0]], -1)

    def step(c, k):
        v, g = c
        j = flux(v)
        v = boris(v, bz, dt)
        g = g + (j + flux(v)) * (dt / 2)
        return (mix(k, v, dt, x) if on else v, g), None

    def window(v, k):
        start = turned(flux(v))
        (v, g), _ = jax.lax.scan(step, (v, jnp.zeros((groups, 2), F)), jax.random.split(k, steps))
        g = g + turned(flux(v)) - start
        return v, jnp.mean(jnp.sum(g * g, -1)) / (4 * steps * dt * size)

    return jax.lax.scan(window, v, jax.random.split(key, windows))[1]


@partial(jax.jit, static_argnames=("ions", "size", "steps", "every", "on"))
def stripe(key, x, dt, ions, size, steps, every, length, amp=0.2, on=True):
    """tag: physics-method. Method 2: a hot stripe across a slab fades as heat crosses the field.

    Ions really move, and collide only with near neighbours. The stripe is T = 1 + amp cos(kX) in guiding centre X.
    With even density its height falls as exp(-2/3 chi k^2 t). Returns the height every `every` steps.
    """
    bz, k = jnp.array([0, 0, 1], F), 2 * math.pi / length
    k1, k2, key = jax.random.split(key, 3)
    X = (jnp.arange(ions, dtype=F) + jax.random.uniform(k1, (ions,), F)) * (length / ions)
    v = jax.random.normal(k2, (ions, 3), F) * jnp.sqrt(1 + amp * jnp.cos(k * X))[:, None]
    pos = X - v[:, 1]  # guiding centre = position + (v x b)

    def height(pos, v):
        return 2 * jnp.mean(jnp.sum(v * v, -1) / 3 * jnp.cos(k * (pos + v[:, 1])))

    def step(c, key):
        pos, v = c
        w = boris(v, bz, dt)
        pos = (pos + (v[:, 0] + w[:, 0]) * (dt / 2)) % length
        if on:
            i, key = key
            # neighbours along x, in groups of `size`; ions barely move in 5 steps, so sort only that often
            pos, w = jax.lax.cond(i % 5 == 0, lambda q: (lambda o: (q[0][o], q[1][o]))(jnp.argsort(q[0])), lambda q: q, (pos, w))
            # mix() shuffles inside each group, so shuffle positions the same way
            k1, k2 = jax.random.split(key)
            order = jax.random.permutation(k1, size)
            g, p = w.reshape(-1, size, 3)[:, order], pos.reshape(-1, size)[:, order]
            a, b = collide(k2, g[:, : size // 2], g[:, size // 2:], dt, x)
            w, pos = jnp.concatenate([a, b], 1).reshape(-1, 3), p.reshape(-1)
        return (pos, w), None

    def block(c, key):
        c, _ = jax.lax.scan(step, c, (jnp.arange(every), jax.random.split(key, every)))
        return c, height(*c)

    h0 = height(pos, v)
    _, h = jax.lax.scan(block, (pos, v), jax.random.split(key, steps // every))
    return jnp.concatenate([h0[None], h])


def chi_from_fade(h, dt, every, length):
    """Fit a straight line to log(height)."""
    t = np.arange(len(h)) * every * dt
    return -np.polyfit(t, np.log(np.asarray(h, float)), 1)[0] * 1.5 / (2 * math.pi / length) ** 2


def hill_b(p, k):
    """tag: simplified. Magnetic field inside a stretched Hill's vortex, an analytic FRC. Same as ions.ts."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return jnp.stack([1 - 2 * (y * y + z * z) - x * x / k**2, x * y / k**2, x * z / k**2], -1)


def hill_flux(p, k):
    r2 = p[..., 1] ** 2 + p[..., 2] ** 2
    return 0.5 * r2 * (1 - r2 - p[..., 0] ** 2 / k**2)


def load_frc(key, n, k, vth):
    """Ions at one temperature, density following the magnetic flux."""
    out, got = [], 0
    while got < n:
        key, a, b = jax.random.split(key, 3)
        p = jax.random.uniform(a, (4 * n, 3), jnp.float64, -1, 1) * jnp.array([k, 1, 1])
        p = np.asarray(p)[np.asarray(jax.random.uniform(b, (4 * n,)) * 0.125 < hill_flux(p, k))]
        out.append(p)
        got += len(p)
    return jnp.asarray(np.concatenate(out)[:n]), jax.random.normal(key, (n, 3), jnp.float64) * vth


@partial(jax.jit, static_argnames=("steps", "every"))
def orbits(p, v, k, dt, steps, every):
    """tag: physics (paths) in a simplified field. No collisions. Leapfrog. An ion that crosses the edge stops and counts as lost.

    Returns position, inside flag, energy and canonical angular momentum every `every` steps.
    """
    def step(c, _):
        p, v, inside = c
        w = boris(v, hill_b(p, k), dt)
        q = p + w * dt
        p, v = jnp.where(inside[:, None], q, p), jnp.where(inside[:, None], w, v)
        return (p, v, inside & (hill_flux(p, k) > 0)), None

    def block(c, _):
        p, v, inside = c
        w = boris(v, hill_b(p, k), dt)
        m = (v + w) / 2  # velocity at the same instant as p, for the angular momentum
        L = p[:, 1] * m[:, 2] - p[:, 2] * m[:, 1] + hill_flux(p, k)
        c, _ = jax.lax.scan(step, c, None, length=every)
        return c, (p, inside, jnp.sum(v * v, -1), L)

    return jax.lax.scan(block, (p, v, jnp.ones(len(p), bool)), None, length=steps // every)[1]


def fade_number(frc, k=9.38, n=400, m=1200):
    """tag: simplified. The number N in: hold time = a^2 / (N chi), for even chi and a cold edge.

    A plain cylinder gives 5.783, the spec's 5.78. In an FRC, field lines join the inside to the outside, so heat only has
    to cross from the ring where the field is zero to the edge. Heat spreads evenly along field lines, leaving a 1-D
    problem in flux psi: d/dpsi(A dT/dpsi) = -N V' T, with A the surface integral of |grad psi|.
    """
    r = (np.arange(m) + 0.5) / m
    if frc:
        x = (np.arange(m) + 0.5) / m * k
        R, X = np.meshgrid(r, x)
        psi = 0.5 * R**2 * (1 - R**2 - X**2 / k**2) / 0.125
        g2 = ((R * (1 - 2 * R**2 - X**2 / k**2)) ** 2 + (R**2 * X / k**2) ** 2) / 0.125**2
    else:
        R, psi, g2 = r, 1 - r**2, 4 * r**2
    ok = psi > 0
    w = R[ok]
    V = np.histogram(psi[ok], n, (0, 1), weights=w)[0]
    G = np.histogram(psi[ok], n, (0, 1), weights=w * g2[ok])[0] * n  # A in the middle of each bin
    A = np.concatenate([[2 * G[0]], (G[1:] + G[:-1]) / 2]) * n  # flow between bins; half a bin to the cold edge; none at the middle
    M = np.zeros((n, n))
    for i in range(n):
        M[i, i] = A[i] + (A[i + 1] if i + 1 < n else 0)
        if i:
            M[i, i - 1] = M[i - 1, i] = -A[i]
    s = 1 / np.sqrt(V)
    return float(np.linalg.eigvalsh(M * s[:, None] * s[None])[0])
