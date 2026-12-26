"""The file the page reads must hold the right things and refuse the wrong ones."""
import json
from .collect import main


def run_dir(root, rid, where, **more):
    d = root / rid; d.mkdir(parents=True)
    (d / "manifest.json").write_text(json.dumps(dict(dict(id=rid, date="2026-12-26T00:00:00+00:00", where=where, tests=[]), **more))); (d / "series.bin").write_bytes(b"1234"); (d / "evil.sh").write_text("no")


def test_collect(tmp_path):
    store, auto, runs, kag = (tmp_path / n for n in ("store", "auto", "runs", "kag")); auto.mkdir()
    (auto / "now.json").write_text(json.dumps(dict(fired=5))); (auto / "log.json").write_text(json.dumps(dict(n=1)))
    run_dir(runs, "20261226-0000-github-collisions", "github"); run_dir(kag, "20261226-0000-kaggle-frc", "kaggle"); run_dir(kag, "20261226-0001-github-frc", "github")
    args = ["--store", str(store), "--auto", str(auto), "--runs", str(runs), "--kaggle", str(kag)]
    main(args); (auto / "log.json").write_text(json.dumps(dict(n=2))); main(args)
    c = json.loads((store / "clouds.json").read_text())["clouds"]
    assert [b["n"] for b in c["github"]["log"]] == [2, 1] and c["github"]["campaign"] == dict(fired=5)
    assert [r["id"] for r in c["github"]["runs"]] == ["20261226-0000-github-collisions"], "a run may only claim the cloud it came from"
    assert len(c["kaggle"]["runs"]) == 1 and not list(store.glob("runs/*/evil.sh"))
