"""Puts every cloud's results into one small file, clouds.json, for the control room's "Pull from all clouds" button.

    python -m experiment.collect --store DIR --auto web/auto-run --runs new-runs [--kaggle DIR] [--kaggle-note TEXT]

DIR is a checkout of the cloud-results branch. Only known file names are copied, and every manifest has to look right first.
"""
import argparse, datetime, json, pathlib, re, shutil

KEEP = ("id", "date", "where", "size", "title", "note", "evidence_level", "passed", "ions", "tests", "targets", "kept", "microseconds", "git_commit", "seed", "minutes", "finding")
LOG, LIMIT = 12, 240_000  # batches shown, and the most bytes one page-database document may hold


def read(p, fallback=None):
    try: return json.loads(pathlib.Path(p).read_text())
    except (OSError, ValueError): return fallback


def take_runs(src, store, where):
    """Copy finished run folders of one cloud into the store. Never replaces one that is there."""
    n = 0
    for f in sorted(pathlib.Path(src).glob("*/manifest.json")) if src else []:
        m, to = read(f, {}), store / "runs" / f.parent.name
        if m.get("id") != f.parent.name or not re.fullmatch(r"[0-9]{8}-[0-9]{4}-[a-z]+(-quick)?-[a-z0-9-]+", f.parent.name) or m.get("where") != where or to.exists(): continue
        to.mkdir(parents=True)
        for name in ("manifest.json", "series.bin", "orbits.bin"):
            if (f.parent / name).is_file() and not (f.parent / name).is_symlink(): shutil.copyfile(f.parent / name, to / name)
        n += 1
    return n


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--store", required=True); p.add_argument("--auto"); p.add_argument("--runs"); p.add_argument("--kaggle"); p.add_argument("--kaggle-note", default=""); p.add_argument("--problem", default="")
    a = p.parse_args(argv); store = pathlib.Path(a.store); (store / "auto").mkdir(parents=True, exist_ok=True)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    old = read(store / "clouds.json", {}).get("clouds", {}); log = old.get("github", {}).get("log", [])
    if a.auto and (new := read(f"{a.auto}/log.json")):
        shutil.copyfile(f"{a.auto}/now.json", store / "auto" / "now.json"); log = ([new] + [b for b in log if b.get("n") != new["n"]])[:LOG]
    take_runs(a.runs, store, "github"); fresh = take_runs(a.kaggle, store, "kaggle")
    runs = sorted((read(f, {}) for f in (store / "runs").glob("*/manifest.json")), key=lambda m: m.get("date", ""), reverse=True)
    show = lambda w: [{k: m[k] for k in KEEP if k in m} for m in runs if m.get("where") == w][:12]
    clouds = dict(github=dict(at=now, ok=not a.problem, note=a.problem, campaign=read(store / "auto" / "now.json"), log=log, runs=show("github")))
    if show("kaggle") or a.kaggle_note: clouds["kaggle"] = dict(at=now if fresh else old.get("kaggle", {}).get("at", ""), ok="problem" not in a.kaggle_note, note=a.kaggle_note, log=[], runs=show("kaggle"))
    text = json.dumps(dict(v=1, updated=now, clouds=clouds), separators=(",", ":"))
    while len(text.encode()) > LIMIT and log:  # the oldest batches go first
        log.pop(); text = json.dumps(dict(v=1, updated=now, clouds=clouds), separators=(",", ":"))
    if len(text.encode()) > LIMIT: raise SystemExit("clouds.json is too big for the page")
    (store / "clouds.json").write_text(text)
    print(f"clouds.json: {len(text) // 1024} KB, {len(runs)} run folders, {len(log)} batches")


if __name__ == "__main__":
    main()
