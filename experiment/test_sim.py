import jax, jax.numpy as jnp, numpy as np
from experiment import sim


def test_theory_reduces_to_the_specs_formula():
    assert abs(sim.chi_theory(1000.0) / (2 / 1000.0) - 1) < 1e-4


def test_collisions_conserve_momentum_and_energy():
    v = jax.random.normal(jax.random.key(1), (50, 64, 3), jnp.float64)
    w = sim.mix(jax.random.key(2), v, 0.5, 2.0)
    assert float(jnp.max(jnp.abs(w - v))) > 0.1
    np.testing.assert_allclose(v.sum(1), w.sum(1), atol=1e-10)
    np.testing.assert_allclose((v**2).sum((1, 2)), (w**2).sum((1, 2)), rtol=1e-12)


def test_fade_number_matches_the_cylinder():
    assert abs(sim.fade_number(False) / 5.7832 - 1) < 0.01


def test_same_seed_same_answer():
    a, b = (sim.walk(jax.random.key(3), 5.0, 0.1, 20, 16, 50, 2) for _ in range(2))
    assert (a == b).all()
