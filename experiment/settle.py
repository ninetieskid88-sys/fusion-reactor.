"""Look-only, never marked. Why did the step 6 tipping test miss? Each published ring again with more and more ions, and with the paper's own way of treating the thin gas outside.
If the speed keeps climbing with more ions, the marked run had too few. python -m experiment.settle PART writes parts/settle-PART.json after every ring, so a time limit loses little."""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

SPUN = dict(RH1=(1.6241617765555085, 0.013473365014369985, 1.52), RH2=(1.668946003239469, 0.5086545798655476, 1.326))   # shape.wheel numbers that give their s-bar, length and width
NZ = dict(RH6=192, RH7=272, RH8=272)


def jobs():
    """Fourth look: is a ring's shape wrong, or its ion orbits? The first three (GitHub runs 52952187496, 53002457350, 53112311179) are written up in RESEARCH_LOG.
    Belova et al. 2000, table 2, also gives the speed of each ring when its plasma is a plain fluid: 1.8 for RH3 to RH5, 2.2 for RH6, 2.54 for RH7 and RH8. A very big ring is nearly that.
    So the same shapes are made big here. If RH6's shape heads for 2.2, the shape is right and the orbits are in question. Big rings need more ions, so each is done with two counts. mins: rough time."""
    PER = dict(princeton=.081, RH6=.0796, RH78=.0662); out = []   # s-bar over ion orbits in the skin radius
    for kind, sbar, p, mins, nr, nz in (("RH6", 3, 21, 30, 48, 192), ("RH6", 6, 21, 50, 48, 192), ("RH6", 6, 22, 100, 48, 192), ("RH6", 12, 21, 95, 48, 192), ("RH6", 12, 22, 190, 48, 192), ("RH6", 24, 21, 190, 48, 192), ("RH6", 6, 21, 90, 64, 256),
                                        ("princeton", 12, 21, 80, 48, 144), ("princeton", 12, 22, 160, 48, 144), ("princeton", 24, 21, 160, 48, 144), ("RH78", 12, 21, 140, 48, 272), ("RH78", 12, 22, 280, 48, 272), ("RH78", 24, 21, 280, 48, 272)):
        out.append(dict(ring=kind, tag=f"s-bar {sbar}, 2^{p}" + (", finer" if nr > 48 else ""), mins=mins, kw=dict(kind=kind, size=sbar / PER[kind], nr=nr, nz=nz, ions=2 ** p, dt=.1, T=-8.0)))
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
