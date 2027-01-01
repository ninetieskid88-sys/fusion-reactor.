"""Look-only, never marked. Why did the step 6 tipping test miss? Each published ring again with more and more ions, and with the paper's own way of treating the thin gas outside.
If the speed keeps climbing with more ions, the marked run had too few. python -m experiment.settle PART writes parts/settle-PART.json after every ring, so a time limit loses little."""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

SPUN = dict(RH1=(1.6241617765555085, 0.013473365014369985, 1.52), RH2=(1.668946003239469, 0.5086545798655476, 1.326))   # shape.wheel numbers that give their s-bar, length and width
NZ = dict(RH6=192, RH7=272, RH8=272)


def jobs():
    """Third look. The first two (GitHub runs 52952187496 and 53002457350) are written up in RESEARCH_LOG. mins: rough time, so the long ones start first."""
    case = lambda n, p, **k: dict(kind="princeton" if n < "RH6" else "RH6" if n == "RH6" else "RH78", size=tip.SIZE[n], T=tip.LONG[n], nz=NZ.get(n, 144), ions=2 ** p, dt=.1) | k; out = []
    def add(n, tag, mins, kw): out.append(dict(ring=n, tag=tag, mins=mins, kw=kw))
    def spun(n, p, **k): u = tip.wheel(dict(c=SPUN[n], nr=8, nz=8))[1]["unit"]; return dict(kind="wheel", size=0.0, c=SPUN[n], nr=48, nz=154, ions=2 ** p, dt=.1, floor=.05, T=8 / u, every=8 / u / 80) | k
    for n in SPUN:   # the paper's two ways of filling the outside: a floor for the electrons only (done in the second look), or real gas everywhere
        for g, p, m in ((.1, 19, 15), (.1, 21, 60), (.05, 19, 15), (.15, 19, 15)): add(n, f"real gas {g:g}, 2^{p}", m, spun(n, p, gas=g))
        add(n, "real gas 0.1, 2^19, finer", 50, spun(n, 19, gas=.1, nr=64, nz=206))
    for t in (.05, .1, .15): [add(n, f"real gas {t:g}", m, case(n, p, thin=t, floor=t)) for n, p, m in (("RH3", 20, 40), ("RH4", 19, 40), ("RH6", 20, 60))]
    for t in (.05, .1): add("RH5", f"real gas {t:g}", 120, case("RH5", 19, thin=t, floor=t))
    add("RH6", "leaning the same way", 60, case("RH6", 20, par=1)); add("RH6", "either way", 60, case("RH6", 20, par=0))
    add("RH7", "finer, 2^22", 130, case("RH7", 22, nr=80, nz=448)); add("RH7", "finer, 2^21, real gas 0.1", 70, case("RH7", 21, nr=80, nz=448, thin=.1, floor=.1)); add("RH7", "finest, 2^22", 180, case("RH7", 22, nr=112, nz=624))
    add("RH8", "2^20", 200, case("RH8", 20, T=700.0))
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
