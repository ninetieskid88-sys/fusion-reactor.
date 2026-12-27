"""Step 4: waves across the magnetic field, and an instability that grows by itself, in WarpX against exact theory. (PREDICTIONS.md, G1 to G6.)

Run through experiment.real --suite across. Units: ion gyrofrequency 1, ion gyroradius (along-field thermal speed) 1.
Across: a small bump in density sets off compression waves mixed with gyration (ion Bernstein waves). None of them fades, and every pitch is known.
Growth: ions 3 times hotter across the field than along it are unstable, and twist the field into growing corkscrew waves at a known rate.
"""
import math, os, pathlib, shutil, subprocess, tempfile
import numpy as np
from scipy.optimize import brentq, newton
from scipy.special import ive, wofz
from .fields import C, MP, MU0, N0, QE, TI

BUMP, SEED, HOT, BETA = .05, .005, 3.0, 1.0  # size of the bump, of the starting twist (in thermal speeds), heat across / along the field, ion pressure / field pressure
TIME = {.5: 60.0, 1.0: 40.0}  # how long the cross-field waves are watched
GROW, TWIST, WINDOW = 24.0, .42, (6.0, 18.0)  # time watched, the fastest growing wave, and when its growth is measured


def pitches(k, ratio=1.0, beta=BETA, top=7):
    """tag: physics. Every wave pitch straight across the field (hot plasma theory, sums of Bessel functions, electrons as a massless fluid)."""
    l = k * k; n = np.arange(-40, 41); I = ive(abs(n), l); G = I - (ive(abs(n) - 1, l) + ive(abs(n) + 1, l)) / 2
    def det(w):
        a = -1 / (w - n); x, c, y = (n * n * I / l * a).sum(), (n * G * a).sum(), ((n * n * I / l + 2 * l * G) * a).sum()  # push along the wave, mixed, and along its fronts
        return x * (y - l * (ratio + 2 / beta) / w) - (c + 1) ** 2 if w else np.nan
    out = []
    for m in range(top):
        w = np.linspace(m + 1e-4, m + 1 - 1e-4, 4000); v = np.array([det(q) for q in w])
        out += [brentq(det, w[i], w[i + 1]) for i in np.where(v[1:] * v[:-1] < 0)[0]]
    return np.array(out)


def twist(k, hot=HOT, beta=BETA):
    """tag: physics. Pitch + i x growth rate of the corkscrew wave (ion cyclotron instability), exact for hot ions."""
    Z = lambda z: 1j * math.sqrt(math.pi) * wofz(z); r = math.sqrt(2) * k
    return complex(newton(lambda w: k * k * 2 / beta - w / r * Z((w - 1) / r) - (hot - 1) * (1 + (w - 1) / r * Z((w - 1) / r)) + w, .5 + .1j))


def deck(j, sign, seed):
    vt = math.sqrt(TI * QE / MP); B = math.sqrt(2 * MU0 * N0 * TI * QE / BETA); wc = QE * B / MP; rho = vt / wc; k = j["k"] / rho; L = 2 * math.pi / k; n = j["cells"]; dx = L / n; dt = j["dt"]; steps = round(j["T"] / dt); grow = j["what"] == "grow"; up = math.sqrt(j["hot"])
    assert 6 * up * dt < dx / rho, "WarpX goes wrong if an ion crosses more than one grid square in a step"
    sub = 2 * max(3, math.ceil((math.pi / dx) ** 2 * B / (MU0 * N0 * QE) * dt / wc / 1.2 / 2)); every = j["every"]; assert steps % every == 0; w = lambda v: repr(v * vt / C)
    move = f"""ions.momentum_distribution_type=maxwellian
ions.maxwellian_u_std_distribution_type=constant
ions.ux_std={w(up)}
ions.uy_std={w(up)}
ions.uz_std={w(1)}
""" + (f"""ions.maxwellian_u_mean_distribution_type=parser
ions.ux_mean_function(x,y,z)={w(sign * SEED)}*cos({k!r}*z)
ions.uy_mean_function(x,y,z)={w(sign * SEED)}*sin({k!r}*z)
ions.uz_mean_function(x,y,z)=0""" if grow else "")
    return k, steps, f"""max_step={steps}
amr.n_cell=8 {n}
amr.max_level=0
amr.max_grid_size={n}
amr.blocking_factor=8
geometry.dims=2
geometry.prob_lo=0 0
geometry.prob_hi={8 * dx!r} {L!r}
boundary.field_lo=periodic periodic
boundary.field_hi=periodic periodic
warpx.const_dt={dt / wc!r}
warpx.random_seed={seed}
warpx.verbose=0
amrex.fpe_trap_invalid=1
algo.maxwell_solver=hybrid
algo.current_deposition=direct
algo.particle_shape=2
hybrid_pic_model.elec_temp={TI}
hybrid_pic_model.n0_ref={N0}
hybrid_pic_model.gamma=1.0
hybrid_pic_model.n_floor={.05 * N0}
hybrid_pic_model.plasma_resistivity(rho,J,t)=0
hybrid_pic_model.substeps={sub}
warpx.B_ext_grid_init_style=constant
warpx.B_external_grid={f'0 0 {B!r}' if grow else f'0 {B!r} 0'}
particles.species_names=ions
ions.species_type=proton
ions.injection_style=NRandomPerCell
ions.num_particles_per_cell={j['per_cell']}
ions.profile=parse_density_function
ions.density_function(x,y,z)={N0}*(1+{0 if grow else sign * BUMP}*cos({k!r}*z))
{move}
warpx.reduced_diags_names=P
P.type=FieldProbe
P.intervals={every}
P.probe_geometry=Line
P.x_probe={4 * dx!r}
P.x1_probe={4 * dx!r}
P.z_probe=0
P.z1_probe={L * (n - 1) / n!r}
P.resolution={n}
""", B


def one(j, sign, seed):
    d = pathlib.Path(tempfile.mkdtemp(prefix="warpx-"))
    try:
        k, steps, text, B = deck(j, sign, seed); (d / "in").write_text(text)
        r = subprocess.run([os.path.join(os.environ["WARPX"], "warpx.2d"), "in"], cwd=d, capture_output=True, text=True, env=dict(os.environ, OMP_NUM_THREADS="1"))
        assert r.returncode == 0, (r.stdout + r.stderr)[-1500:]
        a = np.loadtxt(d / "diags/reducedfiles/P.txt", skiprows=1).reshape(-1, j["cells"], 12); assert a[-1, 0, 0] == steps; q = k * a[:, :, 4]
        if j["what"] == "across": return a[:, 0, 0] * j["dt"], np.mean((a[:, :, 9] / B - 1) * np.cos(q), 1) * 2
        b = (a[:, :, 8] + 1j * a[:, :, 9]) / B; return a[:, 0, 0] * j["dt"], np.array([np.mean(b * np.exp(-1j * q), 1), np.mean(b * np.exp(1j * q), 1)])
    finally: shutil.rmtree(d)


def jobs(size):
    q = size == "quick"; out = []
    def add(tag, what, k, cells=64, dt=None, per_cell=6000, hot=1.0):
        T = GROW if what == "grow" else TIME[k]; dt = dt or {("across", .5): .025, ("across", 1.0): .0125, ("grow", TWIST): .02}[what, k]; every = math.ceil(round(T / dt) / 240)
        out.append(dict(kind="across", what=what, tag=tag, k=k, cells=32 if q else cells, dt=T / (every * 240), T=T, every=every, per_cell=60 if q else per_cell, hot=hot, copy=0))
    add("main", "across", .5); add("main", "across", 1.0, per_cell=4000); add("main", "grow", TWIST, per_cell=8000, hot=HOT); add("control", "grow", TWIST, per_cell=4000)
    add("again", "across", .5); add("again", "grow", TWIST, per_cell=8000, hot=HOT); add("half step", "across", .5, dt=.0125, per_cell=4000); add("half step", "grow", TWIST, dt=.01, per_cell=8000, hot=HOT)
    add("finer grid", "across", .5, cells=96, dt=60 / 3600, per_cell=4000); add("finer grid", "grow", TWIST, cells=96, dt=24 / 1920, per_cell=5333, hot=HOT)
    return [dict(j, i=i, ions=2 * 8 * j["cells"] * j["per_cell"]) for i, j in enumerate(out)]


def do(j, seed):
    s = seed * 1000 + (99 if j["tag"] == "again" else 7); t, up = one(j, 1, s); _, down = one(j, -1, s); h = (up - down) / 2
    return dict(t=t.tolist(), h=[h.real.tolist(), h.imag.tolist()])


def pitch(r):
    """How far all the pitches together sit from theory (1 = exact), and what the exact waves cannot explain, as a share of the ringing."""
    t, h = np.array(r["t"]), np.array(r["h"][0]); W = pitches(r["k"])
    def left(q): A = np.c_[np.ones(len(t)), np.cos(np.outer(t, W * q)), np.sin(np.outer(t, W * q))]; return np.sqrt(np.mean((h - A @ np.linalg.lstsq(A, h, rcond=None)[0]) ** 2))
    Q = np.linspace(.95, 1.05, 401); return float(Q[np.argmin([left(q) for q in Q])]), float(left(1.0) / h.std())


def growth(r):
    """Growth rate and pitch of the seeded corkscrew wave, over theory, and how many times bigger it ends than it started."""
    t = np.array(r["t"]); h = np.array(r["h"][0]) + 1j * np.array(r["h"][1]); b = h[int(np.argmax(np.abs(h[:, (t > 0) & (t < 3)]).mean(1)))]; m = (t >= WINDOW[0]) & (t <= WINDOW[1]); w = twist(TWIST)
    return float(np.polyfit(t[m], np.log(np.abs(b[m])), 1)[0] / w.imag), float(abs(np.polyfit(t[m], np.unwrap(np.angle(b[m])), 1)[0]) / w.real), float(np.abs(b[t > GROW - 2]).mean() / np.abs(b[(t > 1) & (t < 3)]).mean())


def judge(res):
    R = {(r["tag"], r["what"], r["k"]): r for r in res}; pc = lambda v: f"{100 * (v - 1):+.2f}%"
    ring = {k: pitch(R["main", "across", k]) for k in TIME}; g = growth(R["main", "grow", TWIST]); flat = growth(R["control", "grow", TWIST])[2]
    move = {t: (pitch(R[t, "across", .5])[0] / ring[.5][0], growth(R[t, "grow", TWIST])[0] / g[0]) for t in ("again", "half step", "finer grid")}
    T = [("G1", "Waves across the field have the right pitch", all(abs(q - 1) < .01 for q, _ in ring.values()), ", ".join(f"{pc(q)} at {k:g}" for k, (q, _) in ring.items())),
        ("G2", "Nothing in the ringing that should not be there", all(x < .08 for _, x in ring.values()), ", ".join(f"{100 * x:.1f}% unexplained at {k:g}" for k, (_, x) in ring.items())),
        ("G3", "The instability grows at the right rate", abs(g[0] - 1) < .04 and abs(g[1] - 1) < .04, f"growth {pc(g[0])}, pitch {pc(g[1])}"),
        ("G4", "Control: evenly heated ions do not grow it", flat < 1 and g[2] > 4, f"{flat:.2f} of its starting size, against {g[2]:.1f} times bigger"),
        ("G5", "Finer settings give the same answer", all(abs(move[t][0] - 1) < .01 and abs(move[t][1] - 1) < .04 for t in ("half step", "finer grid")), ", ".join(f"{t}: pitch {pc(a)}, growth {pc(b)}" for t, (a, b) in move.items() if t != "again")),
        ("G6", "Luck is too small to matter", abs(move["again"][0] - 1) < .005 and abs(move["again"][1] - 1) < .03, f"pitch {pc(move['again'][0])}, growth {pc(move['again'][1])}")]
    return [dict(id=i, name=n, ok=bool(ok), result=x) for i, n, ok, x in T], dict(ring={str(k): v for k, v in ring.items()}, growth=g, control=flat, move=move, finding="Two things turbulence is made of now come out right when the plasma makes its own fields: waves across the magnetic field, and an instability that grows by itself. These are single waves with known answers. It is not turbulence yet, and electrons are still a simple fluid.")
