"""The tight tests of the real model (docs/PREDICTIONS.md, T1 to T9), run on model/ions.c itself.

    python -m experiment.real --part 0 --parts 4 --out parts     a quarter of the work, for one of four computers
    python -m experiment.real --judge parts --where github --out runs     put the parts together and mark them
    add --size quick for a smoke test, which can never count as a result
"""
import os
for _k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"): os.environ.setdefault(_k, "1")  # must come before numpy: the jobs already fill every core, and extra threads made the swirl runs ten times slower
import argparse, ctypes, datetime, json, math, os, pathlib, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numpy as np
from . import across, exact, fields, swirls, tip, waves
from .run import machine, save, targets

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ctypes.c_double
WINDOW, STEP, GROUP = 2.0, 0.0005, 512        # collision times watched, collision times per step, ions in a group
X = (5.0, 10.0, 20.0, 40.0)
LENGTHS, STEP2, SIZE2, AMP, TIME2 = (math.sqrt(800), 40.0), 0.002, 64, 0.2, 300.0  # method 2: slab lengths, step, group, stripe, time
# groups in thousands for each x, for the step and group checks; method 2 repeats for each length, ions
SIZES = dict(quick=dict(base={5.0: .4, 10.0: .4, 20.0: .4, 40.0: .4}, check=.2, repeats=(2, 2), ions=65536, coarse=8),
             full=dict(base={5.0: 240, 10.0: 200, 20.0: 200, 40.0: 200}, check=120, repeats=(36, 72), ions=262144, coarse=1))
CHUNKS = 16  # each point is split into this many separate jobs, with their own random numbers


def library():
    subprocess.run([str(ROOT / "model" / "build.sh")], check=True)
    lib = ctypes.CDLL(str(ROOT / "model" / "ions.so")); lib.column.restype = ctypes.POINTER(D); return lib


def jobs(size):
    z, c, out = SIZES[size], SIZES[size]["coarse"], []
    def walk(tag, x, k, h=STEP, n=GROUP, on=1):
        for i in range(CHUNKS): out.append(dict(kind="walk", tag=tag, x=x, h=h * c, n=n, on=on, batches=max(1, round(k * 1000 / CHUNKS / 16))))
    for x, k in z["base"].items(): walk("base", x, k)
    walk("half step", 5.0, z["check"], h=STEP / 2); walk("double group", 5.0, z["check"], n=2 * GROUP); walk("control", 5.0, .3, on=0)
    for LEN, r in zip(LENGTHS, z["repeats"]): out += [dict(kind="stripe", length=LEN, h=STEP2 * c, ions=z["ions"]) for _ in range(r)]
    out += [dict(kind="single"), dict(kind="invariants", dt=.05), dict(kind="invariants", dt=.025), dict(kind="frc", ions=20000 // c)]
    return [dict(j, i=i) for i, j in enumerate(out)]


def group_jobs(size):
    """The closer look at group size (R1 to R3): the same point twice, with 512 and with 1,024 ions in a group."""
    c, k, m = (8, 1, 16) if size == "quick" else (1, 1000, 64)
    return [dict(kind="walk", tag=t, x=5.0, h=STEP * c, n=n, on=1, batches=max(1, round(k * 1000 / m / 16)), i=q * m + i) for q, (t, n) in enumerate((("base", GROUP), ("double group", 2 * GROUP))) for i in range(m)]


def group_judge(res):
    q = exact.wander(5.0, WINDOW * 5) / (WINDOW * 5); v = {}
    for t in ("base", "double group"):
        s = np.sum([r["sums"] for r in res if r["tag"] == t], 0); m = s[0] / s[2]; v[t] = (m / q, math.sqrt((s[1] / s[2] - m * m) / s[2]) / q)
    a, b = v["base"], v["double group"]; move, luck = b[0] / a[0] - 1, math.hypot(a[1], b[1])
    T = [("R1", "Double the group gives the same answer", abs(move) < .005, f"moves it {100 * move:+.2f}%, give or take {100 * luck:.2f}%"),
        ("R2", "Both still match the exact answer", max(abs(a[0] - 1), abs(b[0] - 1)) < .01, f"{100 * (a[0] - 1):+.2f}% and {100 * (b[0] - 1):+.2f}%"),
        ("R3", "Luck is too small to matter", luck < .002, f"{100 * luck:.2f}%")]
    return [dict(id=i, name=n, ok=bool(ok), result=t) for i, n, ok, t in T], dict(base=a, double_group=b)


def do(lib, j, base):
    t0 = time.time(); lib.seed(ctypes.c_uint32(base * 100003 + j["i"]))
    if j["kind"] == "walk":
        steps, o = round(WINDOW / j["h"]), (D * 3)()
        assert lib.wander(D(j["x"]), D(j["h"]), j["n"], steps, j["batches"], j["on"], o) == 0
        r = dict(sums=list(o))
    elif j["kind"] == "waves":
        o, st = (D * 26)(), round(j["T"] / j["dt"])
        assert lib.waves(D(j["rho"] or 1e-6), j["one"], D(j["drift"]), D(j["drift"] / j["K"] if j["K"] else 0), j["broad"], j["N"], D(j["dt"]), st, j["batches"], o) == 0
        r = dict(sums=list(o))
    elif j["kind"] == "fields": r = fields.do(j, base)
    elif j["kind"] == "across": r = across.do(j, base)
    elif j["kind"] == "swirls": r = swirls.do(j, base)
    elif j["kind"] == "stripe":
        every = round(TIME2 / 10 / j["h"] / 40 / 5) * 5; o = (D * 41)()
        assert lib.stripe(D(10.0), D(j["h"]), j["ions"], SIZE2, every * 40, every, D(j["length"]), D(AMP), o) == 0
        t = np.arange(41) * every * j["h"] * 10
        r = dict(chi=float(-np.polyfit(t, np.log(np.array(o)), 1)[0] * 1.5 / (2 * math.pi / j["length"]) ** 2), t=t.tolist(), height=list(o))
    else:
        M = machine(); vth = M["rho"] / 0.066; col = lambda i, n: np.ctypeslib.as_array(lib.column(i), (n,)).copy()
        if j["kind"] == "single":  # one ion, uniform field: size of the circle and time to go round
            lib.load(1, D(M["k"]), D(vth)); ys, vs = [], []
            for i, v in enumerate((0, 0, vth)): lib.column(3 + i)[0] = v
            for _ in range(20000): lib.follow(0, 1, 1, D(.05), 1); ys.append(lib.column(1)[0]); vs.append(lib.column(5)[0])
            up = [i - vs[i] / (vs[i] - vs[i - 1]) for i in range(1, len(vs)) if vs[i - 1] < 0 <= vs[i]]
            r = dict(orbit=(max(ys) - min(ys)) / 2 / vth - 1, period=(up[-1] - up[0]) / (len(up) - 1) * .05 / (2 * math.pi) - 1)
        elif j["kind"] == "invariants":
            n, dt = 2000, j["dt"]; lib.load(n, D(M["k"]), D(vth)); lib.measure(D(dt)); E0, L0, e, m = col(6, n), col(7, n), 0, np.zeros(n)
            for _ in range(400):
                kept = lib.follow(0, n, round(2.5 / dt), D(dt), 0); lib.measure(D(dt)); ok = col(3, n) != 0
                e, m = max(e, abs(col(6, n) / E0 - 1)[ok].max()), np.maximum(m, abs(col(7, n) - L0) / .125)
            r = dict(energy=float(e), momentum=m.tolist(), stayed=ok.tolist())
        else:
            n = j["ions"]; lib.load(n, D(M["k"]), D(vth)); inside = [lib.follow(0, n, 200, D(.05), 0) / n for _ in range(100)]
            r = dict(inside=inside, every=200 * .05 / M["omega"])
    r["seconds"] = time.time() - t0; print(j["kind"], j.get("tag", j.get("length", "")), j.get("x", ""), f"{r['seconds']:.0f} s", flush=True)
    return dict(j, **r)


def judge(res):
    """T1 to T9, exactly as written in PREDICTIONS.md."""
    def walk(tag, x):
        s = np.sum([r["sums"] for r in res if r["kind"] == "walk" and r["tag"] == tag and r["x"] == x], 0); m = s[0] / s[2]
        q = exact.wander(x, WINDOW * x) / (WINDOW * x); return m / q, math.sqrt((s[1] / s[2] - m * m) / s[2]) / q
    def stripe(L):
        v = np.array([r["chi"] for r in res if r["kind"] == "stripe" and r["length"] == L]) / exact.chi(10.0); return v.mean(), v.std(ddof=1) / math.sqrt(len(v))
    one, a, b = next(r for r in res if r["kind"] == "single"), *[r for r in res if r["kind"] == "invariants"]
    both = np.array(a["stayed"]) & np.array(b["stayed"]); ma, mb = (float(np.sqrt(np.mean(np.array(q["momentum"])[both] ** 2))) for q in (a, b))  # typical worst error of the ions that stayed in both runs
    base = {x: walk("base", x) for x in X}; half, double, control = walk("half step", 5.0), walk("double group", 5.0), walk("control", 5.0)[0]
    s1, s2 = (stripe(L) for L in LENGTHS); two = 2 * s2[0] - s1[0], math.hypot(2 * s2[1], s1[1])  # error falls as 1 / length^2, and 800 is half of 1600
    mean = np.mean([m for m, _ in base.values()]); S, M = exact.matrices(2); r = np.sqrt(np.diag(S)); A = M / np.outer(r, r)
    book = max(abs((A @ A).trace() / 2.704489796 - 1), abs(np.linalg.det(A) ** 2 / .677093878 - 1), abs(S[0, 0] ** 2 * np.linalg.inv(M)[0, 0] / 3.90625 - 1))
    terms = max(abs(exact.chi(x, 12) / exact.chi(x, 16) - 1) for x in X); err = max(e for _, e in base.values()); pc = lambda v: f"{100 * (v - 1):+.2f}%"
    T = [("T1", "One ion circles correctly", max(abs(one["orbit"]), abs(one["period"])) < 5e-4, f"size {100 * one['orbit']:+.3f}%, time {100 * one['period']:+.3f}%"),
        ("T2", "Energy and momentum are kept", max(a["energy"], b["energy"]) < 1e-12 and ma < 5e-4 and 3.8 < ma / mb < 4.2, f"energy {a['energy']:.0e}, momentum {100 * ma:.3f}%, {ma / mb:.2f}x smaller at half the step"),
        ("T3", "Heat leak matches the exact answer", all(abs(m - 1) < .01 for m, _ in base.values()), ", ".join(f"{pc(m)} at {x:.0f}" for x, (m, _) in base.items())),
        ("T4", "No lean one way across all four", abs(mean - 1) < .005, f"average {pc(mean)}"),
        ("T5", "A second method agrees", abs(two[0] - 1) < .02, f"{pc(two[0])}, give or take {100 * two[1]:.2f}%"),
        ("T6", "Finer settings give the same answer", max(abs(half[0] / base[5.0][0] - 1), abs(double[0] / base[5.0][0] - 1)) < .01, f"half step moves it {pc(half[0] / base[5.0][0])}, double group {pc(double[0] / base[5.0][0])}"),
        ("T7", "No leak with collisions off", control < 1e-6, f"{control:.0e} of normal"),
        ("T8", "The exact answer is itself right", book < 1e-6 and terms < 1e-4, f"gives Braginskii's numbers back to {book:.0e}, settled to {terms:.0e}"),
        ("T9", "Luck is too small to matter", err < .003, f"at most {100 * err:.2f}%")]
    return [dict(id=i, name=n, ok=bool(ok), result=t) for i, n, ok, t in T], dict(method1={str(int(x)): v for x, v in base.items()}, half_step=half, double_group=double, method2={"28.3": s1, "40": s2, "long": two}, control=control, exact={str(int(x)): exact.chi(x) for x in X}, one_ion=one["orbit"], kept=next(r for r in res if r["kind"] == "frc")["inside"][-1])


def swirl(j, base):
    t0 = time.time(); r = tip.work(j) if j["kind"] == "tip" else {**j, **swirls.do(j, base)}
    if j["kind"] == "tip": r["seconds"] = time.time() - t0; print(j["tag"], j["ring"], f"{r['seconds']:.0f} s", flush=True)
    return r


def heavy(j):
    if j["kind"] != "tip": return -j["T"] * j["kw"].get("nx", 4) ** 2 / j["kw"].get("dt", .1)
    k = j["kw"]; return -k["T"] / k["size"] ** 2 * k.get("nr", 48) ** 4 * k.get("ions", 1) / k.get("safe", 2.5) if k else 0


SUITES = dict(tight=(jobs, judge, "Does the real model get known heat leakage exactly right?"), group=(group_jobs, group_judge, "Does the size of the ion groups change the answer?"), waves=(waves.jobs, waves.judge, "Do big ion orbits average out turbulence?"), fields=(fields.jobs, fields.judge, "Can we trust the code that lets the plasma make its own fields?"), across=(across.jobs, across.judge, "Do cross-field waves and a growing instability come out right?"), swirls=(swirls.jobs, swirls.judge, "How big are the swirls the plasma makes by itself?"), push=(swirls.push_jobs, swirls.push_judge, "Can a flow pushed from outside stop the swirls?"), tip=(tip.jobs, tip.judge, "Does a plasma ring tip over as fast as published?"), trials=(swirls.trials, None, "Look-only runs, never marked"))


def main():
    p = argparse.ArgumentParser(); p.add_argument("--part", type=int, default=0); p.add_argument("--parts", type=int, default=1); p.add_argument("--judge"); p.add_argument("--suite", choices=SUITES, default="tight"); p.add_argument("--size", choices=SIZES, default="full")
    p.add_argument("--where", default="claude"); p.add_argument("--seed", type=int, default=1); p.add_argument("--out", default="parts"); p.add_argument("--note", default=""); p.add_argument("--cores", type=int, default=os.cpu_count())
    a = p.parse_args(); make, mark, title = SUITES[a.suite]; git = lambda *c: subprocess.run(["git", *c], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    stamp = dict(suite=a.suite, size=a.size, seed=a.seed, git_commit=git("rev-parse", "HEAD"), uncommitted=bool(git("status", "--porcelain", "--", "experiment", "model")))
    if not a.judge:
        lib, t0 = library(), time.time(); mine = [j for j in make(a.size) if j["i"] % a.parts == a.part]
        solo = [j for j in mine if j["kind"] not in ("walk", "stripe", "waves", "fields", "across", "swirls", "tip")]; rest = [j for j in mine if j not in solo]  # the orbit tests share one set of arrays
        res = [do(lib, j, a.seed) for j in solo]
        if a.suite in ("swirls", "trials", "push", "tip"):  # all Python, so threads would queue behind each other
            with ProcessPoolExecutor(a.cores) as ex: res += ex.map(swirl, sorted(rest, key=heavy), [a.seed] * len(rest))
        else:
          with ThreadPoolExecutor(a.cores) as ex: res += ex.map(lambda j: do(lib, j, a.seed), sorted(rest, key=lambda j: j["kind"] != "stripe"))
        out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True); (out / f"part-{a.part}-of-{a.parts}.json").write_text(json.dumps(dict(stamp, minutes=(time.time() - t0) / 60, results=res))); return
    parts = [json.loads(f.read_text()) for f in sorted(pathlib.Path(a.judge).rglob("part-*.json"))]; make, mark, title = SUITES[parts[0].get("suite", "tight")]; res = sorted((r for q in parts for r in q["results"]), key=lambda r: r["i"]); first = parts[0]
    assert [r["i"] for r in res] == [j["i"] for j in make(first["size"])], "some parts are missing"
    assert all(q[k] == first[k] for q in parts for k in ("size", "seed", "git_commit") + (("suite",) if "suite" in first else ())), "the parts come from different runs"
    tests, numbers = mark(res); quick = first["size"] == "quick"; ok = all(t["ok"] for t in tests) and not quick; now = datetime.datetime.now(datetime.timezone.utc)
    rid = f"{now:%Y%m%d-%H%M}-{a.where}" + ("-quick" if quick else "") + "-" + first.get("suite", "tight")
    man = dict(id=rid, date=now.isoformat(timespec="seconds"), where=a.where, question="Phase 2, tight", stage=3, note=a.note, title=title, evidence_level=1 if ok else 0, passed=ok, **{k: first[k] for k in stamp if k in first},
        minutes=round(sum(q["minutes"] for q in parts), 1), ions=int(sum(r["sums"][2] * r["n"] if r["kind"] == "walk" else r["sums"][20] if r["kind"] == "waves" else r.get("ions", 0) for r in res)), parameters=dict(x=X, step=STEP, group=GROUP, window=WINDOW, step2=STEP2, lengths=LENGTHS, stripe=AMP, coarse=SIZES[first["size"]]["coarse"]), units="gyroradius, 1 / gyrofrequency",
        assumptions=["Ions only, one species", "Uniform magnetic field, no electric field, no turbulence", "Collisions sped up: 5 to 40 radians of gyration per collision time, against tens of millions in a reactor", "Constant Coulomb logarithm"], not_modelled=["electrons", "turbulence", "self-made fields", "fusion"], tests=tests, numbers=numbers, targets=targets())
    if first.get("suite") == "waves":
        man.update(question="A1", stage=4, finding=numbers["finding"], units="1 / gyrofrequency, eddy size", parameters=dict(ratios=waves.RATIOS, strengths=waves.STRENGTHS, waves=64, drift=.02), not_modelled=["electrons", "waves the plasma makes itself", "collisions", "the reactor's field shape", "fusion"],
            assumptions=["Made-up random electric waves, the same whatever the ions do", "Uniform magnetic field, waves across it only", "Waves of many sizes, spread as a bell curve", "Every ion meets its own random waves"]); man.pop("targets")
    if first.get("suite") in ("swirls", "push"):
        man.update(question="A3", stage=6, finding=numbers["finding"], units="orbit size, slope length / thermal speed", parameters=dict(tilts=swirls.TILTS, **swirls.MAIN, **(dict(strong_shear=swirls.SHEAR, weak_shear=swirls.WEAK) if first["suite"] == "push" else {})), not_modelled=["electrons as particles", "curved field lines", "magnetic wobble", "collisions between ions, beyond a little smoothing", "edges", "the reactor's shape", "fusion"],
            assumptions=["Ions averaged round their orbits (gyrokinetic), which needs orbits much smaller than the temperature slope", "Even density, a steady temperature slope, a straight tilted field", "Electrons at one temperature, smoothed along the field, as hot as the ions"]); man.pop("targets")
    if first.get("suite") == "tip":
        man.update(question="A4", stage=6, finding=numbers["finding"], units="speed / half length of the ring", parameters=dict(paper=tip.PAPER, sizes=tip.SIZE, changes=tip.CHANGES), not_modelled=["electrons as particles", "a ring that spins", "what happens after it has tipped a long way", "collisions", "fusion"],
            assumptions=["Changes stay small and go once round the ring", "Electrons are a massless fluid at one temperature", "Ions start still, at one temperature", "A thin even gas outside, in a metal can"]); man.pop("targets")
    if first.get("suite") == "across":
        man.update(question="A3, second step", stage=6, finding=numbers["finding"], units="1 / gyrofrequency, gyroradius", parameters=dict(code="WarpX 26.12, hybrid solver", bump=across.BUMP, seed_twist=across.SEED, hot=across.HOT, beta=across.BETA), not_modelled=["electrons as particles", "turbulence", "collisions", "the reactor's shape", "fusion"],
            assumptions=["Electrons are a massless fluid at one fixed temperature", "Uniform plasma and field", "One wavelength at a time", "No resistance"]); man.pop("targets")
    if first.get("suite") == "fields":
        man.update(question="A3, first step", stage=6, finding=numbers["finding"], units="1 / (wavenumber x thermal speed), start of the bump", parameters=dict(code="WarpX 26.12, hybrid solver", ratios=fields.RATIOS, bump=fields.BUMP), not_modelled=["electrons as particles", "turbulence", "collisions", "the reactor's shape", "fusion"],
            assumptions=["Electrons are a fluid at one fixed temperature", "Uniform plasma and field, waves along the field", "No resistance"]); man.pop("targets")
    st = next((r for r in res if r["kind"] == "stripe"), None); past = [(f"{what}, {r['tag']}, tilt {r['tilt']:g}, start {r['seed']}", unit, [q[c] for q in r["rows"]]) for r in res if "rows" in r and r["kind"] != "tip" for what, unit, c in (("heat leak", "orbit^2 x thermal speed / slope length", 1), ("wavenumber", "1 / orbit", 2))]
    if first.get("suite") == "tip": past = [(f"size of the tipping, {r['tag']}, {r['ring']}", "any", [q[1] for q in r["rows"]]) for r in res if "rows" in r]
    save(a.out, rid, man, [("time", "1/gyrofrequency", st["t"]), ("stripe height", "of mean temperature", st["height"])] if st else past)
    print(json.dumps(dict(tests=tests, numbers=numbers), indent=1)); sys.exit(0 if ok or quick else 3)


if __name__ == "__main__":
    main()
