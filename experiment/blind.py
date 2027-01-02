"""Step 6, second official try: can the tipping engine give four published speeds nobody here has run? Marks B1 to B5 are in docs/PREDICTIONS.md and were written before any of these rings was run.
The speeds are the four middle points of Belova et al., Physics of Plasmas 7, 4996 (2000), figure 7 (share of the plain-fluid speed) times table 2 (that plain-fluid speed).
python -m experiment.blind PART runs a quarter of the jobs. python -m experiment.blind judge FOLDER marks them."""
import json, math, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

PAPER = {"long 3.1": .57 * 2.54, "long 1.6": .39 * 2.54, "short 4.7": .87 * 1.5, "short 3.1": .80 * 1.5}   # long: E = 7.2, short: E = 2. The number is s-bar
# short rings: s-bar as published. Width and length go in a straight line in 1 / s-bar between RH1 and RH2, the two ends of the same curve
SHAPE = {"long 3.1": dict(kind="RH78", size=3.1 / .0662), "long 1.6": dict(kind="RH78", size=1.6 / .0662),
         "short 4.7": dict(kind="wheel", size=0.0, c=(1.6499650018031073, .052821861350687754, 1.4847263363856564)), "short 3.1": dict(kind="wheel", size=0.0, c=(1.6643327200934819, .12227895409449732, 1.4470530114557634))}


def jobs():
    out = []
    for n, s in SHAPE.items():
        long = n[0] == "l"; fine, coarse = ((64, 360), (48, 272)) if long else ((64, 206), (48, 154))
        top = 20 if long else 21   # a million ions, two million for the short rings, which take smaller runs
        floor, gas = (dict(thin=.001, floor=.1), dict(thin=.1, floor=.1)) if long else (dict(floor=.1), dict(floor=.05, gas=.1))
        for tag, out_, p, grid in (("floor", floor, top, fine), ("gas", gas, top, fine), ("other start", floor, top, fine), ("coarser grid", floor, top, coarse), ("quarter of the ions", floor, top - 2, fine)):
            out.append(dict(ring=n, tag=tag, kw=dict(s, nr=grid[0], nz=grid[1], ions=2 ** p, dt=.1, seed=2 if tag == "other start" else 1) | out_))
    return sorted(out, key=lambda j: -j["kw"]["ions"] * j["kw"]["nr"])


def work(j, crossings=9.0):
    k = j["kw"]; u = tip.ring(dict(tip.MAIN, **k))[1]["unit"]; k.update(T=crossings / u, every=crossings / u / 80); r = tip.do(k); r.pop("shape"); return dict(j, **read(r), **{x: r[x] for x in ("step", "unit", "rows", "seconds")})


def read(r):
    """Speed over the last half of the run, in the one wave speed used for every ring here: root 2 times the ions' heat speed."""
    a = r["rows"]; full, h, e = r["rate"] if "rate" in r else tip.rate(r), a[len(a) // 2], a[-1]; s = r["unit"]["va"] / math.sqrt(2)
    return dict(rate=list(full), speed=full[0] * s, wander=max(abs(full[1] / full[0] - 1), abs(full[2] / full[0] - 1)), grew=e[1] / h[1], books=(e[5] + e[6] - h[5] - h[6] - e[7] + h[7]) / (e[5] + e[6]))


def judge(got):
    """got: {(ring, tag): result of read()}. A missing run fails every mark that needs it."""
    want = [(j["ring"], j["tag"]) for j in jobs()]; gone = [k for k in want if k not in got]; off = lambda n, t: got[n, t]["speed"] / PAPER[n] - 1 if (n, t) in got else math.inf
    pair = lambda a: all(abs(off(n, t)) <= .15 for n in PAPER if n.startswith(a) for t in ("floor", "gas")); text = lambda a: ", ".join(f"{n}: {100 * off(n, 'floor'):+.0f}% and {100 * off(n, 'gas'):+.0f}%" if off(n, "floor") < 9 and off(n, "gas") < 9 else f"{n}: missing" for n in PAPER if n.startswith(a))
    moved = {(n, t): got[n, t]["speed"] / got[n, "floor"]["speed"] - 1 if (n, t) in got and (n, "floor") in got else math.inf for n, t in want if t not in ("floor", "gas")}; v = list(got.values())
    marks = [("B1", "Long rings, within 15% both ways", pair("long"), text("long")), ("B2", "Short spinning rings, within 15% both ways", pair("short"), text("short")),
             ("B3", "Our settings move it under 5%", all(abs(x) < .05 for x in moved.values()), ", ".join(f"{n} {t} {100 * x:+.1f}%" for (n, t), x in moved.items())),
             ("B4", "Clean growth", not gone and all(x["wander"] < .05 and x["grew"] > 10 for x in v), f"worst wander {max([x['wander'] for x in v] or [9]):.3f}, least growth {min([x['grew'] for x in v] or [0]):.0f} times"),
             ("B5", "No energy from nothing", not gone and all(abs(x["books"]) < .02 for x in v), f"worst {max([abs(x['books']) for x in v] or [9]):.3f}")]
    return marks, "partial" if all(m[2] for m in marks) else "no answer yet", gone


if __name__ == "__main__":
    if sys.argv[1] == "judge":
        got = {(r["ring"], r["tag"]): r for f in pathlib.Path(sys.argv[2]).rglob("blind-*.json") for r in json.loads(f.read_text())}; marks, verdict, gone = judge(got)
        for n, what, ok, why in marks: print(n, "pass" if ok else "MISSED", "|", what, "|", why)
        print("Verdict:", verdict, "| missing:", gone); [print(n, f"paper {PAPER[n]:.3f}", {t: round(got[n, t]["speed"], 3) for m, t in got if m == n}) for n in PAPER]; sys.exit()
    part, end = int(sys.argv[1]), time.time() + 60 * float(os.environ.get("HUNT_MINUTES", 320)); out = []; pathlib.Path("parts").mkdir(exist_ok=True); ex = ProcessPoolExecutor(4); go = [ex.submit(work, j) for j in jobs()[part::4]]
    try:
        for q in as_completed(go, timeout=end - time.time()): r = q.result(); out.append(r); pathlib.Path(f"parts/blind-{part}.json").write_text(json.dumps(out)); print(r["ring"], r["tag"], "done", round(r["seconds"]), flush=True)
    except TimeoutError: print("out of time, the rest are left out", flush=True)
    [p.kill() for p in list(ex._processes.values())]; os._exit(0)
