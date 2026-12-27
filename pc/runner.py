"""Runs fusion jobs on a home PC in idle time. Start it with START.bat. Close the window, or press Ctrl+C, to stop.

It works only between the hours in settings.json, and only when nobody has touched the mouse or keyboard for a while. It saves as it goes and
carries on from there next time. It sends nothing anywhere. The one thing it fetches is the list of jobs, from this project's public GitHub page.
"""
import ctypes, datetime, json, multiprocessing, os, pathlib, platform, subprocess, sys, time, urllib.request
for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"): os.environ[k] = "1"  # one core per job, so the limit in settings.json holds
import numpy as np
HERE = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from experiment import swirls
QUEUE = "https://raw.githubusercontent.com/ninetieskid88-sys/fusion-reactor./main/pc/jobs.json"
LIMITS = dict(T=5000, nx=192, ny=192, nm=16, nv=64)  # a job bigger than this is refused
KNOWN = {"nx", "ny", "nm", "nv", "dt", "damp", "blur", "drive", "start", "box", "te"}


def idle():
    """Seconds since the mouse or keyboard was last used. Off Windows we cannot tell, so only the hours count."""
    if os.name != "nt": return float("inf")
    class Last(ctypes.Structure): _fields_ = [("size", ctypes.c_uint), ("time", ctypes.c_uint)]
    x = Last(); x.size = ctypes.sizeof(x); ctypes.windll.user32.GetLastInputInfo(ctypes.byref(x)); return ((ctypes.windll.kernel32.GetTickCount() - x.time) & 0xFFFFFFFF) / 1000


def allowed(S, now=None, still=None):
    now = now or datetime.datetime.now(); still = idle() if still is None else still
    if S["always"]: return True
    return S["from_hour"] <= now.hour < S["to_hour"] and still >= 60 * S["idle_minutes"]


def check(jobs):
    """Jobs are plain numbers. Anything unknown, oversized or oddly named is refused."""
    good = []
    for j in jobs:
        k = j["kw"]; ok = set(j) == {"name", "tilt", "T", "seed", "kw"} and set(k) <= KNOWN and j["name"].replace("-", "").isalnum() and len(j["name"]) < 60
        nums = [j["tilt"], j["T"], j["seed"], *(x for v in k.values() for x in (v if isinstance(v, list) else [v]))]; ok = ok and all(type(x) in (int, float) and np.isfinite(x) for x in nums) and j["T"] <= LIMITS["T"] and all(k.get(q, 1) <= m for q, m in LIMITS.items() if q != "T") and k.get("dt", .1) >= .005
        if ok: good.append(j)
        else: print("Skipped a job that does not look right")
    return good


def work(j, S):
    out, half = HERE / "results" / f"{j['name']}.json", HERE / "saved" / f"{j['name']}.npz"; t0 = time.time(); slept = [0.0]
    if os.name == "nt": ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x40)  # lowest priority: everything else on the PC goes first
    else: os.nice(19)
    def load(): return dict(np.load(half)) if half.exists() else None
    def keep(state): new = half.with_suffix(".new.npz"); np.savez(new, **state); os.replace(new, half)
    def wait():
        while not allowed(S): time.sleep(5); slept[0] += 5
    r = swirls.do(dict(j, tag=j["name"], trial=True), 1, load, keep, wait); new = out.with_suffix(".new")
    new.write_text(json.dumps(dict(j, **r, minutes=(time.time() - t0 - slept[0]) / 60, finished=f"{datetime.datetime.now():%Y-%m-%d %H:%M}"))); os.replace(new, out); half.unlink(missing_ok=True); print(f"Finished {j['name']}", flush=True)


def specs():
    def ask(*c):
        try: return subprocess.run(c, capture_output=True, text=True, timeout=20).stdout.strip()
        except (OSError, subprocess.SubprocessError): return ""
    d = dict(system=platform.system() + " " + platform.release(), processor=platform.processor(), threads=os.cpu_count(), graphics=ask("nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"))
    if os.name == "nt": q = lambda c: ask("powershell", "-NoProfile", "-Command", c); d.update(processor=q("(Get-CimInstance Win32_Processor).Name"), memory_gb=q("[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB)"), graphics=d["graphics"] or q("(Get-CimInstance Win32_VideoController).Name -join ', '"))
    return d


def proof():
    """Two known answers this PC must get right before its results mean anything: exact wave growth, and a short run already done elsewhere."""
    a = swirls.do(dict(tag="growth", tilt=.11, k=.5, T=150.0), 1); w = swirls.growth(.5, .11, 1.0); g = abs(a["growth"] / w.imag - 1); t0 = time.time()
    b = swirls.do(dict(tag="main", tilt=.11, T=20.0, seed=1, kw=dict(nm=6, nv=24, nx=32, ny=32, dt=.1, start=.5)), 1); want = json.loads((HERE / "known.json").read_text())["heat"]; h = max(abs(r[1] / x - 1) for r, x in zip(b["rows"], want))
    return dict(growth_off=g, known_run_off=h, seconds=time.time() - t0, ok=bool(g < .01 and h < .001 and b["books"] < 1e-3))


def main():
    S = json.loads((HERE / "settings.json").read_text()); [(HERE / d).mkdir(exist_ok=True) for d in ("results", "saved")]
    print("Checking this PC gets known answers right. About a minute."); p = proof(); (HERE / "results" / "this-pc.json").write_text(json.dumps(dict(specs(), check=p), indent=1))
    if not p["ok"]: print("It does NOT. Nothing will run. Send results/this-pc.json to Claude."); return
    print(f"It does. Working {S['from_hour']}:00 to {S['to_hour']}:00, once the PC has been left alone for {S['idle_minutes']} minutes, on up to {S['cores']} cores.\nClose this window to stop. Nothing is lost.\n")
    tries, going, asked, jobs = {}, {}, 0.0, check(json.loads((HERE / "jobs.json").read_text()))
    while True:
        if time.time() - asked > 1800:
            asked = time.time()
            try: jobs = check(json.loads(urllib.request.urlopen(QUEUE, timeout=20).read(200000)))
            except (OSError, ValueError, KeyError, TypeError, AttributeError): print("Could not fetch new jobs, using the ones here")
        going = {n: q for n, q in going.items() if q.is_alive()}; left = [j for j in jobs if tries.get(j["name"], 0) < 3 and j["name"] not in going and not (HERE / "results" / f"{j['name']}.json").exists()]
        if os.name == "nt": ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if (left or going) and allowed(S, still=float("inf")) else 0x80000000)  # stops the PC going to sleep in working hours while there is work
        if S["stop_when_done"] and not left and not going: print("All jobs done."); return
        if left and len(going) < S["cores"] and allowed(S): j = left[0]; q = multiprocessing.Process(target=work, args=(j, S), daemon=True); q.start(); tries[j["name"]] = tries.get(j["name"], 0) + 1; going[j["name"]] = q; print(f"{datetime.datetime.now():%H:%M} started {j['name']}", flush=True); time.sleep(1); continue
        time.sleep(5)


if __name__ == "__main__":
    multiprocessing.freeze_support()
    try: main()
    except KeyboardInterrupt: print("\nStopped. It will carry on from here next time.")
