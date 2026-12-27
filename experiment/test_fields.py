"""The marking of the WarpX check, on made-up results, and its exact answer against the textbook one."""
import numpy as np
from scipy.optimize import newton
from scipy.special import wofz
from . import fields


def test_exact_matches_the_textbook_root():
    t = np.linspace(0, 14, 1401); y = fields.exact(10.0, t); z = newton(lambda z: 1 + 10 * (1 + z * 1j * np.sqrt(np.pi) * wofz(z)), 2.6 - .05j); w = z * np.sqrt(2)
    m = t > 5; A = np.c_[np.exp(-1j * w * t[m]).real, np.exp(-1j * w * t[m]).imag]; left = y[m] - A @ np.linalg.lstsq(A, y[m], rcond=None)[0]; assert np.abs(left).max() < 2e-3


def fake(noise, slow=1.0):
    rng, out = np.random.default_rng(1), []
    for j in fields.jobs("full"):
        t = np.linspace(0, fields.SPAN[j["ratio"]], 401); out.append(dict(j, t=t[1:].tolist(), ring=(fields.exact(j["ratio"], t * slow)[1:] + noise * rng.normal(size=400)).tolist()))
    return {x["id"]: x["ok"] for x in fields.judge(out)[0]}


def test_marks():
    assert all(fake(.003).values()); assert not fake(.003, 1.03)["F1"] and fake(.003, 1.03)["F4"]; assert not fake(.05)["F5"]


def grid(ratio, bump, T, nt=200, nx=32, nv=256):
    """A second method with no random ions: the same equations solved on a grid of places and speeds."""
    from scipy.interpolate import CubicSpline
    x = np.arange(nx) * 2 * np.pi / nx; v = np.linspace(-7, 7, nv); h = T / nt; k = np.fft.rfftfreq(nx, 1 / nx); f = (1 + bump * np.cos(x))[:, None] * np.exp(-v * v / 2) / np.sqrt(2 * np.pi); out = []
    coast = lambda f: np.fft.irfft(np.fft.rfft(f, axis=0) * np.exp(-.5j * k[:, None] * v[None] * h), nx, axis=0)
    push = lambda f: -ratio * np.fft.irfft(1j * k * np.fft.rfft(np.log(f.sum(1) * (v[1] - v[0]))), nx)
    for _ in range(nt):
        f = coast(f); a = push(f); f = coast(np.array([CubicSpline(v, f[i])(np.clip(v - a[i] * h, -7, 7)) for i in range(nx)])); out.append(2 * np.mean(push(f) * np.sin(x)) / ratio)
    return np.array(out)


def test_a_second_method_agrees_and_the_bump_is_small_enough():
    T = fields.SPAN[10.0]; y = fields.exact(10.0, np.linspace(0, T, 201))[1:]; b = fields.BUMP
    assert np.sqrt(np.mean(((grid(10.0, b, T) - grid(10.0, -b, T)) / 2 / b - y) ** 2)) < .005
