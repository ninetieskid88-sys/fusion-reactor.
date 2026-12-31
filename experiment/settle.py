"""Look-only, never marked. Why did the step 6 tipping test miss? Each published ring again with more and more ions, and with the paper's own way of treating the thin gas outside.
If the speed keeps climbing with more ions, the marked run had too few. python -m experiment.settle PART writes parts/settle-PART.json after every ring, so a time limit loses little."""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

IONS = dict(RH3=(18, 20, 22), RH4=(17, 19, 21), RH5=(17, 19, 21), RH6=(17, 19, 21), RH7=(18, 20, 22), RH8=(17, 19, 20))
COST = dict(RH3=1.0, RH4=1.7, RH5=1.7, RH6=1.9, RH7=1.3, RH8=5.0)   # rough steps needed, compared with RH3

SHORT = {("RH5", 21): 500.0, ("RH8", 20): 900.0}   # full length would not fit the time limit. Compare these with the others over the same stretch of time


def jobs():
    case = lambda n, p, **k: dict(kind="princeton" if n < "RH6" else "RH6" if n == "RH6" else "RH78", size=tip.SIZE[n], T=SHORT.get((n, p), tip.LONG[n]), nz=dict(RH6=192, RH7=272, RH8=272).get(n, 144), ions=2 ** p, dt=.1) | k
    out = [dict(ring=n, tag=f"2^{p}", p=p, kw=case(n, p)) for n, v in IONS.items() for p in v]
    out += [dict(ring=n, tag="paper's thin gas", p=19, kw=case(n, 19, thin=.001, floor=.1)) for n in ("RH4", "RH5")] + [dict(ring=n, tag="finer", p=20, kw=case(n, 20, nr=64, nz=192 if n == "RH4" else 256)) for n in ("RH4", "RH6")]
    return sorted(out, key=lambda j: -COST[j["ring"]] * 2 ** j["p"] * (2 if j["tag"] == "finer" else 1))


def work(j): r = tip.do(j["kw"]); r.pop("shape"); return dict(j, rate=tip.rate(r), **{k: r[k] for k in ("step", "unit", "rows", "seconds")})


if __name__ == "__main__":
    part, end = int(sys.argv[1]), time.time() + 60 * float(os.environ.get("HUNT_MINUTES", 320)); out = []; pathlib.Path("parts").mkdir(exist_ok=True); ex = ProcessPoolExecutor(4); go = [ex.submit(work, j) for j in jobs()[part::4]]
    try:
        for q in as_completed(go, timeout=end - time.time()): r = q.result(); out.append(r); pathlib.Path(f"parts/settle-{part}.json").write_text(json.dumps(out)); print(r["ring"], r["tag"], [round(x, 3) for x in r["rate"]], round(r["seconds"]), flush=True)
    except TimeoutError: print("out of time, the rest are left out", flush=True)
    [p.kill() for p in list(ex._processes.values())]; os._exit(0)
