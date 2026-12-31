"""Look-only, never marked. Why did the step 6 tipping test miss? Each published ring again with more and more ions, and with the paper's own way of treating the thin gas outside.
If the speed keeps climbing with more ions, the marked run had too few. python -m experiment.settle PART writes parts/settle-PART.json after every ring, so a time limit loses little."""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

SPUN = dict(RH1=(1.6241617765555085, 0.013473365014369985, 1.52), RH2=(1.668946003239469, 0.5086545798655476, 1.326))   # shape.wheel numbers that give their s-bar, length and width
NZ = dict(RH6=192, RH7=272, RH8=272)


def jobs():
    """Second look. The first (GitHub run 52952187496, commit b34f7b4) is written up in RESEARCH_LOG. mins: rough time, so the long ones start first."""
    case = lambda n, p, **k: dict(kind="princeton" if n < "RH6" else "RH6" if n == "RH6" else "RH78", size=tip.SIZE[n], T=tip.LONG[n], nz=NZ.get(n, 144), ions=2 ** p, dt=.1) | k; gas = dict(thin=.001, floor=.1); out = []
    def add(n, tag, mins, kw): out.append(dict(ring=n, tag=tag, mins=mins, kw=kw))
    for n, c in SPUN.items():   # the spinning rings, with more and more ions
        half = tip.wheel(dict(c=c, nr=8, nz=8))[1]
        for p, m in ((17, 3), (19, 10), (21, 40)): add(n, f"2^{p}", m, dict(kind="wheel", size=0.0, c=c, nr=48, nz=154, ions=2 ** p, dt=.1, floor=.1, T=8 / half["unit"], every=8 / half["unit"] / 80))
    add("RH3", "paper's thin gas", 40, case("RH3", 20, **gas)); add("RH4", "paper's thin gas", 130, case("RH4", 21, **gas))
    for p, m in ((19, 70), (21, 190)): add("RH6", f"long can 2^{p}", m, case("RH6", p))
    add("RH6", "long can, paper's thin gas, small steps", 140, case("RH6", 19, safe=1.0, **gas)); add("RH8", "long can 2^19", 200, case("RH8", 19, T=900.0))
    for tag, k in (("as before", {}), ("half steps", dict(dt=.05)), ("friction x5", dict(eta=1e-3, hyp=1e-2)), ("finer", dict(nr=80, nz=448)), ("paper's thin gas", gas)): add("RH7", "long can 2^20, " + tag, 60 * (2 if tag in ("half steps", "finer") else 1), case("RH7", 20, **k))
    for i, (size, q, was) in enumerate(json.loads(pathlib.Path(__file__).with_name("leads.json").read_text())):   # the slowest rings the hunt found, two of each size, never checked there
        for par in (-1, 1): add(f"lead {i}, {size:g} orbits", f"par {par}, was {was}", 60 if size < 10 else 45, dict(kind="free", depth=q["depth"], c=(q["K"], q["d"], q["long"]), te=q["te"], size=size, par=par, nr=32, nz=min(200, round(32 * q["long"] / 2.5 / 8) * 8), ions=2 ** 18, dt=.1, safe=1.5, T=-15.0))
    return sorted(out, key=lambda j: -j["mins"])


def work(j):
    k = j["kw"]
    if k["T"] < 0: unit = tip.ring(dict(tip.MAIN, **k))[1]["unit"]; k.update(T=-k["T"] / unit, every=-k["T"] / unit / 60)   # length given in crossings
    r = tip.do(k); r.pop("shape"); return dict(j, rate=tip.rate(r), **{k: r[k] for k in ("step", "unit", "rows", "seconds")})


if __name__ == "__main__":
    part, end = int(sys.argv[1]), time.time() + 60 * float(os.environ.get("HUNT_MINUTES", 320)); out = []; pathlib.Path("parts").mkdir(exist_ok=True); ex = ProcessPoolExecutor(4); go = [ex.submit(work, j) for j in jobs()[part::4]]
    try:
        for q in as_completed(go, timeout=end - time.time()): r = q.result(); out.append(r); pathlib.Path(f"parts/settle-{part}.json").write_text(json.dumps(out)); print(r["ring"], r["tag"], [round(x, 3) for x in r["rate"]], round(r["seconds"]), flush=True)
    except TimeoutError: print("out of time, the rest are left out", flush=True)
    [p.kill() for p in list(ex._processes.values())]; os._exit(0)
