"""The PC runner: stopping and restarting changes nothing, it keeps its hours, and it refuses odd jobs."""
import datetime, importlib.util, json, pathlib
import pytest
from . import swirls
P = pathlib.Path(__file__).parents[1] / "pc"; spec = importlib.util.spec_from_file_location("runner", P / "runner.py"); R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)


def test_stopping_and_restarting_gives_the_very_same_numbers(tmp_path):
    import numpy as np
    j = dict(tag="main", tilt=.11, T=20.0, seed=1, kw=dict(nm=6, nv=24, nx=24, ny=24, dt=.1, start=.5)); f = tmp_path / "x.npz"; whole = swirls.do(j, 1); left = [130]
    def wait():
        left[0] -= 1
        if left[0] < 0: raise KeyboardInterrupt
    with pytest.raises(KeyboardInterrupt): swirls.do(j, 1, None, lambda s: np.savez(f, **s), wait)
    assert swirls.do(j, 1, lambda: dict(np.load(f))) == whole


def test_hours():
    S = json.loads((P / "settings.json").read_text()); at = lambda h, s: R.allowed(S, datetime.datetime(2027, 1, 1, h), s)
    assert at(12, 700) and not at(12, 60) and not at(8, 9e9) and not at(16, 9e9)


def test_jobs():
    J = json.loads((P / "jobs.json").read_text()); assert len(R.check(J)) == len(J)
    for bad in (dict(J[0], name="../x"), dict(J[0], T=1e9), dict(J[0], more=1), dict(J[0], kw=dict(nx=9999)), dict(J[0], tilt="1")): assert R.check([bad]) == []
