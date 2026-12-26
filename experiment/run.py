"""Runs the whole Phase 2 check and saves it as folders the control room can read.

    python -m experiment.run --where claude --out runs            the real thing, about 15 minutes on 4 cores
    python -m experiment.run --where github --size quick --out x  a two-minute smoke test, never counted as a result

Each test in docs/PREDICTIONS.md is a list of small independent jobs, shared out over the cores.
"""
import argparse, datetime, json, math, os, pathlib, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np

REF = dict(B=5.0, radius=0.066, length=1.24, keV=32.0, density=4.9e19, mass=2.5)  # spec section 11
SEEDS = 5
STEP = 0.001   # time step / collision time, method 1. Found by halving it until the answer settled (RESEARCH_LOG)
STEP2 = 0.002  # the same for method 2
SIZES = {  # groups of 64 ions, windows; ions in the stripe, stripe run time; FRC ions
    "quick": dict(groups=100, windows=1, ions=8192, time=20, frc=2000, coarse=10),
    "full": dict(groups=2000, windows=2, ions=131072, time=200, frc=100000, coarse=1),
    "big": dict(groups=16000, windows=4, ions=1048576, time=300, frc=1000000, coarse=1),
}
LENGTH = 40.0  # gyroradii


def jobs(z, STEP=STEP):
    out = [dict(kind="walk", tag="base", x=x, seed=s, step=STEP, groups=z["groups"]) for x in (5., 10., 20., 40.) for s in range(SEEDS)]
    out += [dict(kind="walk", tag=t, x=10., seed=100 + s, step=STEP * a, groups=int(z["groups"] * b)) for t, a, b in (("half step", .5, 1), ("double ions", 1, 2)) for s in range(3)]
    out += [dict(kind="walk", tag="control", x=10., seed=0, step=STEP, groups=z["groups"], on=False)]
    st = dict(kind="stripe", x=10., step=STEP2, ions=z["ions"], group=64)
    out += [dict(st, tag="base", seed=s) for s in range(SEEDS)]
    for tag, extra in (("half step", dict(step=STEP2 / 2)), ("double ions", dict(ions=2 * z["ions"])), ("double resolution", dict(group=32))):
        out += [dict(st, tag=tag, seed=100 + s, **extra) for s in range(3)]
    out += [dict(st, tag="control", seed=0, on=False)]
    out += [dict(kind="single"), dict(kind="invariants", dt=0.05), dict(kind="invariants", dt=0.025), dict(kind="frc", ions=z["frc"], seed=0)]
    return out


def machine():
    e, u = 1.602176634e-19, 1.66053907e-27
    m = REF["mass"] * u
    w = e * REF["B"] / m
    return dict(omega=w, rho=math.sqrt(REF["keV"] * 1e3 * e / m) / w, k=REF["length"] / 2 / REF["radius"])


def do(j, z, base):
    import jax, jax.numpy as jnp
    from . import sim
    key = jax.random.key(base + j.get("seed", 0))
    c, on = z["coarse"], j.get("on", True)
    if j["kind"] == "walk":
        dt = j["step"] * j["x"] * c
        r = sim.walk(key, j["x"], dt, j["groups"], 64, int(round(2 * j["x"] / dt)), z["windows"], on)
        return dict(chi=float(np.mean(np.asarray(r, float))))
    if j["kind"] == "stripe":
        dt = j["step"] * j["x"] * c
        steps = int(round(z["time"] / dt))
        every = max(5, steps // 40 // 5 * 5)
        h = np.asarray(sim.stripe(key, j["x"], dt, j["ions"], j["group"], steps // every * every, every, LENGTH, on=on), float)
        return dict(chi=float(sim.chi_from_fade(h, dt, every, LENGTH)), t=(np.arange(len(h)) * every * dt).tolist(), height=h.tolist())
    M = machine()
    vth = M["rho"] / REF["radius"]
    if j["kind"] == "single":  # one ion, uniform field
        dt, v, y, ys, vs = 0.05, jnp.array([[0., 0., vth]]), 0.0, [], []
        for _ in range(2000):
            v = sim.boris(v, jnp.array([1., 0., 0.]), dt)
            y += float(v[0, 1]) * dt
            ys.append(y); vs.append(float(v[0, 2]))
        up = [i for i in range(1, 2000) if vs[i - 1] < 0 <= vs[i]]
        cross = [i - vs[i] / (vs[i] - vs[i - 1]) for i in up]
        return dict(orbit=(max(ys) - min(ys)) / 2 / vth - 1, period=(cross[-1] - cross[0]) / (len(cross) - 1) * dt / (2 * math.pi) - 1)
    if j["kind"] == "invariants":
        p, v = sim.load_frc(key, 2000, M["k"], vth)
        n = int(1000 / j["dt"])
        _, inside, en, L = (np.asarray(a) for a in sim.orbits(p, v, M["k"], j["dt"], n, int(2.5 / j["dt"])))
        keep = inside[-1]
        return dict(energy=float(np.abs(en[:, keep] / en[0, keep] - 1).max()), momentum=float((np.abs(L - L[0])[:, keep]).max() / 0.125), kept=float(keep.mean()))
    p, v = sim.load_frc(key, j["ions"], M["k"], vth)
    _, inside, _, _ = sim.orbits(p, v, M["k"], 0.05, 20000 // c, 200)
    path, alive, _, _ = sim.orbits(p[:300], v[:300], M["k"], 0.05, 2000, 10)
    path = np.where(np.asarray(alive)[..., None], np.asarray(path), np.nan).astype("<f4")
    return dict(inside=np.asarray(inside).mean(1).tolist(), every=200 * 0.05 / M["omega"], path=path)


def share(j, a, base, tmp):
    f = tmp / f"{j['i']}.npz"
    env = dict(os.environ, XLA_FLAGS="--xla_cpu_multi_thread_eigen=false intra_op_parallelism_threads=1", XLA_PYTHON_CLIENT_PREALLOCATE="false")
    t = time.time()
    subprocess.run([sys.executable, "-m", "experiment.run", "--job", json.dumps(j), "--size", a.size, "--seed", str(base), "--out", str(f)], check=True, env=env)
    d = np.load(f, allow_pickle=False)
    r = json.loads(str(d["r"]))
    if "path" in d: r["path"] = d["path"]
    print(f"{j['kind']} {j.get('tag', '')} x={j.get('x', '')} seed={j.get('seed', '')}: {r.get('chi', '')} ({time.time() - t:.0f} s)", flush=True)
    return dict(j, **r)


def judge(res):
    """The tests in PREDICTIONS.md, exactly as locked."""
    from .sim import chi_theory
    def of(kind, tag, x=10.):
        v = np.array([r["chi"] for r in res if r["kind"] == kind and r["tag"] == tag and r["x"] == x]) / chi_theory(x)
        return float(v.mean()), float(v.std(ddof=1) / math.sqrt(len(v))) if len(v) > 1 else 0.0
    one, a, b = next(r for r in res if r["kind"] == "single"), *[r for r in res if r["kind"] == "invariants"]
    m1 = {x: of("walk", "base", x) for x in (5., 10., 20., 40.)}
    m2 = of("stripe", "base")
    conv = {f"{k}, {t}": of(k, t)[0] / of(k, "base")[0] - 1 for k in ("walk", "stripe") for t in ("half step", "double ions", "double resolution") if (k, t) != ("walk", "double resolution")}
    ctl = {k: of(k, "control")[0] for k in ("walk", "stripe")}
    pc = lambda v: f"{100 * v:+.1f}%"
    tests = [
        ("P1", "One ion circles correctly", max(abs(one["orbit"]), abs(one["period"])) < 0.002, f"orbit {100 * one['orbit']:+.3f}%, period {100 * one['period']:+.3f}%"),
        ("P2", "Energy and momentum are kept", a["energy"] < 1e-9 and a["momentum"] < 0.01 and a["momentum"] / b["momentum"] > 3, f"energy error {a['energy']:.0e}, momentum error {100 * a['momentum']:.2f}%, {a['momentum'] / b['momentum']:.1f}x smaller at half the step"),
        ("P3", "Heat leak matches theory", all(abs(m - 1) < 0.05 for m, _ in m1.values()), ", ".join(f"{pc(m - 1)} at {x:.0f}" for x, (m, _) in m1.items())),
        ("P4", "A second method agrees", abs(m2[0] - 1) < 0.10, f"{pc(m2[0] - 1)} from theory, give or take {100 * m2[1]:.1f}%"),
        ("P5", "Finer settings give the same answer", max(map(abs, conv.values())) < 0.10, f"largest change {100 * max(map(abs, conv.values())):.1f}%"),
        ("P6", "No leak with collisions off", max(map(abs, ctl.values())) < 0.01, f"{100 * abs(ctl['walk']):.2f}% and {100 * abs(ctl['stripe']):.2f}% of normal"),
    ]
    return [dict(id=i, name=n, ok=bool(ok), result=r) for i, n, ok, r in tests], dict(theory=1.0, method1={str(int(x)): v for x, v in m1.items()}, method2=m2, convergence=conv, control=ctl)


def targets():
    """How slow must heat leak at the reference design? The spec's number was for a cylinder; an FRC is stricter."""
    from .sim import fade_number
    M, tau = machine(), 2.6
    n_i = REF["density"]
    nu = 4.8e-8 * n_i * 1e-6 * 17 / math.sqrt(REF["mass"]) / (REF["keV"] * 1e3) ** 1.5
    N = fade_number(True, M["k"])
    return dict(hold_time_s=tau, cylinder=REF["radius"] ** 2 / (5.783 * tau), frc=REF["radius"] ** 2 / (N * tau), N=N, ion_classical=2 * M["rho"] ** 2 * nu, omega_tau=M["omega"] / nu, unit="m2/s")


def save(out, rid, man, series, path=None):
    d = pathlib.Path(out) / rid
    d.mkdir(parents=True, exist_ok=True)
    chan, blob, at = [], b"", 0
    for name, unit, v in series:
        v = np.asarray(v, "<f4")
        chan.append(dict(name=name, unit=unit, offset=at, count=len(v)))
        blob += v.tobytes(); at += len(v)
    (d / "series.bin").write_bytes(blob)
    if path is not None:
        (d / "orbits.bin").write_bytes(path.tobytes())
        man["orbits"] = dict(file="orbits.bin", type="float32 little-endian", shape=list(path.shape), axes=["frame", "ion", "x y z in plasma radii, x along the machine"], lost="NaN")
    man["series"] = dict(file="series.bin", type="float32 little-endian", channels=chan)
    (d / "manifest.json").write_text(json.dumps(man, indent=1) + "\n")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--where", choices=["claude", "github", "kaggle", "pc"], default="pc"); p.add_argument("--size", choices=SIZES, default="full")
    p.add_argument("--seed", type=int, default=0); p.add_argument("--out", default="runs"); p.add_argument("--job"); p.add_argument("--finer", type=int, default=1, help="divide method 1's time step by this"); p.add_argument("--note", default=""); p.add_argument("--cores", type=int, default=os.cpu_count())
    a = p.parse_args(); z = SIZES[a.size]
    if a.job:
        r = do(json.loads(a.job), z, a.seed); path = r.pop("path", None)
        np.savez(a.out, r=json.dumps(r), **({} if path is None else dict(path=path))); return
    t0, now = time.time(), datetime.datetime.now(datetime.timezone.utc)
    git = lambda *c: subprocess.run(["git", *c], capture_output=True, text=True).stdout.strip()
    rid = f"{now:%Y%m%d-%H%M}-{a.where}" + ("-quick" if a.size == "quick" else "")
    # results are kept as they finish, so a run that is cut off carries on where it stopped (Kaggle sessions are time-limited)
    tmp = pathlib.Path(a.out) / ".parts" / (f"{a.size}-{a.seed}" + (f"-finer{a.finer}" if a.finer > 1 else "")); tmp.mkdir(parents=True, exist_ok=True)
    todo = [dict(j, i=i) for i, j in enumerate(jobs(z, STEP / a.finer))]
    def one(j):
        f = tmp / f"{j['i']}.npz"
        if f.exists():
            d = np.load(f); r = dict(j, **json.loads(str(d["r"])))
            if "path" in d: r["path"] = d["path"]
            return r
        return share(j, a, a.seed, tmp)
    slow = sorted(todo, key=lambda j: -(j["kind"] == "stripe") * j.get("ions", 0) / j.get("step", 1))
    with ThreadPoolExecutor(a.cores) as ex: res = sorted(ex.map(one, slow), key=lambda r: r["i"])
    tests, numbers = judge(res)
    ok = all(t["ok"] for t in tests) and a.size != "quick"
    man = dict(id=rid + "-collisions", date=now.isoformat(timespec="seconds"), where=a.where, size=a.size, question="Phase 2", stage=3, note=a.note, title="Does the simulator reproduce known heat leakage?",
        evidence_level=1 if ok else 0, passed=ok, git_commit=git("rev-parse", "HEAD"), uncommitted=bool(git("status", "--porcelain", "--", "experiment")), seed=a.seed, minutes=round((time.time() - t0) / 60, 1),
        ions=sum(r["groups"] * 64 if r["kind"] == "walk" else r.get("ions", 0) for r in res), parameters=dict(z, x=[5, 10, 20, 40], step=STEP / a.finer, step2=STEP2, stripe_length=LENGTH, seeds=SEEDS), units="gyroradius, 1 / gyrofrequency",
        assumptions=["Ions only, one species of mass 2.5 u", "Uniform magnetic field, no electric field, no turbulence", "Collisions sped up: 5 to 40 radians of gyration per collision time, against tens of millions in a reactor", "Constant Coulomb logarithm"],
        not_modelled=["electrons", "turbulence", "self-made fields", "fusion"], convergence=numbers["convergence"], tests=tests, numbers=numbers, targets=targets())
    st = next(r for r in res if r["kind"] == "stripe" and r["tag"] == "base")
    save(a.out, man["id"], man, [("time", "1/gyrofrequency", st["t"]), ("stripe height", "of mean temperature", st["height"])])
    f = next(r for r in res if r["kind"] == "frc")
    save(a.out, rid + "-frc", dict(id=rid + "-frc", date=man["date"], where=a.where, size=a.size, question="A1", stage=3, title="Ions coasting in a calm FRC", evidence_level=0, passed=None, git_commit=man["git_commit"], uncommitted=man["uncommitted"], seed=a.seed, ions=f["ions"], parameters=dict(REF, time_step=0.05), units="SI unless stated",
        assumptions=["Hill's vortex field, which does not respond to the ions", "Constant temperature, density follows the flux", "An ion that crosses the edge is lost at once"], not_modelled=["collisions", "electrons", "turbulence", "electric field", "fusion"], convergence=None,
        kept=f["inside"][-1], microseconds=f["every"] * len(f["inside"]) * 1e6), [("time", "s", np.arange(len(f["inside"])) * f["every"]), ("ions still inside", "fraction", f["inside"])], f["path"])
    print(json.dumps(dict(tests=tests, numbers=numbers, targets=man["targets"], kept=f["inside"][-1]), indent=1)); print("saved", rid, "in", man["minutes"], "min")
    sys.exit(0 if ok or a.size == "quick" else 3)


if __name__ == "__main__":
    main()
