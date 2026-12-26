# Predictions, locked before running

**Locked 26 December 2026, before any Phase 2 simulation was run.** The git history shows the order. Never edit what is above the "Additions" line. Add a dated note with a reason below it.

## The research questions
Reviewed against `PRIOR_WORK.md`. The thresholds in the spec stand. The middle ground is now named, so a weak result cannot be called a win.

| ID | Supports the idea | Middle ground: "partial" | Kills the idea | What we expect |
|---|---|---|---|---|
| **A1** | Ion diffusivity falls at least 10x as orbit / wavelength goes from 0.1 to 10 | 2x to 10x | Falls less than 2x | Supports, most of the fall coming once the orbit is bigger than the eddies |
| **A2** | Electron loss is also below the target | None | Electron loss alone exceeds the target | Kills, or comes close: measured FRC electrons leak well above the minimum |
| **A3** | A1's trend holds with self-made fields | Holds only in the core | Turbulence grows until the benefit is gone | Partial |
| **B1** | Power saved is greater than power spent on the flow | None | Costs more than it saves | Unknown |
| **C1** | Target within reach of published measurements | None | Needs values that measurements rule out | Kills |

## Phase 2: does our simulator get known physics right?
"Theory" is Braginskii's cross-field ion heat diffusivity for one ion species, x = gyrofrequency times collision time:

`chi = (T tau / m) (2x^2 + 2.645) / (x^4 + 2.70x^2 + 0.677)`, which becomes `2 rho^2 / tau` when x is large. That is the spec's `chi_cl`.

| ID | Test | Pass | Fail means |
|---|---|---|---|
| **P1** | One ion in a uniform field: orbit size and period | Within 0.2% of theory | The pusher is wrong |
| **P2** | Ions in the FRC field: energy and canonical angular momentum | Energy to 1 part in a billion. Momentum within 1% of peak flux, error falling about 4x when the step is halved | The pusher or field is wrong |
| **P3** | Method 1, heat random walk in a uniform plasma, x = 5, 10, 20, 40, at least 100,000 ions, 5 seeds | Every point within 5% of theory | Collisions are wrong. Stop |
| **P4** | Method 2, a hot stripe fading in a slab, x = 10, at least 100,000 ions, 5 seeds | Within 10% of theory | The two methods disagree. Stop |
| **P5** | Half the time step, double the resolution, double the ions | Answer moves less than 10% each time | Not converged |
| **P6** | Control: collisions off | Under 1% of the collisional value | Leakage is a numerical artefact |

Double the resolution applies to method 2, by halving the size of the groups of ions that collide with each other.

**Phase 2 is done only if P1 to P6 all pass.** Passing shows the simulator works. It says nothing about whether a small reactor could.

**Collisions are sped up.** In the reference reactor an ion circles tens of millions of times between collisions, which no computer can follow. We test at 5 to 40 radians and check the trend matches theory. Using it at reactor values is an extrapolation of theory, not a simulation result.

## Additions
**26 December 2026, before the second run.** The first run failed P3: leakage was 5.3% below theory at x = 5, and the limit is 5%. That fail stands and P3's limit does not move.

In the same run, halving the time step at x = 10 moved the answer 2.2% closer to theory. So we predict the miss is mostly time-step error.

| Test | What we do | Pass if | If it fails |
|---|---|---|---|
| **P3b** | P3 again with method 1's time step 4 times finer and new random seeds. Every other test runs again too | Within 5% of theory at all four values of x, and P1, P2, P4, P5 and P6 still pass | The simulator or the theory formula is wrong at x = 5. Phase 2 stays open. No third try with different settings until we know why |

Weakness: we chose this after seeing the first result, so it is weaker evidence than passing first time.
