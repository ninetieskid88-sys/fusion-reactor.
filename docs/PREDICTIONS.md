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

**26 December 2026, before the tight run: much stricter marks, on a new version of the simulator.**

The re-test passed at 4.9% against a limit of 5%. The owner asked for marks tight enough that an outsider would trust them. So we looked for every cause of the gap:

| Cause at x = 5 | Size | Fix |
|---|---|---|
| The textbook formula (Braginskii 1965) is a two-term approximation | It is 1.3% too high | Mark against the exact answer, solved separately with 12 terms in `experiment/exact.py` |
| We watched for only two collision times | Reads 1.9% low | Compare with the exact answer for the same length of time |
| Long time steps make ions that move together collide too weakly | A few percent, depending on the step | Better collision rule (Nanbu 1997) and small steps |
| Ions in a small group keep meeting the same partners | About 65% divided by the group size | Groups of 512 instead of 64 |

The simulator is now one C file, `model/ions.c`. The big test runs and the control room both use it unchanged.

| Test | What we do | Pass if |
|---|---|---|
| **T1** | One ion in a uniform field: size of its circle and time to go round | Within 0.05% |
| **T2** | 2,000 ions in the FRC field for 1,000 time units | Energy kept to 1 part in 10^12. Typical momentum error under 0.05% of peak flux, and 3.8 to 4.2 times smaller at half the step |
| **T3** | Method 1 at x = 5, 10, 20, 40 | Every point within **1%** of the exact answer |
| **T4** | The average of those four | Within **0.5%** |
| **T5** | Method 2, x = 10, slabs 28.3 and 40 gyroradii long, carried on to a very long slab | Within **2%** |
| **T6** | Half the time step, and double the group, at x = 5 | Each moves the answer less than 1% |
| **T7** | Control: collisions off | Less than a millionth of normal |
| **T8** | The exact solver with two terms must give Braginskii's numbers back, and must have settled | 1 part in a million, and 0.01% |
| **T9** | Give or take from luck on every T3 point | Under 0.3% |

**All nine must pass.** If one fails it is logged as a fail, and the marks do not move.

What we had already seen: short trial runs with coarse settings, used to find the causes above. From them we expect T3 to come out 0.2 to 0.4% low. Method 2's trial was too noisy to say more than "within about 3%". T2 first used the single worst ion, which was too jumpy to judge by, so it now uses all of them.

This still tests only heat leaking through ions bumping into each other. Passing says nothing about turbulence, electrons or net power.

**26 December 2026, before the group check.** The tight tests passed, but doubling the ion group moved the answer 0.99% against a limit of 1%. From the causes table we expect about 0.06%, or 65% divided by 1,024. The give or take was 0.35%, so luck could explain it. We run the same comparison again with new random numbers and four to eight times as many groups.

| Test | What we do | Pass if | If it fails |
|---|---|---|---|
| **R1** | x = 5, groups of 512 against groups of 1,024, a million groups each | The answer moves less than 0.5% | Group size matters more than we think. Find out why before relying on the model |
| **R2** | The same two answers | Both within 1% of the exact answer | As T3 |
| **R3** | Give or take on the comparison | Under 0.2% | Not enough ions to say |

This is one check, not a second go at T6. T6 stays as it was: passed, only just.

**26 December 2026, before the first turbulence run (Phase 4, question A1).**

**The question:** do ions with big orbits ignore small eddies? We push ions about with made-up random electric waves in a steady field. The waves stay the same while the ions' orbits grow from 0.1 to 10 wavelengths. Nothing is averaged away: the whole circling path is followed. We measure how fast heat spreads across the field. The code is `waves` in `model/ions.c`, the marking is `experiment/waves.py`.

*Settings fixed now.* Wavelength is 2 pi over the rms wavenumber, and waves come in many sizes, spread as a bell curve. Orbit size is the thermal gyroradius. Wave strength is the Kubo number, how far an ion drifts before the waves change, in eddy sizes. **The main case is strength 1**, the usual guess for real turbulence. Strengths 0.3, 3 and 18 are run as well. The drift is 2% of an eddy per radian of gyration.

*First the simulator has to pass its own checks:*

| Test | What we do | Pass if |
|---|---|---|
| **W1** | Weak waves of one size, orbits of 0, 1 and 5, and 2.405 where theory says the push cancels | Within 2% of exact theory (each wave cut by the Bessel function J0 squared). Under 1% left at 2.405 |
| **W2** | Weak waves of many sizes, ions of many speeds: spread of ions and of heat | Within 2% of exact theory |
| **W3** | Waves that stand still | Ion energy, counting the wave, changes by under 2% of the wave size |
| **W4** | Very strong waves (18), against published simulations: figure 3.2 of Hauff's 2009 thesis (genecode.org/PAPERS_1/hauff.pdf). Same waves, same definitions. Orbits of 0.75, 3 and 10 of his eddy sizes | Spread is 0.85, 0.37 and 0.20 of the no-orbit value, each within a fifth. We read those off a plot, and his waves change in time a little differently |
| **W5** | Half the time step, and double the number of waves, at the smallest and largest orbits | Each moves the answer less than 5% |
| **W6** | Is the spread steady by the end? | The last two stretches agree within 10%, every point |
| **W7** | Control: no waves | Under a ten-thousandth of the normal spread |
| **W8** | Give or take from luck | Under 3% on every main point |

*Then the answer to A1*, from the main case, comparing orbits of 0.1 and 10 wavelengths:

| Heat leak falls by | Verdict |
|---|---|
| 10 times or more | Supports the idea |
| 2 to 10 times | Partial |
| Less than 2 times | Kills it |

If W1 to W8 do not all pass, A1 has no answer yet, whatever the number is.

**We expect** support at strength 1: a fall of 20 to 100 times, nearly all of it once the orbit passes about a third of a wavelength. **At strength 18 we expect only a partial win**, about 4 to 8 times, because the published work shows big orbits help much less in strong turbulence. If that is what we see, the question becomes how strong the turbulence in a real machine is.

**What this cannot show.** The waves are made up. Real plasma makes its own, and may make bigger ones when small ones stop working (A3). Electrons have tiny orbits and get no help (A2). So even a clear win here does not mean the reactor works.

Seen beforehand: short trials of W1, W2 and W3 only, which agreed with theory to about 3%. The main scan has not been looked at. A tiny trial of W4 at strength 3, far too noisy to judge, made us read the published work properly and swap in its numbers.

**26 December 2026, a standing check asked for by the owner: no false net power.** It applies to every version of the full model, once turbulence and electrons are in it.

| Test | What we do | Pass if | If it fails |
|---|---|---|---|
| **N1** | Put real machines that have been built through the model, at their published settings | None of them makes net electricity, because none ever has | The model is too kind. Nothing it says about new designs counts until that is fixed |
| **N2** | The same machines | The heat hold time comes out within a factor of 2 of what was measured | As above, or the model is too harsh |

N1 alone is not enough: a model that always says no would pass it. N2 is what stops that. The machines and their numbers are to be chosen and written here before the model is run on them.

**26 December 2026, the turbulence re-test, declared before it runs.** The first run failed W2, W6 and W8 (see RESEARCH_LOG.md). All of W1 to W8 run again, from new random numbers. **Every mark and the A1 rule stay exactly as they were.** What changes, and why:

| Change | Why |
|---|---|
| The exact heat answer in W2 now uses a closed formula, checked against a plain sum in `experiment/test_waves.py` | The old sum was 6.2% low at orbit 5 |
| Ions per point: W1 from 100,000 to 400,000, W2 to 1,000,000, main scan from 40,000 to 100,000, strength 18 from 12,000 to 60,000 | Luck was bigger than the marks could stand |
| The result says "no answer yet" whenever a check fails | The first run's summary said "supports" although checks had failed |

We have now seen the first run's numbers, so this is no longer a blind prediction of A1: expect falls near 84, 60, 28 and 9 times at strengths 0.3, 1, 3 and 18. The simulator itself is unchanged. If a check fails again, that is logged as a second failure, and more ions will not be the answer a third time.

**26 December 2026, the electron estimate (stage 5, question A2), written before the code.** Do electrons leak the heat anyway? This is an **estimate from published measurements, not a simulation**.

*The measurement.* TAE's C-2 and C-2U, the best measured small machines of the right kind: Gota et al. 2017, figure 8 (full text). Electrons at 126 eV held their heat for 0.24 ms, with error bars from 0.10 to 0.38 ms. Hotter electrons held it longer, as temperature to the power 1.8, give or take 0.12. Radius 0.35 m and density 2.5e19 per m^3 are from the same paper. The field, 0.106 T, is worked out from its pressure figures.

*Carrying it to our designs.* Nobody has measured this at our size, field or temperature, so there are two main ways, fixed now:

| Way | Hold time grows with | Give or take |
|---|---|---|
| **M1, the measured trend** | Radius squared, temperature to the power 1.8. The trend was measured over 55 to 126 eV and we stretch it to tens of thousands | 2.6 times |
| **M2, a fixed multiple of the minimum** | Electrons leak the same number of times more than the theoretical minimum as they did in C-2U | 2.3 times |

Three others are shown for range and do not decide anything: **S1** radius squared only. **S2** 20 times the minimum, a published modelling fit we have only seen in a search summary. **S3** the measured trend and field squared together, never better than the minimum.

*The mark.* The electrons' share of the heat has to be held for at least (electron heat) / (heating left after X-ray loss). Shortfall is that time over the estimated one.

| M1 and M2 | Verdict for that design |
|---|---|
| Both short by more than their give or take | Kills it, as an estimate |
| Both long enough by more than their give or take | Supports it |
| Anything else | Not settled |

**Not blind.** A rough hand sum before writing this put The dream about 7 times short by M1 and 13 by M2, so we expect "kills" for it. We also report how much bigger The dream would have to be for each way to work.

**What this cannot show.** The measured time counts every way electrons lost heat in C-2U, including out of the ends, which may not carry over. Stretching a trend 250 times past its data is a guess, however it comes out.

**27 December 2026, the first step towards self-made fields (stage 6), before the run.** Next the plasma has to make its own electric field, instead of us making one up. For that we use WarpX, a free research code, version 26.12, with ions as particles and electrons as a fluid. **First it has to match an exact answer in our hands.** A bump in density should ring like sound and fade, and for hot ions the whole curve is known exactly. Code: `experiment/fields.py`.

| Test | What we do | Pass if |
|---|---|---|
| **F1** | Electrons 3, 5 and 10 times hotter than the ions | Typical gap from the exact curve under 2% of the starting bump, each |
| **F2** | Size of the ringing | Within 2% of exact, each |
| **F3** | Control: cool electrons (0.3), where it should not ring | Typical gap under 2% |
| **F4** | Half the step, a finer grid, double the ions | Typical change under 2% each |
| **F5** | The same again with new random numbers | Luck under 1% |

*Seen beforehand:* small trials with 40 to 400 times fewer ions, 2 to 17% off, and the gap halves with four times the ions. They found four mistakes of ours, all fixed before this was written: ions crossing more than one grid square a step, a field too strong for the grid, reading the field at too few points on the finer grid, and a bump too big for the simple theory (a second method, solving the same equations on a grid, gave the same 2.5% shift WarpX showed). We expect a pass, with about 1% luck.

**What this cannot show.** Waves along the field only. No swirls, no turbulence, no electrons as particles.

**What "a proper simulation" means here.** All of these, each with marks written first. Until then nothing is called a full simulation, and no net power figure from it counts.

| Step | What it needs | Now |
|---|---|---|
| 1 | Ions bumping into each other | Done, 9 of 9 |
| 2 | Ions in made-up turbulence | Done, 8 of 8 on the second run |
| 3 | Plasma that makes its own field, waves along the field | This run |
| 4 | The same for waves across the field, and growth of a known instability | Not started |
| 5 | Self-made turbulence: how big are its swirls, and does it leak | Not started |
| 6 | The real field shape, held together by its own current | Ions only, fixed field |
| 7 | Electrons, by a better estimate or as particles | First estimate only |
| 8 | Matches real machines, N1 and N2 | Not started |

**27 December 2026, step 4 of the proper simulation, before the run.** Step 3 passed, 5 of 5. Now the two things turbulence is made of: waves **across** the magnetic field, and an instability that **grows by itself**. Same free code, WarpX 26.12. Both have exact answers. Code: `experiment/across.py`.

| Test | What we do | Pass if |
|---|---|---|
| **G1** | A bump in density, across the field, at 0.5 and 1 radian per gyroradius. It rings at several known pitches at once | All pitches together within 1% of exact, each case |
| **G2** | The same ringing | Under 8% of it is anything other than the exact waves |
| **G3** | Ions 3 times hotter across the field than along it. This is unstable, and twists the field into a growing corkscrew | Growth rate and pitch each within 4% of exact |
| **G4** | Control: evenly heated ions | The twist ends smaller than it started, where the unstable one grows over 4 times |
| **G5** | Half the step, and a finer grid | Pitch moves under 1%, growth under 4% |
| **G6** | Again with new random numbers | Pitch moves under 0.5%, growth under 3% |

*Why growth gets 4%.* The wave has to be measured after it has settled but before it gets big enough to slow itself down, which leaves a short window.

*Seen beforehand:* trials with 15 to 200 times fewer ions. Pitches 0.1 to 0.8% off. Growth within about 2% in the best trial and 40% off in the smallest, which was nearly all noise. A bigger starting twist grew 5 to 15% too slowly late on, as it began to limit itself, so we start it small. We expect a pass, with growth the most likely to miss.

**What this cannot show.** One wave at a time, in even plasma, with electrons as a massless fluid. It is not turbulence.

**27 December 2026, progress on the proper simulation.** Steps 1 to 4 of 8 have passed. Step 5, turbulence the plasma makes itself, is being built. Its marks will be added here before it runs.

**27 December 2026, step 5 of the proper simulation, before the run: turbulence the plasma makes itself (question A3).** WarpX follows every turn of every ion, which is too slow for this on free computers. So we wrote a small solver of the standard kind for this job (gyrokinetic: ions averaged round their orbits). It uses no random ions, so no random noise. Code: `experiment/swirls.py`. A steady temperature slope drives it, in a straight field with a slight tilt.

| Test | What we do | Pass if |
|---|---|---|
| **S1** | Four single waves, very small | Growth and pitch each within 1% of exact |
| **S2** | Count the heat in and the friction out, in every run | Under 0.1% unaccounted for |
| **S3** | Control: no temperature slope | Swirls fade below 0.3 of the start |
| **S4** | Control: a machine so short that theory says no swirl can grow | Fade below 0.3 of the start |
| **S5** | Compare the third and last quarters of each main run | Leak differs by under 25% |
| **S6** | Half step, finer speeds, finer grid, bigger box | Leak within 25%, wavenumber within 10% |
| **S7** | Three sets of random starts | Leak known to 10% |
| **S8** | Half the friction, and three times the friction | Wavenumber within 20%. The leak is reported, not marked |

*Then the answer.* We measure orbit size over wavelength, averaged over the swirls by strength. The lines come from our own turbulence result (A1, strength 1), where the leak was down 2 times at 0.114 and 10 times at 0.826. The **smallest and biggest** values from every settled run count, not just the main one, except the extra long machine, which is only reported.

| Orbit / wavelength | Verdict |
|---|---|
| Every run above 0.826 | Supports: the swirls are small enough for big orbits to beat |
| Anything else | Partial |
| Every run below 0.114 | Kills: big orbits do not even halve the leak from swirls the plasma makes itself |

If any of S1 to S8 fail, there is no answer yet.

*Seen beforehand:* three trials to time 400. Values were 0.110, 0.082 and 0.096, so "supports" is very unlikely, and it is close to the line between "kills" and "partial". Three times the friction cut the leak about 3.5 times. That is why S8 is separate and why we will not quote one leak number. These rules were changed after seeing the trials and before the real run. Both controls faded in a smaller trial.

**What this cannot show.** One kind of turbulence (driven by the ion temperature slope), in a simple straight slab. Electrons have no turbulence of their own. No curved field, no wobble of the field, no reactor shape. It assumes orbits much smaller than the temperature slope, which our small machine strains: its orbit is about 6 mm and its slope 22 to 66 mm.

**27 December 2026, progress on the proper simulation.** Step 5 failed, 4 of 8 (S2, S5, S6 and S7). No answer yet on self-made swirls. Steps 1 to 4 stand. The cause is being tested before any re-test is declared.

**27 December 2026, look-only trials for step 5.** Sixteen longer runs with stronger smoothing and half the time step, to find settings where the leak levels off (`trials` in `experiment/swirls.py`). They are for choosing settings only. They are not marked, and none of them counts as a result. If good settings turn up, a re-test is declared here first, with every mark S1 to S8 and the answer rule unchanged.

**27 December 2026, second round of look-only trials for step 5.** The first round showed why the leak ran away. Swirls make flat flows that hold them in check, and our grid smoothing was braking those flows too. The brake is about five times weaker on a finer grid, and there the leak levels off and stays flat. This round tries every setting we would use in a re-test, on a finer grid still. It also starts two runs from strong swirls, to see whether the answer depends on the start. Not marked, not results.

**28 December 2026, third round of look-only trials for step 5.** The second round timed out once and lost everything. Run again, all 14 runs that worked levelled off, at tilts from 0.05 to 0.15. The two that started from strong swirls broke down, because the start was too strong for the time step. This round asks what is still open: whether a bigger box or a gentler strong start changes the answer. Not marked, not results.

**28 December 2026, step 5 re-test, declared before it runs.** The first run failed S2, S5, S6 and S7. All of S1 to S8 run again from new random starts. **Every mark, the lines at 0.114 and 0.826, and the answer rule stay exactly as they were.** What changes, and why:

| Change | Was | Now | Why |
|---|---|---|---|
| Grid | 64 x 64, 63 orbits wide | 192 x 192, 94 wide | A coarse grid braked the flat flows that hold swirls in check, so the leak ran away |
| Smoothing at the finest scale | 0.002 | 0.1 | Energy piled up at the finest scale |
| Time step | 0.1 | 0.04 | Keeps the books balanced |
| Length of the main runs | 800 | 1000 | They settle by about 300 |
| Friction checks | 0.5 and 3 times, smoothing 0.5 and 1 times | 0.5 and 3 times, smoothing 0.5 and 2 times | Both kinds of friction now move together |
| Finer and bigger checks | 96 x 96 | 256 x 256 | To stay finer and bigger than the new standard |

The finer checks run for 600 to 800, not 1000, to fit the free computers' time limit.

*Added, reported but not marked, and left out of the answer rule:* two runs from a strong start, at tilts 0.08 and 0.11. The trials showed a second, calm state there. The answer is about swirls that grow from faint ones by themselves.

*Not blind.* We have seen trials at almost these settings, with values from 0.063 to 0.083. So we expect all eight to pass and the answer to be "kills". If a check fails, that is logged as a second failure.

**28 December 2026, progress on the proper simulation.** The step 5 re-test passed, 8 of 8. Question A3, for turbulence driven by the ion temperature slope in a simple slab: **kills**. Steps 1 to 5 of 8 are done. A second, calm state was seen and is being looked at.

**28 December 2026, fourth round of look-only trials.** The calm state seen in step 5 depends on flat flows that nothing in the model slows down. This round puts a brake on them, from 0.0003 to 0.03 per unit of time (slope length over ion speed), from strong and from faint starts, to find how much the calm state can take. Not marked, not results.

**29 December 2026, fifth round of look-only trials.** The fourth round showed that the calm state fades when anything drags on the flat flows. So this round holds a steady flow from outside, as electrodes at the edge would, and starts from faint swirls. How strong must the flow be to stop them growing? Not marked, not results.

**29 December 2026, before the run: can a flow pushed from outside stop the swirls?** Step 5 ruled out big orbits for this turbulence, and the calm state fades by itself. So: hold a steady flow from outside, starting from faint swirls. Same solver and settings as the step 5 re-test. Code: `push_jobs` in `experiment/swirls.py`. "Strong" is an rms shear of 0.2 and "weak" is 0.05. "Stops" means the leak falls at least 3 times against the same tilt with no push.

| Test | What we do | Pass if |
|---|---|---|
| **P1** | Count the heat in every run, with the push's own work | Under 0.1% unaccounted for |
| **P2** | No push, three tilts | Third and last quarters within 25% |
| **P3** | Control: weak push | Leak within 25% of no push |
| **P4** | Strong push, three random starts | Stops all three |
| **P5** | Half step, finer speeds, finer grid, bigger box | Stops in all four |
| **P6** | The same shear in wider and narrower bands | Stops in both |
| **P7** | Tilts 0.08 and 0.15 | Stops in both |
| **P8** | Drag of 0.01 on the flows | Stops |

*Then the answer.* If P1, P2 or P3 fail, there is none yet. Otherwise: all of P4 to P8 pass, **supports**. None of the three starts in P4 is stopped, **ruled out**. Anything else, **partial**.

*Reported, not marked:* the push switched on late, once the swirls are fully grown.

*Seen beforehand:* the look-only trials above. They put the threshold between 0.09 and 0.16, so a pass is likely for P1 to P5. The wider and narrower bands at this shear, tilt 0.15, the drag and the late switch have not been tried.

**What this cannot show.** Whether a machine could make such a flow, how much power it would take, or whether spinning the plasma that fast makes the whole thing unstable.

**29 December 2026, progress.** The pushed-flow test passed, 8 of 8: **supports**, in a simple slab. With drag on the flows the cut was about 5 times. Next is step 6, the real field shape, which also has to say whether a plasma spun this hard holds together.

**29 December 2026, step 6 of the proper simulation is being built.** First piece done: a solver for a plasma ring held in place by its own current (`experiment/shape.py`). It matches the one round ring with an exact answer, and a long ring follows the textbook pressure rule within 3%. Next: put ions in that ring in WarpX, letting it make its own fields, and see if it stays put and holds together. Marks will be written here before any run that counts.

**29 December 2026, look-only trials of the real shape.** The balanced ring is now loaded into WarpX in 3D (`experiment/tilt.py`), with ions that make their own fields. Sixteen runs of 200 / wc, none of them marked, to learn whether it stays put, whether it tips over (the tilt), and what grid, friction and ion count it takes. The published guide for how fast it should tip is Belova's fit from hybrid simulations, speed / (skin radius x elongation) x exp(-3 x elongation x orbit / skin radius): https://w3.pppl.gov/~ebelova/aps_inv05.pdf . For our ring at 11 orbits that is roughly 0.02 wc, though their rings have a different outline. Marks come after these trials and before any run that counts.

**31 December 2026, step 6 of the proper simulation, before the run: does a plasma ring tip over as fast as published?** Question A4, new. The whole-plasma runs in WarpX were too noisy to give a clean speed (rounds 4 and 5 in RESEARCH_LOG). So there is now a second engine that follows only the tipping (`model/tip.c`, `experiment/tip.py`). It uses the same physics: real ion orbits, and electrons as a massless fluid. It keeps only small changes that go once round the ring. That is the method behind the published numbers: Belova et al., Physics of Plasmas 7, 4996 (2000), table 2, https://w3.pppl.gov/~hji/paper/FRC_sim1.pdf . Rates are in speed / half length.

| Test | Pass mark |
|---|---|
| **R1** Exact answers | Ion orbits within 1%, a wave in the field alone within 0.01%, a wave of ions and field together within 0.3% |
| **R2** Control, no ring | Rate below 0.05 |
| **R3** Rings RH3, RH4, RH5: published 1.6, 0.73, 0.34 | Each within 10% |
| **R4** Rings RH6, RH7, RH8: published 0.97, 2.01, 0.34. **Blind** | Each within 15% |
| **R5** Finer grid, half step, four times the ions, another start, a quarter of the friction | Each moves the rate by less than 5% |
| **R6** Half as much thin gas outside | Moves the rate by less than 10% |
| **R7** Clean growth | Over the last half of a run, each half of it within 5% of the whole, and it grows more than 10 times |
| **R8** No energy from nothing | Every bit of growth is paid for by the ring's own current, within 2% |

The rate is always read over the last half of the run. **All eight must pass.** If not, the answer is "no answer yet".

*Seen beforehand:* RH3, RH4 and RH5 were run many times while the engine was being built. They gave about 1.59, 0.70 and 0.34, so R3 to R8 are likely to pass for those three. An early version made growth from nothing with no ring present, because ions put current on the grid one way and read the field another way. That was found by the control and fixed before these marks. RH6, RH7 and RH8 have had **no real run**. Their shapes were built to match the published width, length and edge pressure. A rehearsal of the marking pipeline ran every job for 40 time units with 4,096 ions, far too short and coarse for any growth to show (it printed 5.6, 4.5 and 0.7), and nothing was changed because of it.

R1 was seen too: 0.4%, 0.0002% and 0.17%, after correcting a half-step slip in the clock of the orbit check and holding the checks to the same safe step as the rings.

*Why R4 is looser:* the paper does not give the can's length or the ring's exact outline, so our copies cannot be exact.

*Reported, not marked:* both ends leaning the same way, and our own ring at 33, 22, 15 and 11 orbits (11 is about The dream).

**What this cannot show.** What happens once the ring has tipped a long way, what a spinning ring does, or anything about net power.

**31 December 2026, the step 6 tipping test missed, 4 of 8 (R1, R2, R6 and R8 passed): no answer yet.** Details in RESEARCH_LOG. These marks stay as they are. There will be no second try until the reason is known, and any second try gets its own marks here first.

**2 January 2027, step 6, second official try, before the run: can the engine give four published speeds we have never run?** Question A4 again, with new marks. The first try (R1 to R8) missed 4 of 8 and stays missed.

**Why not the same rings again.** We have now seen our own answers for all eight published rings many times. Passing on them would prove little. And RH6 still tips at about 1.3 where the paper says 0.97. We have not found out why. The paper's grid, its ion counts, its two ways of filling the outside, the can length, the lean and the ring's size do not explain it.

**So the best this test can say is "partial".** It cannot say step 6 is passed, because RH6 is unexplained.

**The four rings** are the middle points of figure 7 of the same paper (Belova et al. 2000). The published speed is the share read off the figure times the plain-fluid speed in table 2. Reading the figure adds about 1%.

| Ring | Length over width | s-bar | Published speed |
|---|---|---|---|
| long 3.1 | 7.2, the shape of RH7 and RH8 | 3.1 | 0.57 x 2.54 = 1.45 |
| long 1.6 | the same | 1.6 | 0.39 x 2.54 = 0.99 |
| short 4.7 | about 2, spinning, between RH1 and RH2 | 4.7 | 0.87 x 1.5 = 1.31 |
| short 3.1 | the same | 3.1 | 0.80 x 1.5 = 1.20 |

| Test | Pass mark |
|---|---|
| **B1** Both long rings. **Blind** | Within 15%, with the floor and with real gas |
| **B2** Both short rings. **Blind** | Within 15%, with the floor and with real gas |
| **B3** Coarser grid, a quarter of the ions, another start | Each moves the speed by less than 5% |
| **B4** Clean growth, every run | Over the last half, each half within 5% of the whole, and it grows more than 10 times |
| **B5** No energy from nothing, every run | Within 2% |

*Then the answer.* All five pass: **partial**. Anything else, or any run missing: **no answer yet**.

**One rule for everything, fixed now.** The paper fills the outside in two ways, a 10% floor or 10% real gas, and does not say which ring had which. Both are run and **both have to pass**. Every speed is in one wave speed, root 2 times the ions' heat speed, which is where the field's pressure equals the plasma's peak pressure. That reading of the paper is likely, not proven. The short rings' width and length are taken on a straight line in 1 / s-bar between RH1 and RH2.

**Settings.** Long rings: a 64 by 360 grid and 1 million ions. Short rings: 64 by 206 and 2 million. Each for 9 crossings (half length over wave speed), read over the last half.

*Seen beforehand:* none of these four has been run, apart from a rehearsal of the pipeline and its timing for 0.06 of a crossing, whose speeds were not looked at. Their neighbours have. RH7 came out 8 to 13% low, RH8 about 6% low, RH1 within 6%, and RH2 was 22% high with the floor and 6% high with gas. So B1 may pass, and B2 is at real risk from the floor. RH7 also has a number fault that makes energy from nothing on some grids. If it strikes here, B5 catches it.

**What this cannot show.** Why RH6 differs, what happens after a ring has tipped a long way, or anything about net power.

**2 January 2027, the second official try missed, 3 of 5 (B1, B4 and B5 passed): no answer yet.** GitHub run 53227010765, all 20 runs in, no re-runs.
- **B2 missed by one point:** the short ring at 3.1 came out 16% high with the floor. The mark was 15%.
- **B3 missed clearly:** a quarter of the ions slowed the long rings by 17% and 13%. The mark was 5%.

Details in RESEARCH_LOG. These marks stay as they are.
