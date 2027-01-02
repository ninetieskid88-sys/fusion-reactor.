"""Step 6: the real field shape. Ions loaded into a balanced plasma ring (shape.py), in 3D, in WarpX's hybrid solver, making their own fields. Does it stay put, and does it tip over?

The start is an exact standstill: ions at one temperature with no drift, and density a function of psi, so the electric push balances the pressure push on ions, and the field's push balances
both species on electrons. tag: physics for the ions and fields. tag: simplified: electrons are a massless fluid at one temperature, a thin even plasma fills the space outside, metal can, ends joined to each other.
Units here: ion orbit rho at the wall field = 1, time in turns / 2 pi at that field, density with peak = 1.
"""
import json, math, os, pathlib, shutil, subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from . import shape

QE, MP, MU0 = 1.602176634e-19, 1.67262192369e-27, 4e-7 * math.pi
TI, N0 = 1000.0, 1e20   # eV and per m^3: only the ratios matter


def setup(j):
    """The ring in SI. size = skin radius / ion orbit. thin = density outside over peak density."""
    long = 9.0 if j["paper"] else 6.0
    if j.get("race"): a, b, half, long, wide = j["race"]; g, psi, C, slope, press, f = shape.racetrack(a, b, half, long, 48, int(24 * long / 2.5) * 2, wide); p = press(-psi / f["depth"])
    elif j["paper"]: g, psi, p, f = shape.princeton()
    else:
        g, psi, C, f = shape.ring(j["depth"], j["c"], 96, 288, long); x = np.linspace(0, 1, 4001); v = shape.hollow(j["c"])(x); I = np.concatenate([[0], np.cumsum((v[1:] + v[:-1]) / 2) * x[1]]); p = C * j["depth"] * np.interp(-psi / j["depth"], x, I, left=0)
    hot = TI * QE * (1 + j["te"]); top = p.max()
    B = math.sqrt(MU0 * N0 * (1 - j["thin"]) * hot / top); wall = f["wall"] * B; vt = math.sqrt(TI * QE / MP); wc = QE * wall / MP; rho = vt / wc; R = j["size"] * rho / f["skin"]
    return dict(g=g, psi=psi * B * R * R, dens=j["thin"] + (1 - j["thin"]) * p / top, B=B, wall=wall, vt=vt, wc=wc, rho=rho, R=R, L=long * R, skin=f["skin"] * R, half=f["length"] * R / 2, sbar=j["size"] * f.get("per_orbit", j["depth"] / f["skin"] ** 2 / f["wall"] / math.sqrt(2)), va=wall / math.sqrt(MU0 * N0 * MP))


def look(s, F, r, z):
    """F, held on the ring's grid, at any r and z (linear in between)."""
    g = s["g"]; a = np.clip(r / s["R"] / g.dr, 0, len(g.r) - 1.000001); b = np.clip((z / s["R"] - g.z[0]) / g.dz, 0, len(g.z) - 1.000001); i, k = a.astype(int), b.astype(int); a, b = a - i, b - k
    return (1 - a) * ((1 - b) * F[i, k] + b * F[i, k + 1]) + a * ((1 - b) * F[i + 1, k] + b * F[i + 1, k + 1])


def write(d, s, j, seed):
    """The two files WarpX starts from: the field, and every ion."""
    import openpmd_api as io
    g = s["g"]; w = s["R"] * 1.06; n, m = 2 * j["nx"], 2 * j["nz"]; ax = np.linspace(-w, w, n + 1); az = np.linspace(-s["L"] / 2, s["L"] / 2, m + 1); h, hz = ax[1] - ax[0], az[1] - az[0]
    q = np.zeros_like(s["psi"]); q[1:] = s["psi"][1:] / (g.R[1:] * s["R"]) ** 2; q[0] = (4 * q[1] - q[2]) / 3   # A round the ring, over r
    out = lambda r, z: np.where(r < s["R"], look(s, q, r, z), s["B"] / 2 + (look(s, q, 0 * r + s["R"], z) - s["B"] / 2) * (s["R"] / np.maximum(r, 1e-9)) ** 2)
    pad = lambda a, h: np.concatenate([[a[0] - h], a, [a[-1] + h]]); X, Y, Z = np.meshgrid(pad(ax, h), pad(ax, h), pad(az, hz), indexing="ij"); A = out(np.sqrt(X ** 2 + Y ** 2), np.clip(Z, az[0], az[-1])); Ax, Ay = -A * Y, A * X
    d0 = lambda F, k, h: (np.roll(F, -1, k) - np.roll(F, 1, k)) / 2 / h; cut = lambda F: F[1:-1, 1:-1, 1:-1].astype(np.float64).copy(); B = dict(x=cut(-d0(Ay, 2, hz)), y=cut(d0(Ax, 2, hz)), z=cut(d0(Ay, 0, h) - d0(Ax, 1, h)))
    if "mode" in s: B = {k: F + j["mode"] * s["wall"] * M for (k, F), M in zip(B.items(), s["mode"].field(*np.meshgrid(ax / s["rho"], ax / s["rho"], az / s["rho"], indexing="ij")))}
    f = io.Series(str(d / "b.h5"), io.Access.create); M = f.iterations[0].meshes["B"]; M.geometry = io.Geometry.cartesian; M.axis_labels = ["x", "y", "z"]; M.grid_spacing = [h, h, hz]; M.grid_global_offset = [ax[0], ax[0], az[0]]; M.unit_dimension = {io.Unit_Dimension.M: 1, io.Unit_Dimension.T: -2, io.Unit_Dimension.I: -1}
    for k, F in B.items(): c = M[k]; c.position = [0.0, 0.0, 0.0]; c.reset_dataset(io.Dataset(F.dtype, F.shape)); c.store_chunk(F)
    f.flush(); f.close()
    rng = np.random.default_rng(seed); cells = math.pi * j["nx"] ** 2 / 4 * j["nz"] / 1.06 ** 2; N = int(cells * j["per_cell"]); r = s["R"] * .97 * np.sqrt(rng.random(N)); a = 2 * math.pi * rng.random(N); z = s["L"] * (rng.random(N) - .5)
    wt = look(s, s["dens"], r, z) * N0 * math.pi * (.97 * s["R"]) ** 2 * s["L"] / N; P = [r * np.cos(a), r * np.sin(a), z]; V = [rng.normal(size=N) * s["vt"] for _ in range(3)]
    V[2] = V[2] + j["nudge"] * s["vt"] * P[0] / s["skin"] * np.exp(-((z / s["half"]) ** 2)) * (r < s["skin"])   # a small tipping push, up on one side and down on the other
    if "mode" in s: P, V, wt = s["mode"].ions(rng, N, .97 * s["R"] / s["rho"], j["mode"]); P = [q * s["rho"] for q in P]; V = [q * s["vt"] for q in V]; wt = wt * N0 * s["rho"] ** 3
    f = io.Series(str(d / "ions.h5"), io.Access.create); S = f.iterations[0].particles["ions"]; D = io.Dataset(np.dtype("float64"), [N]); keep = []
    def put(rec, k, F, dim, unit=1.0): c = S[rec][k]; c.reset_dataset(D); c.unit_SI = unit; F = np.ascontiguousarray(F, dtype=np.float64); keep.append(F); c.store_chunk(F); S[rec].unit_dimension = dim
    for k, x, v in zip("xyz", P, V): put("position", k, x, {io.Unit_Dimension.L: 1}); put("momentum", k, v * MP, {io.Unit_Dimension.L: 1, io.Unit_Dimension.M: 1, io.Unit_Dimension.T: -1})
    one = io.Mesh_Record_Component.SCALAR
    for k in "xyz": c = S["positionOffset"][k]; c.reset_dataset(D); c.make_constant(0.0)
    S["positionOffset"].unit_dimension = {io.Unit_Dimension.L: 1}
    for rec, val, dim in (("charge", QE, {io.Unit_Dimension.T: 1, io.Unit_Dimension.I: 1}), ("mass", MP, {io.Unit_Dimension.M: 1})): c = S[rec][one]; c.reset_dataset(D); c.make_constant(val); S[rec].unit_dimension = dim
    put("weighting", one, wt, {}); f.flush(); f.close(); return N


def deck(s, j, seed):
    w = s["R"] * 1.06; dx, dz = 2 * w / j["nx"], s["L"] / j["nz"]; dt = j["dt"]; steps = round(j["T"] / dt); assert 4.5 * s["vt"] * dt / s["wc"] < min(dx, dz)
    k2 = math.pi ** 2 * (2 / dx ** 2 + 1 / dz ** 2); sub = 2 * max(3, math.ceil(k2 * s["wall"] / (MU0 * N0 * j["floor"] * QE) * dt / s["wc"] / 2.4 / 2 * j["safe"]))
    return steps, sub, f"""max_step={steps}
amr.n_cell={j['nx']} {j['nx']} {j['nz']}
amr.max_level=0
amr.max_grid_size={j['grid']}
amr.blocking_factor=8
geometry.dims=3
geometry.prob_lo={-w!r} {-w!r} {-s['L'] / 2!r}
geometry.prob_hi={w!r} {w!r} {s['L'] / 2!r}
boundary.field_lo=pec pec periodic
boundary.field_hi=pec pec periodic
boundary.particle_lo=absorbing absorbing periodic
boundary.particle_hi=absorbing absorbing periodic
warpx.eb_implicit_function=(x**2+y**2-{s['R'] ** 2!r})
warpx.const_dt={dt / s['wc']!r}
warpx.random_seed={seed}
warpx.verbose=0
algo.maxwell_solver=hybrid
algo.current_deposition=direct
algo.particle_shape=1
warpx.use_filter=1
hybrid_pic_model.elec_temp={TI * j['te']}
hybrid_pic_model.n0_ref={N0}
hybrid_pic_model.gamma=1.0
hybrid_pic_model.n_floor={j['floor'] * N0}
hybrid_pic_model.plasma_resistivity(rho,J,t)={j['eta'] * MU0 * s['va'] * s['skin']!r}
hybrid_pic_model.plasma_hyper_resistivity(rho,B)={j['fine'] * MU0 * s['va'] * s['skin'] * (dx / math.pi) ** 2!r}
hybrid_pic_model.substeps={sub}
warpx.B_ext_grid_init_style=read_from_file
warpx.read_fields_from_path=b.h5
warpx.do_initial_div_cleaning=0
particles.species_names=ions
ions.injection_style=external_file
ions.injection_file=ions.h5
diagnostics.diags_names=f
f.intervals={round(j['every'] / dt)}
f.diag_type=Full
f.format=openpmd
f.openpmd_backend=h5
f.fields_to_plot=Bx By Bz rho
f.write_species=0
warpx.reduced_diags_names=E F
E.type=ParticleEnergy
E.intervals={max(1, round(1 / dt))}
F.type=FieldEnergy
F.intervals={max(1, round(1 / dt))}
"""


ONE = threading.Lock()   # the file library breaks if two runs use it at once
BASE = dict(paper=False, depth=.05, c=.8, size=11.0, te=1.0, thin=.15, nx=48, nz=80, per_cell=12, dt=.1, T=10.0, every=5.0, floor=.12, safe=.42, eta=1e-3, fine=0.0, nudge=0.0, grid=80)


def measure(d, s):
    import openpmd_api as io
    out = []
    for path in sorted((d / "diags").rglob("*.h5")):
        f = io.Series(str(path), io.Access.read_only)
        for t, it in f.iterations.items():
            get = lambda M: (lambda a: (f.flush(), a * M.unit_SI)[1])(M.load_chunk())
            m = it.meshes; Bz = get(m["B"]["z"]); Bx = get(m["B"]["x"]); By = get(m["B"]["y"]); n = get(m["rho"][io.Mesh_Record_Component.SCALAR]) / QE / N0; lab = list(m["B"].axis_labels)
            if lab[0] == "z": Bz, Bx, By, n = (np.transpose(a, (2, 1, 0)) for a in (Bz, Bx, By, n))
            nx, ny, nz = Bz.shape; w = s["R"] * 1.06; x = (np.arange(nx) - (nx - 1) / 2) * 2 * w / (nx if nx % 2 == 0 else nx - 1); X, Y = np.meshgrid(x, x, indexing="ij"); r = np.hypot(X, Y); a = np.arctan2(Y, X); ins = r < s["R"] * .97
            mid = Bz[:, :, nz // 2 - 1:nz // 2 + 1].mean(2); rs = np.sort(r[ins]); o = np.argsort(r[ins]); cum = np.cumsum(mid[ins][o]) * (x[1] - x[0]) ** 2 / 2 / math.pi
            q = r < s["skin"]; zz = (np.arange(nz) - (nz - 1) / 2) * s["L"] / nz; zc = np.abs(zz) < s["half"] * .7; tip = np.where(zz > 0, 1, -1)[zc]; c = slice(nx // 2 - 1, nx // 2 + 1)
            waves = [[float(abs((Bz[:, :, zc] * w * np.exp(-1j * k * a)[:, :, None])[q].mean()) / s["wall"]) for w in (1, tip)] for k in (1, 2, 3)]; one = [[float(q1.real), float(q1.imag)] for w in (1, tip) for q1 in [(Bz[:, :, zc] * w * np.exp(-1j * a)[:, :, None])[q].mean() / s["wall"]]]; lean = [float(F[c, c][:, :, zc].mean() / s["wall"]) for F in (Bx, By)]
            box = np.clip((r / s["skin"] * 8).astype(int), 0, 8)[:, :, None] * 16 + np.clip(((zz / s["half"] + 1) * 8).astype(int), 0, 15)[None, None, :]; good = np.broadcast_to((r < s["skin"])[:, :, None] & (np.abs(zz) < s["half"])[None, None, :], box.shape); many = np.maximum(np.bincount(box[good], minlength=128)[:128], 1); turn = np.exp(-1j * a)[:, :, None]
            once = [[np.round(np.bincount(box[good], (F * turn).real[good] if h == 0 else (F * turn).imag[good], minlength=128)[:128] / many, 6).tolist() for h in (0, 1)] for F in (Bz / s["wall"], n)]   # once-round-the-ring part of the field and the density, in 8 rings by 16 slices
            out.append(dict(t=float(t), flux=float(cum.min()), skin=float(rs[np.where(cum < 0)[0].max()] / s["skin"]) if (cum < 0).any() else 0, middle=float(Bz[nx // 2 - 1:nx // 2 + 1, nx // 2 - 1:nx // 2 + 1, nz // 2].mean() / s["wall"]), peak=float(np.quantile(n[ins], .995)), waves=waves, lean=lean, one=one, once=once))
        f.close()
    base = -out[0]["flux"]; return [dict(o, flux=o["flux"] / -base) for o in out]


def trials():
    """Look-only: nothing here is marked. Times in turns / 2 pi."""
    # Round 5: the rings in Belova et al. 2000, table 2, runs RH3 to RH5 (s-bar 7.4, 1.9, 0.9), cold electrons as they had. Shoved harder than round 4, both ways, from the same start. Earlier rounds are in docs/RESEARCH_LOG.md
    a = dict(paper=True, te=0.0, thin=.08, floor=.08, eta=2e-4, fine=2e-3, nx=48, nz=112, nudge=.3); per = .0808; big, mid, small = (v / per for v in (7.4, 1.9, .9))
    t = [dict(a, tag="s 7.4", size=big, dt=.2, T=600.0, every=10.0), dict(a, tag="s 7.4 less friction", size=big, dt=.2, T=600.0, every=10.0, eta=5e-5), dict(a, tag="s 1.9", size=mid, T=320.0), dict(a, tag="s 1.9 softer shove", size=mid, T=320.0, nudge=.1),
         dict(a, tag="s 1.9 finer", size=mid, T=220.0, nx=64, nz=144, per_cell=8), dict(a, tag="s 1.9 emptier outside", size=mid, T=220.0, thin=.04, floor=.04), dict(a, tag="s 0.9", size=small, T=320.0, nx=40, nz=96), dict(a, tag="s 0.9 less friction", size=small, T=320.0, nx=40, nz=96, eta=5e-5)]
    t = [dict(q, nudge=q["nudge"] * way) for q in t for way in (1, -1)]
    return [dict(BASE, T=150.0, every=5.0, seed=1, i=i) | q for i, q in enumerate(t)]


def do(j, minutes=325.0, mode=None):
    """One run in a throwaway folder. If time runs out, what was finished is still measured."""
    d = pathlib.Path(tempfile.mkdtemp(prefix="ring-")); s = setup(j) | ({"mode": mode} if mode else {}); t0 = time.time()
    try:
        with ONE: N = write(d, s, j, j["seed"])
        steps, sub, text = deck(s, j, j["seed"]); (d / "in").write_text(text)
        with open(d / "log", "w") as log:
            p = subprocess.Popen([os.path.join(os.environ["WARPX"], "warpx.3d"), "in"], cwd=d, stdout=log, stderr=log, env=dict(os.environ, OMP_NUM_THREADS="1"))
            try: code = p.wait(60 * minutes)
            except subprocess.TimeoutExpired: p.kill(); p.wait(); code = "ran out of time"; max((d / "diags").rglob("*.h5"), key=lambda f: f.stat().st_mtime).unlink()   # the last file may be half written
        books = {k: [[float(v) for v in l.split()[:3]] for l in (d / f"diags/reducedfiles/{k}.txt").read_text().splitlines() if l[0] != "#"][::5 if j["T"] > 20 else 1] for k in "EF"}
        with ONE: rows = measure(d, s)
        r = dict(j, code=code, ions=N, steps=steps, sub=sub, unit=dict(half=s["half"] / s["rho"], va=s["va"] / s["vt"], skin=s["skin"] / s["rho"], sbar=s["sbar"]), books=books, rows=[dict(o, t=o["t"] * j["dt"]) for o in rows], tail="" if code == 0 else (d / "log").read_text()[-1500:])
    except Exception as e: r = dict(j, code="broke", tail=repr(e))
    finally: shutil.rmtree(d, ignore_errors=True)
    r["seconds"] = time.time() - t0; print(j["tag"], r["code"], f"{r['seconds']:.0f} s", flush=True); return r


if __name__ == "__main__":
    part, parts, minutes = int(sys.argv[1]), int(sys.argv[2]), float(os.environ.get("TRIAL_MINUTES", 325)) - 5; T = trials()
    if len(sys.argv) > 3: T = [dict(j, T=1.0, every=.5) for j in T]
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(lambda j: do(j, minutes), T[part::parts]))
    out = pathlib.Path("parts"); out.mkdir(exist_ok=True); (out / f"ring-{part}.json").write_text(json.dumps(res)); sys.exit(0 if any(r["code"] != "broke" for r in res) else 1)
