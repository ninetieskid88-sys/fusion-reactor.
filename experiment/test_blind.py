import math
from . import blind, tip


def good(**k): return dict(speed=1.0, wander=.01, grew=50, books=.001) | k


def test_the_marks_pass_only_when_everything_does():
    got = {(j["ring"], j["tag"]): good(speed=blind.PAPER[j["ring"]] * 1.1) for j in blind.jobs()}; assert len(got) == 20 and blind.judge(got)[1] == "partial"
    def miss(key, **k): m, v, _ = blind.judge(got | {key: got[key] | k}); assert v == "no answer yet"; return [x[0] for x in m if not x[2]]
    assert miss(("long 1.6", "gas"), speed=.8) == ["B1"] and miss(("short 3.1", "gas"), speed=1.4) == ["B2"] and miss(("long 3.1", "other start"), speed=1.45) == ["B3"]
    assert miss(("long 3.1", "gas"), wander=.06) == ["B4"] and miss(("short 4.7", "gas"), grew=9) == ["B4"] and miss(("short 4.7", "gas"), books=-.03) == ["B5"]
    less = dict(got); less.pop(("short 4.7", "floor")); m, v, gone = blind.judge(less); assert v == "no answer yet" and len(gone) == 1 and [x[0] for x in m if x[2]] == ["B1"]


def test_the_short_rings_are_the_ones_on_the_published_curve():
    for s, tall, wide in ((4.7, 1.944, .7637), (3.1, 1.885, .7677)):
        u = tip.ring(tip.MAIN | blind.SHAPE[f"short {s:g}"] | dict(nr=8, nz=8))[1]; assert abs(u["sbar"] / s - 1) < .002 and abs(u["half"] / u["skin"] - tall) < .005 and abs(u["skin"] / u["R"] - wide) < .002


def test_speed_is_read_in_the_one_wave_speed():
    unit = dict(unit=.02, va=1.2); rows = [[t, math.exp(.02 * t), 0, 0, 0, math.exp(.04 * t), 0, math.exp(.04 * t)] for t in range(0, 400, 5)]; r = blind.read(dict(rows=rows, unit=unit)); assert abs(r["speed"] - 1.2 / math.sqrt(2)) < 1e-9 and r["wander"] < 1e-9 and abs(r["books"]) < 1e-9
