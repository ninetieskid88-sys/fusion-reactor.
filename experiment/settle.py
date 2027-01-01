"""Look-only, never marked. Why did the step 6 tipping test miss? Each published ring again with more and more ions, and with the paper's own way of treating the thin gas outside.
If the speed keeps climbing with more ions, the marked run had too few. python -m experiment.settle PART writes parts/settle-PART.json after every ring, so a time limit loses little."""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

SPUN = dict(RH1=(1.6241617765555085, 0.013473365014369985, 1.52), RH2=(1.668946003239469, 0.5086545798655476, 1.326))   # shape.wheel numbers that give their s-bar, length and width
NZ = dict(RH6=192, RH7=272, RH8=272)


def jobs():
    """Fifth look: does the paper's own coarser set-up give the paper's own numbers? The first four (GitHub runs 52952187496, 53002457350, 53112311179, 53138360014) are written up in RESEARCH_LOG.
    Belova et al. 2000 used a 60 by 80 grid (with 32 round the ring, which we do not need) and 250 to 500 thousand ions. Same rule for every ring here: that grid, three ion counts, both of their ways of filling the outside.
    Then RH6 alone: how its speed moves with ion count and with its size. mins: rough time."""
    case = lambda n, p, **k: dict(kind="princeton" if n < "RH6" else "RH6" if n == "RH6" else "RH78", size=tip.SIZE[n], T=tip.LONG[n], nz=NZ.get(n, 144), ions=2 ** p, dt=.1) | k; out = []
    def add(n, tag, mins, kw): out.append(dict(ring=n, tag=tag, mins=mins, kw=kw))
    long = dict(RH3=20, RH4=12, RH5=40, RH6=20, RH7=30, RH8=60)   # for 2^18 ions
    for n in long:
        for p in (17, 18, 19): add(n, f"their grid, gas, 2^{p}", long[n] * 2 ** (p - 18), case(n, p, nr=60, nz=80, thin=.1, floor=.1))
        add(n, "their grid, gas, 2^18, other start", long[n], case(n, 18, nr=60, nz=80, thin=.1, floor=.1, seed=2)); add(n, "their grid, floor, 2^18", long[n], case(n, 18, nr=60, nz=80, thin=.001, floor=.1))
    for p, m in ((17, 10), (18, 20), (22, 250)): add("RH6", f"our grid, 2^{p}", m, case("RH6", p))
    for s in (1.0, 1.2): add("RH6", f"s-bar {s:g}, 2^20", 90, case("RH6", 20, size=s / .0796, T=600.0))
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
