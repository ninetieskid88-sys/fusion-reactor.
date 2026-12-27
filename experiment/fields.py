"""Stage 6: plasma that makes its own electric fields. First step: does WarpX, in our hands, match exact theory? (PREDICTIONS.md, F1 to F5.)

WarpX is a free research code (ions as particles, electrons as a fluid: its "hybrid" solver). Run through experiment.real --suite fields.
Set WARPX to the folder holding warpx.2d (conda-forge, warpx=26.12).
The test: a small bump in density rings like sound and dies away. For ions with a bell curve of speeds the whole ringing is known exactly.
Each case is run twice, with the bump up and then down, from the same ions. Half the difference is the ringing, and most of the random noise cancels.
"""
import math, os, pathlib, shutil, subprocess, tempfile
import numpy as np

QE, MP, MU0, C = 1.602176634e-19, 1.67262192e-27, 4e-7 * math.pi, 299792458.0
N0, TI, BUMP, KRHO, STEPS = 1e19, 100.0, .02, .5, 400  # per m^3, eV, size of the bump, wavenumber x gyroradius, steps at cut = 1
RATIOS = (3.0, 5.0, 10.0)  # electron over ion temperature
SPAN = {3.0: 9.6, 5.0: 8.35, 10.0: 6.74, .3: 5.0}  # how long to watch, in 1 / (k x thermal speed): about four rings (cool electrons: until the bump has gone)


def jobs(size):
    q = size == "quick"; out = []
    def add(tag, ratio, cells=64, cut=2, ions=12800): out.append(dict(kind="fields", tag=tag, ratio=ratio, cells=cells, cut=cut, per_cell=max(8, ions // 256) if q else ions, copy=0))
    for r in RATIOS: add("ring", r)
    add("cool electrons", .3); add("half step", 5.0, cut=4); add("finer grid", 10.0, cells=96, cut=3, ions=8533); add("double ions", 5.0, ions=25600); add("again", 5.0)
    return [dict(j, i=i, ions=2 * 8 * j["cells"] * j["per_cell"]) for i, j in enumerate(out)]


def exact(ratio, t):
    """tag: physics. The ringing of the bump, start = 1. Ions coast, and are pushed by the pressure of the electrons (linear Vlasov). t in 1 / (k vth)."""
    m = max(1, math.ceil((t[1] - t[0]) / .004)); n = (len(t) - 1) * m + 1; d = (t[1] - t[0]) / m; T = np.arange(n) * d; G = np.exp(-T * T / 2); K = ratio * T * G; y = np.zeros(n); y[0] = 1
    for j in range(1, n): y[j] = G[j] - d * (K[j:0:-1] @ y[:j] - .5 * K[j] * y[0])
    return y[::m]


def deck(j, sign, seed):
    vt = math.sqrt(TI * QE / MP); B = math.sqrt(2 * MU0 * N0 * TI * QE); wc = QE * B / MP; k = KRHO * wc / vt; L = 2 * math.pi / k; n = j["cells"]; dx = L / n; steps = STEPS * j["cut"]; dt = SPAN[j["ratio"]] / (k * vt) / steps
    assert 6 * vt * dt < dx, "WarpX goes wrong if an ion crosses more than one grid square in a step"
    whistler = (math.pi / dx) ** 2 * B / (MU0 * N0 * QE); sub = 2 * max(3, math.ceil(whistler * dt / 1.2 / 2))  # small steps for the field, so the fastest magnetic wave is followed
    return k * vt * dt, k, steps, f"""max_step={steps}
amr.n_cell=8 {n}
amr.max_level=0
amr.max_grid_size={n}
amr.blocking_factor=8
geometry.dims=2
geometry.prob_lo=0 0
geometry.prob_hi={8 * dx!r} {L!r}
boundary.field_lo=periodic periodic
boundary.field_hi=periodic periodic
warpx.const_dt={dt!r}
warpx.random_seed={seed}
warpx.verbose=0
amrex.fpe_trap_invalid=1
algo.maxwell_solver=hybrid
algo.current_deposition=direct
algo.particle_shape=2
hybrid_pic_model.elec_temp={j['ratio'] * TI}
hybrid_pic_model.n0_ref={N0}
hybrid_pic_model.gamma=1.0
hybrid_pic_model.n_floor={.05 * N0}
hybrid_pic_model.plasma_resistivity(rho,J,t)=0
hybrid_pic_model.substeps={sub}
warpx.B_ext_grid_init_style=constant
warpx.B_external_grid=0 0 {B!r}
particles.species_names=ions
ions.species_type=proton
ions.injection_style=NRandomPerCell
ions.num_particles_per_cell={j['per_cell']}
ions.profile=parse_density_function
ions.density_function(x,y,z)={N0}*(1+{sign * BUMP}*cos({k!r}*z))
ions.momentum_distribution_type=gaussian
ions.ux_th={vt / C!r}
ions.uy_th={vt / C!r}
ions.uz_th={vt / C!r}
warpx.reduced_diags_names=P
P.type=FieldProbe
P.intervals={j['cut']}
P.probe_geometry=Line
P.x_probe={4 * dx!r}
P.x1_probe={4 * dx!r}
P.z_probe=0
P.z1_probe={L * (n - 1) / n!r}
P.resolution={n}
"""


def one(j, sign, seed):
    d = pathlib.Path(tempfile.mkdtemp(prefix="warpx-"))
    try:
        dt, k, steps, text = deck(j, sign, seed); (d / "in").write_text(text)
        r = subprocess.run([os.path.join(os.environ["WARPX"], "warpx.2d"), "in"], cwd=d, capture_output=True, text=True, env=dict(os.environ, OMP_NUM_THREADS="1"))
        assert r.returncode == 0, (r.stdout + r.stderr)[-1500:]
        a = np.loadtxt(d / "diags/reducedfiles/P.txt", skiprows=1).reshape(-1, j["cells"], 12); assert a[-1, 0, 0] == steps  # columns: step, time, x, y, z, Ex, Ey, Ez, ...
        return a[:, 0, 0] * dt, np.mean(a[:, :, 7] * np.sin(k * a[:, :, 4]), 1) * 2 / (j["ratio"] * TI * k)
    finally: shutil.rmtree(d)


def do(j, seed):
    s = seed * 1000 + (99 if j["tag"] == "again" else 7); t, up = one(j, 1, s); _, down = one(j, -1, s); return dict(t=t[1:].tolist(), ring=((up - down) / 2 / BUMP)[1:].tolist())


def judge(res):
    R = {(r["tag"], r["ratio"]): r for r in res}; pc = lambda v: f"{100 * v:.2f}%"
    def off(r):
        t = np.array([0.0, *r["t"]]); y = exact(r["ratio"], t)[1:]; h = np.array(r["ring"]); return float(np.sqrt(np.mean((h - y) ** 2))), float(h @ y / (y @ y) - 1)
    gap = lambda a, b: float(np.sqrt(np.mean((np.array(a["ring"]) - np.array(b["ring"])) ** 2)))
    ring = {r: off(R["ring", r]) for r in RATIOS}; cold = off(R["cool electrons", .3]); base = R["ring", 5.0]
    fine = {"half step": gap(R["half step", 5.0], base), "finer grid": gap(R["finer grid", 10.0], R["ring", 10.0]), "double ions": gap(R["double ions", 5.0], base)}; luck = gap(R["again", 5.0], base) / math.sqrt(2)
    say = lambda D: ", ".join(f"{pc(v)} {k}" for k, v in D.items())
    T = [("F1", "The ringing follows exact theory", all(g < .02 for g, _ in ring.values()), ", ".join(f"{pc(g)} off with electrons {r:g} times hotter" for r, (g, _) in ring.items())),
        ("F2", "It is the right size", all(abs(s) < .02 for _, s in ring.values()), ", ".join(f"{100 * s:+.2f}%" for _, s in ring.values())),
        ("F3", "Control: cool electrons, so it should not ring", cold[0] < .02, f"{pc(cold[0])} off"),
        ("F4", "Finer settings give the same answer", all(v < .02 for v in fine.values()), say(fine)),
        ("F5", "Luck is too small to matter", luck < .01, pc(luck))]
    return [dict(id=i, name=n, ok=bool(ok), result=x) for i, n, ok, x in T], dict(ring={str(k): v for k, v in ring.items()}, cold=cold, fine=fine, luck=luck, finding="The plasma now makes its own electric field, and it can be checked: a bump in density has to ring and fade exactly as theory says. This tests waves along the field only, with electrons treated as a simple fluid. It says nothing about turbulence yet.")
