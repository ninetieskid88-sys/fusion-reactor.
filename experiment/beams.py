"""Look-only, never marked. Can a fast beam of ions stop a plasma ring tipping? Second scan: is there any beam that holds off the tip (n = 1) without driving the wobbles that go round two or three times?
The first scan (GitHub run 53049387147, commit 6632cb7) looked only at n = 1 and found that hot, spread-out beams slow the tip and cold, tight ones feed it. The beam is put in all at once. In each ring's facts, lost = beam density at the can wall over its peak: if that is not tiny, the beam would hit the wall. python -m experiment.beams PART writes parts/beams-PART.json"""
import json, os, pathlib, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed
from . import tip

RING = dict(K=.5, d=-.5, half=2.74, length=9.0)   # the shape of the paper's RH3 to RH5


def jobs():
    beams = [(0.0, 0.0, 10.0)] + [(s, v, T) for s in (.02, .05, .08) for v in (4.0, 7.0, 10.0) for T in (15.0, 25.0, 40.0)]
    return [dict(size=size, share=s, speed=v, Tb=T, par=par, n=n) for size in (23.5, 40.0) for s, v, T in beams for n, par in ((1, -1), (2, 1), (2, -1), (3, 1))]


def work(j, p=17, X=12.0, **more):
    c = tuple(dict(RING, share=j["share"], speed=j["speed"], Tb=j["Tb"]).items()); k = dict(tip.MAIN, kind="beam", size=j["size"], c=c, nr=32, nz=112, ions=2 ** p, dt=.05, thin=.08, floor=.08, par=j["par"], **(dict(n=j.get("n", 1)) | more))
    try: unit = tip.ring(k)[1]["unit"]
    except (AssertionError, IndexError, ValueError) as e: return dict(j, bad=str(e)[:60])
    f = tip.beam_ring((("size", j["size"]), *c))[-1]; r = tip.do(dict(k, T=X / unit, every=X / unit / 60)); a = r["rows"]; h, q = a[len(a) // 2], a[-1]
    return dict(j, ring=f, rate=tip.rate(r), turn=sorted(o[2] for o in a[len(a) // 2:])[len(a) // 4] / unit, books=(q[5] + q[6] - h[5] - h[6] - q[7] + h[7]) / max(o[5] + o[6] for o in a[len(a) // 2:]), rough=q[4], step=r["step"], unit=r["unit"], rows=a, seconds=r["seconds"])


if __name__ == "__main__":
    part, end = int(sys.argv[1]), time.time() + 60 * float(os.environ.get("HUNT_MINUTES", 320)); out = []; pathlib.Path("parts").mkdir(exist_ok=True); ex = ProcessPoolExecutor(4); go = [ex.submit(work, j) for j in jobs()[part::4]]
    try:
        for q in as_completed(go, timeout=end - time.time()): r = q.result(); out.append(r); pathlib.Path(f"parts/beams-{part}.json").write_text(json.dumps(out)); print({k: r[k] for k in ("size", "share", "speed", "Tb", "par", "n")}, r.get("rate") or r["bad"], flush=True)
    except TimeoutError: print("out of time, the rest are left out", flush=True)
    [p.kill() for p in list(ex._processes.values())]; os._exit(0)
