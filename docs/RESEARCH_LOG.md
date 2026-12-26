# Research log

Newest first. Failures stay in. Levels are defined in REACTOR_SPEC.md.

## 26 December 2026: the tight tests of the real model
**Phase 2, much stricter marks, on four GitHub computers. Result: passed, 9 of 9.**

- **Prediction:** T1 to T9 in PREDICTIONS.md, locked and pushed before the run.
- **Settings:** 643 million simulated ions in all, 117 computer-minutes on 4-core machines. Saved in `runs/20261226-1152-github-tight`.
- **Evidence level:** 1, reproduces known physics.

| Test | Limit | Result | |
|---|---|---|---|
| T1 one ion circles correctly | 0.05% | 0.031% and 0.021% | Pass |
| T2 energy and momentum kept | 1e-12, 0.05%, 3.8 to 4.2 times | 4e-14, 0.017%, 3.97 times | Pass |
| T3 leak at x = 5, 10, 20, 40 | 1% each | 0.50% low, 0.01% high, 0.39% low, 0.38% low | Pass |
| T4 average of the four | 0.5% | 0.32% low | Pass |
| T5 a second method | 2% | 1.04% low, give or take 1.06% | Pass |
| T6 half the step, double the group | 1% each | Moves 0.37% and 0.99% | Pass, the second only just |
| T7 collisions off | One millionth | Zero | Pass |
| T8 the exact answer is right | 1e-6, 0.01% | 7e-10, 0.0002% | Pass |
| T9 give or take from luck | 0.3% | 0.22% | Pass |

**What it means.** The leak from ions bumping into each other is right to about half a percent. The first re-test's 4.9% gap at x = 5 is explained: it was the textbook formula, the short watch time, the steps and the groups. It does not test turbulence, electrons or fields the plasma makes itself.

**Weak spots.**
- Doubling the group moved the answer 0.99% against a limit of 1%. We expected about 0.1%. The give or take on that comparison is about 0.35%, so luck may explain it, but it is worth a closer look.
- The answers sit slightly low, by 0.3% on average. That was predicted, 0.2 to 0.4%, and comes from the steps and groups not being infinitely fine.
- Method 2 is the noisier check. It agrees within its own give or take.

**What went wrong on the way.** The simulations finished on GitHub, but the marking step there crashed because a library was missing. We downloaded the four result files and marked them on Claude's computer. The marking code and the marks were the ones locked before the run.

## 26 December 2026: the re-test, with time steps 4 times finer
**Phase 2, second run, on GitHub's computer. Result: passed, 6 of 6. It was a narrow pass.**

- **Prediction:** P3b in PREDICTIONS.md, declared before the run. P1, P2, P4, P5 and P6 ran again too.
- **Settings:** 6.3 million simulated ions in all, new random seeds, 102 minutes. Saved on the `cloud-results` branch in `runs/20261226-0807-github-collisions`.
- **Evidence level:** 1, reproduces known physics.

| Test | First run | Re-test | |
|---|---|---|---|
| P1 one ion circles correctly | 0.03% out | 0.03% out | Pass |
| P2 energy and momentum kept | 4e-14 and 0.09% | 4e-14 and 0.07% | Pass |
| P3b leakage at x = 5 | 5.3% low | 4.9% low, give or take 0.8% | Pass, only just |
| P3b leakage at x = 10 | 2.6% low | 1.7% low | Pass |
| P3b leakage at x = 20 | 1.7% low | 0.8% low | Pass |
| P3b leakage at x = 40 | 1.8% low | 0.3% low | Pass |
| P4 a second method agrees | 3.6% low | 2.7% low, give or take 1.4% | Pass |
| P5 finer settings agree | Moves 2.2% | Moves 1.5% | Pass |
| P6 no leak with collisions off | 0.00% | 0.00% | Pass |

**What it means.** The simulator reproduces the known heat leak from ions bumping into each other. It says nothing about turbulence yet, which is the real question.

**Weak spots.**
- At x = 5 the pass is inside the random scatter. Another run with other seeds could land just over 5%.
- We predicted time steps were most of the miss. That fits at x = 20 and 40. At x = 5 finer steps hardly helped, so something else is likely there, in the simulator or in the theory formula. Not explained yet.
- The re-test was chosen after seeing the first result, so it counts for less than passing first time.

## 26 December 2026: does our simulator leak heat the way known physics says?
**Phase 2, first run, on GitHub's computer. Result: not passed. 5 of 6 tests passed.**

- **Prediction:** all of P1 to P6 in PREDICTIONS.md.
- **Settings:** 6.3 million simulated ions in all, 5 random seeds for each main test, 48 minutes on 4 cores. Saved on the `cloud-results` branch in `runs/20261226-0704-github-collisions`.
- **Evidence level:** 0, because it did not pass everything.

| Test | Result | |
|---|---|---|
| P1 one ion circles correctly | 0.03% out | Pass |
| P2 energy and momentum kept | 4e-14 and 0.09% | Pass |
| P3 leakage matches theory | 5.3% low at x = 5, 2.6% low at 10, 1.7% at 20, 1.8% at 40. The limit was 5% | **Fail** |
| P4 a second method agrees | 3.6% low, give or take 1.2% | Pass |
| P5 finer settings agree | Moves at most 2.2% | Pass |
| P6 no leak with collisions off | 0.00% | Pass |

x is how many radians an ion circles between collisions.

**What it means.** Both methods land close to theory, and slightly low. Finer time steps bring the answer up, so time-step error is the likely cause. That is not proven at x = 5.

**What we knew beforehand.** After the predictions were locked and before this run, we tried coarser steps. They came out 4 to 11% low, so we made the steps finer. No physics number was adjusted.

**Next:** test P3b, declared in PREDICTIONS.md before running.

## 26 December 2026: the leakage target in the spec is too easy
**A calculation, not a simulation. Level 0.**

The spec's reference machine must hold its heat for 2.6 s. It worked out the allowed leakage as if the plasma were a long cylinder. A field-reversed plasma is different: its hottest part is a ring partway out, so heat has a shorter way to go.

| | Leakage allowed (m²/s) |
|---|---|
| Spec, treated as a cylinder | 2.9e-4 |
| Field-reversed shape (Hill's vortex) | 7.8e-5 |
| Leak from ions just bumping into each other | 2.9e-4 |

So the reference machine leaks about 3.8 times too fast **with no turbulence at all**. Counting only the ions' share of the leak against all of the plasma's stored heat, it is about 1.25 times too fast. Either way it needs to be larger or have a stronger field than the spec assumed. Very roughly, up to twice the radius.

- **Checked by:** the same code gives the textbook answer for a cylinder within 1%, and doubling the grid changes nothing that matters.
- **Assumes:** leakage is the same everywhere, and the shape is a simple textbook one. The reference also has a pressure too low for this kind of plasma to exist.
- **What it changes:** beating turbulence is not enough at that size. Later phases should start from a larger design.

## 26 December 2026: ions coasting in a calm plasma
**Level 0. A look, not a test.** 100,000 ions, no collisions and no turbulence, in the reference machine. 36% were still inside at the end. The rest started on paths that lead out, because ion orbits are large compared with this plasma. The real density would settle to suit the orbits, which this does not model.
