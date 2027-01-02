"""Look-only, never marked. Why did the step 6 tipping test miss? Each published ring again with more and more ions, and with the paper's own way of treating the thin gas outside.
If the speed keeps climbing with more ions, the marked run had too few. python -m experiment.settle PART writes parts/settle-PART.json after every ring, so a time limit loses little."""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import blind, tip

SPUN = dict(RH1=(1.6241617765555085, 0.013473365014369985, 1.52), RH2=(1.668946003239469, 0.5086545798655476, 1.326))   # shape.wheel numbers that give their s-bar, length and width
NZ = dict(RH6=192, RH7=272, RH8=272)


def jobs():
    """Sixth look: do the long rings settle with enough ions? In the second official try (GitHub run 53227010765) a quarter of the ions slowed them by 13 and 17%, so a million may not be enough either.
    One, two and four million, both ways of filling the outside, on the coarser grid of that try (it moved them by 1 to 3%), for 6 crossings. Earlier looks are written up in RESEARCH_LOG. mins: rough time."""
    out = []
    for n, mins in (("long 3.1", 43), ("long 1.6", 63)):
        for way, k in (("gas", dict(thin=.1, floor=.1)), ("floor", dict(thin=.001, floor=.1))):
            for p in (20, 21, 22): out.append(dict(ring=n, tag=f"{way}, 2^{p}", mins=mins * 2 ** (p - 20), kw=blind.SHAPE[n] | k | dict(nr=48, nz=272, ions=2 ** p, dt=.1, T=-6.0)))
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
