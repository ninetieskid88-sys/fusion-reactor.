"""Look-only, never marked: the same ring in a different code. Does WarpX (3D, whole plasma, other people's code) tip ring RH6 at our speed (about 1.3) or the paper's (0.97)?
Our own engine (tip.py) first finds the smooth pattern of the tipping. That pattern is added, very small, to a whole ring in WarpX, once as it is and once upside down, with the very same ions.
Half the difference of the two runs is the tipping: the noise, which is the same in both, drops out. The pattern only saves waiting. WarpX is free to grow it at its own speed, or not at all.
python -m experiment.cross PART writes parts/cross-PART.json."""
import json, os, pathlib, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.interpolate import RegularGridInterpolator
from . import tilt, tip


class Mode:
    """The tipping pattern, scaled so its field is 1 (in wall fields) at its strongest. Lengths in ion orbits, speeds in heat speeds."""
    def __init__(s, kind, size, p=17, crossings=6.0, **more):
        k = tip.MAIN | dict(kind=kind, size=size, ions=2 ** p, dt=.1, keep=True, nz=192 if kind == "RH6" else 144) | more; u = tip.ring(k)[1]; T = crossings / u["unit"]; o = tip.do(k | dict(T=T, every=T / 60)); s.u, s.rate = u, tip.rate(o); s.P, W, s.c = o["ions_now"]; top = np.abs(o["shape"]).max(); s.W, s.b = W / top, o["shape"] / top
        s.r = (np.arange(k["nr"]) + .5) * u["R"] / k["nr"]; s.z = (np.arange(k["nz"]) + .5) / k["nz"] * u["L"] - u["L"] / 2; s.d = u["dens"](s.P[:, 0], s.P[:, 1])

    def field(s, x, y, z):
        """Its x, y, z parts at any place. Zero outside the can."""
        r = np.hypot(x, y); e = np.where(r > 0, (x + 1j * y) / np.maximum(r, 1e-12), 1); at = np.stack([np.clip(r, s.r[0], s.r[-1]), np.clip(z, s.z[0], s.z[-1])], -1); br, bp, bz = ((RegularGridInterpolator((s.r, s.z), F)(at) * e).real * (r < s.u["R"]) for F in s.b); return br * e.real - bp * e.imag, br * e.imag + bp * e.real, bz

    def ions(s, rng, N, edge, amount):
        """N whole ions picked from the engine's own, so the ring's volume is filled evenly, each put at a random place round the ring. Each stands for a few more or fewer real ones by the pattern there."""
        ok = s.P[:, 0] < edge; q = np.where(ok, s.c / s.d, 0); q /= q.sum(); i = rng.choice(len(q), N, p=q); a = 2 * np.pi * rng.random(N); r, z, vr, vp, vz = s.P[i].T; co, si = np.cos(a), np.sin(a)
        return [r * co, r * si, z], [vr * co - vp * si, vr * si + vp * co, vz], s.c[i] / q[i] / N * (1 + amount * (s.W[i] * np.exp(1j * a)).real)


def speed(a, b):
    """Reading rule, fixed before the GitHub run: take half the difference of the two runs, see how much of the starting tipping pattern is in it (however it has turned), and fit its growth over the whole run.
    In root 2 heat speeds over half length, from the field and from the density. like: how much the difference still looks like the start (1 = the same, 0 = lost in noise)."""
    n = min(len(a["rows"]), len(b["rows"])); t = np.array([r["t"] for r in a["rows"][:n]]); D = (np.array([r["once"] for r in a["rows"][:n]]) - np.array([r["once"] for r in b["rows"][:n]])) / 2; D = D[:, :, 0] + 1j * D[:, :, 1]
    got = np.abs((np.conj(D[:1]) * D).sum(2)); full = np.sqrt((np.abs(D) ** 2).sum(2)); unit = np.sqrt(2) / a["unit"]["half"]
    return dict(speed=[float(np.polyfit(t, np.log(got[:, k]), 1)[0] / unit) for k in (0, 1)], t=t.tolist(), got=(got / got[0]).tolist(), like=(got / full / full[0]).tolist())


RH6 = dict(race=tip.RACE["RH6"], size=tip.SIZE["RH6"], nx=48, nz=160)
RH4 = dict(paper=True, size=tip.SIZE["RH4"], nx=48, nz=112)
BASE = tilt.BASE | dict(te=0.0, thin=.08, floor=.08, eta=2e-4, fine=2e-3, per_cell=12, dt=.1, T=100.0, every=4.0, seed=1, mode=.01)


def pairs():
    """Second round. In the first (GitHub run 53263593988, written up in RESEARCH_LOG) a finer grid and less friction each raised RH6's speed, and field and density disagreed. So here both at once, same reading rule.
    Four lots of ions for RH6, two with even less friction, two lots for RH4, the check on the method."""
    calm = dict(eta=5e-5, fine=5e-4); six, four = RH6 | calm | dict(nx=64, nz=208, T=70.0, per_cell=11), RH4 | calm | dict(nx=64, nz=144, T=110.0, per_cell=11, every=5.0)
    return [("RH6", "fine and calm", six), ("RH6", "second lot of ions", six | dict(seed=2)), ("RH6", "third lot of ions", six | dict(seed=3)), ("RH6", "fourth lot of ions", six | dict(seed=4)),
            ("RH4", "fine and calm", four), ("RH4", "second lot of ions", four | dict(seed=2)), ("RH6", "least friction", six | dict(eta=2e-5, fine=2e-4)), ("RH6", "least friction, second lot", six | dict(eta=2e-5, fine=2e-4, seed=2))]


def find(kind): return Mode("princeton" if kind == "RH4" else "RH6", tip.SIZE[kind], thin=.08, floor=.08)


def both(j, mode, minutes, ex): return [ex.submit(tilt.do, j | dict(mode=way * j["mode"], tag=f"{j['tag']} {way:+d}"), minutes, mode) for way in (1, -1)]


if __name__ == "__main__":
    part, end = int(sys.argv[1]), time.time() + 60 * (float(os.environ.get("TRIAL_MINUTES", 325)) - 8); mine = pairs()[part::4]; out = []; pathlib.Path("parts").mkdir(exist_ok=True)
    with ThreadPoolExecutor(2) as ex: kinds = sorted({k for k, _, _ in mine}); modes = dict(zip(kinds, ex.map(find, kinds)))
    with ThreadPoolExecutor(4) as ex:
        go = [(k, t, both(BASE | j | dict(tag=f"{k} {t}"), modes[k], (end - time.time()) / 60, ex)) for k, t, j in mine]
        for k, t, (p, m) in go:
            p, m = p.result(), m.result(); ok = all(len(r.get("rows", [])) > 3 for r in (p, m)); v = speed(p, m) if ok else None; out.append(dict(ring=k, tag=t, engine=modes[k].rate, **(v or {}), once=[[r["once"] for r in x.get("rows", [])] for x in (p, m)], half=p.get("unit", {}).get("half"), codes=[p["code"], m["code"]], tails=[p.get("tail"), m.get("tail")], flux=[[r["flux"] for r in x.get("rows", [])] for x in (p, m)], books=p.get("books"), seconds=p["seconds"], ions=p.get("ions")))
            pathlib.Path(f"parts/cross-{part}.json").write_text(json.dumps(out)); print(k, t, out[-1].get("speed"), out[-1]["codes"], flush=True)
