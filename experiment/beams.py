"""Look-only, never marked. Can a fast beam of ions stop a plasma ring tipping? Scans how much beam, how fast and how hot, at two ring sizes, both ways of leaning.
It follows only once-round-the-ring changes (n = 1), and the beam is put in all at once, so a steady ring here could still be shaken apart by n = 2 or 3. python -m experiment.beams PART writes parts/beams-PART.json"""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

RING = dict(K=.5, d=-.5, half=2.74, length=9.0)   # the shape of the paper's RH3 to RH5


def jobs():
    beams = [(0.0, 0.0, 10.0)] + [(s, v, T) for s in (.005, .01, .02, .03, .05) for v in (4.0, 6.0, 8.5) for T in (5.0, 10.0, 20.0)]
    return [dict(size=size, share=s, speed=v, Tb=T, par=par) for size in (23.5, 40.0) for s, v, T in beams for par in (-1, 1)]


def work(j, p=18, X=15.0, **more):
    c = tuple(dict(RING, share=j["share"], speed=j["speed"], Tb=j["Tb"]).items()); k = dict(tip.MAIN, kind="beam", size=j["size"], c=c, nr=32, nz=112, ions=2 ** p, dt=.05, thin=.08, floor=.08, par=j["par"], **more)
    try: unit = tip.ring(k)[1]["unit"]
    except (AssertionError, IndexError, ValueError) as e: return dict(j, bad=str(e)[:60])
    f = tip.beam_ring((("size", j["size"]), *c))[-1]; r = tip.do(dict(k, T=X / unit, every=X / unit / 60)); a = r["rows"]; h, q = a[len(a) // 2], a[-1]
    return dict(j, ring=f, rate=tip.rate(r), turn=sorted(o[2] for o in a[len(a) // 2:])[len(a) // 4] / unit, books=(q[5] + q[6] - h[5] - h[6] - q[7] + h[7]) / max(o[5] + o[6] for o in a[len(a) // 2:]), rough=q[4], step=r["step"], unit=r["unit"], rows=a, seconds=r["seconds"])


if __name__ == "__main__":
    part, end = int(sys.argv[1]), time.time() + 60 * float(os.environ.get("HUNT_MINUTES", 320)); out = []; pathlib.Path("parts").mkdir(exist_ok=True); ex = ProcessPoolExecutor(4); go = [ex.submit(work, j) for j in jobs()[part::4]]
    try:
        for q in as_completed(go, timeout=end - time.time()): r = q.result(); out.append(r); pathlib.Path(f"parts/beams-{part}.json").write_text(json.dumps(out)); print({k: r[k] for k in ("size", "share", "speed", "Tb", "par")}, r.get("rate") or r["bad"], flush=True)
    except TimeoutError: print("out of time, the rest are left out", flush=True)
    [p.kill() for p in list(ex._processes.values())]; os._exit(0)
